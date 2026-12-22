<script lang="ts">
import type { SelectionSelector as SelectionSelectorType } from './selectionSelector'
import type { PrimitiveProps } from '@/Primitive'
import type { KeyedSelector } from '@/shared/createKeyedSelector'
import type { AcceptableValue, DataOrientation, Direction, FormFieldProps } from '@/shared/types'
import { usePrimitiveElement } from '@/Primitive'
import { getFocusIntent } from '@/RovingFocus/utils'
import { createRekaContext, findValuesBetween, getActiveElement, useDirection, useFormControl, useKbd, useTypeahead } from '@/shared'
import { Primitive } from '..'

type ListboxRootContext<T> = {
  modelValue: Ref<T | Array<T> | undefined>
  onValueChange: (val: T) => boolean
  onSelection: (element: HTMLElement, select: () => boolean) => void
  multiple: Ref<boolean>
  max: Ref<number>
  exceedsMax: (values: Array<T>) => boolean
  orientation: Ref<DataOrientation>
  dir: Ref<Direction>
  disabled: Ref<boolean>
  highlightOnHover: Ref<boolean>
  loop: Ref<boolean>
  highlightedElement: Ref<HTMLElement | null>
  /** `highlightedElement` as a keyed selector: an item reads its own cell, so a highlight move re-renders two items. */
  highlight?: KeyedSelector<HTMLElement>
  /** The selection as a keyed selector: an item reads its own cell instead of comparing against the whole model. */
  selection?: SelectionSelectorType<T>
  isVirtual: Ref<boolean>
  virtualFocusHook: EventHook<{ event?: Event, scroll: boolean, keepFocus?: boolean, isStale?: () => boolean }>
  virtualKeydownHook: EventHook<KeyboardEvent>
  virtualHighlightHook: EventHook<{ value: any, focus?: boolean }>
  by?: string | ((a: T, b: T) => boolean)
  firstValue?: Ref<T | undefined>
  selectionBehavior?: Ref<'toggle' | 'replace'>

  focusable: Ref<boolean>
  /** The filter input that keeps Home and End for the text cursor (`homeEndMovesCaret`) */
  homeEndElement: Ref<HTMLElement | undefined>

  onLeave: (event: Event) => void
  onEnter: (event: Event) => void
  changeHighlight: (el: HTMLElement, scrollIntoView?: boolean, focus?: boolean) => void
  onKeydownNavigation: (event: KeyboardEvent) => void
  onKeydownEnter: (event: KeyboardEvent) => void
  onKeydownTypeAhead: (event: KeyboardEvent) => void
  onCompositionStart: () => void
  onCompositionEnd: () => void
  highlightFirstItem: () => void
}

export const [injectListboxRootContext, provideListboxRootContext]
  = createRekaContext<ListboxRootContext<AcceptableValue>>('ListboxRoot')

/** Controls highlight scrolling while a parent composite is being positioned. */
type ListboxHighlightScrollContext = {
  suppressHighlightScroll: Readonly<Ref<boolean>>
  onHighlightScrollRequest: (scroll: (() => void) | undefined) => void
}

export const [injectListboxHighlightScrollContext, provideListboxHighlightScrollContext]
  = createRekaContext<ListboxHighlightScrollContext>('ListboxHighlightScroll')

export interface ListboxHighlightItemOptions {
  /**
   * Whether to move focus to the highlighted item.
   * @defaultValue true
   */
  focus?: boolean
}

