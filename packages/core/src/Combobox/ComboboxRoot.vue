<script lang="ts">
import type { EventHookOn } from '@vueuse/core'
import type { ComputedRef, MaybeRefOrGetter, Ref } from 'vue'
import type { ComboboxItemCollection, ComboboxItemGroup, ComboboxItems, ComboboxItemsIndex } from './comboboxItems'
import type { ComboboxChangeReason, ComboboxInteractionType, ComboboxOpenChangeReason } from './useCombobox'
import type { ListboxRootProps } from '@/Listbox'
import type { ListboxRootContext } from '@/Listbox/ListboxRoot.vue'
import type { ListboxFilterFunction, ListboxFilterState, ListboxNavigationIntent } from '@/Listbox/useListbox'
import type { BaseChangeReason, By, ChangeEventDetails, LastChangeDetails } from '@/shared'
import type { AcceptableValue } from '@/shared/types'
import { compare, createRekaContext, mergeExpose, useDirection, useFormControl, useForwardElement, useId } from '@/shared'

/**
 * The Combobox root context. It extends the Listbox root context (#2824, the
 * shared root contract): `ComboboxRoot` provides one object as both, so every
 * Listbox part works inside a combobox.
 */
export interface ComboboxRootContext<T = AcceptableValue> extends ListboxRootContext<T> {
  baseId: string
  /** `<baseId>-content`, set when the root is created. */
  contentId: string
  open: ComputedRef<boolean>
  /** Returns `false` when the change was cancelled via `beforeUpdate:open`. */
  onOpenChange: (value: boolean, reason?: ComboboxOpenChangeReason | BaseChangeReason, event?: Event) => boolean
  /** Writes the whole model; returns `false` when unchanged or cancelled. */
  setModelValue: (value: T | T[] | undefined, reason?: ComboboxChangeReason | BaseChangeReason, event?: Event) => boolean
  /** What an item press selects: replaces a single value, toggles a multiple one. */
  selectItem: (value: T, reason?: ComboboxChangeReason | BaseChangeReason, event?: Event) => boolean
  /**
   * An item press in a single combobox: selects with `'item-press'`, then closes unless the selection was cancelled.
   * Returns `false` when it was.
   */
  pressItem: (value: T, event?: Event) => boolean
  /** Resets the value (`[]` when multiple) with `'clear-press'`, or the given reason. */
  clearModelValue: (event?: Event, reason?: ComboboxChangeReason) => boolean
  onContentPositionChange: (content: symbol, position: 'inline' | 'popper') => void
  onContentPlaced: (content: symbol) => void
  onContentUnmount: (content: symbol) => void
  isUserInputted: Ref<boolean>
  inputElement: Ref<HTMLInputElement | undefined>
  onInputElementChange: (el: HTMLInputElement | undefined) => void
  triggerElement: Ref<HTMLElement | undefined>
  onTriggerElementChange: (el: HTMLElement | undefined) => void
  /**
   * How the popup was last opened or closed (its interaction type), read by
   * the content for `initialFocus` / `finalFocus`: an open by touch focuses the
   * content rather than an input inside it, so no virtual keyboard opens.
   */
  interactionType: Ref<ComboboxInteractionType>
  /** Whether opening the combobox moves focus to the input. Set by `ComboboxInput`'s `focusOnOpen`. */
  focusInputOnOpen: Ref<boolean>
  parentElement: Ref<HTMLElement | undefined>
  resetSearchTermOnSelect: Ref<boolean>
  /** Called with the close reason when the popup closes and the input text should be reset. */
  onResetSearchTerm: EventHookOn<ComboboxOpenChangeReason | BaseChangeReason | undefined>
  /** `ComboboxCancel` clears the input text; returns `false` when an input vetoed it. */
  clearInput: (event?: Event) => boolean
  /** Registers an input's clear handler (removed with its scope); returning `false` vetoes the clear. */
  onClearInput: (handler: (event?: Event) => boolean | void) => void
  /** The details of the last value change (or cancelled attempt). */
  lastChangeDetails: Readonly<Ref<LastChangeDetails<ComboboxChangeReason>>>
  /** The resolved filter: `null` while client filtering is off (`filter: null`). */
  filter: ComputedRef<ListboxFilterFunction<T> | null>
  /** The search term the filter runs against. */
  filterSearch: Ref<string>
  /** `{ search, active, count }` from the shared Listbox filter. */
  filterState: ComputedRef<ListboxFilterState>
  openOnFocus: Ref<boolean>
  openOnClick: Ref<boolean>
  resetModelValueOnClear: Ref<boolean>
  unmountOnHide: Ref<boolean>
  /**
   * Called by `ComboboxContent` as it sets up: from then on its items exist, and the root
   * keeps them unhighlighted while closed. @internal
   */
  watchHighlight?: () => void
  /** The root's `displayValue` resolver, if any. */
  displayValue?: (value: T) => string
  /** The root's `items`, if any. Read through `getComboboxInputText` / `getComboboxSelectedLabels`. */
  items?: MaybeRefOrGetter<ComboboxItems<any, T> | undefined>
  /** The index of `items`, created by the first lookup that finds `items` set. @internal */
  itemsIndex?: ComputedRef<ComboboxItemsIndex | undefined>
  /** Called by the content once its open/close transitions finish; emits `update:openComplete`. */
  notifyOpenComplete?: (value: boolean) => void
}

