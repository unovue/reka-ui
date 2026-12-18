<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'

export interface EditableEditTriggerProps extends PrimitiveProps {}
</script>

<script setup lang="ts">
import { onUnmounted, watch } from 'vue'
import { Primitive, usePrimitiveElement } from '@/Primitive'
import { disabledAttr, useTranslations } from '@/shared'
import { injectEditableRootContext } from './EditableRoot.vue'

const props = withDefaults(defineProps<EditableEditTriggerProps>(), { as: 'button' })

const t = useTranslations()

const context = injectEditableRootContext()
const { primitiveElement, currentElement } = usePrimitiveElement()
let registeredElement: HTMLElement | undefined

watch(currentElement, (element) => {
  if (element) {
    registeredElement = element
    context.editTriggerRef.value = element
  }
}, { immediate: true })

onUnmounted(() => {
  if (context.editTriggerRef.value === registeredElement)
    context.editTriggerRef.value = undefined
})
</script>

<template>
  <Primitive
    v-bind="props"
    ref="primitiveElement"
    :aria-label="t('editableEdit')"
    :aria-disabled="context.disabled.value ? '' : undefined"
    :data-disabled="context.disabled.value ? '' : undefined"
    :disabled="disabledAttr(context.disabled.value, props.as, props.asChild)"
    :type="as === 'button' ? 'button' : undefined"
    :hidden="context.isEditing.value ? '' : undefined"
    @click="context.edit"
  >
    <slot>Edit</slot>
  </Primitive>
</template>
