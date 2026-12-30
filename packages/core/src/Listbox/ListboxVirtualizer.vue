<script lang="ts">
export interface ListboxVirtualizerProps<T extends AcceptableValue = AcceptableValue> {
  /** List of items */
  options: T[]
  /** Number of items rendered outside the visible area */
  overscan?: number
  /** Estimated size (in px) of each item */
  estimateSize?: number | ((index: number) => number)
  /** Text content for each item to achieve type-ahead feature */
  textContent?: (option: T) => string
}
</script>

<script setup lang="ts" generic="T extends AcceptableValue = AcceptableValue">
import type { Range, VirtualItem, Virtualizer } from '@tanstack/vue-virtual'
import type { Ref, VNode } from 'vue'
import type { AcceptableValue } from '@/shared/types'
import { defaultRangeExtractor, elementScroll, useVirtualizer } from '@tanstack/vue-virtual'
import { useParentElement } from '@vueuse/core'
import { refAutoReset } from '@vueuse/shared'
import { cloneVNode, computed, Fragment, nextTick, shallowRef, useSlots, watch } from 'vue'
import { useCollection } from '@/Collection'
import { MAP_KEY_TO_FOCUS_INTENT } from '@/RovingFocus/utils'
import { findValuesBetween, getActiveElement } from '@/shared'
import { getNextMatch } from '@/shared/useTypeahead'
import { injectListboxRootContext } from './ListboxRoot.vue'
import { compare, isSelectAllShortcut, queryCheckedElement } from './utils'

const props = defineProps<ListboxVirtualizerProps<T>>()

defineSlots<{
  default?: (props: {
    option: T
    virtualizer: Virtualizer<HTMLElement, Element>
    virtualItem: VirtualItem
  }) => any
}>()

const slots = useSlots()
const rootContext = injectListboxRootContext()
const parentEl = useParentElement() as Ref<HTMLElement>
const { getItems } = useCollection<{ value: T }>()

// set virtual true when this component mounted
rootContext.isVirtual.value = true