export const [injectComboboxRootContext, provideComboboxRootContext]
  = createRekaContext<ComboboxRootContext<AcceptableValue>>('ComboboxRoot')

export type ComboboxRootEmits<T = AcceptableValue, M extends boolean = boolean> = {
  /**
   * Event handler called before the value changes; call `details.cancel()` to keep the current value. The value is
   * an array when `multiple`, and `null` when `ComboboxCancel` clears a single selection.
   */
  'beforeUpdate:modelValue': [value: ComboboxModelValue<T, M>, details: ChangeEventDetails<ComboboxChangeReason>]
  /**
   * Event handler called when the value changes. The value is an array when `multiple`, and `null` when
   * `ComboboxCancel` clears a single selection.
   */
  'update:modelValue': [value: ComboboxModelValue<T, M>, details: ChangeEventDetails<ComboboxChangeReason>]
  /** Event handler when highlighted element changes. */
  'highlight': [payload: { ref: HTMLElement, value: T } | undefined]
  /** Event handler called before the open state changes; call `details.cancel()` to keep it. */
  'beforeUpdate:open': [value: boolean, details: ChangeEventDetails<ComboboxOpenChangeReason>]
  /** Event handler called when the open state of the combobox changes. */
  'update:open': [value: boolean, details: ChangeEventDetails<ComboboxOpenChangeReason>]
  /** Event handler called after the open or close animations of the content have finished. */
  'update:openComplete': [value: boolean]
  /** Event handler called when a selection is blocked because it would go over `max`. The payload is the first value over the limit. */
  'invalid': [payload: T]
}

/**
 * The model of a combobox: an array when `multiple` is `true`, a single value (or `null` once cleared) when it is
 * absent or `false`, either while it is a plain `boolean`.
 */
export type ComboboxModelValue<T, M extends boolean = boolean> = boolean extends M ? T | T[] | null : M extends true ? T[] : T | null

