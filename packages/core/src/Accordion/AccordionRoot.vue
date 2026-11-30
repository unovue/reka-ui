<script lang="ts">
import type { ComputedRef, Ref } from 'vue'
import type { AccordionChangeReason, UseAccordionReturn } from './useAccordion'
import type { PrimitiveProps } from '@/Primitive'
import type { ChangeEventDetails } from '@/shared'
import type { AcceptableValue, DataOrientation, Direction, SingleOrMultipleProps, SingleOrMultipleType } from '@/shared/types'
import { createRekaContext, useDirection, useForwardElement } from '@/shared'

export interface AccordionRootProps<T = string | string[]>
  extends PrimitiveProps, SingleOrMultipleProps<T> {
  /**
   * When type is "single", allows closing content when clicking trigger for an open item.
   * When type is "multiple", this prop has no effect.
   *
   * @defaultValue false
   */
  collapsible?: boolean

  /**
   * When `true`, prevents the user from interacting with the accordion and all its items
   *
   * @defaultValue false
   */
  disabled?: boolean

  /**
   * The reading direction of the accordion when applicable. If omitted, assumes LTR (left-to-right) reading mode.
   *
   * @defaultValue "ltr"
   */
  dir?: Direction

  /**
   * The orientation of the accordion.
   *
   * @defaultValue "vertical"
   */
  orientation?: DataOrientation

  /**
   * When `true`, the element will be unmounted on closed state.
   *
   * @defaultValue `true`
   */
  unmountOnHide?: boolean
}

export type AccordionRootEmits<T extends SingleOrMultipleType = SingleOrMultipleType> = {
  /**
   * Event handler called when the expanded state of an item changes
   */
  'update:modelValue': [value: (T extends 'single' ? string : string[]) | undefined, details: ChangeEventDetails<AccordionChangeReason>]
  /** Event handler called before a change; call details.cancel() to keep the current value. */
  'beforeUpdate:modelValue': [value: (T extends 'single' ? string : string[]) | undefined, details: ChangeEventDetails<AccordionChangeReason>]
}

export type AccordionRootContext<P extends AccordionRootProps> = {
  disabled: Ref<P['disabled']>
  direction: Ref<P['dir']>
  orientation: P['orientation']
  parentElement: Ref<HTMLElement | undefined>
  changeModelValue: UseAccordionReturn['changeModelValue']
  isSingle: ComputedRef<boolean>
  modelValue: ComputedRef<string | string[] | undefined>
  collapsible: boolean
  unmountOnHide: Ref<boolean>
}

export const [injectAccordionRootContext, provideAccordionRootContext]
  = createRekaContext<AccordionRootContext<AccordionRootProps>>('AccordionRoot')
</script>

<script setup lang="ts" generic="T extends (string | string[]), ExplicitType extends SingleOrMultipleType">
import { renderAs } from '@/Primitive/renderAs'
import { useLazySlotProps } from '@/shared/lazySlotProps'
import { useAgentRegistration } from '@/shared/useAgentRegistration'
import { createAccordionState } from './useAccordion'

const props = withDefaults(defineProps<AccordionRootProps<T>>(), {
  disabled: false,
  orientation: 'vertical',
  collapsible: false,
  unmountOnHide: true,
})

const emits = defineEmits<AccordionRootEmits<ExplicitType>>()

defineSlots<{
  default?: (props: {
    /** Current active value */
    modelValue: AcceptableValue | AcceptableValue[] | undefined
  }) => any
}>()

const direction = useDirection(() => props.dir)

const { forwardRef, currentElement: parentElement, expose } = useForwardElement()
defineExpose(expose)

const { context, modelValue } = createAccordionState({
  modelValue: () => props.modelValue,
  defaultValue: props.defaultValue,
  emit: emits,
  type: () => props.type,
  collapsible: () => props.collapsible,
  dir: direction,
  disabled: () => props.disabled,
  orientation: () => props.orientation,
  parentElement,
  unmountOnHide: () => props.unmountOnHide,
})

provideAccordionRootContext(context)
useAgentRegistration('accordion', context, props, parentElement)

// Read when a consumer slot uses it, not where the slot is rendered: the slot is rendered by this
// root's element, and a value read there re-renders it, and through it every item, on each change.
const slotProps = useLazySlotProps({ modelValue: () => modelValue.value })
</script>

<template>
  <component
    :is="renderAs(as, asChild)"
    :ref="forwardRef"
  >
    <slot v-bind="slotProps()" />
  </component>
</template>
