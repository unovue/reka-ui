<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'

export interface EditablePreviewProps extends PrimitiveProps {}
</script>

<script setup lang="ts">
import { computed, onUnmounted, watch } from 'vue'
import { Primitive, usePrimitiveElement } from '@/Primitive'
import { injectEditableRootContext } from './EditableRoot.vue'

const props = withDefaults(defineProps<EditablePreviewProps>(), { as: 'span' })

const context = injectEditableRootContext()
const { primitiveElement, currentElement } = usePrimitiveElement()
let registeredElement: HTMLElement | undefined

watch(currentElement, (element) => {
  if (element) {
    registeredElement = element
    context.previewRef.value = element
  }
}, { immediate: true })

onUnmounted(() => {
  if (context.previewRef.value === registeredElement)
    context.previewRef.value = undefined
})

const placeholder = computed(() => context.placeholder.value?.preview)

function handleFocus() {
  if (context.activationMode.value === 'focus' && !context.isRestoringFocus.value)
    context.edit()
}
function handleClick() {
  if (context.activationMode.value === 'focus' && !context.isRestoringFocus.value)
    context.edit()
}
function handleDoubleClick() {
  if (context.activationMode.value === 'dblclick')
    context.edit()
}
</script>

<template>
  <Primitive
    v-bind="props"
    ref="primitiveElement"
    :tabindex="context.disabled.value ? -1 : 0"
    :data-placeholder-shown="context.isEditing.value ? undefined : ''"
    :hidden="context.autoResize.value ? undefined : context.isEditing.value"
    :style="context.autoResize.value ? {
      whiteSpace: 'pre',
      userSelect: 'none',
      gridArea: '1 / 1 / auto / auto',
      visibility: context.isEditing.value ? 'hidden' : undefined,
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    } : undefined"
    @focusin="handleFocus"
    @click="handleClick"
    @dblclick="handleDoubleClick"
  >
    <slot>
      {{ context.modelValue.value || placeholder }}
    </slot>
  </Primitive>
</template>
