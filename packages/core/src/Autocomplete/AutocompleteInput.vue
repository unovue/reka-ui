<script lang="ts">
import type { ListboxFilterEmits, ListboxFilterProps } from '@/Listbox'

export type AutocompleteInputEmits = ListboxFilterEmits
export interface AutocompleteInputProps extends ListboxFilterProps {}
</script>

<script setup lang="ts">
import { useVModel } from '@vueuse/core'
import { nextTick, onMounted, watch } from 'vue'
import { injectComboboxRootContext } from '@/Combobox/ComboboxRoot.vue'
import { ListboxFilter } from '@/Listbox'
import { injectListboxRootContext } from '@/Listbox/ListboxRoot.vue'
import { usePrimitiveElement } from '@/Primitive'
import { useComposing, useRenderedContentId } from '@/shared'
import { injectAutocompleteRootContext } from './AutocompleteRoot.vue'

const props = withDefaults(defineProps<AutocompleteInputProps>(), {
  as: 'input',
})
const emits = defineEmits<AutocompleteInputEmits>()

const rootContext = injectComboboxRootContext()
const contentId = useRenderedContentId(rootContext)
const autocompleteContext = injectAutocompleteRootContext()
const listboxContext = injectListboxRootContext()
const { primitiveElement, currentElement } = usePrimitiveElement()

const modelValue = useVModel(props, 'modelValue', emits, {
  passive: (props.modelValue === undefined) as false,
})

if (autocompleteContext.modelValue.value) {
  modelValue.value = autocompleteContext.modelValue.value
}

onMounted(() => {
  if (currentElement.value)
    rootContext.onInputElementChange(currentElement.value as HTMLInputElement)
})

const { isComposing, shouldDeferInput, handleCompositionStart, handleCompositionUpdate, handleCompositionEnd } = useComposing((event) => {
  const el = event.target as HTMLInputElement
  if (el)
    processInputValue(el.value)
})

function handleKeyDown(ev: KeyboardEvent) {
  // Don't swallow arrow keys mid-composition, they're used for IME candidate navigation
  if (isComposing.value)
    return
  ev.preventDefault()
  if (!rootContext.open.value)
    rootContext.onOpenChange(true)
}

function processInputValue(value: string) {
  if (!rootContext.open.value) {
    rootContext.onOpenChange(true)
    nextTick(() => {
      if (value) {
        rootContext.filterSearch.value = value
        listboxContext.highlightFirstItem()
      }
    })
  }
  else {
    rootContext.filterSearch.value = value
  }
  // Autocomplete-specific: update root's modelValue with the typed text
  autocompleteContext.modelValue.value = value
}

function handleInput(event: InputEvent) {
  if (shouldDeferInput.value)
    return
  processInputValue((event.target as HTMLInputElement).value)
}

function handleFocus() {
  if (rootContext.openOnFocus.value && !rootContext.open.value)
    rootContext.onOpenChange(true)
}

function handleClick() {
  if (rootContext.openOnClick.value && !rootContext.open.value)
    rootContext.onOpenChange(true)
}

// When root's modelValue changes externally (e.g. item click, programmatic), sync the input display
watch(autocompleteContext.modelValue, (newVal) => {
  const text = newVal ?? ''
  if (modelValue.value !== text)
    modelValue.value = text
})

// Restore input text when root triggers resetSearchTerm (e.g. on blur with resetSearchTermOnBlur)
rootContext.onResetSearchTerm(() => {
  modelValue.value = autocompleteContext.modelValue.value ?? ''
})

watch(rootContext.filterState, (_newValue, oldValue) => {
  if (!rootContext.isVirtual.value && (oldValue.count === 0)) {
    listboxContext.highlightFirstItem()
  }
})
</script>

<template>
  <ListboxFilter
    ref="primitiveElement"
    v-model="modelValue"
    :as="as"
    :as-child="asChild"
    :auto-focus="autoFocus"
    :disabled="disabled"
    :home-end-moves-caret="homeEndMovesCaret"
    :aria-expanded="rootContext.open.value"
    :aria-controls="rootContext.open.value ? contentId : undefined"
    :aria-activedescendant="rootContext.open.value ? listboxContext.highlightedElement.value?.id : undefined"
    aria-autocomplete="list"
    role="combobox"
    autocomplete="off"
    @click="handleClick"
    @input="handleInput"
    @keydown.down.up="handleKeyDown"
    @focus="handleFocus"
    @compositionstart="handleCompositionStart"
    @compositionupdate="handleCompositionUpdate"
    @compositionend="handleCompositionEnd"
  >
    <slot />
  </ListboxFilter>
</template>
