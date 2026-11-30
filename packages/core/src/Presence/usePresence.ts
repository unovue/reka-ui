import type { Ref, ShallowRef } from 'vue'
import { isClient } from '@vueuse/shared'
import { getCurrentScope, nextTick, onScopeDispose, shallowRef } from 'vue'

/**
 * Where a presence-managed element is in its enter/exit lifecycle (#2827):
 * - `'starting'`: the first frame after the element was mounted (or shown again)
 *   by an open; rendered as `data-starting-style`, so CSS transitions can start
 *   from those styles.
 * - `'ending'`: from the close until every exit transition/animation has
 *   finished; rendered as `data-ending-style`.
 * - `undefined`: neither.
 */
export type PresenceTransitionStatus = 'starting' | 'ending' | undefined

/**
 * Whether the node is mounted (`'mounted'`), kept mounted until its exit
 * animations finish (`'unmountSuspended'`), or unmounted.
 */
export type PresenceState = 'mounted' | 'unmountSuspended' | 'unmounted'

export interface UsePresenceOptions {
  /** Stamp the starting style on the initial render when `present` starts `true`. */
  appear?: boolean
  /**
   * Called once the enter (`true`) or exit (`false`) transitions and animations
   * of the node have finished, right before an exiting node unmounts. Not called
   * for a change that a later one interrupts (closing while still opening only
   * reports the close).
   */
  onComplete?: (present: boolean) => void
}

function noop() {}

export const STARTING_STYLE_ATTR = 'data-starting-style'
export const ENDING_STYLE_ATTR = 'data-ending-style'

type PresenceEvent = 'MOUNT' | 'UNMOUNT' | 'ANIMATION_OUT' | 'ANIMATION_END'

/** The presence state machine, shared by every instance. */
const TRANSITIONS: Record<PresenceState, Partial<Record<PresenceEvent, PresenceState>>> = {
  mounted: {
    UNMOUNT: 'unmounted',
    ANIMATION_OUT: 'unmountSuspended',
  },
  unmountSuspended: {
    MOUNT: 'mounted',
    ANIMATION_END: 'unmounted',
  },
  unmounted: {
    MOUNT: 'mounted',
  },
}

/**
 * Whether the environment runs Web Animations (`Element.getAnimations()`).
 * Without it no CSS transition or animation can be observed (jsdom, very old
 * browsers), so presence settles immediately and stamps no lifecycle attributes.
 */
export function supportsAnimations(node?: Element | null): boolean {
  if (!isClient)
    return false
  const target = node ?? globalThis.document?.documentElement
  return typeof target?.getAnimations === 'function'
}

/**
 * The transitions/animations of `node` itself (not its subtree) that are still
 * going to finish. Infinite animations never settle, so they do not hold the
 * node; idle (cancelled) and finished ones are already done.
 */
export function getRunningAnimations(node: Element): Animation[] {
  return node.getAnimations().filter((animation) => {
    if (animation.playState === 'finished' || animation.playState === 'idle')
      return false
    const endTime = animation.effect?.getComputedTiming().endTime
    return endTime !== Infinity
  })
}

/** What a restyle in place can change about an animation: its name and timing. */
function timingKey(animation: Animation): string {
  const name = (animation as Partial<CSSAnimation>).animationName ?? ''
  return `${name} ${JSON.stringify(animation.effect?.getTiming?.())}`
}

// Ported from Base UI's `useTransitionStatus` + `useAnimationsFinished`.
/**
 * Mount/unmount state of a presence-managed node that waits for its CSS
 * transitions as well as its CSS animations (#2827):
 * - opening an unmounted node renders it with `transitionStatus` `'starting'`
 *   for one frame, then clears it;
 * - closing sets `'ending'` and keeps the node mounted until
 *   `getAnimations()` reports nothing running, then unmounts it;
 * - with nothing running (no transition, no animation, reduced motion that
 *   disables them, `display: none`) the node unmounts in the same tick.
 *
 * A class (methods on the prototype, no per-instance closures) that its owner
 * creates only once the node is first present, and drives from its own
 * watcher: `onPresentChange` for `present`, `onNodeChange` for the node.
 */
