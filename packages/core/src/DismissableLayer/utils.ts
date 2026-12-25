import type { MaybeRefOrGetter, Ref } from 'vue'
import { isClient } from '@vueuse/shared'
import { nextTick, ref, toValue, watchEffect } from 'vue'
import { handleAndDispatchCustomEvent } from '@/shared'
import { context } from './context'

export type PointerDownOutsideEvent = CustomEvent<{
  originalEvent: PointerEvent
}>
export type FocusOutsideEvent = CustomEvent<{ originalEvent: FocusEvent }>

export const DISMISSABLE_LAYER_NAME = 'DismissableLayer'
export const CONTEXT_UPDATE = 'dismissableLayer.update'
export const POINTER_DOWN_OUTSIDE = 'dismissableLayer.pointerDownOutside'
export const FOCUS_OUTSIDE = 'dismissableLayer.focusOutside'

function isElement(node: unknown): node is Element {
  if (typeof node !== 'object' || node === null)
    return false
  // Compare against the node's own window too, so elements from another
  // realm (e.g. a layer rendered inside an iframe) are recognized
  const ownerWindow = (node as Node).ownerDocument?.defaultView
  return (typeof Element !== 'undefined' && node instanceof Element)
    || (!!ownerWindow && node instanceof ownerWindow.Element)
}

export function isLayerExist(layerElement: HTMLElement, targetElement: HTMLElement) {
  if (!isElement(targetElement))
    return false

  // Anything inside the layer's own root element is inside the layer. The root
  // can differ from the `[data-dismissable-layer]` element when the layer is
  // rendered `asChild` into a component whose root is not the element that
  // receives its attrs (e.g. `PopperContent`'s wrapper `div`). `FocusScope`
  // resolves the same root as its container and may focus it as a fallback
  // when the content has no tabbable children; that focus must not read as
  // focus-outside and dismiss the layer it belongs to (#2803).
  if (layerElement.contains(targetElement))
    return true

  const targetLayer = targetElement.closest(
    '[data-dismissable-layer]',
  )

  const mainLayer = layerElement.dataset.dismissableLayer === ''
    ? layerElement
    : layerElement.querySelector(
      '[data-dismissable-layer]',
    ) as HTMLElement

  if (mainLayer?.hasAttribute('data-editable-root') && targetLayer?.hasAttribute('data-editable-root')) {
    const isInAnotherLayer = [...context.layersRoot].some(layer => layer.contains(targetElement) && !layer.contains(layerElement))

    if (!isInAnotherLayer)
      return false
  }

  const nodeList = Array.from(
    layerElement.ownerDocument.querySelectorAll('[data-dismissable-layer]'),
  )

  if (targetLayer && (mainLayer === targetLayer || nodeList.indexOf(mainLayer) < nodeList.indexOf(targetLayer))) {
    return true
  }
  else {
    return false
  }
}

/**
 * Listens for `pointerdown` outside a DOM subtree. We use `pointerdown` rather than `pointerup`
 * to mimic layer dismissing behaviour present in OS.
 * Returns props to pass to the node we want to check for outside events.
 */
