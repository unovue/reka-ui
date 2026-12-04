/**
 * A press with a mouse button other than the primary one (a right or middle click). Such a press
 * opens a context menu or scrolls: it never starts a slide.
 */
export function isSecondaryMouseButton(event: PointerEvent) {
  return event.pointerType === 'mouse' && event.button !== 0
}