export class PresenceController {
  readonly transitionStatus: ShallowRef<PresenceTransitionStatus> = shallowRef()

  // Every `present` change starts a new run; async work from an older run
  // (a pending frame, a pending `finished` promise) checks it and bails out.
  private run = 0
  private frame: number | undefined
  // A close whose rendered state has not been checked for animations yet.
  private exitPending = false
  // An open that mounted an unmounted node and has not reached its next tick yet.
  private mountPending = false
  // An exit whose unmounted state has not rendered yet.
  private unrenderedExit: Promise<void> | undefined
  // The animations already running when the close came, with their timing then.
  // One the closed state restyles is cancelled and replaced, or (a CSS animation
  // whose direction, duration, ... changes) updated in place, so a run still here
  // with the same timing is one the close did not touch: an enter that a Vue
  // `<Transition>` around the part drives with its own classes, which would
  // otherwise play on to full opacity before that `<Transition>` can start its
  // leave. The exit does not wait for them.
  private preExisting: Map<Animation, string> | undefined

  constructor(
    /** The owner's state; `'mounted'` or `'unmounted'` when this is created. */
    private readonly state: ShallowRef<PresenceState>,
    private readonly node: Readonly<Ref<HTMLElement | undefined>>,
    private readonly options: UsePresenceOptions,
  ) {}

  private dispatch(event: PresenceEvent) {
    this.state.value = TRANSITIONS[this.state.value][event] ?? this.state.value
  }

  private dispatchCustomEvent(name: 'enter' | 'after-enter' | 'leave' | 'after-leave') {
    // We only dispatch this event because CustomEvent is not available in Node18
    // https://github.com/unovue/reka-ui/issues/930
    if (isClient) {
      const customEvent = new CustomEvent(name, { bubbles: false, cancelable: false })
      this.node.value?.dispatchEvent(customEvent)
    }
  }

  /** Cancels the pending frame and invalidates the current run. */
  cancelPending() {
    this.run++
    if (this.frame !== undefined) {
      cancelAnimationFrame(this.frame)
      this.frame = undefined
    }
  }

  /**
   * Calls `done` once the node has no running transition or animation. A
   * rejected `finished` (an animation cancelled because a property it depends
   * on changed) re-checks instead of resolving, so a replacement transition is
   * waited for too.
   */
  private whenAnimationsFinish(currentRun: number, done: () => void) {
    const element = this.node.value
    if (!element || !supportsAnimations(element))
      return done()
    const running = this.runningAnimations(element)
    if (!running.length)
      return done()
    const recheck = () => {
      if (currentRun === this.run)
        this.whenAnimationsFinish(currentRun, done)
    }
    // `.then(noop)` so the joined promise does not resolve to (and retain) the
    // finished Animation objects (Base UI #5719).
    Promise.all(running.map(animation => animation.finished.then(noop))).then(recheck, recheck)
  }

  /** The running animations of `element` that the current run waits for. */
  private runningAnimations(element: Element) {
    const running = getRunningAnimations(element)
    const preExisting = this.preExisting
    return preExisting?.size
      ? running.filter(animation => preExisting.get(animation) !== timingKey(animation))
      : running
  }

  // Nothing animates on the server: the immediate watcher still runs during
  // SSR, but the completion must only be reported by the client.
  private notifyComplete(value: boolean) {
    if (isClient)
      this.options.onComplete?.(value)
  }

  private finishEnter() {
    this.dispatchCustomEvent('after-enter')
    this.notifyComplete(true)
  }