export function usePointerDownOutside(
  onPointerDownOutside?: (event: PointerDownOutsideEvent) => void,
  element?: Ref<HTMLElement | undefined>,
  enabled: MaybeRefOrGetter<boolean> = true,
  isPointerEventsEnabled: () => boolean = () => true,
) {
  const isPointerInsideDOMTree = ref(false)
  const handleClickRef = ref(() => {})
  const pointerEventsEnabled = new WeakMap<PointerEvent, boolean>()

  /**
   * Work held back while a touch press outside is in flight, i.e. between its
   * `pointerdown` and the `click` its `pointerDownOutside` is deferred to.
   */
  let isTouchPressPending = false
  let heldUntilTouchPressEnds: Array<() => void> = []
  let removeStoppedClickListener = () => {}

  function endTouchPress() {
    isTouchPressPending = false
    removeStoppedClickListener()
    const held = heldUntilTouchPressEnds
    heldUntilTouchPressEnds = []
    held.forEach(run => run())
  }

  /**
   * Runs `callback` once the touch press outside in flight has ended (right away
   * when there is none), after its deferred `pointerDownOutside`.
   *
   * iOS WebKit fires a tap's compatibility mouse events in a later task than its
   * pointer events, and its `mousedown` focuses the tapped button's focusable
   * ancestor. That focus move belongs to the press, so it must not be handled
   * before the press is: with a mouse, `pointerDownOutside` comes first, and a
   * trigger in a focusable container relies on that to close its own layer (#3360).
   */
  function runAfterTouchPress(callback: () => void) {
    if (isTouchPressPending)
      heldUntilTouchPressEnds.push(callback)
    else
      callback()
  }

  watchEffect((cleanupFn) => {
    if (!isClient || !toValue(enabled))
      return
    // Resolved inside the effect so it tracks `element`: the layer is usually
    // not mounted yet when this composable runs, and listening on the global
    // `document` would miss events from a layer rendered inside an iframe.
    const ownerDocument = element?.value?.ownerDocument ?? globalThis.document
    // A press that turns into a scroll or a long press is cancelled instead of
    // clicked: whatever it held back runs then.
    const handlePointerCancel = () => endTouchPress()
    const handlePointerDownCapture = (event: PointerEvent) => {
      // Whatever a previous press still held back runs before a new press starts,
      // even if that press ended without a `click` or `pointercancel` reaching us.
      if (isTouchPressPending)
        endTouchPress()
      // Opening another layer in a target handler must not change eligibility
      // for the same event when it reaches the document's bubble listener.
      pointerEventsEnabled.set(event, isPointerEventsEnabled())
    }
    const handlePointerDown = async (event: PointerEvent) => {
      const target = event.target as HTMLElement | undefined

      if (!element?.value || !target)
        return

      if (!(pointerEventsEnabled.get(event) ?? isPointerEventsEnabled())) {
        ownerDocument.removeEventListener('click', handleClickRef.value)
        isPointerInsideDOMTree.value = false
        return
      }

      if (isLayerExist(element.value, target)) {
        // A touch `pointerdown` outside arms a one-shot `click` listener that
        // never fires when the tap becomes a scroll/drag. Drop it here so the
        // next tap inside a layer cannot trigger the stale dismissal (mirrors
        // Radix's inside-tree branch, radix-ui/primitives#2171).
        ownerDocument.removeEventListener('click', handleClickRef.value)
        isPointerInsideDOMTree.value = false
        return
      }

      if (event.target && !isPointerInsideDOMTree.value) {
        const eventDetail = { originalEvent: event }

        function handleAndDispatchPointerDownOutsideEvent() {
          handleAndDispatchCustomEvent(
            POINTER_DOWN_OUTSIDE,
            onPointerDownOutside,
            eventDetail,
          )
        }

        /**
         * On touch devices, we need to wait for a click event because browsers implement
         * a ~350ms delay between the time the user stops touching the display and when the
         * browser executes events. We need to ensure we don't reactivate pointer-events within
         * this timeframe otherwise the browser may execute events that should have been prevented.
         *
         * Additionally, this also lets us deal automatically with cancellations when a click event
         * isn't raised because the page was considered scrolled/drag-scrolled, long-pressed, etc.
         *
         * This is why we also continuously remove the previous listener, because we cannot be
         * certain that it was raised, and therefore cleaned-up.
         */
        if (event.pointerType === 'touch') {
          ownerDocument.removeEventListener('click', handleClickRef.value)
          handleClickRef.value = () => {
            handleAndDispatchPointerDownOutsideEvent()
            endTouchPress()
          }
          ownerDocument.addEventListener('click', handleClickRef.value, {
            once: true,
          })
          isTouchPressPending = true
          // A `click` whose propagation is stopped before it reaches the document
          // still ends the press, in the next task so the listener above, when it
          // does run, keeps handling `pointerDownOutside` first.
          removeStoppedClickListener()
          let timerId: number | undefined
          const handleClickCapture = () => {
            window.clearTimeout(timerId)
            timerId = window.setTimeout(endTouchPress)
          }
          ownerDocument.addEventListener('click', handleClickCapture, true)
          removeStoppedClickListener = () => {
            window.clearTimeout(timerId)
            ownerDocument.removeEventListener('click', handleClickCapture, true)
            removeStoppedClickListener = () => {}
          }
        }
        else {
          handleAndDispatchPointerDownOutsideEvent()
        }
      }
      else {
        // We need to remove the event listener in case the outside click has been canceled.
        // See: https://github.com/radix-ui/primitives/issues/2171
        ownerDocument.removeEventListener('click', handleClickRef.value)
      }
      isPointerInsideDOMTree.value = false
    }
    /**
     * if this hook executes in a component that mounts via a `pointerdown` event, the event
     * would bubble up to the document and trigger a `pointerDownOutside` event. We avoid
     * this by delaying the event listener registration on the document.
     * This is how the DOM works, ie:
     * ```
     * button.addEventListener('pointerdown', () => {
     *   console.log('I will log');
     *   document.addEventListener('pointerdown', () => {
     *     console.log('I will also log');
     *   })
     * });
     */
    const timerId = window.setTimeout(() => {
      ownerDocument.addEventListener('pointerdown', handlePointerDownCapture, true)
      ownerDocument.addEventListener('pointerdown', handlePointerDown)
      ownerDocument.addEventListener('pointercancel', handlePointerCancel, true)
    }, 0)

    cleanupFn(() => {
      window.clearTimeout(timerId)
      ownerDocument.removeEventListener('pointerdown', handlePointerDownCapture, true)
      ownerDocument.removeEventListener('pointerdown', handlePointerDown)
      ownerDocument.removeEventListener('pointercancel', handlePointerCancel, true)
      ownerDocument.removeEventListener('click', handleClickRef.value)
      // The layer is gone or no longer listening: drop what the press held back.
      isTouchPressPending = false
      heldUntilTouchPressEnds = []
      removeStoppedClickListener()
    })
  })

  return {
    onPointerDownCapture: () => {
      if (!toValue(enabled))
        return
      isPointerInsideDOMTree.value = true
    },
    runAfterTouchPress,
  }
}

