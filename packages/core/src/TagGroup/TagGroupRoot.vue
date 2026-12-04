<script lang="ts">
import type { ComputedRef, Ref } from 'vue'
import type { TagGroupChangeReason } from './useTagGroup'
import type { PrimitiveProps } from '@/Primitive'
import type { BaseChangeReason, ChangeEventDetails } from '@/shared'
import type { AcceptableValue, Direction } from '@/shared/types'
import { createRekaContext, useDirection, useForwardElement, valueComparator } from '@/shared'

export type TagGroupSelectionMode = 'none' | 'single' | 'multiple'

export interface TagGroupRootProps<T = AcceptableValue> extends PrimitiveProps {
  /** The controlled value of the selected tag(s). Can be binded with `v-model`. An array when `selectionMode` is `multiple`. */
  modelValue?: T | Array<T>
  /** The value of the selected tag(s) when initially rendered. Use when you do not need to control the selection. */
  defaultValue?: T | Array<T>
  /**
   * The type of selection that is allowed. Tags are not selectable when `none`.
   * @defaultValue 'none'
   */
  selectionMode?: TagGroupSelectionMode
  /** When `true`, the user cannot deselect the last selected tag. */
  disallowEmptySelection?: boolean
  /**
   * Whether pressing <kbd>Escape</kbd> clears the selection.
   * @defaultValue 'clearSelection'
   */
  escapeKeyBehavior?: 'clearSelection' | 'none'
  /** When `true`, prevents the user from interacting with the tag group and all its tags. */
  disabled?: boolean
  /** The reading direction of the tag group when applicable. <br> If omitted, inherits globally from `ConfigProvider` or assumes LTR (left-to-right) reading mode. */
  dir?: Direction
  /**
   * When `true`, keyboard navigation will loop from last tag to first, and vice versa.
   * @defaultValue true
   */
  loop?: boolean
  /** Use this to compare objects by a particular field, or pass your own comparison function for complete control over how objects are compared. */
  by?: string | ((a: T, b: T) => boolean)
}

export type TagGroupRootEmits<T = AcceptableValue> = {
  /** Event handler called before the selection changes; `details.cancel()` vetoes the change. */
  'beforeUpdate:modelValue': [value: T | Array<T> | undefined, details: ChangeEventDetails<TagGroupChangeReason>]
  /** Event handler called when the selection changes. */
  'update:modelValue': [value: T | Array<T> | undefined, details: ChangeEventDetails<TagGroupChangeReason>]
  /**
   * Event handler called when the user removes tags, with the values to remove.
   * Tags are only removable when this event has a listener; remove the values from your own list to remove the tags.
   */
  'remove': [values: Array<T>]
}

export interface TagGroupItemRegistration {
  value: () => AcceptableValue
  element: () => HTMLElement | undefined
  disabled: () => boolean
  textValue: () => string
}

export interface TagGroupRootContext<T = AcceptableValue> {
  /** Read-only; change the selection with `toggleSelection`. */
  modelValue: ComputedRef<T | Array<T> | undefined>
  selectionMode: Ref<TagGroupSelectionMode>
  disabled: Ref<boolean>
  currentTabStopId: Ref<string | null | undefined>
  allowsRemoving: () => boolean
  isSelected: (value: T) => boolean
  /** Returns `false` when the selection is unchanged or the change was cancelled. */
  toggleSelection: (value: T, reason?: TagGroupChangeReason | BaseChangeReason, event?: Event) => boolean
  removeTags: (value: T, withSelection: boolean, reason?: TagGroupChangeReason | BaseChangeReason, event?: Event) => void
  registerItem: (item: TagGroupItemRegistration) => () => void
  onFocusedItemUnmount: (element: HTMLElement) => void
  handleTypeahead: (key: string) => void
}

export const [injectTagGroupRootContext, provideTagGroupRootContext]
  = createRekaContext<TagGroupRootContext>('TagGroupRoot')
</script>

<script setup lang="ts" generic="T extends AcceptableValue = AcceptableValue">
import { getCurrentInstance, mergeProps, onMounted, ref, watch } from 'vue'
import { isProgrammaticChange } from '@/Field/pendingFieldInput'
import { useFieldBinding } from '@/Field/useFieldBinding'
import { useFieldFocusWithin } from '@/Field/useFieldFocusWithin'
import { renderAs } from '@/Primitive/renderAs'
import { useRovingFocusGroup } from '@/RovingFocus/useRovingFocusGroup'
import { useTagGroup } from './useTagGroup'

defineOptions({
  // `$attrs` are merged under the roving and root bindings: the precedence
  // the former `<RovingFocusGroup as-child>` wrapper gave them.
  inheritAttrs: false,
})

const props = withDefaults(defineProps<TagGroupRootProps<T>>(), {
  selectionMode: 'none',
  escapeKeyBehavior: 'clearSelection',
  loop: true,
  as: 'div',
})
const emits = defineEmits<TagGroupRootEmits<T>>()

defineSlots<{
  default?: (props: {
    /** Current selected value(s) */
    modelValue: T | Array<T> | undefined
  }) => any
}>()

const dir = useDirection(() => props.dir)
const { forwardRef, currentElement, expose } = useForwardElement()
defineExpose(expose)
const instance = getCurrentInstance()

