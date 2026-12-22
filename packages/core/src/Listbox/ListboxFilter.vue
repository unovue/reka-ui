<script lang="ts">
import type { PrimitiveProps } from '..'
import { useVModel } from '@vueuse/core'
import { computed, onMounted, onUnmounted, ref, watchSyncEffect } from 'vue'
import { usePrimitiveElement } from '@/Primitive'
import { useComposing } from '@/shared'
import { Primitive } from '..'
import { injectListboxRootContext } from './ListboxRoot.vue'

export interface ListboxFilterProps extends PrimitiveProps {
  /** The controlled value of the filter. Can be binded with v-model. */
  modelValue?: string
  /** Focus on element when mounted. */
  autoFocus?: boolean
  /** When `true`, prevents the user from interacting with item */
  disabled?: boolean
  /**
   * When `true`, `Home` and `End` move the text cursor in the input (and `Shift+Home` / `Shift+End` select text)
   * instead of highlighting the first or last item.
   *
   * @defaultValue false
   */
  homeEndMovesCaret?: boolean
}

export type ListboxFilterEmits = {
  'update:modelValue': [string]
}
</script>

<script setup lang="ts">
const props = withDefaults(defineProps<ListboxFilterProps>(), {
  as: 'input',
})
const emits = defineEmits<ListboxFilterEmits>()

defineSlots<{
  default?: (props: {
    /** Current input values */
    modelValue: typeof modelValue.value
  }) => any
}>()

const modelValue = useVModel(props, 'modelValue', emits, {
  defaultValue: '',
  passive: (props.modelValue === undefined) as false,
})

const rootContext = injectListboxRootContext()

const { primitiveElement, currentElement } = usePrimitiveElement()
const disabled = computed(() => props.disabled || rootContext.disabled.value || false)

const activedescendant = ref<string | undefined>()
watchSyncEffect(() => activedescendant.value = rootContext.highlightedElement.value?.id)

// Tell ListboxContent which input keeps Home and End, so it does not prevent them on the way up
watchSyncEffect(() => {
  rootContext.homeEndElement.value = props.homeEndMovesCaret ? currentElement.value : undefined
})

onMounted(() => {
  rootContext.focusable.value = false

  setTimeout(() => {
    // make sure all DOM was flush then only capture the focus
    if (props.autoFocus)
      currentElement.value?.focus()
  }, 1)
})

onUnmounted(() => {
  rootContext.homeEndElement.value = undefined
  rootContext.focusable.value = true
})

const { isComposing, shouldDeferInput, handleCompositionStart, handleCompositionUpdate, handleCompositionEnd } = useComposing((event) => {
  modelValue.value = (event.target as HTMLInputElement).value
  rootContext.onCompositionEnd()
  rootContext.highlightFirstItem()
})

function onCompositionStart() {
  rootContext.onCompositionStart()
  handleCompositionStart()
}

function handleInput(event: InputEvent) {
  if (shouldDeferInput.value)
    return
  modelValue.value = (event.target as HTMLInputElement).value
  rootContext.highlightFirstItem()
}

function handleKeydownNavigation(event: KeyboardEvent) {
  // Don't navigate mid-composition, arrow keys are used for IME candidate navigation
  if (isComposing.value)
    return
  // Leave Home and End to the input so they move the text cursor
  if (props.homeEndMovesCaret && (event.key === 'Home' || event.key === 'End'))
    return
  event.preventDefault()
  rootContext.onKeydownNavigation(event)
}

function handleKeydownEnter(event: KeyboardEvent) {
  // Don't select mid-composition, Enter commits the IME candidate
  if (isComposing.value)
    return
  rootContext.onKeydownEnter(event)
}
</script>

<template>
  <Primitive
    ref="primitiveElement"
    :as="as"
    :as-child="asChild"
    :value="modelValue"
    :disabled="disabled ? '' : undefined"
    :data-disabled="disabled ? '' : undefined"
    :aria-disabled="disabled ?? undefined"
    :aria-activedescendant="activedescendant"
    type="text"
    @keydown.down.up.home.end="handleKeydownNavigation"
    @keydown.enter="handleKeydownEnter"
    @input="handleInput"
    @compositionstart="onCompositionStart"
    @compositionupdate="handleCompositionUpdate"
    @compositionend="handleCompositionEnd"
  >
    <slot :model-value="modelValue" />
  </Primitive>
</template>
