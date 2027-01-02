<script lang="ts">
import type { EventHook } from '@vueuse/core'
import type { ComputedRef, Ref, ShallowRef } from 'vue'
import type { ListboxChangeReason, ListboxFilterFunction, ListboxFilterItem, ListboxHighlightItemOptions, ListboxHighlightScroll, ListboxLabelRegistry, ListboxNavigationIntent, ListboxVirtualKeydown } from './useListbox'
import type { FieldControlBinding } from '@/Field/useFieldBinding'
import type { PrimitiveProps } from '@/Primitive'
import type { BaseChangeReason, ChangeEventDetails } from '@/shared'
import type { KeyedSelector } from '@/shared/createKeyedSelector'
import type { SelectionSelector } from '@/shared/selectionSelector'
import type { AcceptableValue, DataOrientation, Direction, FormFieldProps } from '@/shared/types'
import {
  usePrimitiveElement,
} from '@/Primitive'
import { createRekaContext, mergeExpose, useDirection, useFormControl } from '@/shared'

export type ListboxRootContext<T> = {
  modelValue: Ref<T | Array<T> | undefined>
  /** Returns `false` when the value is unchanged or the change was cancelled. */
  onValueChange: (val: T, reason?: ListboxChangeReason | BaseChangeReason, event?: Event) => boolean
  /**
   * Runs an item selection (`select`) and highlights the item, moving the focus to a
   * surviving item when the selection removes the focused one. Optional: without it
   * an item calls `onValueChange` then `changeHighlight`.
   */
  onSelection?: (element: HTMLElement, select: () => boolean) => void
  multiple: Ref<boolean>
  orientation: Ref<DataOrientation>
  dir: Ref<Direction>
  disabled: Ref<boolean>
  highlightOnHover: Ref<boolean>
  loop: Ref<boolean>
  highlightedElement: Ref<HTMLElement | null>
  /** `highlightedElement` as a keyed selector: items read their own cell. */
  highlight?: KeyedSelector<HTMLElement>
  /** The selection as a keyed selector: items read their own cell. */
  selection?: SelectionSelector<T>
  isVirtual: Ref<boolean>
  virtualFocusHook: EventHook<{ event?: Event, scroll: boolean, keepFocus?: boolean, isStale?: () => boolean }>
  virtualKeydownHook: EventHook<ListboxVirtualKeydown>
  virtualHighlightHook: EventHook<{ value: any, focus?: boolean }>
  by?: string | ((a: T, b: T) => boolean)
  firstValue?: Ref<T | undefined>
  selectionBehavior?: Ref<'toggle' | 'replace'>

  focusable: Ref<boolean>

  onLeave: (event: Event) => void
  onEnter: (event: Event) => void
  changeHighlight: (el: HTMLElement, scrollIntoView?: boolean, focus?: boolean) => void
  /** Returns `true` when the key was handled, so the caller prevents the default only then. Pass an already-resolved `intent` to skip resolving it again. */
  onKeydownNavigation: (event: KeyboardEvent, intent?: ListboxNavigationIntent | null) => boolean
  /** The root's `form` prop: the `id` of the form its visible input belongs to as well. */
  form?: Readonly<Ref<string | undefined>>
  onKeydownEnter: (event: KeyboardEvent) => void
  onKeydownTypeAhead: (event: KeyboardEvent) => void
  onCompositionStart: () => void
  onCompositionEnd: () => void
  highlightFirstItem: () => void

  /** The sticky label registry (#2824): by-aware, last write wins, never auto-removed. */
  labels: ListboxLabelRegistry<T>
  highlightItem: (value: T, options?: ListboxHighlightItemOptions) => void
  highlightSelected: (event?: Event, scroll?: boolean) => Promise<void>
  /**
   * The resolved navigation intent of a keydown (`getNavigationIntent` override first, then the default mapping):
   * `null` when the override opted the key out, `undefined` when no mapping knows it.
   */
  getNavigationIntent: (event: KeyboardEvent) => ListboxNavigationIntent | null | undefined

  /** The search term the `filter` runs against (#2824 item 7). */
  filterSearch: Readonly<Ref<string>>
  /** What `ListboxFilter` calls with its value. */
  setFilterSearch: (search: string) => void
  /** `true` while a `filter` is set and the search term is not empty. */
  isFilterActive: Readonly<Ref<boolean>>
  /** Whether a value with this text matches; always `true` while filtering is inactive. */
  filterOption: (value: T, text: string) => boolean
  /** A mounted item registers here (keyed by an internal id); the returned function unregisters it. */
  registerFilterItem: (id: string, item: ListboxFilterItem<T>) => () => void
  /** Whether the registered item is filtered out (never in virtual mode, where the virtualizer filters its options). */
  isFilteredOut: (id: string) => boolean
  /** Whether every registered item of the group is filtered out. */
  isGroupFilteredOut: (groupId: string) => boolean
  /** Set by `ListboxVirtualizer` to its number of matching options. */
  virtualFilterCount: Ref<number | undefined>
}

