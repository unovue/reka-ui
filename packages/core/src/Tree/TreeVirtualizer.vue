<script lang="ts">
export interface TreeVirtualizerProps {
  /** Whether another page is available. Defaults to false. Adds one row for the `loading` slot. */
  hasMore?: boolean
  /** Emit `infinite-scroll` when the end of the expanded items enters the rendered range. Independent of `hasMore`. */
  infiniteScroll?: boolean
  /** Number of root items requested by each `load-more` event. */
  loadMoreChunkSize?: number
  /** Number of items rendered outside the visible area */
  overscan?: number
  /** Estimated size (in px) of each item */
  estimateSize?: number | ((index: number) => number)
  /** Text content for each item to achieve type-ahead feature */
  textContent?: (item: Record<string, any>) => string
}

export type TreeVirtualizerEmits = {
  /** Emitted with the requested chunk size when the loading row enters the rendered range. */
  loadMore: [chunkSize: number]
  /** Emitted when the last item enters the rendered range. */
  infiniteScroll: []
}
</script>

<script setup lang="ts">
import type { VirtualItem, Virtualizer } from '@tanstack/vue-virtual'
import type { Ref } from 'vue'
import type { FlattenedItem } from './TreeRoot.vue'
import { useVirtualizer } from '@tanstack/vue-virtual'
import { refAutoReset, useParentElement } from '@vueuse/core'
import { cloneVNode, computed, nextTick, useSlots, watch } from 'vue'
import { useCollection } from '@/Collection'
import { MAP_KEY_TO_FOCUS_INTENT } from '@/RovingFocus/utils'
import { getActiveElement, renderSlotFragments } from '@/shared'
import { getNextMatch } from '@/shared/useTypeahead'
import { injectTreeRootContext } from './TreeRoot.vue'

const props = withDefaults(defineProps<TreeVirtualizerProps>(), {
  hasMore: false,
  infiniteScroll: false,
  loadMoreChunkSize: 25,
})
const emits = defineEmits<TreeVirtualizerEmits>()

defineSlots<{
  default?: (props: {
    item: FlattenedItem<Record<string, any>>
    virtualizer: Virtualizer<Element | Window, Element>
    virtualItem: VirtualItem
  }) => any
  loading?: (props: {
    virtualizer: Virtualizer<Element | Window, Element>
    virtualItem: VirtualItem
  }) => any
}>()

const slots = useSlots()
const rootContext = injectTreeRootContext()
const getItemKey = computed(() => {
  const itemCount = rootContext.expandedItems.value.length
  return (index: number) => {
    const item = index < itemCount ? rootContext.expandedItems.value[index] : undefined
    return item ? `${index}${rootContext.getKey(item.value)}` : `load-more-${index}`
  }
})
const parentEl = useParentElement() as Ref<HTMLElement>
const { getItems } = useCollection()

// Reset `search` 1 second after it was last updated
const search = refAutoReset('', 1000)
const optionsWithMetadata = computed(() => {
  const parseTextContent = (option: Record<string, any>) => {
    if (props.textContent)
      return props.textContent(option)
    else
      return option.toString().toLowerCase()
  }

  return rootContext.expandedItems.value.map((option, index) => ({
    index,
    textContent: parseTextContent(option.value),
  }))
})

// set virtual true when this component mounted
rootContext.isVirtual.value = true

const padding = computed(() => {
  const el = parentEl.value
  if (!el) {
    return { start: 0, end: 0 }
  }
  else {
    const styles = window.getComputedStyle(el)
    return {
      start: Number.parseFloat(styles.paddingBlockStart || styles.paddingTop),
      end: Number.parseFloat(styles.paddingBlockEnd || styles.paddingBottom),
    }
  }
})

const virtualizer = useVirtualizer(
  {
    get scrollPaddingStart() { return padding.value.start },
    get scrollPaddingEnd() { return padding.value.end },
    get count() { return rootContext.expandedItems.value.length + (props.hasMore ? 1 : 0) },
    get horizontal() { return false },
    get getItemKey() { return getItemKey.value },
    estimateSize(index) {
      if (index >= rootContext.expandedItems.value.length)
        return typeof props.estimateSize === 'number' ? props.estimateSize : 28

      if (typeof props.estimateSize === 'function')
        return props.estimateSize(index)

      return props.estimateSize ?? 28
    },
    getScrollElement() { return parentEl.value },
    overscan: props.overscan ?? 12,
  },
)

