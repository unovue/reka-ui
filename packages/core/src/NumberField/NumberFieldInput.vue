<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'
import { nextTick, onBeforeUnmount, onMounted, ref, useAttrs, watch } from 'vue'
import { getActiveElement, useComposing, useKbd, useTranslations } from '@/shared'
import { injectNumberFieldRootContext } from './NumberFieldRoot.vue'

export interface NumberFieldInputProps extends PrimitiveProps {
}
</script>

<script setup lang="ts">
import { injectFieldRootContext } from '@/Field'
import { injectFieldControlContext } from '@/Field/fieldControlContext'
import { getFieldAriaAttrs } from '@/Field/getFieldAriaAttrs'
import { Primitive, usePrimitiveElement } from '@/Primitive'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<NumberFieldInputProps>(), {
  as: 'input',
})

const t = useTranslations()

const { primitiveElement, currentElement } = usePrimitiveElement()
const rootContext = injectNumberFieldRootContext()
// Rendered through a `FieldControl` (`<FieldControl as-child>`), that control binds the Field's
// attributes and registers with the Field, so this input and its root stay out of it.
const wrappedByFieldControl = Boolean(injectFieldControlContext(null))
const fieldContext = wrappedByFieldControl ? null : injectFieldRootContext(null)
if (wrappedByFieldControl)
  rootContext.wrappedByFieldControl.value = true
const attrs = useAttrs()
function getInputId() {
  return (attrs.id as string | undefined) ?? rootContext.id.value ?? fieldContext?.fieldId.value
}

function getFieldAttrs() {
  if (!fieldContext)
    return attrs

  return {
    ...fieldContext.dataAttributes.value,
    ...attrs,
    'data-disabled': rootContext.disabled.value ? '' : attrs['data-disabled'],
    ...getFieldAriaAttrs(fieldContext, attrs),
    'aria-required': attrs['aria-required'] ?? (rootContext.required.value || undefined),
  }
}

const kbd = useKbd()
const { isComposing, handleCompositionStart, handleCompositionEnd } = useComposing()

function handleKeydown(event: KeyboardEvent) {
  // Don't step/apply mid-composition, keys are used for IME candidate navigation and commit.
  // `isComposing` stays true until the tick after `compositionend`, so the commit keydown
  // (which can report `event.isComposing === false`) is still skipped.
  if (isComposing.value || event.isComposing)
    return

  switch (event.key) {
    case kbd.ARROW_UP:
      event.preventDefault()
      rootContext.handleIncrease()
      break
    case kbd.ARROW_DOWN:
      event.preventDefault()
      rootContext.handleDecrease()
      break
    case kbd.PAGE_UP:
      event.preventDefault()
      rootContext.handleIncrease(10)
      break
    case kbd.PAGE_DOWN:
      event.preventDefault()
      rootContext.handleDecrease(10)
      break
    case kbd.HOME:
      event.preventDefault()
      rootContext.handleMinMaxValue('min')
      break
    case kbd.END:
      event.preventDefault()
      rootContext.handleMinMaxValue('max')
      break
    case kbd.ENTER:
      commit((event.target as HTMLInputElement)?.value)
      break
  }
}

function commit(value: string | undefined) {
  rootContext.applyInputValue(value ?? '')
  // The committed text can leave `textValue` unchanged (reformatted, reverted or rejected input),
  // so the watcher below would not run and the next render would bring back the stale typed text.
  // Resync the bound value with what was just written to the element.
  inputValue.value = (currentElement.value as HTMLInputElement | undefined)?.value ?? rootContext.textValue.value
}

