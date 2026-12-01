<script lang="ts">
import type { Ref } from 'vue'
import type { PrimitiveProps } from '@/Primitive'
import type { AcceptableValue } from '@/shared/types'
import { createRekaContext, useForwardElement, useId } from '@/shared'

export interface ListboxItemProps<T = AcceptableValue> extends PrimitiveProps {
  /** The value given as data when submitted with a `name`. */
  value: T
  /** When `true`, prevents the user from interacting with the item. */
  disabled?: boolean
  /** Text used for the label registry; defaults to the rendered text content. */
  textValue?: string
}
export type SelectEvent<T> = CustomEvent<{ originalEvent: PointerEvent, value?: T }>

export type ListboxItemEmits<T = AcceptableValue> = {
  /** Event handler called when the selecting item. <br> It can be prevented by calling `event.preventDefault`. */
  select: [event: SelectEvent<T>]
}

interface ListboxItemContext {
  isSelected: Ref<boolean>
}

export const [injectListboxItemContext, provideListboxItemContext]
  = createRekaContext<ListboxItemContext>('ListboxItem')
</script>

<script setup lang="ts"  generic="T extends AcceptableValue = AcceptableValue">
import { computed, getCurrentInstance, getCurrentScope, onMounted, onUnmounted, onUpdated, ref, watch } from 'vue'
import { useCollectionItem } from '@/Collection'
import { renderAs } from '@/Primitive/renderAs'
import { serializeValue } from '@/shared/compare'
import { getterRef, ownElementProps } from '@/shared/partSurface'
import { useAgentItem } from '@/shared/useAgentRegistration'
import { injectListboxGroupContext } from './ListboxGroup.vue'
import { injectListboxRootContext } from './ListboxRoot.vue'
import { getListboxItemSurface } from './useListbox'
import { compare } from './utils'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<ListboxItemProps<T>>(), {
  as: 'div',
})
const emits = defineEmits<ListboxItemEmits<T>>()
defineSlots<{
  default?: (props: {
    /** Whether the item is currently selected */
    selected: boolean
  }) => any
}>()

// The raw attrs (see `ownElementProps`).
const attrs = getCurrentInstance()!.attrs

const id = useId(undefined, 'reka-listbox-item')
// The DOM id: a consumer's (ComboboxItem passes its own), else the generated one.
// `null` removes it, as a merged `id: null` did.
function elementId() {
  return Object.hasOwn(attrs, 'id') ? attrs.id as string | null | undefined : id
}
const { forwardRef, currentElement, expose } = useForwardElement()
defineExpose(expose)
// Registered with the collection from setup; no wrapper component.
useCollectionItem(currentElement, () => props.value)
const rootContext = injectListboxRootContext()

// role/tabindex/aria-selected/disabled + the click/Space select protocol and
// the hover highlight all come from the shared surface builder (single source
// with `useListboxRoot()`); the collection registration, the SSR id and the
// label registration stay in the SFC. The surface's state is read directly:
// highlight and selection are keyed-selector cells, so only the items a change
// flips re-render.
const surface = getListboxItemSurface(rootContext, () => props.value, () => props.disabled, {
  element: currentElement,
  onSelect: event => emits('select', event as SelectEvent<T>),
})
const isSelected = getterRef(surface.isSelected)

// No `v-memo`: the item renders its slot itself, and Vue re-renders it exactly
// when it must: when its state or attrs change, when something the slot reads
// changes, or when its parent hands it a new slot function (which may close
// over new data even when the state is the same, so a memo keyed on the state
// would show stale content). The item's own state comes from keyed
// selectors, so a highlight move or a selection change re-renders only the
// items it flips, as long as no parent re-renders with them: the content keeps
// its highlight-dependent `tabindex` out of its render for that reason. A
// parent that does re-render (a `v-for` over data that changed, or a render
// function reading the model) re-renders every item, as v2 did; a consumer
// `v-memo` on that `v-for` keeps it to the items whose data changed.