  private finishExit() {
    this.preExisting = undefined
    this.dispatch(this.state.value === 'unmountSuspended' ? 'ANIMATION_END' : 'UNMOUNT')
    // Cleared once the unmounted state has rendered.
    const exit: Promise<void> = this.unrenderedExit = nextTick().then(() => {
      if (this.unrenderedExit === exit)
        this.unrenderedExit = undefined
    })
    this.transitionStatus.value = undefined
    this.dispatchCustomEvent('after-leave')
    this.notifyComplete(false)
  }

  /**
   * Looks at the rendered closed state: with nothing running, the exit is done
   * right away (returns `true`); otherwise the caller decides what to wait for.
   */
  private settlePendingExit() {
    this.dispatchCustomEvent('leave')
    const element = this.node.value
    if (element && supportsAnimations(element) && this.runningAnimations(element).length)
      return false
    this.finishExit()
    return true
  }

  /** The `present` watcher (`prevPresent` is `undefined` on the initial call). */
  async onPresentChange(currentPresent: boolean, prevPresent: boolean | undefined) {
    // Closed and reopened before the closed state was checked for exit
    // animations: settle that close first, so a node with nothing to wait for
    // still goes through a full unmount/mount cycle.
    if (currentPresent && this.exitPending)
      this.settlePendingExit()
    this.exitPending = false
    this.cancelPending()
    const currentRun = this.run
    const isInitial = prevPresent === undefined

    if (currentPresent) {
      this.preExisting = undefined
      // Base UI stamps the starting style only when an unmounted popup opens:
      // not on the initial render (unless `appear`), and not when reopening
      // mid-exit (the exit transition reverses from wherever it is).
      const startsFromUnmounted = isInitial ? !!this.options.appear : this.state.value === 'unmounted'
      this.transitionStatus.value = startsFromUnmounted && supportsAnimations() ? 'starting' : undefined

      // Mounted right away, so the render that inserts the node already has the
      // present state: no second render of the child a tick later. The node is
      // there (and its enter can be looked at) once that render has flushed.
      // An exit that has not rendered yet renders first (a full unmount/mount
      // cycle, which a part that stays mounted sees), and the mount follows a
      // tick later.
      const mountsNow = !this.unrenderedExit
      if (mountsNow) {
        this.mountPending = this.state.value === 'unmounted'
        this.dispatch('MOUNT')
      }
      await nextTick()
      if (currentRun !== this.run)
        return
      this.mountPending = false
      if (!mountsNow)
        this.dispatch('MOUNT')
      this.dispatchCustomEvent('enter')

      if (this.transitionStatus.value !== 'starting')
        return this.whenAnimationsFinish(currentRun, () => this.finishEnter())

      this.frame = requestAnimationFrame(() => {
        this.frame = undefined
        // Resolve styles while the starting style is still applied, so it is
        // the before-change style of the transitions even if nothing has read
        // styles since the node was inserted.
        if (this.node.value)
          void getComputedStyle(this.node.value).transitionProperty
        this.transitionStatus.value = undefined
        nextTick(() => {
          if (currentRun === this.run)
            this.whenAnimationsFinish(currentRun, () => this.finishEnter())
        })
      })
      return
    }

    // Closed again before the open reached its next tick: it was never shown, so it
    // goes back to unmounted without an exit.
    if (this.mountPending) {
      this.mountPending = false
      this.dispatch('UNMOUNT')
    }
    if (isInitial || this.state.value === 'unmounted') {
      this.transitionStatus.value = undefined
      return
    }

    // Read before the closed state renders (this watcher runs before the node's
    // own part re-renders): see `preExisting`.
    const element = this.node.value
    const preExisting = element && supportsAnimations(element) ? getRunningAnimations(element) : []
    this.preExisting = preExisting.length
      ? new Map(preExisting.map(animation => [animation, timingKey(animation)]))
      : undefined

    if (supportsAnimations())
      this.transitionStatus.value = 'ending'

    // Wait for the closed state (`data-state`, `data-ending-style`) to be
    // rendered: `getAnimations()` flushes styles, so the exit transitions and
    // animations it starts are already listed.
    this.exitPending = true
    await nextTick()
    if (currentRun !== this.run)
      return
    this.exitPending = false
    if (this.settlePendingExit())
      return
    this.dispatch('ANIMATION_OUT')
    this.whenAnimationsFinish(currentRun, () => this.finishExit())
  }

