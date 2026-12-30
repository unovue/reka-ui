<script lang="ts">
export interface ListboxVirtualizerProps<T extends AcceptableValue = AcceptableValue> extends /* @vue-ignore */ PrimitiveHTMLAttributes {
  /**
   * List of items, or, with `grouped`, groups of items (`{ label, options, disabled? }`).
   * Groups are flattened to rows: a header row rendered by the `group` slot, then
   * the group's options. Each option is the value of the item the default slot renders.
   */
  options: T[] | VirtualGroup<T>[]
  /** When `true`, `options` holds groups (`VirtualGroup`) rather than options. */
  grouped?: boolean
  /** Number of items rendered outside the visible area */
  overscan?: number
  /** Estimated size (in px) of each item. A function receives the row index (group header rows included). */
  estimateSize?: number | ((index: number) => number)
  /** Text content for each item, used by typeahead and by a `ListboxRoot` `filter` (both otherwise use the option's string form). Required for object options. */
  textContent?: (option: T) => string
}
</script>

<script setup lang="ts" generic="T extends AcceptableValue = AcceptableValue">
import type { VirtualItem, Virtualizer } from '@tanstack/vue-virtual'
import type { Ref } from 'vue'
import type { VirtualGroup } from './useListVirtualizer'
import type { PrimitiveHTMLAttributes } from '@/Primitive'
import type { AcceptableValue } from '@/shared/types'
import { useParentElement } from '@vueuse/core'
import { refAutoReset } from '@vueuse/shared'
import { nextTick, onUnmounted, shallowRef, useSlots, watch, watchSyncEffect } from 'vue'
import { useCollection } from '@/Collection'
import { findValuesBetween, getActiveElement, useForwardElement, useId } from '@/shared'
import { isDisabledItem } from '@/shared/isDisabledItem'
import { injectListboxRootContext } from './ListboxRoot.vue'
import { useListVirtualizer } from './useListVirtualizer'
import { compare, isSelectAllShortcut, queryCheckedElement } from './utils'

const props = defineProps<ListboxVirtualizerProps<T>>()

defineSlots<{
  default?: (props: {
    option: T
    virtualizer: Virtualizer<HTMLElement, Element>
    virtualItem: VirtualItem
  }) => any
  /** A group header row, when `options` holds groups. */
  group?: (props: {
    group: VirtualGroup<T>
    virtualItem: VirtualItem
  }) => any
}>()

const slots = useSlots()
const rootContext = injectListboxRootContext()
const parentEl = useParentElement() as Ref<HTMLElement>
const { getItems } = useCollection<{ value: T }>()

// set virtual true when this component mounted
rootContext.isVirtual.value = true

// The root's `filter` (#2824 item 7) applies to `options`, not to the rendered
// rows: a filtered-out option takes no virtual index, is not counted in
// `aria-setsize`, and is skipped by navigation, typeahead and select-all. A
// group left with no matching option is dropped.
let hasWarnedTextContent = false
// The row index the highlighted option moved to, until its row there has the highlight (#3229).
let movedRow: number | undefined
const movedVersion = shallowRef(0)
const list = useListVirtualizer<T>({
  options: () => props.options,
  grouped: () => props.grouped,
  filter: () => {
    if (!rootContext.isFilterActive.value)
      return undefined
    return (option, text) => {
      if (process.env.NODE_ENV !== 'production' && !props.textContent && !hasWarnedTextContent && option !== null && typeof option === 'object') {
        hasWarnedTextContent = true
        console.warn('[reka-ui] ListboxVirtualizer: pass `textContent` to filter object options.')
      }
      return rootContext.filterOption(option, text)
    }
  },
  textContent: () => props.textContent,
  estimateSize: () => props.estimateSize,
  overscan: () => props.overscan,
  horizontal: () => rootContext.orientation.value === 'horizontal',
  rtl: () => rootContext.dir.value === 'rtl',
  scrollElement: parentEl,
  idPrefix: useId(undefined, 'reka-listbox-virtualizer'),
  // Keep the highlighted row mounted (#3211), or the row its option moved to (#3229).
  keepMounted: () => {
    void movedVersion.value
    return () => {
      if (movedRow !== undefined)
        return movedRow
      const highlighted = rootContext.highlightedElement.value
      return highlighted?.isConnected ? Number(highlighted.dataset.index) : Number.NaN
    }
  },
})
const { options, virtualizer } = list

