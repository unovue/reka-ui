<script lang="ts">
export interface ScrollAreaVirtualizerProps<T = any> {
  /** List of items */
  options: T[]
  /** Whether another page is available. Defaults to false. Adds one row for the `loading` slot. */
  hasMore?: boolean
  /** Emit `infinite-scroll` when the end of the options enters the rendered range. Independent of `hasMore`. */
  infiniteScroll?: boolean
  /** Number of items rendered outside the visible area */
  overscan?: number
  /**
   * Estimated size (in px) of each item.
   *
   * A change of a numeric estimate measures the items again. A callback is not watched,
   * as an inline callback is a new function on every render: when its results change,
   * call `virtualizer.measure()` on the exposed instance.
   */
  estimateSize?: number | ((index: number) => number)
  /** Whether to virtualize items horizontally. */
  horizontal?: boolean
}

export type ScrollAreaVirtualizerEmits = {
  /** Emitted when the loading row enters the rendered range. */
  loadMore: []
  /** Emitted when the last item enters the rendered range. */
  infiniteScroll: []
}
</script>

<script setup lang="ts" generic="T = any">
import type { Range, VirtualItem, Virtualizer } from '@tanstack/vue-virtual'
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/vue-virtual'
import { useResizeObserver } from '@vueuse/core'
import { cloneVNode, computed, ref, shallowRef, useSlots, watch } from 'vue'
import { getActiveElement, renderSlotFragments, useForwardExpose } from '@/shared'
import { injectScrollAreaRootContext } from './ScrollAreaRoot.vue'

const props = withDefaults(defineProps<ScrollAreaVirtualizerProps<T>>(), {
  hasMore: false,
  infiniteScroll: false,
})
const emits = defineEmits<ScrollAreaVirtualizerEmits>()

defineSlots<{
  default?: (props: {
    option: T
    virtualizer: Virtualizer<HTMLElement, Element>
    virtualItem: VirtualItem
  }) => any
  loading?: (props: {
    virtualizer: Virtualizer<HTMLElement, Element>
    virtualItem: VirtualItem
  }) => any
}>()

const slots = useSlots()
const rootContext = injectScrollAreaRootContext()
const getItemKey = computed(() => {
  const optionCount = props.options.length
  return (index: number) => index < optionCount ? index : `load-more-${index}`
})

const isRtl = computed(() => rootContext.dir.value === 'rtl')
// Distance between the start of the viewport's scrollable content and this element,
// so content rendered before the virtualizer doesn't shift the visible range.
const scrollMargin = ref(0)
// The index of the row that contains the focused element.
const focusedIndex = shallowRef<number>()

const virtualizer = useVirtualizer({
  get count() { return props.options.length + (props.hasMore ? 1 : 0) },
  get getItemKey() { return getItemKey.value },
  get horizontal() { return props.horizontal ?? false },
  get isRtl() { return isRtl.value },
  get scrollMargin() { return scrollMargin.value },
  get overscan() { return props.overscan ?? 12 },
  estimateSize(index) {
    if (index >= props.options.length)
      return typeof props.estimateSize === 'number' ? props.estimateSize : 28

    if (typeof props.estimateSize === 'function')
      return props.estimateSize(index)

    return props.estimateSize ?? 28
  },
  getScrollElement() { return rootContext.viewport.value ?? null },
  scrollToFn(offset, { adjustments = 0, behavior }, instance) {
    const { horizontal, isRtl } = instance.options
    const toOffset = offset + adjustments
    // `scrollLeft` is negative in RTL
    instance.scrollElement?.scrollTo?.({
      [horizontal ? 'left' : 'top']: horizontal && isRtl ? -toOffset : toOffset,
      behavior,
    })
  },
  // The virtualizer removes a row that leaves the rendered window, and the focus of an element
  // in that row would go to the body. The row that has the focus remains mounted, with its
  // adjacent rows, because Tab moves the focus to the next mounted row.
  // The virtualizer extracts the range again only for a new range, count or extractor,
  // so a change of the focused row gives it a new extractor.
  get rangeExtractor() {
    const index = focusedIndex.value
    if (index === undefined)
      return defaultRangeExtractor

    return (range: Range) => {
      const indexes = defaultRangeExtractor(range)
      if (index >= range.count)
        return indexes

      const kept = defaultRangeExtractor({ ...range, startIndex: index, endIndex: index, overscan: 1 })
      if (indexes.length && kept[0] >= indexes[0] && kept.at(-1)! <= indexes.at(-1)!)
        return indexes

      return [...new Set([...kept, ...indexes])].sort((a, b) => a - b)
    }
  },
})

