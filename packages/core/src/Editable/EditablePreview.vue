<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'

export interface EditablePreviewProps extends PrimitiveProps {}
</script>

<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import { Primitive, usePrimitiveElement } from '@/Primitive'
import { resolveElement } from '@/shared/resolveElement'
import { injectEditableRootContext } from './EditableRoot.vue'

const props = withDefaults(defineProps<EditablePreviewProps>(), { as: 'span' })

const context = injectEditableRootContext()
const { primitiveElement } = usePrimitiveElement()
const registeredResolver = () => resolveElement(primitiveElement.value)

onMounted(() => {
  context.previewRef.value = registeredResolver
})

onUnmounted(() => {
  if (context.previewRef.value === registeredResolver)
    context.previewRef.value = undefined
})

const placeholder = computed(() => context.placeholder.value?.preview)

// A click activates too: after an edit ends, the focus may already be back on the preview, and
// clicking it again then fires no `focusin`.
function handleFocusActivation() {
  if (context.activationMode.value === 'focus' && !context.isEditing.value && !context.isRestoringFocus.value)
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
    @focusin="handleFocusActivation"
    @click="handleFocusActivation"
    @dblclick="handleDoubleClick"
  >
    <slot>
      {{ context.modelValue.value || placeholder }}
    </slot>
  </Primitive>
</template>
