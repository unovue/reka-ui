import type { EditableRootContext } from './EditableRoot.vue'
import { nextTick } from 'vue'
import { focus } from '@/FocusScope/utils'

// The focused element in the root's own document or shadow root, `null` when the focus is on nothing.
function getFocusedElement(root: HTMLElement) {
  const { body, documentElement } = root.ownerDocument
  const { activeElement } = root.getRootNode() as Document | ShadowRoot
  return activeElement === body || activeElement === documentElement ? null : activeElement
}

// Inside a shadow root, "nothing focused" there can still mean something outside it is.
function isFocusLost({ ownerDocument }: HTMLElement) {
  const { activeElement, body, documentElement } = ownerDocument
  return !activeElement || activeElement === body || activeElement === documentElement
}

/**
 * The input and the cancel/submit triggers are hidden once an edit ends, and the focus is lost with
 * them: moves it to the edit trigger, or to the preview where that cannot take it. A control that a
 * listener of the edit's events focuses keeps the focus. `event` is the user's, if one ended the edit.
 *
 * @internal
 */
export function returnFocus(context: EditableRootContext, root: HTMLElement, event?: Event) {
  const focusedOnEnd = getFocusedElement(root)
  // Focus elsewhere on the page, e.g. a programmatic `submit()`, is not ours to move.
  if (focusedOnEnd ? !root.contains(focusedOnEnd) : !isFocusLost(root))
    return

  // The rest of an Enter press would click the edit trigger once that has the focus, and start a new
  // edit. A trigger's own press is over by now.
  if (event?.type === 'keydown')
    event.preventDefault()

  const { focusTargets } = context
  let isCancelled = false
  let target: HTMLElement | undefined
  function cancel() {
    isCancelled = true
    target?.removeEventListener('keydown', onKeydown)
    target?.removeEventListener('click', onClick)
  }
  // The repeats of an Enter that is still held would click the edit trigger as well.
  function onKeydown(event: KeyboardEvent) {
    if (event.repeat && event.key === 'Enter')
      event.preventDefault()
  }
  // The preview has the focus already, so pressing it fires no `focusin` to start an edit.
  function onClick() {
    if (target === focusTargets.preview?.value && context.activationMode.value === 'focus')
      context.edit()
  }

  // The next edit cancels, which also removes the listeners.
  focusTargets.cancel?.()
  focusTargets.cancel = cancel
  nextTick(() => {
    const focused = getFocusedElement(root)
    if (isCancelled || (focused ? focused !== focusedOnEnd : !isFocusLost(root)))
      return
    focusTargets.isRestoring = true
    for (const element of [focusTargets.editTrigger?.value, focusTargets.preview?.value]) {
      focus(element)
      if (element && getFocusedElement(root) === element) {
        target = element
        element.addEventListener('keydown', onKeydown)
        element.addEventListener('click', onClick)
        break
      }
    }
    focusTargets.isRestoring = false
  })
}