function getVirtualizedItems() {
  return virtualizer.value.getVirtualItems().flatMap((item) => {
    const expandedItem = rootContext.expandedItems.value[item.index]
    const slotProps = {
      virtualizer: virtualizer.value,
      virtualItem: item,
    }
    const slotNodes = expandedItem
      ? slots.default?.({ item: expandedItem, ...slotProps })
      : slots.loading?.(slotProps)
    const targetNode = renderSlotFragments(slotNodes).find(child => typeof child.type !== 'symbol')
    if (!targetNode)
      return []

    return [{
      item,
      is: cloneVNode(targetNode, {
        'data-index': item.index,
        'style': {
          position: 'absolute',
          top: 0,
          left: 0,
          transform: `translateY(${item.start}px)`,
          overflowAnchor: 'none',
        },
      }),
    }]
  })
}

let loadMoreCount: number | undefined
let infiniteScrollCount: number | undefined
watch([() => virtualizer.value.getVirtualItems().map(item => item.index), () => rootContext.expandedItems.value.length, () => props.hasMore, () => props.infiniteScroll], ([indexes, count, hasMore, infiniteScroll]) => {
  if (hasMore && indexes.includes(count)) {
    if (loadMoreCount !== count) {
      loadMoreCount = count
      emits('loadMore', props.loadMoreChunkSize)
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

function scrollToIndexAndFocus(index: number) {
  virtualizer.value.scrollToIndex(index, { align: 'start' })
  requestAnimationFrame(() => {
    const item = parentEl.value.querySelector(`[data-index="${index}"]`) as HTMLElement
    if (item instanceof HTMLElement)
      item.focus()
  })
}

rootContext.virtualKeydownHook.on((event) => {
  const isMetaKey = event.altKey || event.ctrlKey || event.metaKey
  const isTabKey = event.key === 'Tab' && !isMetaKey
  if (isTabKey)
    return

  let intent = MAP_KEY_TO_FOCUS_INTENT[event.key]

  // Only a window of items is rendered, so wrapping is resolved against the
  // full list of expanded items rather than by the roving focus group.
  if (rootContext.loop.value && !isMetaKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
    const isDown = event.key === 'ArrowDown'
    const rendered = getItems(true).map(i => i.ref)
    const enabled = rendered.filter(i => i.dataset.disabled !== '')
    const edgeEnabled = isDown ? enabled.at(-1) : enabled[0]
    const edgeIndex = Number((isDown ? rendered.at(-1) : rendered[0])?.getAttribute('data-index'))
    const boundaryIndex = isDown ? rootContext.expandedItems.value.length - 1 : 0
    // Wrap from the outermost enabled item once the window reaches the end of the list.
    if (edgeEnabled && edgeEnabled === getActiveElement() && edgeIndex === boundaryIndex)
      intent = isDown ? 'first' : 'last'
  }

  if (['first', 'last'].includes(intent)) {
    event.preventDefault()

    const index = intent === 'first' ? 0 : rootContext.expandedItems.value.length - 1
    virtualizer.value.scrollToIndex(index)
    requestAnimationFrame(() => {
      const items = getItems().filter(i => i.ref.dataset.disabled !== '')
      if (!items.length)
        return
      const item = intent === 'first' ? items[0] : items.at(-1)!
      item.ref.focus()
    })
  }
  else if (intent === 'prev' && event.key !== 'ArrowUp') {
    const currentElement = getActiveElement() as HTMLElement
    const currentIndex = Number(currentElement.getAttribute('data-index'))
    const currentLevel = Number(currentElement.getAttribute('data-indent'))
    const list = rootContext.expandedItems.value.slice(0, currentIndex).map((item, index) => ({ ...item, index })).reverse()

    const parentItem = list.find(item => item.level === (currentLevel - 1))
    if (parentItem)
      scrollToIndexAndFocus(parentItem.index)
  }
  else if (!intent && !isMetaKey && event.key.length === 1) {
    search.value += event.key
    const currentIndex = Number(getActiveElement()?.getAttribute('data-index'))
    const currentMatch = optionsWithMetadata.value[currentIndex]?.textContent
    const filteredOptions = optionsWithMetadata.value.map(i => i.textContent)
    const next = getNextMatch(filteredOptions, search.value, currentMatch)

    const nextMatch = optionsWithMetadata.value.find(option => option.textContent === next)
    if (nextMatch)
      scrollToIndexAndFocus(nextMatch.index)
  }

  nextTick(() => {
    if (event.shiftKey && intent)
      rootContext.handleMultipleReplace(intent, getActiveElement(), getItems, rootContext.expandedItems.value.map(i => i.value))
  })
})
</script>

<template>
  <div
    data-reka-virtualizer
    :style="{
      position: 'relative',
      width: '100%',
      height: `${virtualizer.getTotalSize()}px`,
    }"
  >
    <component
      :is="is"
      v-for="{ is, item } in getVirtualizedItems()"
      :key="item.key"
    />
  </div>
</template>
