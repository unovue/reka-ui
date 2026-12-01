<script lang="ts">
export interface ListboxVirtualizerProps<T extends AcceptableValue = AcceptableValue> {
  /** List of items */
  options: T[]
  /** Whether another page is available. Defaults to false. Adds one row for the `loading` slot. */
  hasMore?: boolean
  /** Emit `infinite-scroll` when the end of the options enters the rendered range. Independent of `hasMore`. */
  infiniteScroll?: boolean
  /** Number of options requested by each `load-more` event. */
  loadMoreChunkSize?: number
  /** Number of items rendered outside the visible area */
  overscan?: number
  /** Estimated size (in px) of each item */
  estimateSize?: number | ((index: number) => number)
  /** Text content for each item to achieve type-ahead feature */
  textContent?: (option: T) => string
}

export type ListboxVirtualizerEmits = {
  /** Emitted with the requested chunk size when the loading row enters the rendered range. */
  loadMore: [chunkSize: number]
  /** Emitted when the last option enters the rendered range. */
  infiniteScroll: []
}
</script>

<script setup lang="ts" generic="T extends AcceptableValue = AcceptableValue">
import type { Range, VirtualItem, Virtualizer } from '@tanstack/vue-virtual'
import type { Ref, VNode } from 'vue'
import type { AcceptableValue } from '@/shared/types'
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/vue-virtual'
import { useParentElement } from '@vueuse/core'
import { refAutoReset } from '@vueuse/shared'
import { cloneVNode, computed, Fragment, nextTick, shallowRef, useSlots, watch } from 'vue'
import { useCollection } from '@/Collection'
import { MAP_KEY_TO_FOCUS_INTENT } from '@/RovingFocus/utils'
import { findValuesBetween, getActiveElement } from '@/shared'
import { getNextMatch } from '@/shared/useTypeahead'
import { injectListboxRootContext } from './ListboxRoot.vue'
import { compare, queryCheckedElement } from './utils'

const props = withDefaults(defineProps<ListboxVirtualizerProps<T>>(), {
  hasMore: false,
  infiniteScroll: false,
  loadMoreChunkSize: 25,
})
const emits = defineEmits<ListboxVirtualizerEmits>()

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
const rootContext = injectListboxRootContext()
const getItemKey = computed(() => {
  const optionCount = props.options.length
  return (index: number) => index < optionCount ? index : `load-more-${index}`
})
const parentEl = useParentElement() as Ref<HTMLElement>
const { getItems } = useCollection<{ value: T }>()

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

// The index the highlighted option moved to in `options`, until its row there has the highlight.
let movedIndex: number | undefined
const movedVersion = shallowRef(0)

const virtualizer = useVirtualizer(
  {
    get scrollPaddingStart() { return padding.value.start },
    get scrollPaddingEnd() { return padding.value.end },
    get count() { return props.options.length + (props.hasMore ? 1 : 0) },
    get horizontal() { return rootContext.orientation.value === 'horizontal' },
    get getItemKey() { return getItemKey.value },
    estimateSize(index) {
      if (index >= props.options.length)
        return typeof props.estimateSize === 'number' ? props.estimateSize : 28

      if (typeof props.estimateSize === 'function')
        return props.estimateSize(index)

      return props.estimateSize ?? 28
    },
    getScrollElement() { return parentEl.value },
    overscan: props.overscan ?? 12,
    // The highlight is the DOM node of a row, and the virtualizer removes the node of a row that
    // leaves the rendered window. The highlighted row remains mounted, with its adjacent rows,
    // because the arrow keys move the highlight to the next mounted row.
    // The virtualizer extracts the range again only for a new range, count or extractor.
    // Reading the version here gives it a new extractor when the highlighted option moves.
    get rangeExtractor() {
      void movedVersion.value
      return (range: Range) => {
        const indexes = defaultRangeExtractor(range)
        const highlighted = rootContext.highlightedElement.value
        const highlightedIndex = movedIndex ?? (highlighted?.isConnected ? Number(highlighted.dataset.index) : Number.NaN)
        if (Number.isNaN(highlightedIndex))
          return indexes

        const highlightedIndexes = defaultRangeExtractor({ ...range, startIndex: highlightedIndex, endIndex: highlightedIndex, overscan: 1 })
        return [...new Set([...highlightedIndexes, ...indexes])].sort((a, b) => a - b)
      }
    },
  },
)

