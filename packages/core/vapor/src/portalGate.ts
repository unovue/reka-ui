// Vapor `portalGate`. Swapped in for `src/Teleport/portalGate.ts` by `vapor/plugins.mjs`.
//
// The VDOM gate skips rendering a closed popup's portal by inspecting the slot's VNodes (only gated
// content parts, no `forceMount`). A Vapor slot renders DOM when it is called, so there is nothing to
// inspect without rendering it: the slot always counts as gated content. A closed popup renders no
// portal until it first opens, its root keeps the content mounted while closed, or the portal has
// `forceMount`. Afterwards the portal stays rendered, and the first open animates like every later one
// (its content parts pass `isPortalOpening` as `Presence`'s `appear`).
import type { Slot } from 'vue'
import { nextTick } from 'vue'

/** Root contexts whose portal is mounting for an open, until the end of that flush. */
const opening = new WeakSet<object>()

export function isPortalOpening(context: object | null | undefined): boolean {
  return !!context && opening.has(context)
}

export function hasOnlyGatedContent(_children: unknown, _parts: readonly object[]): boolean {
  return true
}

export function createPortalGate(
  context: object | null | undefined,
  present: () => boolean,
  _parts: readonly object[],
): (forceMount: boolean | undefined, slot: Slot | undefined) => boolean {
  let rendered = !context
  let initial = true
  return (forceMount) => {
    if (rendered)
      return true
    const isInitial = initial
    initial = false
    if (forceMount)
      return rendered = true
    if (present()) {
      if (!isInitial) {
        opening.add(context!)
        nextTick(() => opening.delete(context!))
      }
      return rendered = true
    }
    return false
  }
}
