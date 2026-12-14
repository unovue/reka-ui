<script lang="ts">
import type { DateValue } from '@internationalized/date'
import type { Ref } from 'vue'
import type { Matcher } from '@/date'
import type { PrimitiveProps } from '@/Primitive'
import type { DateStep, Formatter } from '@/shared'
import type { Granularity, HourCycle, SegmentPart, SegmentValueObj } from '@/shared/date'
import type { Direction, FormFieldProps } from '@/shared/types'
import { hasTime, isBefore, isSameDateSelection, isSameDateValue } from '@/date'
import { createRekaContext, getActiveElement, isNullish, useDateFormatter, useDirection, useKbd, useLocale } from '@/shared'
import {
  createContent,
  createModelValueSetter,
  getDefaultDate,
  getInputType,
  getSegmentElements,
  getSnappedSegmentDate,
  initializeSegmentValues,
  isSegmentDayValid,
  isSegmentNavigationKey,
  normalizeDateStep,
  normalizeHourCycle,
  normalizeInputValue,
  syncSegmentValues,
  useFieldSegmentElements,
  useSegmentNavigation,
} from '@/shared/date'

type DateFieldRootContext = {
  locale: Ref<string>
  modelValue: Ref<DateValue | undefined>
  placeholder: Ref<DateValue>
  isDateUnavailable?: Matcher
  isInvalid: Ref<boolean>
  disabled: Ref<boolean>
  readonly: Ref<boolean>
  formatter: Formatter
  hourCycle: HourCycle
  step: Ref<DateStep>
  stepSnapping: Ref<boolean>
  segmentValues: Ref<SegmentValueObj>
  segmentContents: Ref<{ part: SegmentPart, value: string }[]>
  elements: Ref<Set<HTMLElement>>
  focusNext: () => void
  setFocusedElement: (el: HTMLElement) => void
}

export interface DateFieldRootProps extends PrimitiveProps, FormFieldProps {
  /** The default value for the calendar */
  defaultValue?: DateValue
  /** The default placeholder date */
  defaultPlaceholder?: DateValue
  /** The placeholder date, which is used to determine what month to display when no date is selected. This updates as the user navigates the calendar and can be used to programmatically control the calendar view */
  placeholder?: DateValue
  /** The controlled value of the field. Can be bound as `v-model`. */
  modelValue?: DateValue | null
  /** The hour cycle used for formatting times. Defaults to the local preference */
  hourCycle?: HourCycle
  /** The stepping interval for the time fields. Defaults to `1`. */
  step?: DateStep
  /** Whether to enforce snapping the time value to the nearest step increment after input. Defaults to `false`. */
  stepSnapping?: boolean
  /** The granularity to use for formatting times. Defaults to day if a CalendarDate is provided, otherwise defaults to minute. The field will render segments for each part of the date up to and including the specified granularity */
  granularity?: Granularity
  /** Whether or not to hide the time zone segment of the field */
  hideTimeZone?: boolean
  /** The maximum date that can be selected */
  maxValue?: DateValue
  /** The minimum date that can be selected */
  minValue?: DateValue
  /** The locale to use for formatting dates */
  locale?: string
  /** Whether or not the date field is disabled */
  disabled?: boolean
  /** Whether or not the date field is readonly */
  readonly?: boolean
  /** A function that returns whether or not a date is unavailable */
  isDateUnavailable?: Matcher
  /** Id of the element */
  id?: string
  /**
   * The `autocomplete` attribute of the hidden native input, such as `bday` for a birth date.
   * The input has the type `date` (`datetime-local` when the field has a time), so only a token for a whole date applies to it.
   * See [WCAG 1.3.5 Identify Input Purpose](https://www.w3.org/WAI/WCAG22/Understanding/identify-input-purpose).
   */
  autocomplete?: string
  /** The reading direction of the date field when applicable. <br> If omitted, inherits globally from `ConfigProvider` or assumes LTR (left-to-right) reading mode. */
  dir?: Direction
}

export type DateFieldRootEmits = {
  /** Event handler called whenever the model value changes */
  'update:modelValue': [date: DateValue | undefined]
  /** Event handler called whenever the placeholder value changes */
  'update:placeholder': [date: DateValue]
}

export const [injectDateFieldRootContext, provideDateFieldRootContext]
  = createRekaContext<DateFieldRootContext>('DateFieldRoot')
</script>