  /**
   * The node watcher. The node can go away while its exit is still suspended
   * (a parent `v-if`, an `as` swap): there is nothing left to wait for.
   */
  onNodeChange(newNode: HTMLElement | undefined) {
    if (!newNode && this.state.value === 'unmountSuspended') {
      this.cancelPending()
      this.finishExit()
    }
  }
}

// Read-only: they are only spread into an element's props.
const STARTING_ATTRS: Readonly<Record<string, string>> = { [STARTING_STYLE_ATTR]: '' }
const ENDING_ATTRS: Readonly<Record<string, string>> = { [ENDING_STYLE_ATTR]: '' }
const NO_ATTRS: Readonly<Record<string, string>> = {}

/**
 * What the `Presence` component does for its child, for a part that renders the
 * presence-managed element itself and keeps it mounted (`Presence` with
 * `force-mount`): the same state, the same transitions and the same lifecycle
 * attributes, without a component instance in between, and without a watcher of
 * its own. The part's own watcher calls `update` with what `Presence` watched, the
 * `present` state and `node()`, after the part's own `present` handling, as their
 * component would have run them before the `Presence` child's.
 *
 * A class: one object per part, its methods on the prototype.
 *
 * @internal
 * @lifecycle setup
 */
export class ManagedPresence {
  private readonly state: ShallowRef<PresenceState>
  private controller: PresenceController | undefined = undefined
  private readonly scope = getCurrentScope()

  constructor(
    present: boolean,
    private readonly element: Readonly<Ref<HTMLElement | null | undefined>>,
    private readonly options: Omit<UsePresenceOptions, 'appear'> = {},
  ) {
    this.state = shallowRef(present ? 'mounted' : 'unmounted')
  }

  /** The node `Presence` observes: a popper positioning wrapper is not the animated node, its first child is. */
  node(): HTMLElement | undefined {
    const el = this.element.value
    if (!el)
      return undefined
    return (el.hasAttribute('data-reka-popper-content-wrapper') ? el.firstElementChild : el) as HTMLElement | undefined
  }

  /** `node()` as a readonly ref, for the controller. */
  get value(): HTMLElement | undefined {
    return this.node()
  }

  /** The current state (tracked). */
  current(): PresenceState {
    return this.state.value
  }

  /** The `present` slot prop of `Presence`: the element is shown, or still exiting. */
  isPresent(): boolean {
    return this.state.value !== 'unmounted'
  }

  /** `data-starting-style` / `data-ending-style`, as `Presence` adds them to its child. */
  statusAttrs(): Readonly<Record<string, string>> {
    const status = this.controller?.transitionStatus.value
    return status === 'starting' ? STARTING_ATTRS : status === 'ending' ? ENDING_ATTRS : NO_ATTRS
  }

  /** What the `Presence` watcher on `[present, node]` did (the previous values are `undefined` on the first call). */
  update(isPresent: boolean, el: HTMLElement | undefined, prevPresent: boolean | undefined, prevEl: HTMLElement | undefined) {
    if (isPresent !== prevPresent) {
      if (!this.controller && isPresent) {
        const created = this.controller = new PresenceController(this.state, this as unknown as Readonly<Ref<HTMLElement | undefined>>, this.options)
        this.scope?.run(() => onScopeDispose(() => created.cancelPending()))
      }
      this.controller?.onPresentChange(isPresent, prevPresent)
    }
    if (el !== prevEl)
      this.controller?.onNodeChange(el)
  }
}
