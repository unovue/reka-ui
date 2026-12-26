import type { Ref } from 'vue'
import { containsComposed, getActiveElement } from '@/shared'

// The element's own root comes first, as the document only gives the host of a closed shadow root.
// That root has none when the focus is outside its tree, such as on an input assigned to a slot.
function focusedElement(element: Element) {
  return (element.getRootNode() as Document | ShadowRoot).activeElement ?? getActiveElement(element)
}

const tracked = new WeakMap<EventTarget, (value: boolean) => void>()
const listening = new WeakSet<Node>()

function handleFocusIn(event: Event) {
  for (const target of event.composedPath())
    tracked.get(target)?.(true)
}

function handleFocusOut(event: Event) {
  for (const target of event.composedPath()) {
    const set = tracked.get(target)
    if (!set)
      continue
    const element = target as Element
    // Without a `relatedTarget` the focus can still be inside.
    const next = (event as FocusEvent).relatedTarget as Node | null ?? focusedElement(element)
    set(containsComposed(element, next))
  }
}

/**
 * Keeps `focused` true while the focus is on `element` or inside it, and returns a function that
 * stops tracking. It behaves like `useFocusWithin`, but the listeners are shared by every element
 * of a document or shadow root, so that an element carries none of its own.
 */
export function trackFocusWithin(element: Element, focused: Ref<boolean>): () => void {
  let observer: MutationObserver | undefined

  // Firefox and WebKit fire no `focusout` for a focused element that is removed, so while the focus
  // is inside, it is read again after each removal.
  function set(value: boolean) {
    focused.value = value
    if (value && !observer && typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(() => {
        if (!containsComposed(element, focusedElement(element)))
          set(false)
      })
      observer.observe(element, { childList: true, subtree: true })
    }
    else if (!value) {
      observer?.disconnect()
      observer = undefined
    }
  }

  tracked.set(element, set)
  const node = element.getRootNode()
  if (!listening.has(node)) {
    listening.add(node)
    node.addEventListener('focusin', handleFocusIn)
    node.addEventListener('focusout', handleFocusOut)
  }
  // A child can take the focus before the element is tracked.
  if (containsComposed(element, focusedElement(element)))
    set(true)

  return () => {
    tracked.delete(element)
    set(false)
  }
}
