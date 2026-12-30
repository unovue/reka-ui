<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'

export interface MenuItemImplProps extends PrimitiveProps {
  /** When `true`, prevents the user from interacting with the item. */
  disabled?: boolean
  /**
   * Optional text used for typeahead purposes. By default the typeahead behavior will use the `.textContent` of the item. <br>
   *  Use this when the content is complex, or you have non-textual content inside.
   */
  textValue?: string
}
</script>

<script setup lang="ts">
import { useCollectionItem } from '@/Collection'
import { renderAs } from '@/Primitive/renderAs'
import { useForwardElement, useId } from '@/shared'
import { ownElementProps } from '@/shared/partSurface'
import { useUntrackedAttrs } from '@/shared/splitWrapperAttrs'
import { injectMenuContentContext } from './MenuContentImpl.vue'
import { createMenuItemSurface } from './useMenu'

defineOptions({
  inheritAttrs: false,
})

const props = defineProps<MenuItemImplProps>()

const contentContext = injectMenuContentContext()
// The filter's `aria-activedescendant` points at it.
const id = useId(undefined, 'reka-menu-item')
const { forwardRef, currentElement, expose } = useForwardElement()
defineExpose(expose)
// Registered with the content's collection from setup; no wrapper component.
useCollectionItem(currentElement, () => ({ textValue: props.textValue }))

// role/aria/data-* + the hover-highlight (pointermove/leave/focus/blur) come from
// the shared item surface.
const surface = createMenuItemSurface(contentContext, {
  disabled: () => props.disabled,
  currentElement,
})
// Fallthrough attrs, read in render only: an attrs change re-renders the part.
const attrs = useUntrackedAttrs()
</script>

<template>
  <component
    :is="renderAs(as, asChild)"
    :id="id"
    :ref="forwardRef"
    data-reka-collection-item=""
    v-bind="ownElementProps(attrs, surface.attrs.value, true)"
  >
    <slot />
  </component>
</template>
