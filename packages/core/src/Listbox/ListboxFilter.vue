<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'
import { computed, onMounted, onUnmounted, ref, watch, watchSyncEffect } from 'vue'
import {
  usePrimitiveElement,
} from '@/Primitive'
import { useComposing, useControllableState } from '@/shared'
import { injectListboxRootContext } from './ListboxRoot.vue'

export interface ListboxFilterProps extends PrimitiveProps {
  /** The controlled value of the filter. Can be binded with v-model. */
  modelValue?: string
  /** Focus on element when mounted. */
  autoFocus?: boolean
  /** When `true`, prevents the user from interacting with item */
  disabled?: boolean
}

export type ListboxFilterEmits = {
  'update:modelValue': [string]
}
</script>

<script setup lang="ts">
import { renderAsEmpty, rendersChildren } from '@/Primitive/renderAs'
import { formAttrs } from '@/shared/useFormControl'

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

// A single-argument `update:modelValue`, like `<input v-model>`. As with the
// former `useVModel`: a filter bound at mount emits on every input (even an
// unchanged text) and reads `''` once the binding is cleared.
// Latched the first time a value is bound, at mount or later, as the composable latches
// controlled mode.
let controlled = props.modelValue !== undefined
const { state: modelValue, setState: setModelValue } = useControllableState<string | undefined>({
  prop: () => {
    if (props.modelValue !== undefined)
      controlled = true
    return props.modelValue === undefined && controlled ? '' : props.modelValue
  },
  defaultValue: '',
  // Typed `string | undefined` for the slot, as before; only strings are written.
  onUpdate: value => emits('update:modelValue', value as string),
  isEqual: (a, b) => !controlled && Object.is(a, b),
})

const rootContext = injectListboxRootContext()

// The root's `filter` (#2824 item 7) runs against this input's value; a no-op
// for a listbox without one. Synchronous, so the items re-render in the same
// flush as the input and `highlightFirstItem` below sees the filtered list.
watch(modelValue, value => rootContext.setFilterSearch(value ?? ''), { immediate: true, flush: 'sync' })

const { primitiveElement, currentElement, expose } = usePrimitiveElement()
defineExpose(expose)
const disabled = computed(() => props.disabled || rootContext.disabled.value || false)

const activedescendant = ref<string | undefined>()
watchSyncEffect(() => activedescendant.value = rootContext.highlightedElement.value?.id)

onMounted(() => {
  rootContext.focusable.value = false

  setTimeout(() => {
    // make sure all DOM was flush then only capture the focus
    if (props.autoFocus)
      currentElement.value?.focus()
  }, 1)
})

onUnmounted(() => {
  rootContext.focusable.value = true
  rootContext.setFilterSearch('')
})

const { isComposing, shouldDeferInput, handleCompositionStart, handleCompositionUpdate, handleCompositionEnd } = useComposing((event) => {
  setModelValue((event.target as HTMLInputElement).value)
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
  setModelValue((event.target as HTMLInputElement).value)
  rootContext.highlightFirstItem()
}

function handleKeydownNavigation(event: KeyboardEvent) {
  // Don't navigate mid-composition, arrow keys are used for IME candidate navigation
  if (isComposing.value)
    return
  // Enter stays on `handleKeydownEnter` below; resolving it here too (as a
  // `'select'` intent) would run the Enter path twice.
  if (event.key === 'Enter')
    return
  // The filter is a text input: left/right (and their Shift variants) keep
  // moving the caret even when a horizontal listbox maps them to prev/next
  // (v2 never bound them here either).
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
    return
  // An unmodified printable key (Space included) is text: it is never handed
  // to `getNavigationIntent`, so a vim-style `j` mapping cannot swallow typing.
  if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey)
    return
  // Was `@keydown.down.up.home.end`: the key list now lives in the navigation
  // intent resolution, and the default is prevented only for a handled key.
  if (rootContext.onKeydownNavigation(event))
    event.preventDefault()
}

function handleKeydownEnter(event: KeyboardEvent) {
  // Don't select mid-composition, Enter commits the IME candidate
  if (isComposing.value)
    return
  // A `getNavigationIntent` override returning `null` opts Enter out too.
  if (rootContext.getNavigationIntent(event) === null)
    return
  rootContext.onKeydownEnter(event)
}
</script>

<template>
  <component
    :is="renderAsEmpty(as, asChild)"
    ref="primitiveElement"
    v-bind="formAttrs(rootContext.form)"
    :value="modelValue"
    :disabled="disabled ? '' : undefined"
    :data-disabled="disabled ? '' : undefined"
    :aria-disabled="disabled ?? undefined"
    :aria-activedescendant="activedescendant"
    type="text"
    @keydown="handleKeydownNavigation"
    @keydown.enter="handleKeydownEnter"
    @input="handleInput"
    @compositionstart="onCompositionStart"
    @compositionupdate="handleCompositionUpdate"
    @compositionend="handleCompositionEnd"
  >
    <template
      v-if="rendersChildren(as, asChild)"
      #default
    >
      <slot :model-value="modelValue" />
    </template>
  </component>
</template>
