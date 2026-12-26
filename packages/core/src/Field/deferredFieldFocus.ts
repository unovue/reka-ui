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
  // Bumped by every focus and blur, so only the latest blur is reported.
  let generation = 0
  return {
    onFocus() {
      generation++
      field.onFocus()
    },
    onBlur() {
      const current = ++generation
      nextTick(() => {
        if (current === generation)
          field.onBlur()
      })
    },
  }
}