// A row has its index as its key, so the row of a removed, moved or replaced option stays for another option.
// The highlight belongs to its option: it follows the option to its new row, and leaves when the option does.
// A row that scrolls out of the window loses its collection entry, so the highlighted option is kept here.
let highlightedOption: { value: T } | undefined
watch(rootContext.highlightedElement, (element) => {
  highlightedOption = element ? getItems(true).find(item => item.ref === element) : undefined
})
// The copy makes an in-place change of the array run the watcher.
watch(() => props.options.slice(), (options) => {
  if (!highlightedOption)
    return

  const { value } = highlightedOption
  const element = rootContext.highlightedElement.value
  const currentIndex = movedIndex ?? Number(element?.dataset.index)
  if (compare(options[currentIndex], value, rootContext.by))
    return

  const index = options.findIndex(option => compare(option, value, rootContext.by))
  if (index === -1) {
    movedIndex = undefined
    rootContext.highlightedElement.value = null
    return
  }

  // The row of the new index is mounted in the coming render, and then takes the highlight.
  // The focus goes with it when the previous row has it, without scrolling the list.
  const hadFocus = !!element?.contains(getActiveElement())
  movedIndex = index
  movedVersion.value++
  nextTick(() => {
    if (movedIndex !== index)
      return

    movedIndex = undefined
    // The highlight was cleared or changed after the move was queued, for example when the focus left the list.
    if (rootContext.highlightedElement.value !== element)
      return

    const row = parentEl.value?.querySelector<HTMLElement>(`[data-index="${index}"]`)
    if (!row) {
      rootContext.highlightedElement.value = null
      return
    }
    rootContext.changeHighlight(row, false, false)
    if (hadFocus)
      row.focus({ preventScroll: true })
  })
})

