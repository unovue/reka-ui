import type { FieldControlBinding } from './useFieldBinding'
import { nextTick } from 'vue'

/**
 * The focus reporting of an input that commits its typed text on blur. The blur
 * is reported once that change has rendered, so on-blur validation reads the
 * committed value. Focus that came back in the meantime cancels it: reported
 * late, the blur would otherwise undo the focus.
 * @internal
 */
export function createDeferredFieldFocus(field: FieldControlBinding) {
  let blurPending = false
  return {
    onFocus() {
      blurPending = false
      field.onFocus()
    },
    onBlur() {
      blurPending = true
      nextTick(() => {
        if (!blurPending)
          return
        blurPending = false
        field.onBlur()
      })
    },
  }
}