// Sticky: registered once mounted, never unregistered (#2824). Re-registered
// from the item's own lifecycle: `onMounted`, then `onUpdated`, since every
// input `syncLabel` reads re-renders the item when it changes (its props, the
// slot text, the root `disabled` the surface reads, `isFilteredOut` that the
// template reads). The exceptions get their own narrow watcher: the root
// `disabled` (a filtered-out item renders nothing, so it reads none of it) and
// an object value mutated in place (under a string `by` its key, otherwise its
// whole content), which the item's render may not read. A new input to
// `syncLabel` must likewise re-render the item or get its own watcher. The
// registry ignores a rewrite that changes nothing. Text that changes without
// re-rendering this item (a child component updating on its own) is what
// `textValue` is for.
//
// A filtered-out item (#2824 item 7) renders nothing, so it has no text to
// read: it keeps the label it last rendered with.
const label = ref<string>()
// What this item last registered: a re-render that changes none of it (a
// filter keystroke re-rendering a still-visible item) skips the registry.
// The skip compares the value's registry key: an object mutated in place under
// `by: 'id'` changes its key and must re-register. An object the registry keys
// by its whole content (no `by`, or a function `by`) always registers.
const ALWAYS_REGISTER = Symbol('always')
function registryKey(value: T): unknown {
  if (value === null || typeof value !== 'object')
    return value
  const key = typeof rootContext.by === 'string' ? (value as Record<string, unknown>)[rootContext.by] : ALWAYS_REGISTER
  return key !== null && typeof key === 'object' ? ALWAYS_REGISTER : key
}
let registered: { value: T, key: unknown, text: string, disabled: boolean } | undefined
function syncLabel() {
  // A reused item (index-keyed `v-for`) that now holds another value must not
  // keep the old value's text: forget it, so the item renders once and re-measures.
  // Only a new value: one whose key never equals itself (`NaN`) is not new.
  if (registered && !Object.is(props.value, registered.value) && !compare(props.value, registered.value, rootContext.by)) {
    const wasFilteredOut = isFilteredOut.value
    label.value = undefined
    // It rendered nothing with the new value: forgetting the label un-hides it,
    // and the render that follows measures it.
    if (wasFilteredOut && props.textValue === undefined)
      return
  }
  const text = props.textValue ?? (isFilteredOut.value ? label.value : currentElement.value?.textContent ?? '')
  if (text === undefined)
    return
  label.value = text
  const value = props.value
  const key = registryKey(value)
  const isDisabled = (rootContext.disabled.value || props.disabled) ?? false
  if (key !== ALWAYS_REGISTER && registered && registered.value === value && Object.is(registered.key, key) && registered.text === text && registered.disabled === isDisabled)
    return
  registered = { value, key, text, disabled: isDisabled }
  rootContext.labels.register(value, text, isDisabled)
  if (typeof rootContext.by !== 'string' && !watchingContent && value !== null && typeof value === 'object')
    watchContent()
}
// With no `by`, the registry keys an object value by its serialized content;
// with a function `by`, it matches it by whatever fields the function reads.
// Either way a field changed in place changes the match without re-rendering
// this item. The watcher is created the first time an object value registers,
// so an item holding a primitive never pays for it.
const scope = getCurrentScope()
let watchingContent = false
function watchContent() {
  watchingContent = true
  scope?.run(() => watch(() => {
    const value = props.value
    return value !== null && typeof value === 'object' ? serializeValue(value) : value
  }, syncInPlace, { flush: 'post' }))
}
// The key watchers are for a value changed in place. A new value re-renders
// the item, and `onUpdated` handles it (calling `syncLabel` twice in one flush
// would measure before the item rendered).
function syncInPlace() {
  if (registered && Object.is(props.value, registered.value))
    syncLabel()
}

// Filtering: the item stays mounted (so it keeps its registrations) but
// renders nothing while filtered out, which also takes it out of the
// collection that navigation, typeahead and select-all walk.
const groupContext = injectListboxGroupContext(null)
const unregisterFilterItem = rootContext.registerFilterItem(id, {
  value: () => props.value,
  label: () => props.textValue ?? label.value,
  group: groupContext?.id,
})
onUnmounted(unregisterFilterItem)
const isFilteredOut = computed(() => rootContext.isFilteredOut(id))

onMounted(syncLabel)
onUpdated(syncLabel)
// An object mutated in place under `by: 'id'` changes its registry key without
// re-rendering this item. The raw `value[by]` is watched, not `registryKey`,
// so replacing an object-valued key (which `registryKey` folds into one
// sentinel) still triggers.
if (typeof rootContext.by === 'string') {
  const by = rootContext.by
  watch(() => {
    const value = props.value
    return value !== null && typeof value === 'object' ? (value as Record<string, unknown>)[by] : value
  }, syncInPlace, { flush: 'post' })
}
// A filtered-out item renders nothing, so nothing in its render reads the
// root `disabled`: watch it so the registry's flag follows.
watch(() => rootContext.disabled.value, syncInPlace, { flush: 'post' })

provideListboxItemContext({
  isSelected,
})
useAgentItem(rootContext, props, currentElement)

// Binding order is part of the v2 contract: `v-bind="$attrs"` sat after `:id`
// and before every other binding, so a consumer `id` (e.g. ComboboxItem's)
// overrides the generated one, the surface's role/aria/data-* override
// same-named `$attrs`, and a consumer listener runs before the surface's
// handler. `mergeProps($attrs, surface.attrs.value)` keeps exactly that
// precedence and listener chaining (never an object spread, which would
// clobber the handlers); `ownElementProps` skips it when there are no `$attrs`.
// The `id` attribute is bound through `elementId()`, so an item whose only
// attribute is its `id` (every ComboboxItem) skips the merge too.
</script>

<template>
  <template v-if="!isFilteredOut">
    <component
      :is="renderAs(as, asChild)"
      :id="elementId()"
      v-bind="ownElementProps(attrs, surface.attrs.value, false, 'id')"
      :ref="forwardRef"
      data-reka-collection-item=""
    >
      <slot :selected="isSelected" />
    </component>
  </template>
</template>