<script setup lang="ts">
import { useVModel } from '@vueuse/core'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, toRefs, useAttrs, watch } from 'vue'
import { injectFieldRootContext } from '@/Field'
import { Primitive } from '@/Primitive'
import { VisuallyHidden } from '@/VisuallyHidden'

defineOptions({
  inheritAttrs: false,
})

const props = withDefaults(defineProps<DateFieldRootProps>(), {
  defaultValue: undefined,
  disabled: false,
  readonly: false,
  placeholder: undefined,
  isDateUnavailable: undefined,
  stepSnapping: false,
})
const emits = defineEmits<DateFieldRootEmits>()
defineSlots<{
  default?: (props: {
    /** The current date of the field */
    modelValue: DateValue | undefined
    /** The date field segment contents */
    segments: { part: SegmentPart, value: string }[]
    /** Value if the input is invalid */
    isInvalid: boolean
  }) => any
}>()

const { disabled: propDisabled, readonly, isDateUnavailable: propsIsDateUnavailable, granularity, defaultValue, stepSnapping, dir: propDir, locale: propLocale } = toRefs(props)
const locale = useLocale(propLocale)
const dir = useDirection(propDir)

// Optional Field participation: `injectFieldRootContext(null)` returns
// `null` (instead of throwing) outside a `FieldRoot`, so every Field binding
// is inert — and byte-for-byte identical to before — when there is no Field.
// Field's `name`/`required`/`disabled` act as fallbacks for the local props.
const fieldContext = injectFieldRootContext(null)
const disabled = computed(() => Boolean(propDisabled.value || fieldContext?.disabled.value))
const resolvedName = computed(() => props.name ?? fieldContext?.name.value)
const resolvedRequired = computed(() => (fieldContext ? (props.required || fieldContext.required.value) : props.required))

const formatter = useDateFormatter(locale.value, {
  hourCycle: normalizeHourCycle(props.hourCycle),
})
const { syncRoot, parentElement, segmentElements } = useFieldSegmentElements(locale, getSegmentElements)

const isPassive = props.modelValue === undefined

const modelValue = useVModel(props, 'modelValue', emits, {
  defaultValue: defaultValue.value,
  passive: isPassive as false,
}) as Ref<DateValue>

// What the segments write to, so a field with no `modelValue` bound reports being cleared.
const segmentModelValue = computed({
  get: () => modelValue.value as DateValue | undefined,
  set: createModelValueSetter<DateValue>({
    modelValue,
    isPassive,
    getProp: () => props.modelValue,
    emitClear: () => emits('update:modelValue', undefined),
  }),
})

const defaultDate = getDefaultDate({
  defaultPlaceholder: props.placeholder,
  granularity: granularity.value,
  defaultValue: modelValue.value,
  locale: props.locale,
})

const placeholder = useVModel(props, 'placeholder', emits, {
  defaultValue: props.defaultPlaceholder ?? defaultDate.copy(),
  passive: (props.placeholder === undefined) as false,
}) as Ref<DateValue>

const step = computed(() => normalizeDateStep(props))

const inferredGranularity = computed(() => {
  if (props.granularity)
    return !hasTime(placeholder.value) ? 'day' : props.granularity

  return hasTime(placeholder.value) ? 'minute' : 'day'
})

const isInvalid = computed(() => {
  if (!modelValue.value)
    return false

  if (propsIsDateUnavailable.value?.(modelValue.value))
    return true

  if (props.minValue && isBefore(modelValue.value, props.minValue))
    return true

  if (props.maxValue && isBefore(props.maxValue, modelValue.value))
    return true

  return false
})

const initialSegments = initializeSegmentValues(inferredGranularity.value)

const segmentValues = ref<SegmentValueObj>(modelValue.value ? { ...syncSegmentValues({ value: modelValue.value, formatter }) } : { ...initialSegments })

const allSegmentContent = computed(() => createContent({
  granularity: inferredGranularity.value,
  dateRef: placeholder.value,
  formatter,
  hideTimeZone: props.hideTimeZone,
  hourCycle: props.hourCycle,
  segmentValues: segmentValues.value,
  locale,
}))

const segmentContents = computed(() => allSegmentContent.value.arr)

const editableSegmentContents = computed(() => segmentContents.value.filter(({ part }) => part !== 'literal'))

watch(locale, (value) => {
  if (formatter.getLocale() !== value)
    formatter.setLocale(value)
})

