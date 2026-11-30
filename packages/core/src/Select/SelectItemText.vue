<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'
import { claimReferencedId, useForwardElement } from '@/shared'
import { injectSelectRootContext } from './SelectRoot.vue'

export interface SelectItemTextProps extends PrimitiveProps {}
</script>

<script setup lang="ts">
import { mergeProps, useAttrs } from 'vue'
import { renderAs } from '@/Primitive/renderAs'
import { ownElementProps } from '@/shared/partSurface'
import { injectSelectContentContext } from './SelectContentImpl.vue'
import { injectSelectItemContext } from './SelectItem.vue'
import { useSelectItemText, useSelectItemTextLabel } from './useSelect'

defineOptions({
  inheritAttrs: false,
})

const props = withDefaults(defineProps<SelectItemTextProps>(), {
  as: 'span',
})
const attrs = useAttrs()

const rootContext = injectSelectRootContext()
const contentContext = injectSelectContentContext()
const itemContext = injectSelectItemContext()
// A consumer `id` (or one on the asChild child) is the id the item's `aria-labelledby` references.
claimReferencedId(itemContext, 'textId')

const { forwardRef, currentElement: itemTextElement, expose } = useForwardElement()
defineExpose(expose)

// Registers the text in the root's sticky label registry on mount and update,
// for a closed content's detached item text as well (see `useSelectItemTextLabel`).
const itemText = contentContext.harvest
  ? useSelectItemTextLabel(rootContext, itemContext, itemTextElement)
  : useSelectItemText({
    context: rootContext,
    itemContext,
    contentContext,
    element: itemTextElement,
  }).itemText

// The element's props in one object, `$attrs` over the text's own `id`
// (see `ownElementProps`).
function getTextProps() {
  const base = { ref: forwardRef }
  return itemText ? ownElementProps(base, attrs, itemText.attrs.value, true) : mergeProps(base, attrs)
}
</script>

<template>
  <component
    :is="renderAs(props.as, props.asChild)"
    v-bind="getTextProps()"
  >
    <slot />
  </component>
</template>