// Rows are keyed by index, so the row of a removed, moved or replaced option
// stays for another option. The highlight belongs to its option: before the
// rows re-render, it follows the option to its new row, and leaves when the
// option does (#3229).
watch(options, (current) => {
  const element = rootContext.highlightedElement.value
  const highlighted = element && getItems(true).find(i => i.ref === element)
  if (!highlighted)
    return
  const { value } = highlighted
  const currentRow = movedRow ?? Number(element.dataset.index)
  // The row the option had now holds (the rows already follow the new options).
  const rowNow = list.rows.value[currentRow]
  if (rowNow?.type === 'option' && compare(rowNow.option, value, rootContext.by))
    return

  const index = current.findIndex(option => compare(option, value, rootContext.by))
  if (index === -1) {
    movedRow = undefined
    rootContext.highlightedElement.value = null
    return
  }

  // The row of the new index is mounted in the coming render, and then takes the highlight.
  // The focus goes with it when the previous row has it, without scrolling the list.
  const row = list.rowIndexOfOption(index)
  const hadFocus = !!element.contains(getActiveElement())
  movedRow = row
  movedVersion.value++
  nextTick(() => {
    if (movedRow !== row)
      return
    movedRow = undefined
    // The highlight was cleared or changed after the move was queued, for example when the focus left the list.
    if (rootContext.highlightedElement.value !== element)
      return
    const rowElement = parentEl.value?.querySelector<HTMLElement>(`[data-index="${row}"]`)
    if (!rowElement) {
      rootContext.highlightedElement.value = null
      return
    }
    rootContext.changeHighlight(rowElement, false, false)
    if (hadFocus)
      rowElement.focus({ preventScroll: true })
  })
})
watchSyncEffect(() => {
  rootContext.virtualFilterCount.value = options.value.length
})
onUnmounted(() => {
  rootContext.virtualFilterCount.value = undefined
})

const virtualizedItems = list.renderRows(slots as any)