function getVirtualizedItems() {
  return virtualizer.value.getVirtualItems().flatMap((item) => {
    const slotProps = {
      virtualizer: virtualizer.value,
      virtualItem: item,
    }
    const slotNodes = item.index < props.options.length
      ? slots.default?.({ option: props.options[item.index], ...slotProps })
      : slots.loading?.(slotProps)
    const defaultNode = slotNodes?.[0]
    if (!defaultNode)
      return []

    const targetNode = defaultNode.type === Fragment && Array.isArray(defaultNode.children)
      ? defaultNode.children.find(child => typeof (child as VNode).type !== 'symbol') as VNode
      : defaultNode
    if (!targetNode)
      return []

    return [{
      item,
      is: cloneVNode(targetNode, {
        'key': `${item.key}`,
        'data-index': item.index,
        'aria-setsize': item.index < props.options.length ? props.options.length : undefined,
        'aria-posinset': item.index < props.options.length ? item.index + 1 : undefined,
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
watch([() => virtualizer.value.getVirtualItems().map(item => item.index), () => props.options.length, () => props.hasMore, () => props.infiniteScroll], ([indexes, count, hasMore, infiniteScroll]) => {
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

rootContext.virtualFocusHook.on(({ event, scroll, keepFocus, isStale }) => {
  // `scroll` is `false` only for the initial mount highlight. There we set the
  // roving-tabindex target without focusing or scrolling, so a virtualized
  // Listbox below the fold doesn't pull the page to it on load. User-driven
  // highlights (keyboard, typeahead, select) keep scrolling as before.
  const index = props.options.findIndex((option) => {
    if (Array.isArray(rootContext.modelValue.value))
      return compare(option, rootContext.modelValue.value[0], rootContext.by)
    else
      return compare(option, rootContext.modelValue.value!, rootContext.by)
  })
  if (index !== -1) {
    event?.preventDefault()

    // Bringing the checked item into the (internal) scroll viewport is safe — it
    // only scrolls the listbox container, never the page.
    virtualizer.value.scrollToIndex(index, { align: 'start' })
    requestAnimationFrame(() => {
      // A later value change under `keepFocusOnValueChange` has queued its own highlight.
      if (isStale?.())
        return
      const item = queryCheckedElement(parentEl.value)
      if (item) {
        const focus = event ? true : scroll ? undefined : false
        rootContext.changeHighlight(item, scroll, focus)
      }
    })
  }
  else if (scroll && isStale) {
    // `highlightFirstItem` under `keepFocusOnValueChange`, with a check for a later value change
    // before the deferred highlight.
    virtualizer.value.scrollToIndex(0)
    requestAnimationFrame(() => {
      const item = getItems().find(i => i.ref.dataset.disabled !== '')?.ref
      if (item && !isStale())
        rootContext.changeHighlight(item)
    })
  }
  else if (scroll) {
    rootContext.highlightFirstItem()
  }
  else {
    // Mount highlight with no checked item: highlight the first enabled item only,
    // mirroring the non-virtual path. `highlightFirstItem` is reserved for
    // user-driven PageUp/Home navigation, which focuses and scrolls.
    // A value cleared under `keepFocusOnValueChange` can find the list scrolled away from
    // the start, so bring the first options into the list's own viewport first.
    if (keepFocus)
      virtualizer.value.scrollToIndex(0)
    requestAnimationFrame(() => {
      const item = getItems().find(i => i.ref.dataset.disabled !== '')?.ref
      if (item && !isStale?.())
        rootContext.changeHighlight(item, false, false)
    })
  }
})

rootContext.virtualHighlightHook.on(({ value, focus }) => {
  const index = props.options.findIndex(option => compare(option, value, rootContext.by))
  if (index === -1)
    return
  virtualizer.value.scrollToIndex(index, { align: 'start' })
  requestAnimationFrame(() => {
    // Look the value up again, as the options may have changed since the scroll.
    // `getItems()` leaves out disabled rows, so a disabled item is never highlighted.
    const item = getItems().find(i => compare(i.value, value, rootContext.by))
    if (item)
      rootContext.changeHighlight(item.ref, true, focus)
  })
})

// Reset `search` 1 second after it was last updated
const search = refAutoReset('', 1000)
const optionsWithMetadata = computed(() => {
  const parseTextContent = (option: T) => {
    if (props.textContent)
      return props.textContent(option)
    else
      return option?.toString().toLowerCase()
  }

  return props.options.map((option, index) => ({
    index,
    textContent: parseTextContent(option),
  }))
})

function handleMultipleReplace(event: Event, intent: 'first' | 'last' | 'prev' | 'next') {
  if (!rootContext.firstValue?.value || !rootContext.multiple.value || !Array.isArray(rootContext.modelValue.value))
    return

  const collection = getItems().filter(i => i.ref.dataset.disabled !== '')
  const lastValue = collection.find(i => i.ref === rootContext.highlightedElement.value)?.value
  if (!lastValue)
    return

  let value: T[] | null = null
  switch (intent) {
    case 'prev':
    case 'next': {
      value = findValuesBetween(props.options, rootContext.firstValue.value as T, lastValue)
      break
    }
    case 'first': {
      value = findValuesBetween(props.options, rootContext.firstValue.value as T, props.options?.[0])
      break
    }
    case 'last': {
      value = findValuesBetween(props.options, rootContext.firstValue.value as T, props.options.at(-1)!)
      break
    }
  }
  rootContext.modelValue.value = value
}

rootContext.virtualKeydownHook.on((event) => {
  const isMetaKey = event.altKey || event.ctrlKey || event.metaKey
  const isTabKey = event.key === 'Tab' && !isMetaKey
  if (isTabKey)
    return

  let intent = MAP_KEY_TO_FOCUS_INTENT[event.key]

  // Meta + A, select all feature
  if (isMetaKey && event.key === 'a' && rootContext.multiple.value) {
    event.preventDefault()
    rootContext.modelValue.value = [...props.options]
    // purposely make the focus to last
    intent = 'last'
  }
  else if (event.shiftKey && intent) {
    handleMultipleReplace(event, intent)
  }

  if (['first', 'last'].includes(intent)) {
    event.preventDefault()

    const index = intent === 'first' ? 0 : props.options.length - 1
    virtualizer.value.scrollToIndex(index)
    requestAnimationFrame(() => {
      const items = getItems()
      const item = intent === 'first' ? items[0] : items.at(-1)
      if (item)
        rootContext.changeHighlight(item.ref)
    })
  }
  else if (!intent && !isMetaKey && event.key.length === 1) {
    search.value += event.key
    const currentIndex = Number(getActiveElement()?.getAttribute('data-index'))
    const currentMatch = optionsWithMetadata.value[currentIndex]?.textContent
    const filteredOptions = optionsWithMetadata.value.map(i => i.textContent ?? '')
    const next = getNextMatch(filteredOptions, search.value, currentMatch)

    const nextMatch = optionsWithMetadata.value.find(option => option.textContent === next)
    if (nextMatch) {
      virtualizer.value.scrollToIndex(nextMatch.index, { align: 'start' })
      requestAnimationFrame(() => {
        const item = parentEl.value.querySelector(`[data-index="${nextMatch.index}"]`)
        if (item instanceof HTMLElement)
          rootContext.changeHighlight(item)
      })
    }
  }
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
      :key="item.index"
    />
  </div>
</template>