const horizontal = computed(() => rootContext.orientation.value === 'horizontal')
const horizontalRtl = computed(() => horizontal.value && rootContext.dir.value === 'rtl')
// The virtualizer measures the border box of the scroll element, while the options scroll inside its
// borders. The end padding includes both borders, so that the last visible option isn't cut off.
const padding = computed(() => {
  const el = parentEl.value
  if (!el) {
    return { start: 0, end: 0 }
  }
  else {
    const styles = window.getComputedStyle(el)
    const width = (value: string) => Number.parseFloat(value) || 0
    if (horizontal.value) {
      return {
        start: Number.parseFloat(styles.paddingInlineStart || (horizontalRtl.value ? styles.paddingRight : styles.paddingLeft)),
        end: Number.parseFloat(styles.paddingInlineEnd || (horizontalRtl.value ? styles.paddingLeft : styles.paddingRight))
          + width(styles.borderLeftWidth) + width(styles.borderRightWidth),
      }
    }
    return {
      start: Number.parseFloat(styles.paddingBlockStart || styles.paddingTop),
      end: Number.parseFloat(styles.paddingBlockEnd || styles.paddingBottom)
        + width(styles.borderTopWidth) + width(styles.borderBottomWidth),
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
    get count() { return props.options.length },
    get horizontal() { return horizontal.value },
    get isRtl() { return horizontalRtl.value },
    scrollToFn(offset, options, instance) {
      // The virtualizer works in positive offsets, while scrollLeft is negative in RTL.
      if (horizontalRtl.value) {
        instance.scrollElement?.scrollTo?.({ left: -(offset + (options.adjustments ?? 0)), behavior: options.behavior })
      }
      else {
        elementScroll(offset, options, instance)
      }
    },
    estimateSize(index) {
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

const virtualizedItems = computed(() => virtualizer.value.getVirtualItems().map((item) => {
  const defaultNode = slots.default!({
    option: props.options[item.index],
    virtualizer: virtualizer.value,
    virtualItem: item,
  })[0]

  const targetNode = defaultNode.type === Fragment && Array.isArray(defaultNode.children)
    ? defaultNode.children.find(child => typeof (child as VNode).type !== 'symbol') as VNode
    : defaultNode

  return {
    item,
    is: cloneVNode(targetNode, {
      'key': `${item.key}`,
      'data-index': item.index,
      'aria-setsize': props.options.length,
      'aria-posinset': item.index + 1,
      'style': {
        position: 'absolute',
        top: 0,
        left: horizontalRtl.value ? undefined : 0,
        right: horizontalRtl.value ? 0 : undefined,
        transform: horizontal.value
          ? `translateX(${horizontalRtl.value ? -item.start : item.start}px)`
          : `translateY(${item.start}px)`,
        overflowAnchor: 'none',
      },
    }),
  }
}))

// The virtualizer takes the border box as the visible area, so a row that it scrolls to can end behind a
// scrollbar or the border. `scrollIntoView` would scroll the page too, so scroll only the list here.
function revealRow(row: HTMLElement) {
  const el = parentEl.value
  if (!el)
    return
  const view = el.getBoundingClientRect()
  const rect = row.getBoundingClientRect()
  // The rects include a transform, such as the scale of an opening animation. The scroll offset doesn't.
  const distance = (rowStart: number, rowEnd: number, viewStart: number, viewSize: number, scale: number) => {
    const start = (rowStart - viewStart) / scale
    const end = (rowEnd - viewStart) / scale - viewSize
    // A row larger than the view keeps its start visible.
    return start < 0 ? start : Math.max(0, Math.min(start, end))
  }
  if (horizontal.value) {
    const scale = view.width / el.offsetWidth || 1
    el.scrollLeft += horizontalRtl.value
      ? -distance(-rect.right, -rect.left, -(view.left + (el.clientLeft + el.clientWidth) * scale), el.clientWidth, scale)
      : distance(rect.left, rect.right, view.left + el.clientLeft * scale, el.clientWidth, scale)
  }
  else {
    const scale = view.height / el.offsetHeight || 1
    el.scrollTop += distance(rect.top, rect.bottom, view.top + el.clientTop * scale, el.clientHeight, scale)
  }
}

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
    // only scrolls the listbox container, never the page. `'auto'` scrolls only as far as needed,
    // like the `scrollIntoView({ block: 'nearest' })` of a non-virtual list.
    virtualizer.value.scrollToIndex(index, { align: 'auto' })
    requestAnimationFrame(() => {
      // A later value change under `keepFocusOnValueChange` has queued its own highlight.
      if (isStale?.())
        return
      const item = queryCheckedElement(parentEl.value)
      if (item) {
        const focus = event ? true : scroll ? undefined : false
        if (!scroll)
          revealRow(item)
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
  if (rootContext.firstValue?.value === undefined || !rootContext.multiple.value || !Array.isArray(rootContext.modelValue.value))
    return

  const collection = getItems().filter(i => i.ref.dataset.disabled !== '')
  const lastValue = collection.find(i => i.ref === rootContext.highlightedElement.value)?.value
  if (lastValue === undefined)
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
  if (!rootContext.exceedsMax(value ?? []))
    rootContext.modelValue.value = value
}

rootContext.virtualKeydownHook.on((event) => {
  const isMetaKey = event.altKey || event.ctrlKey || event.metaKey
  const isTabKey = event.key === 'Tab' && !isMetaKey
  if (isTabKey)
    return

  let intent = MAP_KEY_TO_FOCUS_INTENT[event.key]

  // Meta + A, select all feature
  if (isSelectAllShortcut(event) && rootContext.multiple.value) {
    event.preventDefault()
    if (!rootContext.exceedsMax([...props.options]))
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
    const currentMatch = optionsWithMetadata.value[currentIndex].textContent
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
      width: horizontal ? `${virtualizer.getTotalSize()}px` : '100%',
      height: horizontal ? '100%' : `${virtualizer.getTotalSize()}px`,
    }"
  >
    <component
      :is="is"
      v-for="{ is, item } in virtualizedItems"
      :key="item.index"
    />
  </div>
</template>