export interface ListboxRootProps<T = AcceptableValue> extends PrimitiveProps, FormFieldProps {
  /** The controlled value of the listbox. Can be binded with `v-model`. */
  modelValue?: T | Array<T>
  /** The value of the listbox when initially rendered. Use when you do not need to control the state of the Listbox */
  defaultValue?: T | Array<T>
  /** Whether multiple options can be selected or not. */
  multiple?: boolean
  /**
   * Maximum number of options the user can select. Only applies when `multiple` is `true`.
   * A selection that would go over it (click, <kbd>Enter</kbd>, range or select-all) is blocked
   * and emits `invalid`. `0` means no limit. It does not clamp a `modelValue` set programmatically.
   *
   * @defaultValue 0
   */
  max?: number
  /** The orientation of the listbox. <br>Mainly so arrow navigation is done accordingly (left & right vs. up & down) */
  orientation?: DataOrientation
  /** The reading direction of the listbox when applicable. <br> If omitted, inherits globally from `ConfigProvider` or assumes LTR (left-to-right) reading mode. */
  dir?: Direction
  /** When `true`, prevents the user from interacting with listbox */
  disabled?: boolean
  /**
   * How multiple selection should behave in the collection.
   * @defaultValue 'toggle'
   */
  selectionBehavior?: 'toggle' | 'replace'
  /** When `true`, hover over item will trigger highlight */
  highlightOnHover?: boolean
  /** When `true`, keyboard navigation will loop from last item to first, and vice versa. */
  loop?: boolean
  /** Use this to compare objects by a particular field, or pass your own comparison function for complete control over how objects are compared. */
  by?: string | ((a: T, b: T) => boolean)
  /**
   * When `true`, a programmatic `modelValue` change made while focus is outside the listbox
   * (e.g. on a text input) highlights the selected item without focusing it or scrolling the
   * page to it, so focus stays where it is. A virtualized list still scrolls its own viewport
   * to the item. When focus is already inside the listbox, focus follows the new highlight as
   * usual. User interaction (click, keyboard, typeahead) is not affected.
   * @defaultValue false
   */
  keepFocusOnValueChange?: boolean
}

export type ListboxRootEmits<T = AcceptableValue> = {
  /** Event handler called when the value changes. */
  'update:modelValue': [value: T]
  /** Event handler when highlighted element changes. */
  'highlight': [payload: { ref: HTMLElement, value: T } | undefined]
  /** Event handler called when container is being focused. Can be prevented. */
  'entryFocus': [event: CustomEvent]
  /** Event handler called when the mouse leave the container */
  'leave': [event: Event]
  /** Event handler called when a selection is blocked because it would go over `max`. The payload is the first value over the limit. */
  'invalid': [payload: T]
}
</script>

<script setup lang="ts" generic="T extends AcceptableValue = AcceptableValue">
import type { EventHook } from '@vueuse/core'
import type { Ref } from 'vue'
import { createEventHook, useVModel } from '@vueuse/core'
import { isClient } from '@vueuse/shared'
import { nextTick, ref, toRefs, watch } from 'vue'
import { useCollection } from '@/Collection'
import { createKeyedSelector } from '@/shared/createKeyedSelector'
import { useLazySlotProps } from '@/shared/lazySlotProps'
import { useAgentRegistration } from '@/shared/useAgentRegistration'
import { VisuallyHiddenInput } from '@/VisuallyHidden'
import { SelectionSelector } from './selectionSelector'
import { compare } from './utils'

const props = withDefaults(defineProps<ListboxRootProps>(), {
  max: 0,
  selectionBehavior: 'toggle',
  orientation: 'vertical',
})
const emits = defineEmits<ListboxRootEmits>()

defineSlots<{
  default?: (props: {
    /** Current active value */
    modelValue: typeof modelValue.value
  }) => any
}>()

const { multiple, max, highlightOnHover, loop, orientation, disabled, selectionBehavior, dir: propDir } = toRefs(props)
const { getItems, getItem } = useCollection<{ value: T }>({ isProvider: true })
const { handleTypeaheadSearch } = useTypeahead()
const { primitiveElement, currentElement } = usePrimitiveElement()
const kbd = useKbd()
const dir = useDirection(propDir)
const highlightScrollContext = injectListboxHighlightScrollContext(null)

// Prevent nested Listbox roots from inheriting this root's scroll coordination.
provideListboxHighlightScrollContext({
  suppressHighlightScroll: ref(false),
  onHighlightScrollRequest: () => {},
})

const isFormControl = useFormControl(currentElement)

const firstValue = ref<T>()
const isUserAction = ref(false)
const focusable = ref(true)
const homeEndElement = ref<HTMLElement>()
const modelValue = useVModel(props, 'modelValue', emits, {
  defaultValue: props.defaultValue ?? (multiple.value ? [] : undefined),
  passive: (props.modelValue === undefined) as false,
  deep: true,
}) as Ref<T | T[] | undefined>

const selection = new SelectionSelector<T>(() => modelValue.value, props.by)

// Read when a consumer slot uses it, not when the slot is rendered: the slot is rendered by this
// root's element, and a model read there re-renders it, and through it every item, on each selection.
const slotProps = useLazySlotProps({ modelValue: () => modelValue.value })

// Blocks a multiple selection that would go over `max`, emitting `invalid` with the first value
// over the limit. Returns `true` when the selection is blocked.
function exceedsMax(values: Array<T | AcceptableValue>) {
  if (!multiple.value || !max.value || values.length <= max.value)
    return false
  emits('invalid', values[max.value] as T)
  return true
}

