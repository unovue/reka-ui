import type { Fn } from '@vueuse/shared'
import {
  createSharedComposable,
  useEventListener,
} from '@vueuse/core'
import { isClient, isIOS, tryOnBeforeUnmount } from '@vueuse/shared'
import { computed, nextTick, ref, watch } from 'vue'
import { injectConfigProviderContext } from '@/ConfigProvider/ConfigProvider.vue'
import { acquireBodyPointerEvents, releaseBodyPointerEvents } from './bodyPointerEvents'

// The whole lock stack holds a single share of the body pointer-events owner.
const pointerEventsOwner = Symbol('useBodyScrollLock')
// Each lock's own `ConfigProvider` `bodyPointerEvents`: the shared stack below
// injects the provider of whichever consumer happened to create it.
const bodyPointerEventsById = new Map<string, () => boolean>()

const useBodyLockStackCount = createSharedComposable(() => {
  const map = ref<Map<string, boolean>>(new Map())
  const initialOverflow = ref<string | undefined>()
  // The inline values the lock overwrites, put back as they were on release.
  let initialInlineStyle: { paddingRight: string, marginRight: string } | undefined
  // The root's inline overflow, kept only while the lock has to hide the root too.
  let initialRootOverflow: InlineDeclaration[] | undefined
  // Counts lock and release transitions, so a `nextTick` callback from one that was already
  // released does nothing.
  let transition = 0

  const locked = computed(() => {
    for (const value of map.value.values()) {
      if (value)
        return true
    }
    return false
  })
  // Body style unless every lock held asks for the guard; re-applied as locks come and go.
  const useBodyStyle = computed(() => [...map.value].some(([id, value]) => value && (bodyPointerEventsById.get(id)?.() ?? true)))
  let pointerEventsAcquired = false
  watch(useBodyStyle, (value) => {
    if (pointerEventsAcquired)
      acquireBodyPointerEvents(document, pointerEventsOwner, value)
  })

  const context = injectConfigProviderContext({
    scrollBody: ref(true),
  })

  let stopTouchListeners: Fn | null = null

  const resetBodyStyle = () => {
    if (initialInlineStyle) {
      document.body.style.paddingRight = initialInlineStyle.paddingRight
      document.body.style.marginRight = initialInlineStyle.marginRight
      initialInlineStyle = undefined
    }
    // Only restored once no `DismissableLayer` still holds it either (#2784)
    releaseBodyPointerEvents(document, pointerEventsOwner)
    pointerEventsAcquired = false
    document.documentElement.style.removeProperty('--scrollbar-width')
    document.body.style.overflow = initialOverflow.value ?? ''
    if (initialRootOverflow !== undefined) {
      const { style } = document.documentElement
      style.removeProperty('overflow')
      for (const { property, value, priority } of initialRootOverflow)
        style.setProperty(property, value, priority)
      initialRootOverflow = undefined
    }
    isIOS && stopTouchListeners?.()

    initialOverflow.value = undefined
  }

  // The body's `overflow` only reaches the viewport when neither the root nor the body is contained.
  // Otherwise the root has to be hidden as well, or the page keeps scrolling (#3616). It is left
  // alone in every other case: a hidden root makes the body a scroll container, which moves
  // `position: sticky` content.
  const hideOverflow = (hideRoot: boolean) => {
    document.body.style.overflow = 'hidden'
    if (hideRoot && initialRootOverflow === undefined) {
      const { style } = document.documentElement
      initialRootOverflow = readInlineOverflow(style)
      style.overflow = 'hidden'
    }
  }

  watch(locked, (val, oldVal) => {
    if (!isClient)
      return

    transition++
    if (!val) {
      if (oldVal)
        resetBodyStyle()
      return
    }
    const current = transition

    if (initialOverflow.value === undefined)
      initialOverflow.value = document.body.style.overflow

    const verticalScrollbarWidth = window.innerWidth - document.documentElement.clientWidth
    // Read once, before the lock writes anything: a computed style read between the writes below
    // and the ones in `nextTick` leaves WebKit with a stale layout, the body's new padding unapplied.
    const hideRoot = hasContainment(document.documentElement) || hasContainment(document.body)

    if (verticalScrollbarWidth > 0) {
      const { style } = document.body
      initialInlineStyle ??= { paddingRight: style.paddingRight, marginRight: style.marginRight }

      // `false` leaves both alone. Otherwise the padding makes up for the scrollbar by default,
      // and the margin is only written when asked for. `margin: true` on its own leaves
      // the padding out, so that the scrollbar is made up for once rather than twice.
      const scrollBody = context.scrollBody?.value
      if (scrollBody) {
        const option = typeof scrollBody === 'object' ? scrollBody : {}
        const { padding = option.margin !== true, margin = false } = option
        const computedStyle = getComputedStyle(document.body)
        // `true` adds the scrollbar width to what the body already has; a value is used as written.
        const resolve = (value: boolean | number | string, existing: string) => value === true
          ? `${(Number.parseFloat(existing) || 0) + verticalScrollbarWidth}px`
          : typeof value === 'number' ? `${value}px` : String(value)
        const paddingRight = padding === false ? undefined : resolve(padding, computedStyle.paddingRight)
        const marginRight = margin === false ? undefined : resolve(margin, computedStyle.marginRight)
        if (paddingRight !== undefined)
          style.paddingRight = paddingRight
        if (marginRight !== undefined)
          style.marginRight = marginRight
      }
      document.documentElement.style.setProperty('--scrollbar-width', `${verticalScrollbarWidth}px`)
      hideOverflow(hideRoot)
    }

    if (isIOS) {
      let touchStart: { identifier: number, x: number, y: number } | undefined

      // Only `touchmove` cancels, so gesture tracking stays passive and never delays scrolling.
      const stopTrackingListener = useEventListener(
        document,
        ['touchstart', 'touchend', 'touchcancel'],
        (e: TouchEvent) => {
          const touch = e.touches[0]
          touchStart = e.type === 'touchstart' && e.touches.length === 1
            ? { identifier: touch.identifier, x: touch.clientX, y: touch.clientY }
            : undefined
        },
        { passive: true },
      )

      const stopTouchMoveListener = useEventListener(
        document,
        'touchmove',
        (e: TouchEvent) => {
          const touch = e.touches[0]
          // iOS can report subpixel coordinate noise as a move; cancelling it suppresses the tap's click.
          if (touchStart && e.touches.length === 1 && touch.identifier === touchStart.identifier
            && Math.hypot(touch.clientX - touchStart.x, touch.clientY - touchStart.y) <= 0.01) {
            return
          }

          // Once the gesture moves, returning to its origin must not make it a tap again.
          touchStart = undefined
          preventDefault(e)
        },
        { passive: false },
      )

      stopTouchListeners = () => {
        stopTrackingListener()
        stopTouchMoveListener()
      }
    }

    nextTick(() => {
      // A later transition owns the styles now: its own callback, if any, applies them.
      if (!locked.value || current !== transition)
        return
      acquireBodyPointerEvents(document, pointerEventsOwner, useBodyStyle.value)
      pointerEventsAcquired = true
      hideOverflow(hideRoot)
    })
  }, { immediate: true, flush: 'sync' })

  return map
})

