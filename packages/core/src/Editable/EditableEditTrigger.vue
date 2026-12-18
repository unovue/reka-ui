<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'

export interface EditableEditTriggerProps extends PrimitiveProps {}
</script>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { Primitive, usePrimitiveElement } from '@/Primitive'
import { disabledAttr, useTranslations } from '@/shared'
import { resolveElement } from '@/shared/resolveElement'
import { injectEditableRootContext } from './EditableRoot.vue'

const props = withDefaults(defineProps<EditableEditTriggerProps>(), { as: 'button' })

const t = useTranslations()

const context = injectEditableRootContext()
const { primitiveElement } = usePrimitiveElement()
const registeredResolver = () => resolveElement(primitiveElement.value)

onMounted(() => {
  context.editTriggerRef.value = registeredResolver
})

onUnmounted(() => {
  if (context.editTriggerRef.value === registeredResolver)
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