export const [injectListboxRootContext, provideListboxRootContext]
  = createRekaContext<ListboxRootContext<AcceptableValue>>('ListboxRoot')

/**
 * A listbox's participation in an ancestor `FieldRoot`: the root owns the
 * value and the registration, `ListboxContent` (the `role="listbox"` element)
 * carries the field's id, label and aria wiring. `null` outside a Field.
 * @internal
 */
export interface ListboxFieldContext {
  field: FieldControlBinding
  /** The `ListboxContent` element. */
  contentElement: ShallowRef<HTMLElement | undefined>
}

export const [injectListboxFieldContext, provideListboxFieldContext]
  = createRekaContext<ListboxFieldContext | null>('ListboxRoot', 'ListboxFieldContext')

export const [injectListboxHighlightScrollContext, provideListboxHighlightScrollContext]
  = createRekaContext<ListboxHighlightScroll>('ListboxHighlightScroll')

export interface ListboxRootProps<T = AcceptableValue> extends PrimitiveProps, FormFieldProps {
  /** The controlled value of the listbox. Can be binded with `v-model`. */
  modelValue?: T | Array<T>
  /** The value of the listbox when initially rendered. Use when you do not need to control the state of the Listbox */
  defaultValue?: T | Array<T>
  /** Whether multiple options can be selected or not. */
  multiple?: boolean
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
  /** Use this to compare objects by a particular field, or pass your own comparison function for complete control over how values are compared (a function runs for every value, strings included). Read once at setup: changing it after mount has no effect. */
  by?: string | ((a: T, b: T) => boolean)
  /**
   * Resolves what a keydown means for keyboard navigation. Return `undefined` to fall back to the default mapping
   * (arrows, Home, End, PageUp, PageDown — orientation and reading-direction aware), `null` to opt the key out (for
   * Enter this also skips the selection), or `'select'` to select the highlighted item as Enter does. `ListboxFilter`
   * never passes unmodified printable keys (they stay text input), and Space on a focused item already selects it, so a
   * `'select'` intent for Space does not select it twice.
   */
  getNavigationIntent?: (event: KeyboardEvent) => ListboxNavigationIntent | null | undefined
  /**
   * Filters the items by the `ListboxFilter` search term: called as `filter(text, search, value)` with the item's
   * `textValue` (or text content; in a `ListboxVirtualizer`, `textContent(option)`), it returns whether the item
   * matches. Items that do not match are not rendered, so keyboard navigation, typeahead and select-all skip them.
   * Omitted or `null`, the listbox does not filter (filter the items yourself, or on a server).
   */
  filter?: ListboxFilterFunction<T> | null
  /**
   * When `true`, a programmatic `modelValue` change made while focus is outside the listbox
   * (e.g. on a text input) highlights the selected item without focusing it or scrolling the
   * page to it, so focus stays where it is. A virtualized list still scrolls its own viewport
   * to the item. When focus is already inside the listbox, focus follows the new highlight as
   * usual. User interaction (click, keyboard, typeahead) is not affected. When `false`, the
   * change moves focus to the selected item and scrolls it into view.
   * @defaultValue true
   */
  keepFocusOnValueChange?: boolean
  /**
   * Maximum number of options the user can select. Only applies when `multiple` is `true`.
   * A selection that would go over it (click, <kbd>Enter</kbd>, range or select-all) is blocked
   * and emits `invalid`. `0` means no limit. It does not clamp a `modelValue` set programmatically.
   *
   * @defaultValue 0
   */
  max?: number
}