function onValueChange(val: T) {
  if (props.multiple) {
    const modelArray = Array.isArray(modelValue.value) ? [...modelValue.value] : []
    const index = modelArray.findIndex(i => compare(i, val, props.by))
    // Check before flagging a user action: a blocked selection changes nothing, so the flag
    // would never be released and later programmatic changes would skip the highlight.
    if (props.selectionBehavior === 'toggle' && index === -1 && exceedsMax([...modelArray, val]))
      return false
    isUserAction.value = true
    if (props.selectionBehavior === 'toggle') {
      if (index === -1) {
        modelArray.push(val)
      }
      else {
        modelArray.splice(index, 1)
      }
      modelValue.value = modelArray
    }
    else {
      modelValue.value = [val]
      firstValue.value = val
    }
  }
  else {
    isUserAction.value = true
    if (props.selectionBehavior === 'toggle') {
      if (compare(modelValue.value, val, props.by))
        modelValue.value = undefined
      else
        modelValue.value = val
    }
    else {
      modelValue.value = val
    }
  }
  setTimeout(() => {
    isUserAction.value = false
  }, 1)

  return true
}

const highlightedElement = ref<HTMLElement | null>(null)
const highlight = createKeyedSelector<HTMLElement>(() => highlightedElement.value)
const previousElement = ref<HTMLElement | null>(null)
const isVirtual = ref(false)
const isComposing = ref(false)
type SelectionRecoveryCandidate = { ref: HTMLElement, value: T }
type SelectionRecovery = {
  token: number
  selectedElement: HTMLElement
  candidates: SelectionRecoveryCandidate[]
  activeElement: Element | null
}
let selectionRecoveryToken = 0
let pendingSelectionRecovery: SelectionRecovery | undefined
const virtualFocusHook = createEventHook<{ event?: Event, scroll: boolean, keepFocus?: boolean, isStale?: () => boolean }>()
const virtualKeydownHook = createEventHook<KeyboardEvent>()
const virtualHighlightHook = createEventHook<{ value: T, focus?: boolean }>()

function getCollectionItem() {
  // `getItems()` already leaves the disabled items out.
  return getItems().map(i => i.ref)
}

function changeHighlight(el: HTMLElement, scrollIntoView = true, focus?: boolean) {
  if (!el)
    return

  highlightedElement.value = el
  const suppressHighlightScroll = highlightScrollContext?.suppressHighlightScroll.value ?? false
  if (focus ?? focusable.value) {
    if (suppressHighlightScroll)
      highlightedElement.value.focus({ preventScroll: true })
    else
      highlightedElement.value.focus()
  }

  if (suppressHighlightScroll) {
    highlightScrollContext?.onHighlightScrollRequest(scrollIntoView
      ? () => {
          const element = highlightedElement.value
          if (element?.isConnected)
            element.scrollIntoView({ block: 'nearest' })
        }
      : undefined)
  }
  else if (scrollIntoView) {
    highlightedElement.value.scrollIntoView({ block: 'nearest' })
  }

  const highlightedItem = getItem(el)
  emits('highlight', highlightedItem)
}

function cancelSelectionRecovery() {
  selectionRecoveryToken++
  pendingSelectionRecovery = undefined
}

function recoverSelectionFocus(token: number) {
  if (selectionRecoveryToken !== token)
    return

  const recovery = pendingSelectionRecovery
  if (!recovery || recovery.token !== token)
    return

  pendingSelectionRecovery = undefined

  const root = currentElement.value
  const activeElement = getActiveElement()
  // The selection-specific token and the captured focus owner are required in
  // addition to `body`: body by itself is not permission to steal focus.
  const focusWasLostWithRemoval = !activeElement || activeElement === document.body || activeElement === document.documentElement
  const focusOwnerWasCaptured = !!recovery.activeElement && recovery.selectedElement.contains(recovery.activeElement)
  if (
    isVirtual.value
    || disabled.value
    || !focusable.value
    || !root?.isConnected
    || !focusWasLostWithRemoval
    || !focusOwnerWasCaptured
    || recovery.selectedElement.isConnected
    || (highlightedElement.value && highlightedElement.value !== recovery.selectedElement)
  ) {
    return
  }

  const currentItems = getItems()
  const selectedIndex = recovery.candidates.findIndex(candidate => candidate.ref === recovery.selectedElement)
  if (selectedIndex === -1)
    return

  if (previousElement.value === recovery.selectedElement || !previousElement.value?.isConnected)
    previousElement.value = null

  const findSurvivingItem = (candidate: SelectionRecoveryCandidate) => {
    const item = currentItems.find(current => compare(current.value, candidate.value, props.by))
    return item?.ref.isConnected ? item : undefined
  }

  const candidates = [
    ...recovery.candidates.slice(selectedIndex + 1),
    ...recovery.candidates.slice(0, selectedIndex).reverse(),
  ]
  let target: SelectionRecoveryCandidate | undefined
  for (const candidate of candidates) {
    const item = findSurvivingItem(candidate)
    if (item) {
      target = item
      break
    }
  }
  if (target)
    changeHighlight(target.ref)
}

