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

  const { focusTargets } = context
  const preview = focusTargets.preview?.value
  const doc = root.ownerDocument
  let isCancelled = false
  function cancel() {
    isCancelled = true
    doc.removeEventListener('keyup', onKeyup, true)
    preview?.removeEventListener('click', onPreviewClick)
  }
  function restore() {
    const focused = getFocusedElement(root)
    if (isCancelled || (focused ? focused !== focusedOnEnd : !isFocusLost(root)))
      return cancel()
    cancel()
    focusTargets.isRestoring = true
    for (const target of [focusTargets.editTrigger?.value, preview]) {
      focus(target)
      if (target && getFocusedElement(root) === target)
        break
    }
    focusTargets.isRestoring = false
    if (preview && getFocusedElement(root) === preview)
      preview.addEventListener('click', onPreviewClick)
  }
  // The preview has the focus already, so pressing it fires no `focusin` to start an edit. Listened
  // for only from here to the next edit, which calls `cancel`.
  function onPreviewClick() {
    if (context.activationMode.value === 'focus')
      context.edit()
  }
  function onKeyup({ key }: KeyboardEvent) {
    if (key === (event as KeyboardEvent).key)
      restore()
  }

  focusTargets.cancel?.()
  focusTargets.cancel = cancel
  // The rest of an Enter press would click the edit trigger if that had the focus already, and start
  // a new edit. Not `preventDefault()`: a held key repeats, and the repeats would click it as well.
  if (event?.type === 'keydown')
    doc.addEventListener('keyup', onKeyup, true)
  else
    nextTick(restore)
}