export interface ComboboxRootProps<T = AcceptableValue, I = T> extends Omit<ListboxRootProps<T>, 'orientation' | 'selectionBehavior' | 'keepFocusOnValueChange' | 'filter' | 'getNavigationIntent' | 'modelValue' | 'defaultValue'> {
  /**
   * The controlled value of the Combobox. Can be binded with `v-model`. An array when `multiple`; `null` is an empty
   * single selection, the value `ComboboxCancel` emits when it clears one.
   */
  modelValue?: T | Array<T> | null
  /** The value of the Combobox when initially rendered. Use when you do not need to control the state of the Combobox. */
  defaultValue?: T | Array<T> | null
  /**
   * Resolves what a keydown in the input means for keyboard navigation. Return `undefined` to fall back to the default
   * mapping, `null` to opt the key out (for Enter this also skips the selection), or `'select'` to select the
   * highlighted item as Enter does. A `'next'` or `'prev'` intent also opens a closed popup. Unmodified printable keys,
   * ArrowLeft and ArrowRight always stay text input.
   */
  getNavigationIntent?: (event: KeyboardEvent) => ListboxNavigationIntent | null | undefined
  /** The controlled open state of the Combobox. Can be binded with `v-model:open`. */
  open?: boolean
  /** The open state of the combobox when it is initially rendered. <br> Use when you do not need to control its open state. */
  defaultOpen?: boolean
  /**
   * Whether to reset the searchTerm when the Combobox input blurred
   * @defaultValue `true`
   */
  resetSearchTermOnBlur?: boolean
  /**
   * Whether to reset the searchTerm when the Combobox value is selected
   * @defaultValue `true`
   */
  resetSearchTermOnSelect?: boolean
  /**
   * Whether to open the combobox when the input is focused
   * @defaultValue `false`
   */
  openOnFocus?: boolean
  /**
   * Whether to open the combobox when the input is clicked
   * @defaultValue `false`
   */
  openOnClick?: boolean
  /**
   * Whether an item matches the search term: called as `filter(text, search, value)` with the item's `textValue` (or
   * its text content; in a `ComboboxVirtualizer`, `textContent(option)`). Omitted, items are matched with `useFilter`'s
   * `contains` (base sensitivity). `null` turns client filtering off: filter the items yourself, or on a server.
   */
  filter?: ListboxFilterFunction<T> | null
  /**
   * Whether `ComboboxCancel` also clears the selected value, resetting `modelValue` to `null` (or `[]` if `multiple`).
   * Set to `false` to clear only the search text and keep the selection. Use `clearValue` to reset to another value.
   * @defaultValue true
   */
  resetModelValueOnClear?: boolean
  /**
   * A function returning the value `modelValue` is reset to when `ComboboxCancel` clears the combobox and
   * `resetModelValueOnClear` is `true`, e.g. `() => undefined`. <br>
   * When omitted, `modelValue` is reset to `null` (or `[]` if `multiple`). <br>
   * If `multiple`, return the array to reset to: any other result is ignored and `[]` is used.
   *
   * A controlled combobox that is also given a `defaultValue` falls back to that default
   * whenever its `modelValue` is `undefined`, so do not combine the two when clearing to `undefined`.
   */
  clearValue?: () => T | T[] | null | undefined
  /**
   * When set to `false`, the Combobox content will not be unmounted when closed, but instead hidden with CSS. <br>
   * Useful when you want to improve performance by not remounting the content on every open.
   * @defaultValue true
   */
  unmountOnHide?: boolean
  /**
   * The text the input shows for the selected value of a single combobox, when `ComboboxInput` has no `displayValue`
   * of its own. Without either, the text comes from `items`, then from the `label` key of an object value; a primitive
   * value shows as its string form and any other object value as an empty input.
   */
  displayValue?: (value: T) => string
  /**
   * The items as data: an array of items, an array of groups of them (`{ items: [...] }`), or a collection made with
   * `createComboboxItems()`. It is where the label of the selected value comes from, so the input and `ComboboxValue`
   * need no rendered item: they are right before the first open and on the server. A collection resolves a value (an
   * id) to its label; in an array, `by` matches an object value to its item, whose `label` is shown. `displayValue`
   * wins over it. The `ComboboxItem`s still render the list and are what the filter matches.
   */
  items?: readonly I[] | readonly ComboboxItemGroup<I>[] | ComboboxItemCollection<I, T>
}
</script>

<script setup lang="ts" generic="T extends AcceptableValue = AcceptableValue, M extends boolean = false, I = T">
import { camelize, getCurrentScope, mergeProps, nextTick, toRef, useAttrs, watch } from 'vue'
import { useCollection } from '@/Collection'
import { useFieldBinding } from '@/Field/useFieldBinding'
import { provideListboxRootContext } from '@/Listbox/ListboxRoot.vue'
import { providePopperRoot } from '@/Popper/PopperRootContext'
import { renderAs } from '@/Primitive/renderAs'
import { formResetBinder } from '@/shared/formReset'
import { useAgentRegistration } from '@/shared/useAgentRegistration'
import { resetControllableState } from '@/shared/useControllableState'
import { VisuallyHiddenInput } from '@/VisuallyHidden'
import { hasComboboxValue, useComboboxRoot } from './useCombobox'
import { provideComboboxField } from './useComboboxField'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<ComboboxRootProps<T, I> & { multiple?: M }>(), {
  open: undefined,
  resetSearchTermOnBlur: true,
  resetSearchTermOnSelect: true,
  openOnFocus: false,
  openOnClick: false,
  resetModelValueOnClear: true,
  highlightOnHover: true,
  unmountOnHide: true,
})
const emits = defineEmits<ComboboxRootEmits<T, M>>()