function onSelection(element: HTMLElement, select: () => boolean) {
  const token = ++selectionRecoveryToken
  pendingSelectionRecovery = undefined

  const activeElement = getActiveElement()
  const wasFocused = !!activeElement && element.contains(activeElement)
  const candidates = wasFocused && !isVirtual.value && !disabled.value && focusable.value && element?.isConnected
    ? getItems(true)
    : []
  const recovery = wasFocused && candidates.some(candidate => candidate.ref === element)
    ? {
        token,
        selectedElement: element,
        candidates: candidates.map(candidate => ({ ref: candidate.ref, value: candidate.value })),
        activeElement,
      }
    : undefined

  if (!select()) {
    // A blocked max selection still highlighted the attempted item before focus recovery
    // was introduced. Preserve that behavior without creating a recovery callback.
    if (selectionRecoveryToken === token) {
      pendingSelectionRecovery = undefined
      changeHighlight(element)
    }
    return
  }

  // A synchronous consumer callback may trigger another selection. The newer interaction
  // owns the token and any pending recovery it created.
  if (selectionRecoveryToken !== token)
    return

  // A controlled consumer may intentionally move focus while handling the model update.
  // Preserve that ownership instead of re-focusing the item as part of the selection flow.
  const focusMoved = getActiveElement() !== activeElement
  if (!focusMoved)
    changeHighlight(element)

  if (recovery && !focusMoved && selectionRecoveryToken === token) {
    pendingSelectionRecovery = recovery
    nextTick(() => recoverSelectionFocus(token))
  }
}

function highlightItem(value: T, options: ListboxHighlightItemOptions = {}) {
  // `undefined` keeps the default: focus the item unless focus belongs to a filter input.
  const focus = options.focus === false ? false : undefined
  if (isVirtual.value) {
    virtualHighlightHook.trigger({ value, focus })
  }
  else {
    const item = getItems().find(i => compare(i.value, value, props.by))
    if (item)
      changeHighlight(item.ref, true, focus)
  }
}

function onKeydownEnter(event: KeyboardEvent) {
  if (highlightedElement.value && highlightedElement.value.isConnected) {
    // Modifier combos (e.g. Ctrl+Enter) are not handled here —
    // let them bubble so parent listeners can react (e.g. submit a form).
    if (event.ctrlKey || event.metaKey || event.altKey)
      return

    event.preventDefault()
    event.stopPropagation()

    if (!isComposing.value) {
      highlightedElement.value.click()
    }
  }
}

function onKeydownTypeAhead(event: KeyboardEvent) {
  if (!focusable.value)
    return
  isUserAction.value = true
  if (isVirtual.value) {
    virtualKeydownHook.trigger(event)
  }
  else {
    const isMetaKey = event.altKey || event.ctrlKey || event.metaKey

    if (isMetaKey && event.key === 'a' && multiple.value) {
      const collection = getItems()
      const values = collection.map(i => i.value)
      event.preventDefault()
      if (!exceedsMax(values))
        modelValue.value = [...values]
      const lastItem = collection.at(-1)
      if (lastItem)
        changeHighlight(lastItem.ref)
    }
    else if (!isMetaKey && event.key.length === 1) {
      const el = handleTypeaheadSearch(event.key, getItems())
      if (el)
        changeHighlight(el)
    }
  }
  setTimeout(() => {
    isUserAction.value = false
  }, 1)
}

function onCompositionStart() {
  isComposing.value = true
}
function onCompositionEnd() {
  nextTick(() => {
    isComposing.value = false
  })
}

function highlightFirstItem() {
  nextTick(() => {
    const event = new KeyboardEvent('keydown', { key: 'PageUp' })
    onKeydownNavigation(event)
  })
}