/**
 * Listens for when focus happens outside a DOM subtree.
 * Returns props to pass to the root (node) of the subtree we want to check.
 */
export function useFocusOutside(
  onFocusOutside?: (event: FocusOutsideEvent) => void,
  element?: Ref<HTMLElement | undefined>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  const isFocusInsideDOMTree = ref(false)
  watchEffect((cleanupFn) => {
    if (!isClient || !toValue(enabled))
      return
    // See `usePointerDownOutside`: resolved inside the effect to track `element`.
    const ownerDocument = element?.value?.ownerDocument ?? globalThis.document
    const handleFocus = async (event: FocusEvent) => {
      if (!element?.value)
        return

      await nextTick()
      await nextTick()
      const target = event.target as HTMLElement | undefined
      if (!element.value || !target || isLayerExist(element.value, target))
        return

      if (event.target && !isFocusInsideDOMTree.value) {
        const eventDetail = { originalEvent: event }
        handleAndDispatchCustomEvent(
          FOCUS_OUTSIDE,
          onFocusOutside,
          eventDetail,
        )
      }
    }

    ownerDocument.addEventListener('focusin', handleFocus)

    cleanupFn(() => ownerDocument.removeEventListener('focusin', handleFocus))
  })

  return {
    onFocusCapture: () => {
      if (!toValue(enabled))
        return

      isFocusInsideDOMTree.value = true
    },
    onBlurCapture: () => {
      if (!toValue(enabled))
        return

      isFocusInsideDOMTree.value = false
    },
  }
}

/** Whether `ancestor` contains `node`, across shadow roots. */
export function isComposedAncestor(ancestor: Node, node: Node) {
  for (let current: Node | null = node; current; current = current.parentNode ?? (current as ShadowRoot).host ?? null) {
    if (current === ancestor)
      return true
  }
  return false
}

/**
 * Records a primary-button press on a trigger, from its `pointerdown` until the
 * task after its `click` (or `pointercancel`, or the next press). WebKit does not
 * focus a pressed button but its focusable ancestor, so a layer uses this to tell
 * that focus move apart from focus moving on its own (#3360).
 *
 * A tracker keeps one record: a press it tracks replaces the one before. A
 * component that must not replace the shared record, nor have it replaced, while
 * its trigger may share an element with another one, creates its own tracker.
 */
