import type { Ref } from 'vue'

const tracked = new WeakMap<EventTarget, Ref<boolean>>()
const listening = new WeakSet<Node>()

function handleFocusIn(event: Event) {
  for (const target of event.composedPath()) {
    const focused = tracked.get(target)
    if (focused)
      focused.value = true
  }
}

function handleFocusOut(event: Event) {
  for (const target of event.composedPath()) {
    const focused = tracked.get(target)
    if (!focused)
      continue
    const element = target as Element
    // Without a `relatedTarget` the focus can still be inside.
    const next = (event as FocusEvent).relatedTarget as Node | null
      ?? (element.getRootNode() as Document | ShadowRoot).activeElement
    if (!next || !element.contains(next))
      focused.value = false
  }
}

/**
 * Keeps `focused` true while the focus is on `element` or inside it. The listeners are shared by
 * every element of a document or shadow root, so that an element carries none of its own.
 */
export function trackFocusWithin(element: Element, focused: Ref<boolean>) {
  tracked.set(element, focused)
  const node = element.getRootNode()
  if (listening.has(node))
    return
  listening.add(node)
  node.addEventListener('focusin', handleFocusIn)
  node.addEventListener('focusout', handleFocusOut)
}
