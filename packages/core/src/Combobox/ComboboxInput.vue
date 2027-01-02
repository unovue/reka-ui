<script lang="ts">
import type { ComboboxInputChangeReason, ComboboxOpenChangeReason } from './useCombobox'
import type { ListboxFilterProps } from '@/Listbox'
import type { BaseChangeReason, ChangeEventDetails } from '@/shared'
import { computed, getCurrentScope, mergeProps, nextTick, onMounted, onUnmounted, toRef, toValue, watch } from 'vue'
import { getElementByIdFrom, useControllableState, useForwardElement, useRenderedContentId } from '@/shared'

export type ComboboxInputEmits = {
  /** Called before the input text changes; `details.cancel()` keeps the current text. */
  'beforeUpdate:modelValue': [value: string, details: ChangeEventDetails<ComboboxInputChangeReason>]
  /** Event handler called when the input text changes. */
  'update:modelValue': [value: string, details: ChangeEventDetails<ComboboxInputChangeReason>]
}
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
import { renderAsEmpty, rendersChildren } from '@/Primitive/renderAs'
import { formAttrs } from '@/shared/useFormControl'
import { injectComboboxRootContext } from './ComboboxRoot.vue'
import { createComboboxInputSurface, getComboboxInputText, hasComboboxValue } from './useCombobox'
import { getComboboxInputFieldAttrs, injectComboboxFieldContext } from './useComboboxField'

// `$attrs` are merged in the render (as the fall-through did) so the Field's
// aria ids can be merged with the consumer's.
defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<ComboboxInputProps>(), {
  as: 'input',
  focusOnOpen: true,
})
const emits = defineEmits<ComboboxInputEmits>()

defineSlots<{
  default?: (props: {
    /** Current input values */
    modelValue: typeof modelValue.value
  }) => any
}>()

const rootContext = injectComboboxRootContext()
// Read only in event handlers: the input's prop itself, rather than a watcher copying it.
rootContext.focusInputOnOpen = toRef(props, 'focusOnOpen')
const fieldContext = injectComboboxFieldContext(null)
const { forwardRef, currentElement, expose } = useForwardElement()
defineExpose(expose)

// The input text, with change details (#2828): typing is `'input-change'` and
// cancellable through `beforeUpdate:modelValue`.
const { state: modelValue, setState: setText } = useControllableState<string, ComboboxInputChangeReason>({
  prop: () => props.modelValue,
  defaultValue: '',
  name: 'modelValue',
  emit: emits,
})

// role/aria, the open-on-type/focus/click handling, IME composition and the
// keyboard (routed through `getNavigationIntent`) come from the shared surface.
// `aria-controls` references the content only while its element is rendered.
const contentId = useRenderedContentId(rootContext)
const surface = createComboboxInputSurface(rootContext, {
  modelValue,
  setText: (value, event) => {
    const previous = modelValue.value ?? ''
    // A cancelled text change keeps the text and the selection.
    if (!setText(value, 'input-change', event)) {
      // Not a cancelled change when the typed text is the text already there.
      if (value === previous)
        isSearch = true
      return false
    }
    // Base UI: emptying the input (outside the popup) clears a single value.
    // Decided by the accepted text, not a reread of a controlled text prop
    // (still the old text here). A cancelled clear keeps the selection, so its
    // text comes back and the surface restores the element.
    if (!value && !rootContext.multiple.value && rootContext.modelValue.value != null
      && !getElementByIdFrom(rootContext.parentElement.value, rootContext.contentId)?.contains(currentElement.value as Element)
      && !rootContext.clearModelValue(event, 'input-clear')) {
      setText(previous, 'none', event)
      return false
    }
    isSearch = true
    // Android commits the text of a composition as it is typed.
    hasUncommittedText = false
    return true
  },
  onComposing: (isComposing, event) => {
    hasUncommittedText = isComposing
    // Cancelling a composition that changed nothing leaves the text of the selection,
    // which may have changed meanwhile.
    if (!isComposing && !isSearch && event.data === '' && (event.target as HTMLInputElement).value === shownText) {
      const text = getSelectionText()
      // The selection can have changed to one with the same text, which writes nothing.
      if (text !== undefined)
        shownValue = rootContext.modelValue.value
      refreshSelectionText(text)
      return false
    }
  },
  disabled: () => props.disabled,
  closeOnBlur: true,
  // Base UI: Escape on a closed combobox clears the value and the text. A
  // cancelled value clear keeps both; the event stops only when something was cleared.
  onClosedEscape: (event) => {
    const filled = hasComboboxValue(rootContext.modelValue.value)
    if (filled && !rootContext.clearModelValue(event, 'escape-key'))
      return
    setText('', 'escape-key', event)
    if (filled)
      event.stopPropagation()
  },
})