defineSlots<{
  default?: (props: {
    /** Current open state */
    open: boolean
    /** Current active value */
    modelValue: ComboboxModelValue<T, M>
  }) => any
}>()

// The root has no `searchTerm` model: the typed text is `ComboboxInput`'s
// `v-model`. Vue passes an unknown `v-model:search-term` through as attributes
// without a warning, so a search bound to it would never run (#3276).
// They are kept off the root element as well: a stray `search-term="…"`
// attribute otherwise.
const attrs = useAttrs()
const isSearchTermAttr = (key: string) => ['searchTerm', 'onUpdate:searchTerm'].includes(camelize(key))
// Read on every render (a bound object can gain the key later); copied only when it is there.
function rootAttrs() {
  let rest: Record<string, unknown> | undefined
  for (const key in attrs) {
    if (isSearchTermAttr(key)) {
      rest ??= { ...attrs }
      delete rest[key]
    }
  }
  return rest ?? attrs
}
if (process.env.NODE_ENV !== 'production') {
  if (Object.keys(attrs).some(isSearchTermAttr)) {
    console.warn('[reka-ui] ComboboxRoot: `search-term` / `update:search-term` (`v-model:search-term`) is not a prop or event of `ComboboxRoot` and is ignored. Bind the typed text with `v-model` on `ComboboxInput` instead.')
  }
}

const { getItems, getItem } = useCollection<{ value: T }>({ isProvider: true })
const { forwardRef, currentElement, expose } = useForwardElement()
const dir = useDirection(toRef(() => props.dir))
const isFormControl = useFormControl(currentElement, props)

function isSameValue(a: any, b: any): boolean {
  return Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((value, index) => isSameValue(value, b[index]))
    : compare(a, b, props.by as By<any>)
}

// Optional Field participation: `null` outside a `FieldRoot`, so every
// binding below is inert without a Field. The root owns the value; the input
// (Base UI parity) carries the field's id, label and aria wiring.
const field = useFieldBinding({
  // Getters read bindings that are retained anyway, not the composable's
  // return object: capturing it in a closure would keep it alive per instance.
  // The element the field focuses, so `FieldLabel`'s `for` and `focusControl()`
  // agree: the input (its own `id`, else the field's), else the trigger. A
  // removed input can linger in the context (an as-child swap): skipped then.
  id: () => (context.inputElement.value?.isConnected ? context.inputElement.value : context.triggerElement.value)?.id || undefined,
  element: () => (context.inputElement.value?.isConnected ? context.inputElement.value : undefined) ?? context.triggerElement.value,
  // The selected value(s), not the typed text.
  getValue: () => modelValue.value,
  required: () => props.required,
  // Base UI: a single value is filled unless `null` (`''` included), but `''`
  // submits nothing, so `required` still reports it missing.
  isFilled: hasComboboxValue,
  isMissing: value => !hasComboboxValue(value) || value === '',
  // Base UI's `isSelectedValueDirty`: `null` and `''` differ (an unset value is `null`).
  isDirty: (value, initial) => !isSameValue(value ?? null, initial ?? null),
})
// Getters rather than computeds: cheap, and free for a standalone combobox.
const resolvedDisabled = field ? () => field.disabled(props.disabled) : () => props.disabled

const combobox = useComboboxRoot<AcceptableValue>({
  modelValue: () => props.modelValue,
  defaultValue: props.defaultValue,
  multiple: () => props.multiple,
  dir,
  disabled: resolvedDisabled,
  highlightOnHover: () => props.highlightOnHover,
  loop: () => props.loop,
  max: () => props.max,
  onInvalid: value => emits('invalid', value as T),
  by: props.by as By<AcceptableValue> | undefined,
  getNavigationIntent: event => props.getNavigationIntent?.(event),
  filter: toRef(() => props.filter) as Ref<ListboxFilterFunction<AcceptableValue> | null | undefined>,
  open: () => props.open,
  defaultOpen: props.defaultOpen,
  baseId: useId(undefined, 'reka-combobox'),
  resetSearchTermOnBlur: () => props.resetSearchTermOnBlur,
  resetSearchTermOnSelect: () => props.resetSearchTermOnSelect,
  openOnFocus: () => props.openOnFocus,
  openOnClick: () => props.openOnClick,
  resetModelValueOnClear: () => props.resetModelValueOnClear,
  clearValue: () => props.clearValue,
  unmountOnHide: () => props.unmountOnHide,
  displayValue: props.displayValue && (value => props.displayValue!(value as T)),
  items: () => props.items as ComboboxItems<any, AcceptableValue> | undefined,
  getItems,
  getItem,
  element: currentElement,
  emit: emits,
  // The Field hears its own commits by reason (`change`): user input, or, for
  // a programmatic one (`setModelValue` and the like), only the watcher below,
  // which also reports a parent-driven change.
  onUpdate: field?.change,
  onHighlight: payload => emits('highlight', payload as { ref: HTMLElement, value: T } | undefined),
  onOpenComplete: value => emits('update:openComplete', value),
})
const { root, context, open, highlightedElement, highlightItem, highlightFirstItem, highlightSelected, filterState } = combobox
const modelValue = combobox.modelValue as unknown as Ref<ComboboxModelValue<T, M>>

