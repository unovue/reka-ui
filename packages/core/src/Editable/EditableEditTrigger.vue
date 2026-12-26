<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'

export interface EditableEditTriggerProps extends PrimitiveProps {}
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { Primitive } from '@/Primitive'
import { disabledAttr, useForwardElement } from '@/shared'
import { injectEditableRootContext } from './EditableRoot.vue'
import { getEditableTriggerSurface } from './useEditable'

const props = withDefaults(defineProps<EditableEditTriggerProps>(), { as: 'button' })

const context = injectEditableRootContext()
// Same derivation as `useEditable().editTrigger`.
const trigger = getEditableTriggerSurface(context, 'edit')

const { forwardRef, currentElement, expose } = useForwardElement()
defineExpose(expose)

const getElement = () => currentElement.value as HTMLElement | undefined
onMounted(() => {
  context.focusTargets.editTrigger = getElement
})
onBeforeUnmount(() => {
  if (context.focusTargets.editTrigger === getElement)
    context.focusTargets.editTrigger = undefined
})
</script>

<template>
  <Primitive
    :ref="forwardRef"
    v-bind="trigger.attrs.value"
    :disabled="disabledAttr(context.disabled.value, props.as, props.asChild)"
    :as="props.as"
    :as-child="props.asChild"
    :type="as === 'button' ? 'button' : undefined"
  >
    <slot>Edit</slot>
  </Primitive>
</template>