watch(modelValue, (value, previous) => {
  if (isSameDateSelection(previous, value, isSameDateValue))
    return

  if (!isNullish(value) && !isSameDateValue(placeholder.value, value))
    placeholder.value = value.copy()
})

watch([modelValue, locale], ([_modelValue]) => {
  if (!isNullish(_modelValue)) {
    segmentValues.value = { ...syncSegmentValues({ value: _modelValue, formatter }) }
  }
  // If segment has null value, means that user modified it, thus do not reset the segmentValues
  else if (Object.values(segmentValues.value).every(value => value !== null) && isNullish(_modelValue) && isSegmentDayValid(placeholder.value, segmentValues.value)) {
    segmentValues.value = { ...initialSegments }
  }
})

const currentFocusedElement = ref<HTMLElement | null>(null)

const { nextFocusableSegment, prevFocusableSegment, focusNext } = useSegmentNavigation({
  segmentElements,
  currentFocusedElement,
  dir,
  segmentAttributes: ['data-reka-date-field-segment'],
})

const inputType = computed(() => getInputType(inferredGranularity.value))
const inputValue = computed(() => normalizeInputValue(modelValue.value, inferredGranularity.value))
const inputMaxValue = computed(() => props.maxValue ? normalizeInputValue(props.maxValue, inferredGranularity.value) : undefined)
const inputMinValue = computed(() => props.minValue ? normalizeInputValue(props.minValue, inferredGranularity.value) : undefined)

const kbd = useKbd()

function handleKeydown(e: KeyboardEvent) {
  // Don't navigate between segments mid-composition, arrow keys are used for IME candidate navigation
  if (e.isComposing)
    return
  if (!isSegmentNavigationKey(e.key))
    return
  if (e.key === kbd.ARROW_LEFT)
    prevFocusableSegment.value?.focus()
  if (e.key === kbd.ARROW_RIGHT)
    nextFocusableSegment.value?.focus()
}

function setFocusedElement(el: HTMLElement) {
  currentFocusedElement.value = el
}

// The root is a segmented `role="group"` of several focusable spans/inputs,
// not a single form control: a native `<label for>` association (the
// mechanism the other pilots use) doesn't apply to a group the same way, so
// this wires `aria-labelledby`/`aria-describedby` on the group instead —
// both merged with (never overwriting) whatever the consumer already passed,
// same as the other pilots' `aria-describedby` merge.
const attrs = useAttrs()

// `attrs` isn't reactive, so this runs during render rather than in a
// `computed`. A consumer-provided `aria-invalid` always wins — read it
// explicitly rather than relying on the `$attrs` spread order.
function getFieldAriaAttrs() {
  const mergeIds = (consumerValue: unknown, fieldValue: string | undefined) =>
    [consumerValue as string | undefined, fieldValue].filter(Boolean).join(' ') || undefined
  return {
    'aria-labelledby': mergeIds(attrs['aria-labelledby'], fieldContext?.labelId.value),
    'aria-describedby': mergeIds(attrs['aria-describedby'], fieldContext?.describedBy.value),
    'aria-invalid': attrs['aria-invalid'] ?? (fieldContext?.invalid.value || undefined),
  }
}

// The hidden input takes the field's id, so `FieldLabel`'s `for` lands on it
// and its focus handler moves focus into the first segment.
const nativeInputId = computed(() => props.id ?? fieldContext?.fieldId.value)

// The hidden native input mirrors the value along with `required`/`min`/`max`,
// so its `ValidityState` drives the field's constraint validation.
const nativeInput = ref<InstanceType<typeof VisuallyHidden>>()

let unregisterControl: (() => void) | undefined
onMounted(() => {
  unregisterControl = fieldContext?.registerControl({
    id: () => nativeInputId.value,
    // The first segment (not the group container, which isn't itself
    // focusable), so `FormRoot` can move focus into the field on an invalid submit.
    element: () => Array.from(segmentElements.value)[0],
    getValue: () => modelValue.value,
    validityElement: () => nativeInput.value?.$el as HTMLInputElement | undefined,
  })
})
onBeforeUnmount(() => unregisterControl?.())

const isFocusWithin = ref(false)
watch(parentElement, (element, previous) => {
  // Removing a focused segment can leave the field without a focusout event.
  if (previous && isFocusWithin.value && !element?.matches(':focus-within')) {
    isFocusWithin.value = false
    fieldContext?.reportControlState({ focused: false })
  }
}, { flush: 'post' })