const inputAttrs = () => ({ ...formAttrs(rootContext.form), ...surface.attrs.value })

onMounted(() => {
  // The input owns the keyboard: the items are highlighted, never focused.
  rootContext.focusable.value = false
  if (currentElement.value)
    rootContext.onInputElementChange(currentElement.value as HTMLInputElement)
  setTimeout(() => {
    // make sure all DOM was flushed, then capture the focus
    if (props.autoFocus)
      currentElement.value?.focus()
  }, 1)
})

onUnmounted(() => {
  rootContext.focusable.value = true
  // Unless another input took its place: the field's label then follows the trigger.
  if (!rootContext.inputElement.value?.isConnected)
    rootContext.onInputElementChange(undefined)
})

// Inside a Field, followed rather than read once: an as-child swap replaces
// the element while the input stays mounted, and the field focuses (and
// labels) the connected one.
if (fieldContext) {
  watch(currentElement, (element, previous) => {
    if (element)
      rootContext.onInputElementChange(element as HTMLInputElement)
    else if (rootContext.inputElement.value === previous)
      rootContext.onInputElementChange(undefined)
  }, { flush: 'post' })
}

// The selection the text was last reset to, and the last text that was not cancelled.
let shownValue: unknown
let shownText: string | undefined
// Whether the text was typed since, even where it matches `shownText`; and whether the
// element shows IME text that is not in the model yet.
let isSearch = false
let hasUncommittedText = false

// The text of the selection while the input follows it, else `undefined`.
function getSelectionText() {
  return rootContext.resetSearchTermOnSelect.value && !rootContext.isUserInputted.value
    ? getComboboxInputText(rootContext, props.displayValue)
    : undefined
}

// Only where the input still shows the text of a selection: typed text is left
// alone, also text a close retained (`resetSearchTermOnBlur` off).
function refreshSelectionText(text: string | undefined) {
  if (text !== undefined && !isSearch && !hasUncommittedText
    && shownText !== undefined && shownText !== text && shownText === (modelValue.value ?? '')) {
    resetSearchTerm('none')
  }
}

function resetSearchTerm(reason: ComboboxInputChangeReason | BaseChangeReason) {
  const text = getComboboxInputText(rootContext, props.displayValue)
  shownValue = rootContext.modelValue.value
  // A cancelled change leaves the previous text, which a later label still replaces.
  if (setText(text, reason) || text === (modelValue.value ?? '') || shownText === undefined) {
    shownText = text
    isSearch = false
  }
  nextTick(() => {
    // The text can be unchanged while the DOM still shows typed text (a
    // controlled text the parent kept): patch the element back.
    const input = currentElement.value as HTMLInputElement | undefined
    if (input && input.value !== (modelValue.value ?? ''))
      input.value = modelValue.value ?? ''
  })
}

// Closing resets the text: `'escape-key'` for Escape, `'input-clear'` when
// there is no selection to show, else `'none'`.
rootContext.onResetSearchTerm((closeReason?: ComboboxOpenChangeReason | BaseChangeReason) => {
  resetSearchTerm(closeReason === 'escape-key'
    ? 'escape-key'
    : getComboboxInputText(rootContext, props.displayValue) === '' ? 'input-clear' : 'none')
})

rootContext.onClearInput((event?: Event) => {
  // `false` (a cancelled `beforeUpdate:modelValue`) keeps the text, and `ComboboxCancel` stops.
  return setText('', 'clear-press', event) || (modelValue.value ?? '') === ''
})

