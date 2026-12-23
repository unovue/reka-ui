<script lang="ts">
import type { ListboxFilterEmits, ListboxFilterProps } from '@/Listbox'
import { useVModel } from '@vueuse/core'
import { computed, nextTick, onMounted, watch } from 'vue'
import { usePrimitiveElement } from '@/Primitive'
import { useComposing, useRenderedContentId } from '@/shared'

export type ComboboxInputEmits = ListboxFilterEmits
export interface ComboboxInputProps extends ListboxFilterProps {
  /** The display value of input for selected item. Does not work with `multiple`. */
  displayValue?: (val: any) => string
  /**
   * Whether to move focus to the input when the combobox opens, whether it is opened
   * by the trigger, the keyboard or the `open` prop. <br>
   * Set to `false` to leave focus where it is, for example to keep the on-screen keyboard closed
   * on touch devices when the input sits inside `ComboboxContent`. The user can still focus the
   * input to type and navigate. While the combobox is open, `ArrowDown` / `ArrowUp` on a focused
   * `ComboboxTrigger` move focus to the input. <br>
   * This is separate from `autoFocus`, which only focuses the input when it mounts.
   * @defaultValue true
   */
  focusOnOpen?: boolean
}
</script>

<script setup lang="ts">
import { ListboxFilter } from '@/Listbox'
import { injectListboxRootContext } from '@/Listbox/ListboxRoot.vue'
import { injectComboboxRootContext } from './ComboboxRoot.vue'

const props = withDefaults(defineProps<ComboboxInputProps>(), {
  as: 'input',
  focusOnOpen: true,
})
const emits = defineEmits<ComboboxInputEmits>()

const rootContext = injectComboboxRootContext()
const contentId = useRenderedContentId(rootContext)
const listboxContext = injectListboxRootContext()
const { primitiveElement, currentElement } = usePrimitiveElement()

const modelValue = useVModel(props, 'modelValue', emits, {
  passive: (props.modelValue === undefined) as false,
})

watch(() => props.focusOnOpen, value => rootContext.focusInputOnOpen.value = value, { immediate: true })

onMounted(() => {
  if (currentElement.value)
    rootContext.onInputElementChange(currentElement.value as HTMLInputElement)
})

let displayedLabel: string | undefined

const { isComposing, shouldDeferInput, handleCompositionStart, handleCompositionUpdate, handleCompositionEnd } = useComposing((event) => {
  const el = event.target as HTMLInputElement
  // Cancelling an unchanged composition leaves the displayed selection intact.
  if (el && (event.data !== '' || el.value !== displayedLabel))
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
  displayedLabel = undefined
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

function handleBlur(ev: FocusEvent) {
  if (!rootContext.open.value)
    return

  const nextFocus = ev.relatedTarget as Element | null

  // If focus moves to nothing (e.g. click on non-focusable area), let DismissableLayer handle it
  if (!nextFocus)
    return

  const isInsideRoot = rootContext.parentElement.value?.contains(nextFocus)
  const isInsideContent = document.getElementById(rootContext.contentId)?.contains(nextFocus)

  if (!isInsideRoot && !isInsideContent) {
    // Delay to let FocusScope's focus-restoration (handleFocusOut) run first.
    // Without this, closing fires before FocusScope can pull focus back inside,
    // causing a second combobox to immediately close when switching between two.
    requestAnimationFrame(() => {
      if (!rootContext.open.value)
        return
      const active = document.activeElement
      const isStillOutside = !rootContext.parentElement.value?.contains(active)
        && !document.getElementById(rootContext.contentId)?.contains(active)
      if (isStillOutside) {
        rootContext.onOpenChange(false)
      }
    })
  }
}

function handleClick() {
  if (rootContext.openOnClick.value && !rootContext.open.value)
    rootContext.onOpenChange(true)
}

function getSelectedLabel() {
  const value = rootContext.modelValue.value
  if (props.displayValue)
    return props.displayValue(value)
  if (!rootContext.multiple.value && value != null && typeof value !== 'object')
    return value.toString()
  return ''
}

const selectedLabel = computed(() => {
  if (rootContext.resetSearchTermOnSelect.value && !rootContext.isUserInputted.value)
    return getSelectedLabel()
  return undefined
})

function resetSearchTerm(label = getSelectedLabel()) {
  displayedLabel = label
  modelValue.value = label

  nextTick(() => {
    // Temporary force reassign
    // eslint-disable-next-line no-self-assign
    modelValue.value = modelValue.value
  })
}

rootContext.onResetSearchTerm(() => {
  resetSearchTerm()
})

watch(rootContext.modelValue, () => {
  if (!isComposing.value && selectedLabel.value !== undefined)
    resetSearchTerm(selectedLabel.value)
}, { immediate: true, deep: true })

// A displayValue lookup can resolve after selection. Never replace a search,
// even if it happens to match the previous label.
watch([selectedLabel, isComposing], ([label, composing]) => {
  if (composing || label === undefined || displayedLabel === undefined)
    return
  if (label !== displayedLabel && modelValue.value === displayedLabel)
    resetSearchTerm(label)
})

watch(rootContext.filterState, (_newValue, oldValue) => {
  // we exclude virtualized list as the state would be constantly updated,
  // and only change highlight when previously there were no items displayed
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
    @blur="handleBlur"
    @compositionstart="handleCompositionStart"
    @compositionupdate="handleCompositionUpdate"
    @compositionend="handleCompositionEnd"
  >
    <slot />
  </ListboxFilter>
</template>
