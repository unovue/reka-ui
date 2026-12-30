<script lang="ts">
import type { HTMLAttributes, Ref } from 'vue'
import type { PrimitiveProps } from '@/Primitive'
import type { FormFieldProps } from '@/shared/types'
import { useVModel } from '@vueuse/core'
import { isEqual } from 'ohash'
import { computed, nextTick, ref, toRefs, watch } from 'vue'
import { clamp, createRekaContext, isNullish, snapValueToStep, useFormControl, useLocale } from '@/shared'

export interface NumberFieldRootProps extends PrimitiveProps, FormFieldProps {
  /** The value of the number field when initially rendered. Use when you do not need to control the state of the number field. */
  defaultValue?: number
  /** The controlled value of the number field. Can be bound as `v-model`. */
  modelValue?: number | null
  /** The smallest value allowed for the input. */
  min?: number
  /** The largest value allowed for the input. */
  max?: number
  /** The amount that the input value changes with each increment or decrement "tick". */
  step?: number
  /** When `false`, prevents the value from snapping to the nearest increment of the step value */
  stepSnapping?: boolean
  /** When `true`, a typed value is kept as-is even if invalid (out of `min`/`max` range or off the step grid); step interactions still clamp and snap. The field does not flag the value as invalid (no `aria-invalid`/`data-invalid`), so validating and surfacing the error is up to the consumer. */
  allowInvalid?: boolean
  /** When `true`, committing text that cannot be parsed as a number (e.g. a lone `.` or `-`) keeps the current value and restores its formatted text, instead of clearing the value. Empty or whitespace-only input still clears the value. */
  keepValueOnUnparsableInput?: boolean
  /** When `true`, the input will be focused when the value changes. */
  focusOnChange?: boolean
  /** Formatting options for the value displayed in the number field. This also affects what characters are allowed to be typed by the user. */
  formatOptions?: Intl.NumberFormatOptions
  /** The locale to use for formatting and currencies */
  locale?: string
  /** When `true`, prevents the user from interacting with the Number Field. */
  disabled?: boolean
  /** When `true`, the Number Field is read-only. */
  readonly?: boolean
  /** When `true`, prevents the value from changing on wheel scroll. */
  disableWheelChange?: boolean
  /** When `true`, inverts the direction of the wheel change. */
  invertWheelChange?: boolean
  /** Id of the element */
  id?: string
  /** The value the first increment or decrement sets when the field is empty. It is clamped to `min`/`max` but not snapped to `step`. Defaults to `min`, or `0` when `min` is not set. */
  startingValue?: number
}

// `undefined` is emitted when the input is cleared. Documented here rather than on the member
// itself: the docs generator keys event descriptions by name globally, so a comment on
// `update:modelValue` leaks into every other component that emits it.
export type NumberFieldRootEmits = {
  'update:modelValue': [val: number | undefined]
}

interface NumberFieldRootContext {
  modelValue: Ref<number | undefined>
  handleIncrease: (multiplier?: number) => void
  handleDecrease: (multiplier?: number) => void
  handleMinMaxValue: (type: 'min' | 'max') => void
  inputEl: Ref<HTMLInputElement | undefined>
  /** Set by an input rendered through a `FieldControl`, which then owns the Field wiring. */
  wrappedByFieldControl: Ref<boolean>
  onInputElement: (el: HTMLInputElement) => void
  inputMode: Ref<HTMLAttributes['inputmode']>
  textValue: Ref<string>
  validate: (val: string) => boolean
  applyInputValue: (val: string) => void
  disabled: Ref<boolean>
  required: Ref<boolean>
  readonly: Ref<boolean>
  disableWheelChange: Ref<boolean>
  invertWheelChange: Ref<boolean>
  max: Ref<number | undefined>
  min: Ref<number | undefined>
  isDecreaseDisabled: Ref<boolean>
  isIncreaseDisabled: Ref<boolean>
  id: Ref<string | undefined>
}

export const [injectNumberFieldRootContext, provideNumberFieldRootContext] = createRekaContext<NumberFieldRootContext>('NumberFieldRoot')
</script>

<script setup lang="ts">
import { injectFieldRootContext } from '@/Field'
import { Primitive, usePrimitiveElement } from '@/Primitive'
import { useAgentRegistration } from '@/shared/useAgentRegistration'
import { VisuallyHiddenInput } from '@/VisuallyHidden'
import { handleDecimalOperation, useNumberFormatter, useNumberParser } from './utils'

defineOptions({
  inheritAttrs: false,
})

const props = withDefaults(defineProps<NumberFieldRootProps>(), {
  as: 'div',
  defaultValue: undefined,
  step: 1,
  stepSnapping: true,
  focusOnChange: true,
})
const emits = defineEmits<NumberFieldRootEmits>()
const { readonly, disableWheelChange, invertWheelChange, min, max, step, stepSnapping, allowInvalid, keepValueOnUnparsableInput, formatOptions, id, locale: propLocale, startingValue } = toRefs(props)