if (field)
  watch(modelValue, value => field.sync(value))

// Items that stay mounted while closed (`unmountOnHide: false`) are still
// connected, so Enter would select the highlighted one: nothing is highlighted
// while closed. Opened by the parent through `open` (not `onOpenChange`, which
// highlights itself), bring back the highlight those items lost.
let isOpeningInternally = false
const onOpenChange = context.onOpenChange
context.onOpenChange = (value, reason, event) => {
  const opening = value && !open.value
  const changed = onOpenChange(value, reason, event)
  // A controlled `open` arrives with the parent's next render, still before the next tick.
  if (opening && changed) {
    isOpeningInternally = true
    nextTick(() => isOpeningInternally = false)
  }
  return changed
}
function onOpened() {
  if (isOpeningInternally)
    isOpeningInternally = false
  else if (!highlightedElement.value)
    highlightSelected()
}
// Created when the content first sets up, since no item exists before: a combobox that never
// opens has no watcher. The content sets up at mount when it is open or kept mounted, otherwise
// as the combobox first opens, which is handled here as the watcher would have.
const scope = getCurrentScope()
const openAtSetup = open.value
let isWatchingHighlight = false
context.watchHighlight = () => {
  if (isWatchingHighlight)
    return
  isWatchingHighlight = true
  if (open.value && !openAtSetup)
    onOpened()
  scope?.run(() => watch([open, highlightedElement], ([isOpen], [wasOpen]) => {
    if (!isOpen) {
      isOpeningInternally = false
      if (highlightedElement.value)
        highlightedElement.value = null
    }
    else if (!wasOpen) {
      onOpened()
    }
  }))
}

defineExpose(mergeExpose(expose, {
  /** The filtering result: `{ search, active, count }`. */
  filtered: filterState,
  highlightedElement,
  highlightItem: highlightItem as (value: T) => void,
  highlightFirstItem,
  highlightSelected,
}))

// The visible input belongs to the same form: Enter in it submits that one.
context.form = toRef(() => props.form)
provideListboxRootContext(context)
provideComboboxRootContext(context)
useAgentRegistration('combobox', context, props, currentElement)
provideComboboxField(field, context)

// A native reset of the owning form puts the value back to `defaultValue`,
// and the input's text back to that value's.
// Read off the composable's return here: a closure over that object would keep
// all of it alive for the life of the component.
const { isControlled, resetSearchTerm } = combobox
function onFormReset(event: Event) {
  resetControllableState(isControlled, event)
  resetSearchTerm('none')
}

const bindFormReset = formResetBinder(onFormReset, false, props)

providePopperRoot('combobox')

// The hidden input below is not `required` for a multiple combobox with any
// selection (`['']` included): it is not missing a value.
</script>

<template>
  <component
    :is="renderAs(as, asChild)"
    :ref="forwardRef"
    v-bind="mergeProps(root.attrs.value, rootAttrs())"
    @vue:mounted="bindFormReset"
  >
    <slot
      :open="open"
      :model-value="modelValue"
    />

    <VisuallyHiddenInput
      v-if="(field ? field.name(name) : name) && isFormControl"
      :name="(field ? field.name(name) : name)!"
      :form="form || undefined"
      :value="modelValue"
      :disabled="resolvedDisabled()"
      :required="(field ? field.required(required) : required) && !(multiple && hasComboboxValue(modelValue))"
    />
  </component>
</template>