function handleWheelEvent(event: WheelEvent) {
  if (rootContext.disableWheelChange.value)
    return

  // only handle when in focus
  if (event.target !== getActiveElement())
    return

  // if on a trackpad, users can scroll in both X and Y at once, check the magnitude of the change
  // if it's mostly in the X direction, then just return, the user probably doesn't mean to inc/dec
  // this isn't perfect, events come in fast with small deltas and a part of the scroll may give a false indication
  // especially if the user is scrolling near 45deg
  if (Math.abs(event.deltaY) <= Math.abs(event.deltaX))
    return

  event.preventDefault()
  if (event.deltaY > 0)
    rootContext.invertWheelChange.value ? rootContext.handleDecrease() : rootContext.handleIncrease()
  else if (event.deltaY < 0)
    rootContext.invertWheelChange.value ? rootContext.handleIncrease() : rootContext.handleDecrease()
}

let unregisterControl: (() => void) | undefined
onMounted(() => {
  unregisterControl = fieldContext?.registerControl({
    id: getInputId,
    element: () => currentElement.value,
    getValue: () => rootContext.modelValue.value,
    disabled: () => rootContext.disabled.value,
    readonly: () => rootContext.readonly.value,
    required: () => rootContext.required.value,
    isFilled: value => value != null && !Number.isNaN(value),
  })
  rootContext.onInputElement(currentElement.value as HTMLInputElement)
})

onBeforeUnmount(() => {
  unregisterControl?.()
  if (wrappedByFieldControl)
    rootContext.wrappedByFieldControl.value = false
})

function handleBlur(event: FocusEvent) {
  const input = event.target as HTMLInputElement
  commit(input.value)
  if (fieldContext) {
    nextTick(() => {
      if (fieldContext.getControlElement() === input && !input.matches(':focus'))
        fieldContext.handleControlBlur()
    })
  }
}

const inputValue = ref(rootContext.textValue.value)
watch(rootContext.textValue, (value) => {
  inputValue.value = value
})

function handleChange() {
  requestAnimationFrame(() => {
    inputValue.value = rootContext.textValue.value
  })
}
</script>

<template>
  <!-- The attrs go last: a consumer's listener runs after the input's own, so its `blur` reads the committed value. -->
  <!-- eslint-disable vue/attributes-order -->
  <Primitive
    :id="getInputId()"
    ref="primitiveElement"
    :as="props.as"
    :as-child="props.asChild"
    :value="inputValue"
    role="spinbutton"
    type="text"
    tabindex="0"
    :inputmode="rootContext.inputMode.value"
    :disabled="rootContext.disabled.value ? '' : undefined"
    :data-disabled="rootContext.disabled.value ? '' : undefined"
    :readonly="rootContext.readonly.value ? '' : undefined"
    :data-readonly="rootContext.readonly.value ? '' : undefined"
    autocomplete="off"
    autocorrect="off"
    spellcheck="false"
    :aria-roledescription="t('numberFieldRoleDescription')"
    :aria-valuenow="rootContext.modelValue.value"
    :aria-valuemin="rootContext.min.value"
    :aria-valuemax="rootContext.max.value"
    @focus="fieldContext?.handleControlFocus()"
    @keydown="handleKeydown"
    @wheel="handleWheelEvent"
    @beforeinput="(event: InputEvent) => {
      if (event.isComposing) return
      // A collapsed deletion carries no data, so nextValue would repeat the current value; undo and redo read the same
      // Every deletion is skipped so they stay consistent, and applyInputValue reformats on blur
      if (event.inputType.startsWith('delete') || event.inputType.startsWith('history')) return
      const target = event.target as HTMLInputElement
      let nextValue
        = target.value.slice(0, target.selectionStart ?? undefined)
          + (event.data ?? '')
          + target.value.slice(target.selectionEnd ?? undefined);

      // validate
      if (!rootContext.validate(nextValue))
        event.preventDefault()
    }"
    @input="(event: InputEvent) => {
      const target = event.target as HTMLInputElement
      inputValue = target.value
    }"
    @change="handleChange"
    @blur="handleBlur"
    @compositionstart="handleCompositionStart"
    @compositionend="handleCompositionEnd"
    v-bind="getFieldAttrs()"
  >
    <!-- eslint-enable vue/attributes-order -->
    <slot />
  </Primitive>
</template>
