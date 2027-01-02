import type { FocusScopeNode } from './utils'
import type { SplitWrapperAttrs, WrapperSpec } from '@/shared/splitWrapperAttrs'
import { isClient } from '@vueuse/shared'
import { computed, getCurrentInstance, getCurrentScope, inject, nextTick, provide, reactive, ref, shallowRef, watch, watchEffect } from 'vue'
import { containsComposed, getActiveElement, getEventTarget, getOwnerDocument, getRootNode } from '@/shared'
import { createWrapperEmit } from '@/shared/splitWrapperAttrs'
import { untracked } from '@/shared/untracked'
import { createFocusGuard } from '@/shared/useFocusGuards'
import { createFocusScopesStack } from './stack'
import {
  AUTOFOCUS_ON_MOUNT,
  AUTOFOCUS_ON_UNMOUNT,
  EVENT_OPTIONS,
  findVisible,
  focus,
  focusFirst,
  focusScopeNodes,
  getTabbableCandidates,
  getTabbableEdges,
  getTabStopsAfter,
  hasFocusLeftScope,
  returnFocus,
} from './utils'

const FOCUS_SCOPE_NODE_KEY = Symbol.for('reka-ui:FocusScopeNode')

export interface UseFocusScopeOptions {
  /** The scope's container: the part's own element. */
  element: { readonly value: HTMLElement | undefined | null }
  /** `FocusScope`'s `loop`. @defaultValue `false` */
  loop?: () => boolean | undefined
  /** `FocusScope`'s `trapped`. @defaultValue `false` */
  trapped?: () => boolean | undefined
  /** `FocusScope`'s `present`. @defaultValue `true` */
  present?: () => boolean | undefined
  /** The `mountAutoFocus` event: called when auto-focusing on mount; can be prevented. */
  onMountAutoFocus?: (event: Event) => void
  /** The `unmountAutoFocus` event: called when auto-focusing on unmount; can be prevented. */
  onUnmountAutoFocus?: (event: Event) => void
}

/**
 * A `FocusScope`, as a composable: traps and loops focus in the part's own
 * element and auto-focuses it on mount and unmount. A part that wrapped its
 * element in `<FocusScope as-child>` binds `attrs()` on it instead.
 *
 * @internal
 * @lifecycle setup
 */
// The first tabbable candidate that takes focus (one can be hidden by CSS:
// `getTabbableCandidates` does not check), else the container.
function focusFirstTabbable(container: HTMLElement) {
  if (!focusFirst(getTabbableCandidates(container), { select: true }))
    focus(container, { select: true })
}