// An input rendered through a `FieldControl` is wired by that control: the NumberField then
// takes nothing from the Field and reports nothing to it.
const wrappedByFieldControl = ref(false)
const injectedFieldContext = injectFieldRootContext(null)
const fieldContext = computed(() => wrappedByFieldControl.value ? null : injectedFieldContext)
const disabled = computed(() => props.disabled || Boolean(fieldContext.value?.disabled.value))
const required = computed(() => props.required || Boolean(fieldContext.value?.required.value))
// The control's own name wins, as for Checkbox, Select and DateField.
const name = computed(() => props.name ?? fieldContext.value?.name.value)

const modelValue = useVModel(props, 'modelValue', emits, {
  defaultValue: props.defaultValue,
  passive: (props.modelValue === undefined) as false,
}) as Ref<number | undefined>

const inputEl = ref<HTMLInputElement>()

if (injectedFieldContext) {
  watch(modelValue, (value) => {
    const field = fieldContext.value
    if (!field || !inputEl.value || field.getControlElement() !== inputEl.value)
      return
    field.reportControlState({
      filled: !isNullish(value) && !Number.isNaN(value),
      // Restoring the initial value clears dirty. Only user edits can set it.
      dirty: isEqual(value ?? '', field.initialValue.value ?? '') ? false : undefined,
    })
  })
}

function setValue(value: number | undefined) {
  const previous = modelValue.value
  const input = inputEl.value
  modelValue.value = value
  const field = fieldContext.value
  if (field && input && previous !== value) {
    // A controlled update can be rejected or transformed by the parent.
    nextTick(() => {
      if (previous !== modelValue.value && field.getControlElement() === input)
        field.handleControlInput({ value: modelValue.value })
    })
  }
}

const { primitiveElement, currentElement } = usePrimitiveElement()

const locale = useLocale(propLocale)
const isFormControl = useFormControl(currentElement)

const isDecreaseDisabled = computed(() => {
  if (isNullish(modelValue.value) || isNaN(modelValue.value))
    return false
  // Disabled when a decrement can't produce a smaller in-range value.
  return getNextValue('decrease', modelValue.value) >= modelValue.value
})
const isIncreaseDisabled = computed(() => {
  if (isNullish(modelValue.value) || isNaN(modelValue.value))
    return false
  // Disabled when an increment can't produce a larger in-range value.
  return getNextValue('increase', modelValue.value) <= modelValue.value
})

// Compute the clamped value a single increment/decrement (or multi-step key) would land on.
// When snapping is enabled and `from` is off the step grid, a tick snaps to the nearest grid
// line in the requested direction (HTML stepUp/stepDown semantics), instead of adding a whole
// step and rounding to nearest — which overshoots (e.g. 18.98 + step 1 -> 19.98 -> 20 not 19).
function getNextValue(type: 'increase' | 'decrease', from: number, multiplier = 1): number {
  const stepValue = step.value ?? 1
  const operator = type === 'increase' ? '+' : '-'
  let nextValue: number

  if (stepSnapping.value && !isNaN(stepValue)) {
    const snapped = snapValueToStep(from, min.value, max.value, stepValue)
    if (snapped === from) {
      nextValue = handleDecimalOperation(operator, from, stepValue * multiplier)
    }
    else {
      // Align to the grid line in the requested direction first…
      const aligned = type === 'increase'
        ? (snapped > from ? snapped : handleDecimalOperation('+', snapped, stepValue))
        : (snapped < from ? snapped : handleDecimalOperation('-', snapped, stepValue))
      // …then apply any remaining steps for multi-step keys (PageUp/PageDown).
      nextValue = multiplier > 1
        ? handleDecimalOperation(operator, aligned, stepValue * (multiplier - 1))
        : aligned
    }
  }
  else {
    nextValue = handleDecimalOperation(operator, from, stepValue * multiplier)
  }

  return clampInputValue(nextValue)
}

function handleChangingValue(type: 'increase' | 'decrease', multiplier = 1) {
  if (props.focusOnChange) {
    inputEl.value?.focus()
  }
  if (disabled.value || props.readonly)
    return
  const currentInputValue = numberParser.parse(inputEl.value?.value ?? '')
  if (isNaN(currentInputValue)) {
    // Route the fallback through clampInputValue so the min/max contract still holds
    // (e.g. a negative max would otherwise be violated by the bare 0 fallback).
    // `startingValue` is used as given: kept within min/max, but not snapped to the step grid
    // (a starting price of 40 with step 3 stays 40). The next tick aligns it via getNextValue.
    setValue(startingValue.value === undefined
      ? clampInputValue(min.value ?? 0)
      : numberParser.parse(numberFormatter.format(clamp(startingValue.value, min.value, max.value))))
    return
  }

  const nextValue = getNextValue(type, currentInputValue, multiplier)
  // An out-of-range value (e.g. typed with `allowInvalid`) would be clamped against the requested
  // direction — ArrowUp above `max` would lower it. Do nothing instead, like HTML stepUp/stepDown.
  if (type === 'increase' ? nextValue < currentInputValue : nextValue > currentInputValue)
    return
  setValue(nextValue)
}

