import type { FieldControlBinding } from './useFieldBinding'
import { nextTick, onBeforeUnmount } from 'vue'
import { getActiveElement } from '@/shared'

/**
 * The focus reporting of an input that commits its typed text on blur. The blur
 * is reported once that change has rendered, so on-blur validation reads the
 * committed value. Focus that came back in the meantime cancels it: reported
 * late, the blur would otherwise undo the focus.
 * @internal
 */
export function createDeferredFieldFocus(field: FieldControlBinding) {
  // Bumped by every focus and blur, so only the latest blur is reported.
  let generation = 0
  // The whole control went away before its blur was reported: the field may have
  // another one by now. A blur the removal itself fires comes later, and still counts.
  onBeforeUnmount(() => {
    if (field.isUnmounted())
      generation++
  })
  return {
    onFocus() {
      generation++
      field.onFocus()
    },
    onBlur(event?: FocusEvent) {
      // A blur handler that ran before this one moved focus back to the input. (When
      // the window loses focus, the input stays the active element of its document.)
      const input = event?.target as HTMLElement | null | undefined
      if (input?.ownerDocument?.hasFocus() && getActiveElement(input) === input)
        return
      const current = ++generation
      nextTick(() => {
        if (current === generation)
          field.onBlur()
      })
    },
  }
}