rootContext.virtualFocusHook.on(({ event, scroll, keepFocus, isStale }) => {
  // `scroll` is `false` only for the initial mount highlight. There we set the
  // roving-tabindex target without focusing or scrolling, so a virtualized
  // Listbox below the fold doesn't pull the page to it on load. User-driven
  // highlights (keyboard, typeahead, select) keep scrolling as before.
  const getIndex = () => options.value.findIndex((option) => {
    if (Array.isArray(rootContext.modelValue.value))
      return compare(option, rootContext.modelValue.value[0], rootContext.by)
    else
      return compare(option, rootContext.modelValue.value!, rootContext.by)
  })
  const index = getIndex()
  if (index !== -1) {
    event?.preventDefault()

    // Bringing the checked item into the (internal) scroll viewport is safe — it
    // only scrolls the listbox container, never the page. `'auto'` scrolls only as far as needed,
    // like the `scrollIntoView({ block: 'nearest' })` of a non-virtual list.
    list.scrollToOption(index, 'auto')
    requestAnimationFrame(() => {
      // A later value change under `keepFocusOnValueChange` has queued its own highlight.
      if (isStale?.())
        return
      const item = queryCheckedElement(parentEl.value)
      if (item) {
        const focus = event ? true : scroll ? undefined : false
        // With several values, the first checked row can be another one. The options may have changed since the scroll.
        const row = scroll ? undefined : parentEl.value?.querySelector<HTMLElement>(`[data-index="${list.rowIndexOfOption(getIndex())}"]`)
        if (row)
          list.revealRow(row)
        rootContext.changeHighlight(item, scroll, focus)
      }
    })
  }
  else if (scroll && isStale) {
    // `highlightFirstItem` under `keepFocusOnValueChange`, with a check for a later value change
    // before the deferred highlight.
    list.scrollToOption(0)
    requestAnimationFrame(() => {
      const item = getItems().find(i => !isDisabledItem(i.ref))?.ref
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
      list.scrollToOption(0)
    requestAnimationFrame(() => {
      const item = getItems().find(i => !isDisabledItem(i.ref))?.ref
      if (item && !isStale?.())
        rootContext.changeHighlight(item, false, false)
    })
  }
})

rootContext.virtualHighlightHook.on(({ value, focus }) => {
  const index = options.value.findIndex(option => compare(option, value, rootContext.by))
  if (index === -1)
    return
  list.scrollToOption(index, 'start')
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

function handleMultipleReplace(event: Event, intent: 'first' | 'last' | 'prev' | 'next') {
  if (rootContext.firstValue?.value === undefined || !rootContext.multiple.value || !Array.isArray(rootContext.modelValue.value))
    return

  const collection = getItems().filter(i => !isDisabledItem(i.ref))
  const lastValue = collection.find(i => i.ref === rootContext.highlightedElement.value)?.value
  if (lastValue === undefined)
    return

  const end = intent === 'first' ? options.value[0] : intent === 'last' ? options.value.at(-1)! : lastValue
  const range = findValuesBetween(options.value, rootContext.firstValue.value as T, end, rootContext.by)
  const isDisabled = list.createDisabledLookup(slots as any)
  const value = range.filter(option => !isDisabled(option as T))
  // The option the range starts from is gone, for example filtered out.
  if (value.length)
    rootContext.modelValue.value = value
}

rootContext.virtualKeydownHook.on(({ event, intent: resolvedIntent }) => {
  const isMetaKey = event.altKey || event.ctrlKey || event.metaKey
  const isTabKey = event.key === 'Tab' && !isMetaKey
  if (isTabKey)
    return

  // The root resolved the intent (the `getNavigationIntent` override
  // included); a `null` intent is never re-derived from `event.key`, so an
  // opted-out key does not move and a custom mapping is honoured.
  let intent: 'first' | 'last' | 'prev' | 'next' | undefined = resolvedIntent ?? undefined

  // Meta + A, select all feature
  if (isSelectAllShortcut(event) && rootContext.multiple.value) {
    event.preventDefault()
    const isDisabled = list.createDisabledLookup(slots as any)
    rootContext.modelValue.value = options.value.filter(option => !isDisabled(option as T))
    // purposely make the focus to last
    intent = 'last'
  }
  else if (event.shiftKey && intent) {
    handleMultipleReplace(event, intent)
  }

  if (intent === 'first' || intent === 'last') {
    event.preventDefault()

    list.scrollToOption(intent === 'first' ? 0 : options.value.length - 1)
    requestAnimationFrame(() => {
      const items = getItems()
      const item = intent === 'first' ? items[0] : items.at(-1)
      if (item)
        rootContext.changeHighlight(item.ref)
    })
  }
  // Typeahead only for a printable character (not `Shift`, `Home`, …).
  else if (!intent && !isMetaKey && event.key.length === 1) {
    search.value += event.key
    const next = list.getTypeaheadMatch(search.value, list.optionIndexOfElement(getActiveElement()))
    if (next !== undefined) {
      const rowIndex = list.scrollToOption(next, 'start')
      requestAnimationFrame(() => {
        const item = parentEl.value.querySelector(`[data-index="${rowIndex}"]`)
        if (item instanceof HTMLElement)
          rootContext.changeHighlight(item)
      })
    }
  }
})

const { forwardRef, expose } = useForwardElement()
defineExpose(expose)
</script>

<template>
  <div
    :ref="forwardRef"
    data-reka-virtualizer
    :style="{
      position: 'relative',
      width: rootContext.orientation.value === 'horizontal' ? `${virtualizer.getTotalSize()}px` : '100%',
      height: rootContext.orientation.value === 'horizontal' ? '100%' : `${virtualizer.getTotalSize()}px`,
    }"
  >
    <component
      :is="is"
      v-for="{ is, item } in virtualizedItems"
      :key="item.index"
    />
  </div>
</template>