// Optional Field participation: `null` outside a `FieldRoot` (and inside
// another control of the field, which owns it), so every binding below is
// inert without a Field. A tag group is not a form control: the field labels,
// describes and disables it, and focuses a tag for its label. It takes no id,
// name or `required` from the field, but reports its focus and its selection,
// so a field that requires a selection is revalidated as the user selects.
const field = useFieldBinding({
  element: () => getFocusTarget(),
  getValue: () => modelValue.value,
})

let usedRemoveOnce = false
let removingOnce = false

// The selection the user last asked for, kept until the model next changes so
// the field can tell an accepted request from a parent-driven change.
let requestedSelection: T[] | undefined

function recordRequestedSelection(value: T | Array<T> | undefined, details: { reason: string }) {
  // A programmatic change replaces whatever the user asked for before it.
  if (isProgrammaticChange(details.reason)) {
    requestedSelection = undefined
    return
  }
  // Copied: the parent receives the same array and may edit it.
  requestedSelection = value === undefined || value === null ? [] : Array.isArray(value) ? [...value] : [value]
}

// Whether the model now holds what the user asked for. A request is used up by
// the first model change after it, so one the parent rejected leaves nothing behind.
function takeRequestedSelection() {
  const requested = requestedSelection
  requestedSelection = undefined
  const current = selectedValues.value
  return !!requested
    && requested.length === current.length
    && requested.every(item => valueComparator(current, item, props.by))
}

// Tags register during their setup, which happens while this component
// renders, so the group reads "empty" only once mounted.
const isMounted = ref(false)
onMounted(() => {
  isMounted.value = true
})

const { modelValue, selectedValues, root, context, getFocusTarget } = useTagGroup<T>({
  modelValue: () => props.modelValue,
  defaultValue: props.defaultValue,
  selectionMode: () => props.selectionMode,
  disallowEmptySelection: () => props.disallowEmptySelection,
  escapeKeyBehavior: () => props.escapeKeyBehavior,
  disabled: () => field ? field.disabled(props.disabled) : Boolean(props.disabled),
  dir,
  by: () => props.by,
  // Tags are removable only when the consumer listens to `remove`, as there is
  // nothing to remove them from otherwise. A `.once` listener hears a single
  // removal, so the tags stop being removable after it.
  allowsRemoving: () => {
    const listeners = instance?.vnode.props
    return Boolean(listeners?.onRemove || (listeners?.onRemoveOnce && !usedRemoveOnce))
  },
  mounted: isMounted,
  rootElement: currentElement,
  emit: (event: string, ...args: unknown[]) => {
    if (event === 'remove')
      usedRemoveOnce = true
    ;(emits as (event: string, ...args: unknown[]) => void)(event, ...args)
  },
  onUpdate: field ? recordRequestedSelection : undefined,
})

// With only a `.once` listener, a removal that is still deselecting its tags
// is the one removal: a controlled selection update can synchronously ask for
// another (e.g. by clicking another delete button) before `remove` is emitted.
const removeTags = context.removeTags
context.removeTags = (...args) => {
  if (removingOnce)
    return
  const listeners = instance?.vnode.props
  removingOnce = Boolean(listeners?.onRemoveOnce && !listeners.onRemove)
  try {
    removeTags(...args)
  }
  finally {
    removingOnce = false
  }
}

provideTagGroupRootContext(context as unknown as TagGroupRootContext)

// Notify the field when the selection changes, including in-place edits to a
// controlled array. A change to what the user asked for is the user selecting,
// whenever the parent accepts it; anything else is programmatic, which updates
// `filled` but isn't dirtying. A request the parent rejects leaves the field alone.
if (field) {
  watch(modelValue, (value) => {
    if (takeRequestedSelection())
      field.input(value)
    else
      field.sync(value)
  }, { deep: 1 })
}

// Focused while focus is anywhere in the group, touched once it leaves.
const focusWithin = useFieldFocusWithin(field, currentElement as Ref<HTMLElement | undefined>)

// The roving group owns the tab stop; the tags read it to make their delete button tabbable.
const roving = useRovingFocusGroup({
  // Tags are never active: the first focusable one is the tab stop before mount.
  noActiveItem: () => true,
  consumerAttrs: true,
  element: currentElement,
  dir: () => dir.value,
  loop: () => props.loop,
  currentTabStopId: context.currentTabStopId,
})

// `$attrs` isn't reactive, so the Field's wiring is read during render: its
// label and description ids, merged with the consumer's.
function renderAttrs(attrs: Record<string, unknown>) {
  const merged = mergeProps(roving.consumerAttrs(attrs), roving.attrs(), root.attrs.value)
  if (field) {
    const aria = field.ariaAttrs(attrs)
    merged['aria-labelledby'] = aria['aria-labelledby']
    merged['aria-describedby'] = aria['aria-describedby']
    return mergeProps(merged, { onFocusin: focusWithin!.onFocusin, onFocusout: focusWithin!.onFocusout })
  }
  return merged
}
</script>

<template>
  <component
    :is="renderAs(as, asChild)"
    :ref="forwardRef"
    v-bind="renderAttrs($attrs)"
  >
    <slot :model-value="modelValue" />
  </component>
</template>
