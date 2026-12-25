import type { MaybeRefOrGetter } from 'vue'
import type { RootNode } from './getRootNode'
import { isClient } from '@vueuse/shared'
import { toValue, watchEffect } from 'vue'
import { getOwnerDocument, getRootNode } from './getRootNode'

interface GuardPair {
  count: number
  first: HTMLElement
  last: HTMLElement
}

/** Guard pair and its refcount per root (Document or ShadowRoot). */
const guardPairs = new WeakMap<RootNode, GuardPair>()

/**
 * Injects a pair of focus guards at the edges of a root so `focusin`/`focusout`
 * events can be caught consistently. Pass `element` to scope the guards to that
 * element's root (its `ShadowRoot`, or the document in light DOM); omit it for
 * the document body (the public `FocusGuards` component's back-compat behavior).
 */
export function useFocusGuards(element?: MaybeRefOrGetter<HTMLElement | null | undefined>) {
  watchEffect((cleanupFn) => {
    if (!isClient)
      return
    const el = toValue(element)
    // Anchor requested but not mounted yet — re-runs when `element` resolves.
    if (element !== undefined && !el)
      return
    const root = getRootNode(el)
    const doc = getOwnerDocument(el)

    const isDocument = root.nodeType === Node.DOCUMENT_NODE
    // The element the guards sit inside: `<body>`, or the ShadowRoot itself.
    const container: ParentNode = isDocument ? doc.body : root as ShadowRoot

    let pair = guardPairs.get(root)
    if (!pair) {
      // Only look at the edges instead of scanning the whole tree: guards left
      // there (e.g. by another copy of the library) are adopted, anything else
      // gets a fresh pair.
      const edgeFirst = container.firstElementChild
      const edgeLast = container.lastElementChild
      const first = isFocusGuard(edgeFirst) ? edgeFirst : createFocusGuard(doc)
      const last = isFocusGuard(edgeLast) && edgeLast !== first ? edgeLast : createFocusGuard(doc)
      pair = { count: 0, first, last }
      guardPairs.set(root, pair)
    }

    // Move a guard only when it is not at its edge already (e.g. a portal
    // appended content after the last guard), to avoid needless DOM mutations.
    if (container.firstElementChild !== pair.first) {
      if (isDocument)
        doc.body.insertAdjacentElement('afterbegin', pair.first)
      // A ShadowRoot is a DocumentFragment — no `body`/`insertAdjacentElement`.
      else
        root.insertBefore(pair.first, root.firstChild)
    }
    if (container.lastElementChild !== pair.last) {
      if (isDocument)
        doc.body.insertAdjacentElement('beforeend', pair.last)
      else
        root.appendChild(pair.last)
    }
    pair.count++

    const current = pair
    cleanupFn(() => {
      current.count--
      if (current.count <= 0) {
        current.first.remove()
        current.last.remove()
        if (guardPairs.get(root) === current)
          guardPairs.delete(root)
      }
    })
  })
}

export function isFocusGuard(element: Element | null): element is HTMLElement {
  return !!element?.hasAttribute('data-reka-focus-guard')
}

export function createFocusGuard(doc: Document, attribute = 'data-reka-focus-guard') {
  const element = doc.createElement('span')
  element.setAttribute(attribute, '')
  element.tabIndex = 0
  element.style.outline = 'none'
  element.style.opacity = '0'
  element.style.position = 'fixed'
  element.style.pointerEvents = 'none'
  return element
}