// A value change while focus is inside the segments is the user editing it;
// anything else is programmatic, which updates `filled` but isn't dirtying.
// Flushed after render so the hidden input's validity reflects the new value.
watch(modelValue, (value) => {
  if (isFocusWithin.value)
    fieldContext?.handleControlInput({ value })
  else
    fieldContext?.reportControlState({ filled: !isNullish(value) })
}, { flush: 'post' })

function handleFocusin() {
  if (!isFocusWithin.value)
    fieldContext?.handleControlFocus()
  isFocusWithin.value = true
}

// A typed day the month doesn't have (31 November) is kept, and the value held back,
// while focus is in the field: the month or year may be typed next. Once focus leaves,
// the day snaps to the month's last day and that date is committed.
function snapImpossibleDay() {
  if (disabled.value || readonly.value)
    return false
  const snapped = getSnappedSegmentDate(placeholder.value, segmentValues.value)
  if (!snapped)
    return false
  // Through the segments' setter, so the field has a single path for committing a value.
  segmentModelValue.value = snapped.copy()
  return true
}

function isNativeInput(element: Element | null) {
  return !!element && element === nativeInput.value?.$el
}

function handleFocusout(event: FocusEvent) {
  const next = event.relatedTarget as HTMLElement | null
  // The native input hands focus straight back to a segment, so focus hasn't left. With
  // `asChild` it is a sibling of the root, and inside it otherwise.
  if (isNativeInput(next))
    return
  const isWithin = !!next && !!parentElement.value?.contains(next)
  // Focus on something else in the field has left the segments too. A picker's trigger
  // is one, although it carries the segment attribute to take part in arrow navigation.
  const part = isWithin ? next.getAttribute('data-reka-date-field-segment') : null
  const isSnapped = (!part || part === 'trigger') && snapImpossibleDay()
  if (isWithin)
    return
  if (isSnapped && fieldContext) {
    // The snapped date is the user's edit, and the Field validates on blur from the
    // hidden input, which has it after the next render: report the blur then.
    nextTick(() => {
      const active = getActiveElement()
      if (parentElement.value?.contains(active) || isNativeInput(active))
        return
      isFocusWithin.value = false
      fieldContext.handleControlBlur()
    })
    return
  }
  isFocusWithin.value = false
  fieldContext?.handleControlBlur()
}

provideDateFieldRootContext({
  isDateUnavailable: propsIsDateUnavailable.value,
  locale,
  modelValue: segmentModelValue,
  placeholder,
  disabled,
  formatter,
  hourCycle: props.hourCycle,
  step,
  stepSnapping,
  readonly,
  segmentValues,
  isInvalid,
  segmentContents: editableSegmentContents,
  elements: segmentElements,
  setFocusedElement,
  focusNext,
})

defineExpose({
  /** Helper to set the focused element inside the DateField */
  setFocusedElement,
})
</script>

<template>
  <Primitive
    v-bind="{ ...fieldContext?.dataAttributes.value, ...$attrs, ...getFieldAriaAttrs() }"
    :as="as"
    :as-child="asChild"
    role="group"
    :aria-disabled="disabled ? true : undefined"
    :data-disabled="disabled ? '' : undefined"
    :data-readonly="readonly ? '' : undefined"
    :data-invalid="isInvalid || fieldContext?.invalid.value ? '' : undefined"
    :dir="dir"
    @vue:mounted="syncRoot"
    @vue:updated="syncRoot"
    @keydown.left.right="handleKeydown"
    @focusin="handleFocusin"
    @focusout="handleFocusout"
  >
    <slot
      :model-value="modelValue"
      :segments="segmentContents"
      :is-invalid="isInvalid"
    />

    <VisuallyHidden
      :id="nativeInputId"
      ref="nativeInput"
      as="input"
      :type="inputType"
      feature="focusable"
      aria-hidden="true"
      tabindex="-1"
      :value="inputValue"
      :name="resolvedName"
      :autocomplete="autocomplete"
      :disabled="disabled"
      :required="resolvedRequired"
      :max="inputMaxValue"
      :min="inputMinValue"
      :step="inferredGranularity === 'second' ? 1 : undefined"
      @focus="Array.from(segmentElements)?.[0]?.focus()"
    />
  </Primitive>
</template>