export function useBodyScrollLock(initialState?: boolean | undefined) {
  const id = Math.random().toString(36).substring(2, 7) // just simple random id, need not to be cryptographically secure
  const map = useBodyLockStackCount()
  const config = injectConfigProviderContext({})

  if (isClient)
    bodyPointerEventsById.set(id, () => config.bodyPointerEvents?.value ?? true)
  map.value.set(id, initialState ?? false)

  const locked = computed({
    get: () => map.value.get(id) ?? false,
    set: value => map.value.set(id, value),
  })

  tryOnBeforeUnmount(() => {
    map.value.delete(id)
    bodyPointerEventsById.delete(id)
  })

  return locked
}

type InlineDeclaration = { property: string, value: string, priority: string }

// The inline `overflow` declarations of an element, to put back as they were written. A shorthand
// holding `var()` has no longhand values to read, so it is kept as the shorthand.
function readInlineOverflow(style: CSSStyleDeclaration): InlineDeclaration[] {
  const read = (property: string) => ({
    property,
    value: style.getPropertyValue(property),
    priority: style.getPropertyPriority(property),
  })
  const longhands = [read('overflow-x'), read('overflow-y')].filter(({ value }) => value)
  if (longhands.length)
    return longhands
  return [read('overflow')].filter(({ value }) => value)
}

// Matches `size` and `inline-size`, alone or with other container types.
const SIZE_CONTAINER = /\bsize\b/

// Any `contain` value, a size container (`container-type: size | inline-size`) and `content-visibility`
// all apply containment. Other container types, such as `scroll-state`, do not.
function hasContainment(element: Element): boolean {
  const { contain, containerType, contentVisibility } = getComputedStyle(element)
  return (!!contain && contain !== 'none')
    || SIZE_CONTAINER.test(containerType ?? '')
    || (!!contentVisibility && contentVisibility !== 'visible')
}

// Adapt from https://github.com/vueuse/vueuse/blob/main/packages/core/useScrollLock/index.ts#L28C10-L28C24
function checkOverflowScroll(ele: Element): boolean {
  const style = window.getComputedStyle(ele)
  if (
    style.overflowX === 'scroll'
    || style.overflowY === 'scroll'
    || (style.overflowX === 'auto' && ele.clientWidth < ele.scrollWidth)
    || (style.overflowY === 'auto' && ele.clientHeight < ele.scrollHeight)
  ) {
    return true
  }
  else {
    const parent = ele.parentNode

    if (!(parent instanceof Element) || parent.tagName === 'BODY')
      return false

    return checkOverflowScroll(parent)
  }
}

function preventDefault(rawEvent: TouchEvent): boolean {
  const e = rawEvent || window.event

  const _target = e.target

  // Do not prevent if element or parentNodes have overflow: scroll set.
  if (_target instanceof Element && checkOverflowScroll(_target))
    return false

  // Do not prevent if the event has more than one touch (usually meaning this is a multi touch gesture like pinch to zoom).
  if (e.touches.length > 1)
    return true

  if (e.preventDefault && e.cancelable)
    e.preventDefault()

  return false
}