export function createTriggerPressTracker() {
  let pressedTrigger: Element | undefined
  let pressedPointerId: number | undefined
  let endTrackedPress = () => {}

  /**
   * Whether the event is a press made while the tracked one is held, e.g. with a
   * second finger: it leaves that press be. Matched on `pointerId` too, as untrusted
   * events default to `isPrimary: false`.
   */
  function isAnotherPointer(event: PointerEvent) {
    return event.isPrimary === false && pressedPointerId !== undefined && event.pointerId !== pressedPointerId
  }

  /** Tracks the press. `onRelease` runs when its record is dropped. */
  function trackTriggerPress(event: PointerEvent, onRelease?: () => void) {
    if (isAnotherPointer(event))
      return
    endTrackedPress()
    const trigger = event.currentTarget as Element | null
    if (!isClient || !trigger || event.button !== 0)
      return
    const ownerDocument = trigger.ownerDocument
    const pressed = trigger
    const pointerId = event.pointerId
    let timerId: number | undefined
    // Kept until the next task, so a focus move handled during the `click` (e.g. one
    // a layer held back until it) still counts as part of the press.
    function handleEnd() {
      removeListeners()
      timerId = window.setTimeout(release)
    }
    // The press's `click` goes to the trigger or an element in it (e.g. its icon), or
    // around it when the pointer left it: to the element that holds both where it was
    // pressed and where it was released. A `click` anywhere else is not this press's,
    // unless the trigger was removed during the press: no `click` can reach it then.
    function handleClick(event: MouseEvent) {
      // Nor is another pointer's, e.g. a second finger's tap. A `click` carries its
      // pointer's id where it is a `PointerEvent`, -1 when no pointer made it.
      const clickPointerId = (event as Partial<PointerEvent>).pointerId
      if (typeof clickPointerId === 'number' && clickPointerId !== -1 && clickPointerId !== pointerId)
        return
      const target = (event.composedPath()[0] ?? event.target) as Node | null
      if (!pressed.isConnected || (target && (isComposedAncestor(target, pressed) || isComposedAncestor(pressed, target))))
        handleEnd()
    }
    // Only the pointer that pressed the trigger, not e.g. another finger.
    // A later press ends it too, in case it got no `click` nor `pointercancel`.
    function handleNextPress(event: PointerEvent) {
      if (!isAnotherPointer(event))
        release()
    }
    function handlePointerCancel(event: PointerEvent) {
      if (event.pointerId === pointerId)
        handleEnd()
    }
    function removeListeners() {
      ownerDocument.removeEventListener('click', handleClick, true)
      ownerDocument.removeEventListener('pointercancel', handlePointerCancel, true)
      ownerDocument.removeEventListener('pointerdown', handleNextPress, true)
    }
    function release() {
      window.clearTimeout(timerId)
      removeListeners()
      if (pressedTrigger === trigger) {
        pressedTrigger = undefined
        pressedPointerId = undefined
      }
      endTrackedPress = () => {}
      onRelease?.()
    }
    ownerDocument.addEventListener('click', handleClick, true)
    ownerDocument.addEventListener('pointercancel', handlePointerCancel, true)
    // Added while this `pointerdown` is past the document, so only a later press ends it.
    ownerDocument.addEventListener('pointerdown', handleNextPress, true)
    pressedTrigger = trigger
    pressedPointerId = pointerId
    endTrackedPress = release
  }

  /** Whether a press tracked on `trigger` is in flight. */
  function isTriggerPressInFlight(trigger: Element | undefined | null) {
    return !!trigger && pressedTrigger === trigger
  }

  /** Ends the press being tracked now, if any, e.g. when its component unmounts. */
  function endTriggerPress() {
    endTrackedPress()
  }

  return { trackTriggerPress, isTriggerPressInFlight, endTriggerPress, isAnotherPointer }
}

/** The tracker the menu triggers share. See `createTriggerPressTracker`. */
export const { trackTriggerPress, isTriggerPressInFlight } = createTriggerPressTracker()

export function dispatchUpdate() {
  const event = new CustomEvent(CONTEXT_UPDATE)
  document.dispatchEvent(event)
}