// `items` on the root as last read by the watcher below, and as last handled by
// it; and whether the watcher of the selection text was created.
const scope = getCurrentScope()
let itemsSeen: unknown
let lastItems: unknown
// Only whether there is one: an inline function is a new one on every render of the parent.
const hasDisplayValue = computed(() => !!(props.displayValue || rootContext.displayValue))
let lastHasDisplayValue = hasDisplayValue.value
let isWatchingSelectionText = false

watch(() => {
  // Only whether `items` is set and which object it is. Its content is read by
  // the watcher created below.
  itemsSeen = toValue(rootContext.items)
  void hasDisplayValue.value
  return rootContext.modelValue.value
}, (value, oldValue) => {
  if (!isWatchingSelectionText && (itemsSeen !== undefined || hasDisplayValue.value)) {
    isWatchingSelectionText = true
    // With `items` or a `displayValue`, a label that arrives or changes later
    // (items loaded after the value, a language switch) updates the text of the
    // same selection, on close when it arrived while the popup was open. It runs
    // when the text changes, so `items` replaced or extended with the same label
    // does nothing. Created with the first `items` or `displayValue`, so that a
    // root without them has no watcher for it.
    scope?.run(() => watch(getSelectionText, (text) => {
      if (shownValue === rootContext.modelValue.value)
        refreshSelectionText(text)
    }, { immediate: true }))
  }
  if (itemsSeen !== lastItems || hasDisplayValue.value !== lastHasDisplayValue) {
    lastItems = itemsSeen
    lastHasDisplayValue = hasDisplayValue.value
    // `items` or `displayValue` was set or replaced under the same selection: there is no
    // selection change to handle. Not on the first run, which has no text yet.
    if (value === oldValue && shownText !== undefined)
      return
  }
  if (!rootContext.resetSearchTermOnSelect.value)
    return
  const reason = rootContext.lastChangeDetails.value.reason
  if (rootContext.isUserInputted.value && rootContext.multiple.value && (reason === 'item-press' || reason === 'item-keydown')) {
    // Base UI: picking an item while filtering a multiple combobox clears the
    // text and the filter; the popup stays open. A cancelled clear keeps both.
    // A text that is already empty (a controlled one the parent reset) still
    // clears the filter. When the element still shows typed text over it, the
    // clear runs anyway (`force`), so the parent can cancel it.
    const input = currentElement.value as HTMLInputElement | undefined
    const isEmpty = (modelValue.value ?? '') === ''
    const shown = isEmpty && !!input?.value
    if (setText('', 'input-clear', undefined, { force: shown }) || (isEmpty && !shown)) {
      rootContext.filterSearch.value = ''
      if (shown)
        input!.value = ''
    }
    return
  }
  // Uncommitted IME text stays; the end of the composition decides what it becomes.
  if (!rootContext.isUserInputted.value && !hasUncommittedText) {
    // A selection writes the selected text; a parent's value is `'none'`.
    const changeReason = rootContext.lastChangeDetails.value.reason
    resetSearchTerm(changeReason === 'clear-press'
      ? 'clear-press'
      : changeReason === 'item-press' || changeReason === 'item-keydown' || changeReason === 'select-all' || changeReason === 'range-select'
        ? 'item-press'
        : 'none')
  }
}, { immediate: true, deep: true })

watch(rootContext.filterState, (_newValue, oldValue) => {
  // A virtualized list updates its state constantly; otherwise only re-highlight
  // when there were no items to show before.
  if (!rootContext.isVirtual.value && oldValue.count === 0)
    rootContext.highlightFirstItem()
})
</script>

<template>
  <component
    :is="renderAsEmpty(as, asChild)"
    :ref="forwardRef"
    v-bind="fieldContext ? getComboboxInputFieldAttrs(fieldContext, inputAttrs(), $attrs) : mergeProps(inputAttrs(), $attrs)"
    :aria-controls="rootContext.open.value ? contentId : undefined"
  >
    <template
      v-if="rendersChildren(as, asChild)"
      #default
    >
      <slot :model-value="modelValue" />
    </template>
  </component>
</template>