export function useFocusScope(options: UseFocusScopeOptions) {
  const loop = () => !!options.loop?.()
  // A computed, because a part's getter reads what its wrapper received, an
  // object rebuilt on any attr change. The trap's effect follows this value only:
  // re-running it discards its observer's pending records.
  const isTrapped = computed(() => !!options.trapped?.())
  const trapped = () => isTrapped.value
  const isPresent = computed(() => options.present?.() ?? true)
  const present = () => isPresent.value
  // The scope sees its element once the render's post-flush effects run, as
  // `FocusScope` did through its template ref. The mount auto-focus and the
  // stack entry then settle before what the part's own `onMounted` and
  // `nextTick` callbacks do (a Combobox focusing its input inside a Dialog
  // must find the Dialog's trap already paused).
  const element = shallowRef<HTMLElement | null | undefined>()

  // Lets `hasFocusLeftScope` tell the scopes nested in this one from unrelated ones.
  const hasInstance = !!getCurrentInstance()
  const scopeNode: FocusScopeNode = { parent: hasInstance ? inject<FocusScopeNode | undefined>(FOCUS_SCOPE_NODE_KEY, undefined) : undefined }
  if (hasInstance)
    provide(FOCUS_SCOPE_NODE_KEY, scopeNode)
  watch(() => options.element.value, (value) => {
    element.value = value
    if (value)
      focusScopeNodes.set(value, scopeNode)
  }, { flush: 'post', immediate: true })

  const lastFocusedElementRef = ref<HTMLElement | null>(null)
  const focusScopesStack = createFocusScopesStack()

  // Set while the scope is trapped, see `addFrameGuards`.
  let syncFrameGuards: (() => void) | undefined

  const focusScope = reactive({
    paused: false,
    pause() {
      this.paused = true
      syncFrameGuards?.()
    },
    resume() {
      this.paused = false
      syncFrameGuards?.()
      // The focused element may have been removed while another scope was on top.
      recoverRemovedFocus()
    },
  })

  // When the focused element gets removed from the DOM, browsers move focus
  // back to the document.body. In this case, we move focus to the container
  // to keep focus trapped correctly.
  // -- related: https://github.com/unovue/reka-ui/issues/518
  // Reka UI tentative solution:
  // instead of leaning on document.activeElement, we use lastFocusedElementRef.value to check
  // if the element still exist inside the container,
  // if not then we focus to the container
  function recoverRemovedFocus() {
    const container = element.value
    const lastFocusedElement = lastFocusedElementRef.value

    // A paused scope is covered by another one (e.g. a nested dialog, whose modal layer
    // hides this container), so it must not pull focus back. It recovers when it is
    // resumed instead. Without a previously focused element there is nothing to
    // recover: mutations may be triggered by something unrelated to focus, e.g. class
    // is set on an element.
    if (!trapped() || focusScope.paused || !container || lastFocusedElement === null)
      return

    // Confirm focus was actually orphaned before pulling it back. `lastFocusedElement`
    // is only tracked while the scope is not paused, so an open popper (which pauses
    // this trap and only resumes it in a `setTimeout`) leaves it pointing at a stale
    // element. Without this check, an element focused inside the container during that
    // window — e.g. a view swapped in by the popper's `select` handler focusing its own
    // input on mount — would be robbed of focus.
    // -- related: https://github.com/unovue/reka-ui/issues/2886
    const activeElement = getActiveElement(container)
    if (activeElement && containsComposed(container, activeElement)) {
      // `handleFocusIn` does not record focus that moved in while the scope was paused,
      // so record it here. Otherwise the trap would later try to restore focus to a
      // removed element.
      lastFocusedElementRef.value = activeElement as HTMLElement
      return
    }

    if (!containsComposed(container, lastFocusedElement))
      focus(container)
  }

  watchEffect((cleanupFn) => {
    if (!isClient)
      return
    const container = element.value
    if (!trapped())
      return

    // Attach the trap listeners to the container's own root (the ShadowRoot inside
    // a web component, or the Document in light DOM) so focus targets aren't
    // retargeted to the shadow host. In light DOM `root === ownerDocument`, so this
    // is byte-for-byte the previous behavior.
    const root = getRootNode(container)
    const ownerDocument = getOwnerDocument(container)

    // Focus back to the last element focused inside, or, when that element is
    // no longer in it (the part re-rendered its element under the open scope),
    // to the first tabbable one, else the container.
    function recall() {
      const last = lastFocusedElementRef.value
      if (last && container && !containsComposed(container, last))
        focusFirstTabbable(container)
      else
        focus(last, { select: true })
    }

    // Tab pressed inside an iframe never reaches `handleKeyDown`, so focus could leave the scope
    // from there. While focus is in an iframe of the scope, a guard on each side of the container
    // catches it on its way out. They have their own attribute, as `useFocusGuards` adopts and
    // moves the guards that have the default one.
    // -- related: https://github.com/unovue/reka-ui/issues/2128
    let frameGuards: HTMLElement[] = []
    let frameTimer: ReturnType<typeof setTimeout> | undefined

    function isFrame(target: Element | null) {
      return target?.tagName === 'IFRAME'
    }

    function removeFrameGuards() {
      frameGuards.forEach(guard => guard.remove())
      frameGuards = []
    }

    function addFrameGuards() {
      if (focusScope.paused || !container || frameGuards.length)
        return
      const activeElement = getActiveElement(container)
      if (!isFrame(activeElement) || !containsComposed(container, activeElement))
        return
      // Without `loop`, a guard sends the focus back to the last focused element.
      // The recorded one can be from before the scope was last untrapped.
      lastFocusedElementRef.value = activeElement as HTMLElement
      frameGuards = [0, 1].map(() => createFocusGuard(ownerDocument, 'data-reka-focus-scope-guard'))
      container.before(frameGuards[0])
      container.after(frameGuards[1])
    }

    // A paused scope must not catch the focus, so it has no guards until it is resumed.
    syncFrameGuards = () => focusScope.paused ? removeFrameGuards() : addFrameGuards()

    // The window loses focus to the iframe. Firefox updates `activeElement` only after the event.
    function scheduleFrameGuards() {
      clearTimeout(frameTimer)
      frameTimer = setTimeout(addFrameGuards, 0)
    }

    function handleFocusIn(event: FocusEvent) {
      const target = event.target as HTMLElement | null
      const guardIndex = frameGuards.indexOf(target!)
      removeFrameGuards()
      if (focusScope.paused || !container)
        return
      if (containsComposed(container, target)) {
        lastFocusedElementRef.value = target
        return
      }
      if (guardIndex !== -1 && loop()) {
        const [first, last] = getTabbableEdges(container)
        lastFocusedElementRef.value = (guardIndex === 0 ? last : first) ?? lastFocusedElementRef.value
      }
      recall()
    }

    function handleFocusOut(event: FocusEvent) {
      if (focusScope.paused || !container)
        return
      const relatedTarget = event.relatedTarget as HTMLElement | null

      // A `focusout` event with a `null` `relatedTarget` will happen in at least two cases:
      //
      // 1. When the user switches app/tabs/windows/the browser itself loses focus.
      // 2. In Google Chrome, when the focused element is removed from the DOM.
      //
      // We let the browser do its thing here because:
      //
      // 1. The browser already keeps a memory of what's focused for when the page gets refocused.
      // 2. In Google Chrome, if we try to focus the deleted focused element (as per below), it
      //    throws the CPU to 100%, so we avoid doing anything for this reason here too.
      if (relatedTarget === null)
        return

      // If the focus has moved to an actual legitimate element (`relatedTarget !== null`)
      // that is outside the container, we move focus to the last valid focused element inside.
      if (!containsComposed(container, relatedTarget))
        recall()
    }

    function handleMutations(mutations: MutationRecord[]) {
      // Ensure mutations removed nodes from the DOM at all.
      if (mutations.some(m => m.removedNodes.length > 0))
        recoverRemovedFocus()
    }

    // Second-chance recall. A `focusout` recall loses the race to the pending
    // focus commit, so in light DOM the recall that actually wins is the document
    // `focusin`. A ShadowRoot listener never sees a light-DOM `focusin`, so when
    // `root` is a shadow root we also listen on the owner document and recall via
    // the composed (deep) target.
    function handleDocumentFocusIn(event: FocusEvent) {
      if (focusScope.paused || !container)
        return
      const target = getEventTarget<HTMLElement>(event)
      if (!containsComposed(container, target))
        recall()
    }

    root.addEventListener('focusin', handleFocusIn as EventListener)
    root.addEventListener('focusout', handleFocusOut as EventListener)
    if (root !== ownerDocument)
      ownerDocument.addEventListener('focusin', handleDocumentFocusIn)
    ownerDocument.defaultView?.addEventListener('blur', scheduleFrameGuards)
    // The scope can become trapped while the focus is already in an iframe, without a blur event.
    if (isFrame(getActiveElement(container)))
      scheduleFrameGuards()
    const mutationObserver = new MutationObserver(handleMutations)
    if (container)
      mutationObserver.observe(container, { childList: true, subtree: true })

    cleanupFn(() => {
      root.removeEventListener('focusin', handleFocusIn as EventListener)
      root.removeEventListener('focusout', handleFocusOut as EventListener)
      if (root !== ownerDocument)
        ownerDocument.removeEventListener('focusin', handleDocumentFocusIn)
      ownerDocument.defaultView?.removeEventListener('blur', scheduleFrameGuards)
      clearTimeout(frameTimer)
      syncFrameGuards = undefined
      removeFrameGuards()
      mutationObserver.disconnect()
    })
  })

  // Dispatch the mount auto-focus event and move focus to the first tabbable
  // candidate (or the container as a fallback). Shared by the physical-mount path
  // and the visibility path below so both behave identically. Consumers (e.g.
  // Dialog's `openAutoFocus`) may `preventDefault()` to opt out of default focus.
  function dispatchMountAutoFocus(container: HTMLElement, previouslyFocusedElement: HTMLElement | null) {
    const mountEvent = new CustomEvent(AUTOFOCUS_ON_MOUNT, EVENT_OPTIONS)
    const handleMountAutoFocus = (ev: Event) => options.onMountAutoFocus?.(ev)
    container.addEventListener(AUTOFOCUS_ON_MOUNT, handleMountAutoFocus)
    container.dispatchEvent(mountEvent)
    container.removeEventListener(AUTOFOCUS_ON_MOUNT, handleMountAutoFocus)

    if (!mountEvent.defaultPrevented) {
      focusFirst(getTabbableCandidates(container), { select: true })
      if (getActiveElement(container) === previouslyFocusedElement)
        focus(container)
    }
  }

  // Where focus returns when the scope unmounts. A part that re-renders its
  // element while the scope is open (an `as` change, a keyed as-child child)
  // swaps the scope's element: the scope stays mounted and in the stack, keeps
  // this, and fires neither auto-focus event for the old element.
  let restoreFocusTo: HTMLElement | null = null
  // The element a swap left, until the run on the new element takes over.
  let swappedFrom: HTMLElement | null = null
  const scope = getCurrentScope()

  // Unmount: the unmount auto-focus, focus back, out of the stack.
  function teardown(container: HTMLElement) {
    const previouslyFocusedElement = restoreFocusTo
    const unmountEvent = new CustomEvent(AUTOFOCUS_ON_UNMOUNT, EVENT_OPTIONS)
    const unmountEventHandler = (ev: Event) => {
      options.onUnmountAutoFocus?.(ev)
    }
    container.addEventListener(AUTOFOCUS_ON_UNMOUNT, unmountEventHandler)
    scopeNode.focusLeftAtUnmount = hasFocusLeftScope(container)
    // The handlers must not become dependencies of the parent's render, which runs this.
    untracked(() => container.dispatchEvent(unmountEvent))

    // Signal that blur events fired below are system-initiated (focus trap
    // cleanup), not user-initiated. Consumers can use this to skip validation.
    container.setAttribute('data-focus-scope-unmounting', '')

    setTimeout(() => {
      // Focus goes back to where it was, unless something else took it meanwhile, e.g. a
      // layer opened by the click that closed this one.
      if (!unmountEvent.defaultPrevented && !hasFocusLeftScope(container))
        returnFocus(previouslyFocusedElement ?? getOwnerDocument(container).body, { select: true })

      // we need to remove the listener after we `dispatchEvent`
      container.removeEventListener(AUTOFOCUS_ON_UNMOUNT, unmountEventHandler)

      focusScopesStack.remove(focusScope)
      container.removeAttribute('data-focus-scope-unmounting')
      scopeNode.focusLeftAtUnmount = undefined
    }, 0)
  }

  watchEffect(async (cleanupFn) => {
    const container = element.value

    await nextTick()
    // Bail when the scope unmounted, or moved to another element, during the
    // `await`: a cleanup registered now would never run, leaving the scope on
    // the stack and the trap under it paused.
    if (!container || scope?.active === false || element.value !== container) {
      // A swap's new element that unmounted before this run: the scope is gone,
      // and the swap kept it in the stack; tear it down from the element it left.
      if (swappedFrom && (scope?.active === false || !element.value)) {
        teardown(swappedFrom)
        swappedFrom = null
      }
      return
    }
    const swapped = !!swappedFrom
    swappedFrom = null
    // A scope that mounts hidden (`present: false`, e.g. a closed Dialog with
    // `unmountOnHide: false`) must stay out of the scope stack: adding it would
    // pause the currently active scope and break its focus trap. The `present`
    // watcher below adds/removes it as it becomes visible.
    if (!swapped && present() !== false)
      focusScopesStack.add(focusScope)
    const previouslyFocusedElement = getActiveElement(container) as HTMLElement | null
    if (!swapped)
      restoreFocusTo = previouslyFocusedElement
    const hasFocusedCandidate = containsComposed(container, previouslyFocusedElement)

    // When force-mounted while closed (e.g. Dialog `unmountOnHide: false`), the
    // consumer keeps the scope mounted but flags it as not present. Skip the
    // mount auto-focus in that case, otherwise it fires `mountAutoFocus` and
    // steals focus into a hidden scope. The `present` watcher below re-runs the
    // auto-focus once the scope becomes present again.
    // NOTE: `present()` must stay read *after* the `await` above so this
    // effect does not track it — re-running on `present` changes would dispatch
    // the unmount auto-focus cleanup below on every close.
    if (swapped) {
      // A swap is neither an open nor a close: no auto-focus event, so no
      // consumer can prevent it. Only focus lost with the old element (not
      // focus in a nested layer) moves into the new one: its first tabbable,
      // else the container.
      const isFocusLost = !previouslyFocusedElement || previouslyFocusedElement === getOwnerDocument(container).body
      if (isFocusLost && present() !== false)
        focusFirstTabbable(container)
    }
    else if (!hasFocusedCandidate && present() !== false) {
      dispatchMountAutoFocus(container, previouslyFocusedElement)
    }

    cleanupFn(() => {
      // The element changed while the scope stays mounted (not an unmount: the
      // scope's effect scope is still active).
      if (scope?.active !== false && element.value && element.value !== container) {
        swappedFrom = container
        return
      }
      teardown(container)
    })
  })

  // Force-mounted scopes (e.g. Dialog `unmountOnHide: false`) stay mounted across
  // open/close and toggle `present` instead of unmounting, so mount/unmount-keyed
  // behavior must be re-keyed on `present`: stack membership (which pauses other
  // scopes' traps) and the mount auto-focus (which only fires on physical mount).
  // Awaiting `nextTick` lets the consumer's visibility change (e.g. `v-show`)
  // apply first, so the focus targets exist. Consumers that don't pass `present`
  // default it to `true` (see `withDefaults`); since it never changes for them,
  // this watcher never fires and the main effect above owns their stack membership.
  watch(present, async (present, prevPresent) => {
    if (!isClient)
      return

    if (present === false && prevPresent === true) {
      focusScopesStack.remove(focusScope)
      return
    }

    if (present !== true || prevPresent !== false)
      return

    focusScopesStack.add(focusScope)

    await nextTick()
    const container = element.value
    if (!container)
      return

    const previouslyFocusedElement = getActiveElement(container) as HTMLElement | null
    if (!containsComposed(container, previouslyFocusedElement))
      dispatchMountAutoFocus(container, previouslyFocusedElement)
  })

  function handleKeyDown(event: KeyboardEvent) {
    if (!loop() && !trapped())
      return
    if (focusScope.paused)
      return
    // A component inside the scope already moved focus for this Tab (e.g. NavigationMenu content),
    // so wrapping now would move it a second time.
    if (event.defaultPrevented)
      return

    const isTabKey
      = event.key === 'Tab' && !event.altKey && !event.ctrlKey && !event.metaKey
    const container = event.currentTarget as HTMLElement
    const focusedElement = getActiveElement(container) as HTMLElement | null

    if (isTabKey && focusedElement) {
      const candidates = getTabbableCandidates(container)
      const [first, last] = getTabbableEdges(container, candidates)
      const hasTabbableElementsInside = first && last

      // we can only wrap focus if we have tabbable edges
      if (!hasTabbableElementsInside) {
        if (focusedElement === container)
          event.preventDefault()
      }
      else {
        // Wrap when no visible tab stop is left in the tabbing direction.
        const tabbingOrder = event.shiftKey ? [...candidates].reverse() : candidates
        if (!findVisible(getTabStopsAfter(tabbingOrder, focusedElement), container)) {
          event.preventDefault()
          if (loop())
            focus(event.shiftKey ? last : first, { select: true })
        }
      }
    }
  }

  const attrs = { tabindex: '-1', onKeydown: handleKeyDown }
  return {
    /** What `FocusScope` rendered on its element (`tabindex="-1"` and the Tab key handler). */
    attrs: () => attrs,
  }
}

/** `FocusScope`'s props and events, for `splitWrapperAttrs`. @internal */
export const FOCUS_SCOPE_WRAPPER: WrapperSpec = {
  props: { as: false, asChild: true, loop: true, trapped: true, present: true },
  emits: ['mountAutoFocus', 'unmountAutoFocus'],
}

/**
 * `useFocusScope` options from what a `<FocusScope>` wrapper received (its
 * vnode props, split by `splitWrapperAttrs`). @internal
 */
export function focusScopeOptions(element: UseFocusScopeOptions['element'], wrapper: () => SplitWrapperAttrs): UseFocusScopeOptions {
  const emit = createWrapperEmit(wrapper)
  return {
    element,
    loop: () => wrapper().props.loop as boolean | undefined,
    trapped: () => wrapper().props.trapped as boolean | undefined,
    present: () => wrapper().props.present as boolean | undefined,
    onMountAutoFocus: event => emit('onMountAutoFocus', event),
    onUnmountAutoFocus: event => emit('onUnmountAutoFocus', event),
  }
}
