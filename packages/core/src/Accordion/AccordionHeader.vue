<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'

export interface AccordionHeaderProps extends PrimitiveProps {}
</script>

<script setup lang="ts">
import { renderAs } from '@/Primitive/renderAs'
import { useForwardElement } from '@/shared'
import { stateToDataAttrs } from '@/shared/stateToDataAttrs'
import { injectAccordionItemContext } from './AccordionItem.vue'
import { injectAccordionRootContext } from './AccordionRoot.vue'
import { readAccordionPartState } from './useAccordion'

const props = withDefaults(defineProps<AccordionHeaderProps>(), {
  as: 'h3',
})

const rootContext = injectAccordionRootContext()
const itemContext = injectAccordionItemContext()
// The header renders its state's `data-*` alone (what its surface's `attrs` hold), read in render.
const headerAttrs = () => stateToDataAttrs(readAccordionPartState(rootContext, itemContext))

const { forwardRef, expose } = useForwardElement()
defineExpose(expose)
</script>

<template>
  <component
    :is="renderAs(props.as, props.asChild)"
    :ref="forwardRef"
    v-bind="headerAttrs()"
  >
    <slot />
  </component>
</template>