/**
 * The model of a listbox: an array when `multiple` is `true`, a single value (or `undefined` once a single selection
 * is cleared) when it is absent or `false`, either while it is a plain `boolean` (#2824 item 4).
 */
export type ListboxModelValue<T, M extends boolean = boolean> = boolean extends M ? T | T[] | undefined : M extends true ? T[] : T | undefined

export type ListboxRootEmits<T = AcceptableValue, M extends boolean = boolean> = {
  /** Event handler called before the value changes; call `details.cancel()` to keep the current value. The value is an array when `multiple`, and `undefined` when a single selection is cleared. */
  'beforeUpdate:modelValue': [value: ListboxModelValue<T, M>, details: ChangeEventDetails<ListboxChangeReason>]
  /** Event handler called when the value changes. */
  'update:modelValue': [value: ListboxModelValue<T, M>, details: ChangeEventDetails<ListboxChangeReason>]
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

<script setup lang="ts" generic="T extends AcceptableValue = AcceptableValue, M extends boolean = false">
import { mergeProps, ref, shallowRef, toRef, toRefs, watch } from 'vue'
import { useCollection } from '@/Collection'
import { useFieldBinding } from '@/Field/useFieldBinding'
import { useFieldFocusWithin } from '@/Field/useFieldFocusWithin'
import { renderAs } from '@/Primitive/renderAs'
import { formResetBinder, injectParentFormResetOwner } from '@/shared/formReset'
import { useAgentRegistration } from '@/shared/useAgentRegistration'
import { resetControllableState } from '@/shared/useControllableState'
import { VisuallyHiddenInput } from '@/VisuallyHidden'
import { useListboxRoot } from './useListbox'

const props = withDefaults(defineProps<ListboxRootProps & { multiple?: M }>(), {
  selectionBehavior: 'toggle',
  orientation: 'vertical',
  keepFocusOnValueChange: true,
})
// Typed by `multiple` only (#2824 item 4); the props are not generic over `T`,
// so the value type stays `AcceptableValue` as in v2.
const emits = defineEmits<ListboxRootEmits<AcceptableValue, M>>()

defineSlots<{
  default?: (props: {
    /** Current active value */
    modelValue: typeof modelValue.value
  }) => any
}>()

const { dir: propDir } = toRefs(props)
const { getItems, getItem } = useCollection<{ value: T }>({ isProvider: true })
const { primitiveElement, currentElement, expose } = usePrimitiveElement()
// `dir` resolution (ConfigProvider-aware) stays in the shell; the composable
// owns the model (`useControllableState` via `useListSelection`), the emits,
// the highlight/keyboard brain and the context.
const dir = useDirection(propDir)
const highlightScrollContext = injectListboxHighlightScrollContext(null)

// Prevent nested Listbox roots from inheriting this root's scroll coordination.
provideListboxHighlightScrollContext({
  suppressHighlightScroll: ref(false),
  onHighlightScrollRequest: () => {},
})

const isFormControl = useFormControl(currentElement, props)

// Optional Field participation: `null` outside a `FieldRoot`, so every
// binding below is inert without a Field. The root owns the value;
// `ListboxContent` carries the field's id, label and aria wiring.
// The ref is only created inside a Field, so a standalone listbox allocates nothing.
let fieldContent: ShallowRef<HTMLElement | undefined> | undefined
const field = useFieldBinding({
  // Getters read bindings that are retained anyway, not the composable's
  // return object: capturing it in a closure would keep it alive per instance.
  // The content renders its own `id`, else the field's.
  id: () => fieldContent?.value?.id || undefined,
  element: () => fieldContent?.value,
  getValue: () => modelValue.value,
  required: () => props.required,
})
if (field)
  fieldContent = shallowRef()
const resolvedDisabled = field ? () => field.disabled(props.disabled) : () => props.disabled

const listbox = useListboxRoot<AcceptableValue>({
  modelValue: () => props.modelValue,
  defaultValue: props.defaultValue,
  multiple: () => props.multiple,
  orientation: () => props.orientation,
  dir,
  disabled: resolvedDisabled,
  selectionBehavior: () => props.selectionBehavior,
  highlightOnHover: () => props.highlightOnHover,
  loop: () => props.loop,
  keepFocusOnValueChange: () => props.keepFocusOnValueChange,
  max: () => props.max,
  onInvalid: value => emits('invalid', value),
  by: props.by,
  getNavigationIntent: event => props.getNavigationIntent?.(event),
  filter: toRef(() => props.filter) as Ref<ListboxFilterFunction<AcceptableValue> | null | undefined>,
  // `useCollection` (the item registry) stays in the shell — injected as the collection seam.
  getItems,
  getItem,
  highlightScroll: highlightScrollContext,
  element: currentElement,
  emit: emits,
  // The Field hears its own commits by reason (`change`): user input, or, for
  // a programmatic one (`setModelValue` and the like), only the watcher below,
  // which also reports a parent-driven change.
  onUpdate: field?.change,
  onHighlight: payload => emits('highlight', payload),
  onEntryFocus: event => emits('entryFocus', event),
  onLeave: event => emits('leave', event),
})
const { root, context, highlightedElement, highlightFirstItem, highlightSelected, filterState } = listbox

// The composable is typed over `AcceptableValue` (the props are); narrow once
// here for the slot payload and the exposed `highlightItem`, as before.
const modelValue = listbox.modelValue as ComputedRef<ListboxModelValue<T, M>>
const highlightItem = listbox.highlightItem as (value: T, options?: ListboxHighlightItemOptions) => void

defineExpose(mergeExpose(expose, {
  highlightedElement,
  highlightItem,
  highlightFirstItem,
  highlightSelected,
  getItems,
  /** The filtering result: `{ search, active, count }`. */
  filtered: filterState,
}))

// The visible input belongs to the same form: Enter in it submits that one.
context.form = toRef(() => props.form)
provideListboxRootContext(context)
useAgentRegistration('listbox', context, props, currentElement)

// A native reset of the owning form puts the value back to `defaultValue`.
// Inside a color swatch picker the reset is the picker's, which owns the value.
// Read off the composable's return here: a closure over that object would keep
// all of it alive for the life of the component.
const { isControlled } = listbox
const onFormReset = injectParentFormResetOwner() ?? ((event: Event) => { resetControllableState(isControlled, event) })
if (field)
  provideListboxFieldContext({ field, contentElement: fieldContent! })
// Only shadow an ancestor listbox's wiring; otherwise providing nothing already reads as `null`.
else if (injectListboxFieldContext(null))
  provideListboxFieldContext(null)

if (field)
  watch(modelValue, value => field.sync(value))

// The field is focused while focus is anywhere in the listbox (the content,
// an item, a `ListboxFilter`), and blurred once it leaves.
const focusWithin = useFieldFocusWithin(field, currentElement as Ref<HTMLElement | undefined>)
const fieldFocusHandlers = focusWithin && { onFocusin: focusWithin.onFocusin, onFocusout: focusWithin.onFocusout }

const bindFormReset = formResetBinder(onFormReset, false, props)
</script>

<template>
  <component
    :is="renderAs(as, asChild)"
    ref="primitiveElement"
    v-bind="fieldFocusHandlers ? mergeProps(root.attrs.value, fieldFocusHandlers) : root.attrs.value"
    @vue:mounted="bindFormReset"
  >
    <slot :model-value="modelValue" />

    <VisuallyHiddenInput
      v-if="(field ? field.name(name) : name) && isFormControl"
      :name="(field ? field.name(name) : name)!"
      :form="form || undefined"
      :value="modelValue"
      :disabled="resolvedDisabled()"
      :required="field ? field.required(required) : required"
    />
  </component>
</template>
