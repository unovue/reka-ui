<script lang="ts">
import type { Ref } from 'vue'
import type { PrimitiveProps } from '@/Primitive'
import type { AcceptableValue } from '@/shared/types'
import { createRekaContext, useId } from '@/shared'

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
import { renderAs } from '@/Primitive/renderAs'
import { ownElementProps } from '@/shared/partSurface'
import { useListboxItem } from './useListboxItem'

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

const id = useId(undefined, 'reka-listbox-item')
// The item's setup (collection, select surface, label registry, filtering,
// item context) lives in `useListboxItem`, shared with `ComboboxItem`.
const { forwardRef, expose, attrs, elementId, surface, isSelected, isFilteredOut } = useListboxItem(props, {
  id,
  value: () => props.value,
  disabled: () => props.disabled,
  onSelect: event => emits('select', event),
})
defineExpose(expose)

// Binding order is part of the v2 contract: `v-bind="$attrs"` sat after `:id`
// and before every other binding, so a consumer `id` (e.g. ComboboxItem's)
// overrides the generated one, the surface's role/aria/data-* override
// same-named `$attrs`, and a consumer listener runs before the surface's
// handler. `mergeProps($attrs, surface.attrs.value)` keeps exactly that
// precedence and listener chaining (never an object spread, which would
// clobber the handlers); `ownElementProps` skips it when there are no `$attrs`.
// The `id` attribute is bound through `elementId()`, so an item whose only
// attribute is its `id` skips the merge too.
//
// `ComboboxItem.vue` renders this same template (by copy); keep the two in step.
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