defineExpose({
  /** The underlying TanStack Virtual instance, e.g. for `scrollToIndex` */
  virtualizer,
})

const { forwardRef, currentElement } = useForwardExpose()

function updateScrollMargin() {
  const viewport = rootContext.viewport.value
  const el = currentElement.value
  if (!viewport || !el)
    return

  const viewportRect = viewport.getBoundingClientRect()
  const rect = el.getBoundingClientRect()
  let margin: number
  if (!props.horizontal)
    margin = rect.top - (viewportRect.top + viewport.clientTop) + viewport.scrollTop
  else if (isRtl.value)
    margin = (viewportRect.left + viewport.clientLeft + viewport.clientWidth) - rect.right - viewport.scrollLeft
  else
    margin = rect.left - (viewportRect.left + viewport.clientLeft) + viewport.scrollLeft

  scrollMargin.value = Math.max(0, Math.round(margin))
}

watch([rootContext.viewport, currentElement, () => props.horizontal, isRtl], updateScrollMargin, { flush: 'post', immediate: true })
useResizeObserver(rootContext.content, updateScrollMargin)

// The estimated sizes are cached, so a new numeric estimate needs the items measured again.
// A callback is not watched: an inline one is a new function on every render of the parent,
// and measuring again discards the sizes collected through `measureElement`.
watch(() => typeof props.estimateSize === 'number' ? props.estimateSize : undefined, () => virtualizer.value.measure())

let loadMoreCount: number | undefined
let infiniteScrollCount: number | undefined
watch([() => virtualizer.value.getVirtualItems().map(item => item.index), () => props.options.length, () => props.hasMore, () => props.infiniteScroll], ([indexes, count, hasMore, infiniteScroll]) => {
  if (hasMore && indexes.includes(count)) {
    if (loadMoreCount !== count) {
      loadMoreCount = count
      emits('loadMore')
    }
  }
  else {
    loadMoreCount = undefined
  }

  const lastOptionIndex = count - 1
  if (infiniteScroll && count > 0 && indexes.includes(lastOptionIndex)) {
    if (infiniteScrollCount !== lastOptionIndex) {
      infiniteScrollCount = lastOptionIndex
      emits('infiniteScroll')
    }
  }
  else {
    infiniteScrollCount = undefined
  }
})

function handleFocusIn(event: FocusEvent) {
  const container = currentElement.value
  let row = event.target as HTMLElement | null
  while (row && row.parentElement !== container)
    row = row.parentElement

  const index = Number(row?.dataset.index)
  focusedIndex.value = Number.isNaN(index) ? undefined : index
}

function handleFocusOut(event: FocusEvent) {
  const container = currentElement.value
  // The focused element remains the active element while the window does not have the focus.
  if (!container?.contains(event.relatedTarget as Node | null) && !container?.contains(getActiveElement()))
    focusedIndex.value = undefined
}

// not a computed: slots aren't reactive, so a replaced slot would keep rendering the cached nodes
function getVirtualizedItems() {
  return virtualizer.value.getVirtualItems().flatMap((item) => {
    const slotProps = {
      virtualizer: virtualizer.value,
      virtualItem: item,
    }
    const slotNodes = item.index < props.options.length
      ? slots.default?.({ option: props.options[item.index], ...slotProps })
      : slots.loading?.(slotProps)
    const targetNode = renderSlotFragments(slotNodes).find(child => typeof child.type !== 'symbol')

    if (!targetNode)
      return []

    const start = item.start - scrollMargin.value

    return [{
      item,
      is: cloneVNode(targetNode, {
        'data-index': item.index,
        'style': {
          position: props.horizontal ? 'relative' : 'absolute',
          gridArea: props.horizontal ? '1 / 1' : undefined,
          justifySelf: props.horizontal ? 'start' : undefined,
          top: 0,
          ...(props.horizontal
            ? { [isRtl.value ? 'right' : 'left']: 0 }
            : { left: 0, right: 0 }),
          transform: props.horizontal
            ? `translateX(${isRtl.value ? -start : start}px)`
            : `translateY(${start}px)`,
          overflowAnchor: 'none',
        },
      }),
    }]
  })
}
</script>

<template>
  <div
    :ref="forwardRef"
    data-reka-virtualizer
    :style="{
      position: 'relative',
      display: horizontal ? 'grid' : undefined,
      width: horizontal ? `${virtualizer.getTotalSize()}px` : '100%',
      height: horizontal ? undefined : `${virtualizer.getTotalSize()}px`,
    }"
    @focusin="handleFocusIn"
    @focusout="handleFocusOut"
  >
    <component
      :is="is"
      v-for="{ is, item } in getVirtualizedItems()"
      :key="item.key"
    />
  </div>
</template>