function onLeave(event: Event) {
  cancelSelectionRecovery()
  const el = highlightedElement.value

  if ((el as Node)?.isConnected) {
    previousElement.value = el
  }

  highlightedElement.value = null
  emits('leave', event)
}

async function onFocusOut(event: FocusEvent) {
  const target = (event.relatedTarget || event.target) as HTMLElement | null
  await nextTick()
  const root = currentElement.value
  // A removed row loses the focus without a related target. The focus did not leave when a
  // virtualized list has given it to the new row of the highlighted option by now.
  if (highlightedElement.value && root && !root.contains(target) && !root.contains(getActiveElement()))
    onLeave(event)
}

function onEnter(event: Event) {
  cancelSelectionRecovery()
  const entryFocusEvent = new CustomEvent('listbox.entryFocus', { bubbles: false, cancelable: true })
  event.currentTarget?.dispatchEvent(entryFocusEvent)
  emits('entryFocus', entryFocusEvent)

  if (entryFocusEvent.defaultPrevented)
    return

  if (previousElement.value) {
    changeHighlight(previousElement.value)
  }
  else {
    const el = getCollectionItem()?.[0]
    changeHighlight(el)
  }
}

function isAtVirtualBoundary(intent: 'prev' | 'next') {
  // A virtualized list only renders a window of items. Only wrap when that
  // window reaches the end of the full options list; any rendered items past
  // the highlighted one are disabled.
  const rendered = getItems(true).map(i => i.ref)
  const edge = intent === 'next' ? rendered.at(-1) : rendered[0]
  if (!edge)
    return false
  const position = Number(edge.getAttribute('aria-posinset'))
  const size = Number(edge.getAttribute('aria-setsize'))
  return intent === 'next' ? position === size : position === 1
}

function onKeydownNavigation(event: KeyboardEvent) {
  const intent = getFocusIntent(event, orientation.value, dir.value)
  if (!intent)
    return

  let collection = getCollectionItem()
  if (highlightedElement.value) {
    if (intent === 'last') {
      collection.reverse()
    }
    else if (intent === 'prev' || intent === 'next') {
      if (intent === 'prev')
        collection.reverse()

      const currentIndex = collection.indexOf(highlightedElement.value)
      const shouldLoop = loop.value && currentIndex === collection.length - 1
      if (shouldLoop && isVirtual.value) {
        if (isAtVirtualBoundary(intent)) {
          // Let the virtualizer scroll to and highlight the opposite end.
          const key = intent === 'next' ? kbd.HOME : kbd.END
          return virtualKeydownHook.trigger(new KeyboardEvent('keydown', { key, shiftKey: event.shiftKey }))
        }
        collection = []
      }
      else {
        collection = shouldLoop ? collection.slice(0, 1) : collection.slice(currentIndex + 1)
      }
    }
    handleMultipleReplace(event, collection[0])
  }

  if (collection.length) {
    const index = !highlightedElement.value && intent === 'prev' ? collection.length - 1 : 0
    changeHighlight(collection[index])
  }

  if (isVirtual.value)
    return virtualKeydownHook.trigger(event)
}

function handleMultipleReplace(event: KeyboardEvent, targetEl: HTMLElement) {
  if (isVirtual.value || props.selectionBehavior !== 'replace' || !multiple.value || !Array.isArray(modelValue.value))
    return
  const isMetaKey = event.altKey || event.ctrlKey || event.metaKey
  if (isMetaKey && !event.shiftKey)
    return

  if (event.shiftKey) {
    const collection = getItems().filter(i => i.ref.dataset.disabled !== '')
    let lastValue = collection.find(i => i.ref === targetEl)?.value

    if (event.key === kbd.END)
      lastValue = collection.at(-1)?.value
    else if (event.key === kbd.HOME)
      lastValue = collection[0]?.value

    if (!lastValue || !firstValue.value)
      return

    const values = findValuesBetween(collection.map(i => i.value), firstValue.value, lastValue)
    if (!exceedsMax(values))
      modelValue.value = values
  }
}

function highlightSelected(event?: Event, scroll = true) {
  return highlightSelectedItem(event, scroll, false)
}

