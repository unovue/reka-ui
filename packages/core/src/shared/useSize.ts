import type { MaybeElementRef } from '@vueuse/core'
import { unrefElement } from '@vueuse/core'
import { computed, onMounted, onUnmounted, shallowRef } from 'vue'

interface Size { width: number, height: number }

// One `ResizeObserver` for every element measured with `useSize`, instead of one per
// instance. It is released when the last element is unobserved.
let sharedObserver: ResizeObserver | undefined
const listeners = new Map<Element, Set<(size: Size) => void>>()

function entrySize(entry: ResizeObserverEntry): Size {
  if ('borderBoxSize' in entry) {
    const borderSizeEntry = entry.borderBoxSize
    // iron out differences between browsers
    const borderSize = Array.isArray(borderSizeEntry)
      ? borderSizeEntry[0]
      : borderSizeEntry
    return { width: borderSize.inlineSize, height: borderSize.blockSize }
  }
  // for browsers that don't support `borderBoxSize`
  // we calculate it ourselves to get the correct border box.
  const el = entry.target as HTMLElement
  return { width: el.offsetWidth, height: el.offsetHeight }
}

function notifyResized(entries: ResizeObserverEntry[]) {
  if (!Array.isArray(entries))
    return
  for (const entry of entries) {
    const updates = listeners.get(entry.target)
    if (!updates)
      continue
    const size = entrySize(entry)
    updates.forEach(update => update(size))
  }
}

function observe(element: Element, update: (size: Size) => void) {
  let updates = listeners.get(element)
  if (!updates) {
    listeners.set(element, updates = new Set())
    ;(sharedObserver ??= new ResizeObserver(notifyResized)).observe(element, { box: 'border-box' })
  }
  updates.add(update)
}

function unobserve(element: Element, update: (size: Size) => void) {
  const updates = listeners.get(element)
  if (!updates?.delete(update) || updates.size)
    return
  listeners.delete(element)
  if (listeners.size) {
    sharedObserver?.unobserve(element)
  }
  else {
    sharedObserver?.disconnect()
    sharedObserver = undefined
  }
}

export function useSize(element: MaybeElementRef) {
  const size = shallowRef<Size>()
  const width = computed(() => size.value?.width ?? 0)
  const height = computed(() => size.value?.height ?? 0)

  let observed: Element | undefined
  const update = (next: Size) => {
    size.value = next
  }

  onMounted(() => {
    const el = unrefElement(element) as HTMLElement
    if (el) {
      // provide size as early as possible
      size.value = { width: el.offsetWidth, height: el.offsetHeight }
      observed = el
      observe(el, update)
    }
    else {
      // We only want to reset to `undefined` when the element becomes `null`,
      // not if it changes to another element.
      size.value = undefined
    }
  })

  onUnmounted(() => {
    if (observed)
      unobserve(observed, update)
    observed = undefined
  })

  return {
    width,
    height,
  }
}