function handleIncrease(multiplier = 1) {
  handleChangingValue('increase', multiplier)
}
function handleDecrease(multiplier = 1) {
  handleChangingValue('decrease', multiplier)
}

function handleMinMaxValue(type: 'min' | 'max') {
  if (disabled.value || props.readonly)
    return
  if (type === 'min' && min.value !== undefined)
    setValue(clampInputValue(min.value))
  else if (type === 'max' && max.value !== undefined)
    setValue(clampInputValue(max.value))
}

// Formatter
const numberFormatter = useNumberFormatter(locale, formatOptions)
const numberParser = useNumberParser(locale, formatOptions)

const inputMode = computed<HTMLAttributes['inputmode']>(() => {
  // The inputMode attribute influences the software keyboard that is shown on touch devices.
  // Browsers and operating systems are quite inconsistent about what keys are available, however.
  // We choose between numeric and decimal based on whether we allow negative and fractional numbers,
  // and based on testing on various devices to determine what keys are available in each inputMode.
  const hasDecimals = numberFormatter.resolvedOptions().maximumFractionDigits! > 0

  return hasDecimals ? 'decimal' : 'numeric'
})
// Replace negative textValue formatted using currencySign: 'accounting'
// with a textValue that can be announced using a minus sign.
const textValueFormatter = useNumberFormatter(locale, formatOptions)
const textValue = computed(() => isNullish(modelValue.value) || isNaN(modelValue.value) ? '' : textValueFormatter.format(modelValue.value))

function validate(val: string) {
  // `allowInvalid` lets out-of-range values be typed, so the bounds are skipped here — they
  // would otherwise reject a leading minus sign whenever `min >= 0`. The value still has to
  // parse as a number, so non-numeric input stays rejected.
  if (allowInvalid.value)
    return numberParser.isValidPartialNumber(val)
  return numberParser.isValidPartialNumber(val, min.value, max.value)
}

function setInputValue(val: string) {
  if (inputEl.value)
    inputEl.value.value = val
}

function clampInputValue(val: number) {
  // Clamp to min and max, round to the nearest step, and round to specified number of digits
  let clampedValue: number
  if (step.value === undefined || isNaN(step.value) || !stepSnapping.value)
    clampedValue = clamp(val, min.value, max.value)
  else
    clampedValue = snapValueToStep(val, min.value, max.value, step.value)

  clampedValue = numberParser.parse(numberFormatter.format(clampedValue))
  return clampedValue
}

// Decimal digits of every script, plus the Han decimal numerals (`hanidec`), which Unicode does not class as digits.
const NUMERAL_REGEX = /[\p{Decimal_Number}〇一二三四五六七八九]/u

function applyInputValue(val: string) {
  // Blur and Enter also commit on a readonly input, where clamping or snapping would change the value.
  if (props.readonly)
    return setInputValue(textValue.value)

  const isBlank = !val.trim().length
  // The parser reads empty and numeral-free percent text (``, `%`, `-`) as zero, so both are decided before parsing:
  // text without any numeral is unparsable.
  const isUnparsable = isBlank || !NUMERAL_REGEX.test(val)
  const parsedValue = isUnparsable ? Number.NaN : numberParser.parse(val)
  if (isNaN(parsedValue)) {
    // Text that cannot be parsed clears the value, unless `keepValueOnUnparsableInput` asks to keep it.
    if (!keepValueOnUnparsableInput.value || isBlank)
      setValue(undefined)
  }
  else if (allowInvalid.value) {
    // Keep the typed value as-is, only normalize formatting precision
    setValue(numberParser.parse(numberFormatter.format(parsedValue)))
  }
  else {
    setValue(clampInputValue(parsedValue))
  }

  // Set to empty state if input value is empty
  if (!val.length)
    return setInputValue(val)

  // Otherwise show the formatted version of the current number (empty when there is none)
  return setInputValue(textValue.value)
}

const agentContext = provideNumberFieldRootContext({
  modelValue,
  handleDecrease,
  handleIncrease,
  handleMinMaxValue,
  inputMode,
  inputEl,
  wrappedByFieldControl,
  onInputElement: el => inputEl.value = el,
  textValue,
  readonly,
  validate,
  applyInputValue,
  disabled,
  required,
  disableWheelChange,
  invertWheelChange,
  max,
  min,
  isDecreaseDisabled,
  isIncreaseDisabled,
  id,
})
useAgentRegistration('number-field', agentContext, props, currentElement)
</script>

<template>
  <Primitive
    v-bind="$attrs"
    ref="primitiveElement"
    role="group"
    :as="as"
    :as-child="asChild"
    :data-disabled="disabled ? '' : undefined"
    :data-readonly="readonly ? '' : undefined"
  >
    <slot
      :model-value="modelValue"
      :text-value="textValue"
      :readonly="readonly"
    />

    <VisuallyHiddenInput
      v-if="isFormControl && name"
      type="text"
      :value="modelValue"
      :name="name"
      :disabled="disabled"
      :readonly="readonly"
      :required="required"
    />
  </Primitive>
</template>
