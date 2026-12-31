import type { Ref, VNode } from 'vue'
import { shallowRef, watch } from 'vue'
import { useKbd } from '@/shared'
import { resolveElement } from '@/shared/resolveElement'
import { toLatinDigits } from '@/shared/toLatinDigits'

export function isSegmentNavigationKey(key: string) {
  const kbd = useKbd()
  if (key === kbd.ARROW_RIGHT || key === kbd.ARROW_LEFT)
    return true
  return false
}

export function isNumberString(value: string) {
  if (Number.isNaN(Number.parseInt(toLatinDigits(value))))
    return false
  return true
}

export function isAcceptableSegmentKey(key: string) {
  const kbd = useKbd()
  const acceptableSegmentKeys = [
    kbd.ENTER,
    kbd.ARROW_UP,
    kbd.ARROW_DOWN,
    kbd.ARROW_LEFT,
    kbd.ARROW_RIGHT,
    kbd.BACKSPACE,
    kbd.SPACE,
    'a',
    'A',
    'p',
    'P',
  ]
  if (acceptableSegmentKeys.includes(key))
    return true
  if (isNumberString(key))
    return true
  return false
}

export function getSegmentElements(parentElement: HTMLElement | undefined): HTMLElement[] {
  return Array.from(parentElement?.querySelectorAll<HTMLElement>('[data-reka-date-field-segment]') ?? []).filter(item => item.getAttribute('data-reka-date-field-segment') !== 'literal')
}

export function getTimeFieldSegmentElements(parentElement: HTMLElement | undefined): HTMLElement[] {
  return Array.from(parentElement?.querySelectorAll<HTMLElement>('[data-reka-time-field-segment]') ?? []).filter(item => item.getAttribute('data-reka-time-field-segment') !== 'literal')
}

/** Keep the focusable segments in DOM order after the root, the locale or the rendered parts change. */
export function useFieldSegmentElements(locale: Ref<string>, getParts: () => { part: string }[], getSegments: (element: HTMLElement | undefined) => HTMLElement[]) {
  const parentElement = shallowRef<HTMLElement>()
  const segmentElements = shallowRef(new Set<HTMLElement>())

  function collect() {
    segmentElements.value = new Set(getSegments(parentElement.value))
  }

  // A Primitive can keep its component instance while rendering a new element.
  function syncRoot(vnode: VNode) {
    const element = resolveElement(vnode.component?.proxy)
    if (element === parentElement.value)
      return
    parentElement.value = element
    // The segments are in the document by now. Collecting them here, not a flush later, lets a
    // parent's `onMounted` already move focus into the field.
    collect()
  }

  // The granularity, the hour cycle, a hidden time zone and the type of the value all add or remove
  // segments, and a locale reorders them. The parts the field hands to its slot cover every one of
  // these, and the segments are only in place once the field has rendered again.
  watch([locale, () => getParts().map(({ part }) => part).join()], collect, { flush: 'post' })

  return { syncRoot, parentElement, segmentElements }
}
