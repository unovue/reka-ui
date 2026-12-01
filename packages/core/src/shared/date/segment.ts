import type { Ref, VNode } from 'vue'
import { shallowRef, watch } from 'vue'
import { useKbd } from '@/shared'
import { resolveElement } from '@/shared/resolveElement'

export function isSegmentNavigationKey(key: string) {
  const kbd = useKbd()
  if (key === kbd.ARROW_RIGHT || key === kbd.ARROW_LEFT)
    return true
  return false
}

export function isNumberString(value: string) {
  if (Number.isNaN(Number.parseInt(value)))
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

/** Keep the focusable segments in DOM order after the root or locale changes. */
export function useFieldSegmentElements(locale: Ref<string>, getSegments: (element: HTMLElement | undefined) => HTMLElement[]) {
  const parentElement = shallowRef<HTMLElement>()
  const segmentElements = shallowRef(new Set<HTMLElement>())

  // A Primitive can keep its component instance while rendering a new element.
  function syncRoot(vnode: VNode) {
    parentElement.value = resolveElement(vnode.component?.proxy)
  }

  watch([parentElement, locale], ([element]) => {
    segmentElements.value = new Set(getSegments(element))
  }, { flush: 'post' })

  return { syncRoot, parentElement, segmentElements }
}
