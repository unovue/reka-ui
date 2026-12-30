<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'

export interface EditableEditTriggerProps extends PrimitiveProps {}
</script>

<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'
import { Primitive, usePrimitiveElement } from '@/Primitive'
import { disabledAttr, useTranslations } from '@/shared'
import { injectEditableRootContext } from './EditableRoot.vue'

const props = withDefaults(defineProps<EditableEditTriggerProps>(), { as: 'button' })

const t = useTranslations()

const context = injectEditableRootContext()
const { primitiveElement, currentElement } = usePrimitiveElement()

watch(currentElement, (el) => {
  context.editTriggerRef.value = el
}, { immediate: true })

onBeforeUnmount(() => {
  if (context.editTriggerRef.value === currentElement.value)
    context.editTriggerRef.value = undefined
})
</script>

<template>
  <Primitive
    ref="primitiveElement"
    v-bind="props"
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
