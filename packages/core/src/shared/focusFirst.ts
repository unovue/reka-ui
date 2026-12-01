import { getActiveElement } from './getActiveElement'

export interface FocusFirstOptions {
  /** Select the text of an `<input>` candidate as it is focused. */
  select?: boolean
  /** Passed to `focus()`. */
  preventScroll?: boolean
  /**
   * Stop at a candidate that already has focus, counting it as focused. Off, the
   * walk focuses it again, which does not move focus, and goes on to the next one.
   */
  stopWhenAlreadyFocused?: boolean
}

export function isSelectableInput(element: unknown): element is HTMLInputElement {
  return element instanceof HTMLInputElement && 'select' in element
}

/**
 * Focuses the first candidate that takes focus. Returns `true` once focus has
 * moved (or, with `stopWhenAlreadyFocused`, a candidate already had it).
 *
 * @internal
 */
export function focusFirst(
  candidates: HTMLElement[],
  { select = false, preventScroll, stopWhenAlreadyFocused = true }: FocusFirstOptions = {},
): boolean {
  const previouslyFocusedElement = getActiveElement()
  for (const candidate of candidates) {
    if (candidate === previouslyFocusedElement && stopWhenAlreadyFocused)
      return true
    candidate.focus(preventScroll === undefined ? undefined : { preventScroll })
    if (select && candidate !== previouslyFocusedElement && isSelectableInput(candidate))
      candidate.select()
    if (getActiveElement() !== previouslyFocusedElement)
      return true
  }
  return false
}