// `keepFocus` is set for a programmatic value change under `keepFocusOnValueChange` while focus
// is outside the listbox. It implies `scroll` is `false`. `isStale` is set under
// `keepFocusOnValueChange`, and is `true` once a later value change has queued its own highlight.
async function highlightSelectedItem(event: Event | undefined, scroll: boolean, keepFocus: boolean, isStale?: () => boolean) {
  // highlightSelected is called inside a watch with immediate set to true.
  // This results in code execution during SSR.
  // Ensure this code only runs in a browser environment, since it performs
  // DOM-only side effects (focus, scrollIntoView, synthetic KeyboardEvent).
  if (!isClient)
    return
  await nextTick()
  if (isStale?.())
    return
  if (isVirtual.value) {
    // Trigger on nextTick for Virtualizer to be mounted.
    // `scroll` is `false` on the initial mount highlight, so the virtualizer sets
    // its roving-tabindex target without focusing/scrolling — otherwise a
    // virtualized Listbox below the fold would pull the page to it on load.
    virtualFocusHook.trigger({ event, scroll, keepFocus, isStale })
  }
  else {
    const collection = getCollectionItem()
    const item = collection.find(i => i.dataset.state === 'checked')
    // On the initial (mount) highlight we only set the roving-tabindex target.
    // Focusing/scrolling here would scroll the page to a Listbox the user never
    // interacted with (e.g. one below the fold). Later highlights scroll as before.
    const focus = scroll ? undefined : false
    if (item)
      changeHighlight(item, scroll, focus)
    else if (collection.length)
      changeHighlight(collection[0], scroll, focus)
  }
}

// `false` until the initial (mount) modelValue highlight has been queued.
// Flipped synchronously in the watcher so the "is this the mount highlight?"
// decision never depends on nextTick ordering, which differs between a client
// mount and SSR hydration. The intent travels with the call as an argument
// rather than via a shared flag released on a later tick.
let hasHighlightedOnMount = false

// Counts the value-change highlights queued under `keepFocusOnValueChange`. Each one decides
// on focus when its change is made, so an earlier one must not run after a later change.
let highlightGeneration = 0

// watch for only programmatic changes
watch(modelValue, () => {
  if (!isUserAction.value) {
    const scroll = hasHighlightedOnMount
    hasHighlightedOnMount = true
    // With `keepFocusOnValueChange`, a change made while focus is elsewhere highlights the
    // item the way the mount highlight does: no focus, and no `scrollIntoView`, which could
    // scroll the page away from the focused element. Read the focus now, before the update
    // renders: it may remove the focused item, and the focus would leave with it.
    const keepFocus = scroll && !!props.keepFocusOnValueChange && !currentElement.value?.contains(getActiveElement())
    const generation = props.keepFocusOnValueChange ? ++highlightGeneration : undefined
    const isStale = generation === undefined ? undefined : () => generation !== highlightGeneration
    nextTick(() => {
      if (!isStale?.())
        highlightSelectedItem(undefined, scroll && !keepFocus, keepFocus, isStale)
    })
  }
}, { immediate: true, deep: true })

defineExpose({
  /** The currently highlighted item element. */
  highlightedElement,
  /**
   * Highlight the item with the given value and scroll it into view. By default it also moves
   * focus to the item; pass `{ focus: false }` to keep focus where it is (e.g. on an input).
   */
  highlightItem,
  /** Highlight the first enabled item. */
  highlightFirstItem,
  /** Highlight the selected item, or the first enabled item when nothing is selected. */
  highlightSelected,
  /** Get the registered items. */
  getItems,
})

const agentContext = provideListboxRootContext({
  modelValue,
  // @ts-expect-error ignoring
  onValueChange,
  onSelection,
  multiple,
  max,
  exceedsMax,
  orientation,
  dir,
  disabled,
  highlightOnHover,
  loop,
  highlightedElement,
  highlight,
  // @ts-expect-error ignoring
  selection,
  isVirtual,
  virtualFocusHook,
  virtualKeydownHook,
  virtualHighlightHook,
  by: props.by,
  firstValue,
  selectionBehavior,

  focusable,
  homeEndElement,
  onLeave,
  onEnter,
  changeHighlight,
  onKeydownEnter,
  onKeydownNavigation,
  onKeydownTypeAhead,
  onCompositionStart,
  onCompositionEnd,
  highlightFirstItem,
})
useAgentRegistration('listbox', agentContext, props, currentElement)
</script>

<template>
  <Primitive
    ref="primitiveElement"
    :as="as"
    :as-child="asChild"
    :dir="dir"
    :data-disabled="disabled ? '' : undefined"
    @pointerleave="onLeave"
    @focusout="onFocusOut"
  >
    <slot v-bind="slotProps()" />

    <VisuallyHiddenInput
      v-if="isFormControl && name"
      :name="name"
      :value="modelValue"
      :disabled="disabled"
      :required="required"
    />
  </Primitive>
</template>
