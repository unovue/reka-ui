import type { ComputedRef, MaybeRef, MaybeRefOrGetter, Ref } from 'vue'
import type { TimeFieldRootContext } from './TimeFieldRoot.vue'
import type { DateValue, Matcher } from '@/date'
import type { BaseChangeReason, ChangeEventDetails, PartSurface } from '@/shared'
import type { DateStep, HourCycle, SegmentContents, SegmentFieldRootState, SegmentFieldSegmentState, SegmentPart, SegmentValueObj, TimeGranularity, TimeValue } from '@/shared/date'
import type { Direction } from '@/shared/types'
import { computed, ref, toValue, unref, watch } from 'vue'
import { isBefore, today, toPlainDate } from '@/date'
import { assertTemporal, getTemporal } from '@/date/runtime'
import { useControllableState, useDateFormatter } from '@/shared'
import {
  createContent,
  createSegmentFieldRootSurface,
  createSegmentFieldSegmentSurface,
  editableSegments,
  getDefaultTime,
  initializeTimeSegmentValues,
  isSameTemporalValue,
  normalizeDateStep,
  normalizeHourCycle,
  syncTimeSegmentValues,
  useSegmentFieldNavigation,
  watchSegmentFieldLocale,
} from '@/shared/date'
import { resolveDirection } from '@/shared/useDirection'

/**
 * Why the TimeField value changed; carried as `details.reason` (#2828).
 *
 * - `segment-input`: a digit (or `a` / `p` on the day period) completed or edited the time.
 * - `segment-increment` / `segment-decrement`: ArrowUp / ArrowDown on a segment.
 * - `segment-clear`: Backspace removed a digit, or cleared the time.
 * - `step-snap`: `stepSnapping` rounded a segment when it lost focus.
 */
export type TimeFieldChangeReason
  = | 'segment-input'
    | 'segment-increment'
    | 'segment-decrement'
    | 'segment-clear'
    | 'step-snap'

/** Semantic state of `TimeFieldRoot` (`data-disabled`, `data-readonly`, `data-invalid`). */
export type TimeFieldRootState = SegmentFieldRootState
/** Semantic state of `TimeFieldInput` (`data-disabled`, `data-invalid`, `data-placeholder`, `data-segment`, `data-readonly`). */
export type TimeFieldInputState = SegmentFieldSegmentState

/**
 * A `PlainTime` has no date; the segments and the comparisons run on a date-time.
 * A value that already carries a date is used as is.
 *
 * @internal
 */
export function timeValueToDateTime(value: TimeValue, date: DateValue = today()): DateValue {
  if (value && 'day' in value)
    return value
  return toPlainDate(date).toPlainDateTime(value)
}

/** The inverse of `timeValueToDateTime`: keep the shape (`PlainTime` or date-time) of `like`. @internal */
export function dateTimeToTimeValue(value: DateValue, like: TimeValue | undefined): TimeValue {
  if (like && 'day' in like)
    return value as TimeValue
  return new (getTemporal().PlainTime)(
    'hour' in value ? value.hour : 0,
    'minute' in value ? value.minute : 0,
    'second' in value ? value.second : 0,
    like?.millisecond ?? 0,
    like?.microsecond ?? 0,
    like?.nanosecond ?? 0,
  )
}

export interface UseTimeFieldProps {
  /**
   * Controlled value. A getter resolving to `undefined` is uncontrolled; `null`
   * is a controlled empty field.
   */
  modelValue?: MaybeRefOrGetter<TimeValue | null | undefined>
  defaultValue?: TimeValue
  placeholder?: MaybeRefOrGetter<TimeValue | undefined>
  defaultPlaceholder?: TimeValue
  locale?: MaybeRefOrGetter<string | undefined>
  /** Reading direction. Falls back to the nearest `ConfigProvider`, then `'ltr'`. */
  dir?: MaybeRefOrGetter<Direction | undefined>
  /** Read once, when the field is created. */
  hourCycle?: MaybeRefOrGetter<HourCycle | undefined>
  step?: MaybeRefOrGetter<DateStep | undefined>
  stepSnapping?: MaybeRefOrGetter<boolean | undefined>
  /** @default 'minute' */
  granularity?: MaybeRefOrGetter<TimeGranularity | undefined>
  hideTimeZone?: MaybeRefOrGetter<boolean | undefined>
  minValue?: MaybeRefOrGetter<TimeValue | undefined>
  maxValue?: MaybeRefOrGetter<TimeValue | undefined>
  disabled?: MaybeRefOrGetter<boolean | undefined>
  readonly?: MaybeRefOrGetter<boolean | undefined>
  /**
   * Marks the field invalid when it returns `true`. It receives the time as a
   * date-time (a `PlainTime` is placed on today's date). A plain function or a ref to one.
   */
  isTimeUnavailable?: MaybeRef<Matcher | undefined>
  parentElement?: Ref<HTMLElement | undefined>
  emit?: (event: any, ...args: any[]) => void
  onBeforeUpdate?: (value: TimeValue | undefined, details: ChangeEventDetails<TimeFieldChangeReason>) => void
  onUpdate?: (value: TimeValue | undefined, details: ChangeEventDetails<TimeFieldChangeReason>) => void
  onBeforeUpdatePlaceholder?: (value: TimeValue, details: ChangeEventDetails<TimeFieldChangeReason>) => void
  onUpdatePlaceholder?: (value: TimeValue, details: ChangeEventDetails<TimeFieldChangeReason>) => void
}

export interface UseTimeFieldReturn {
  modelValue: ComputedRef<TimeValue | undefined>
  placeholder: ComputedRef<TimeValue>
  granularity: ComputedRef<TimeGranularity>
  segments: ComputedRef<SegmentContents>
  editableSegments: ComputedRef<SegmentContents>
  segmentValues: Ref<SegmentValueObj>
  /**
   * Shows the current value in every segment again (the empty segments without one), dropping what was typed
   * without completing a value. A form reset calls it: the model may already hold its default, so nothing else
   * would put the segments back.
   */
  resetSegments: () => void
  isInvalid: ComputedRef<boolean>
  setModelValue: (value: TimeValue | undefined, reason?: TimeFieldChangeReason | BaseChangeReason, event?: Event) => boolean
  setPlaceholder: (value: TimeValue, reason?: TimeFieldChangeReason | BaseChangeReason, event?: Event) => boolean
  setFocusedElement: (el: HTMLElement) => void
  focusFirstSegment: () => void
  refreshSegmentElements: () => void
  segmentElements: Ref<Set<HTMLElement>>
  lastChangeDetails: Readonly<Ref<ChangeEventDetails<TimeFieldChangeReason>>>
  isControlled: ComputedRef<boolean>
  root: PartSurface<TimeFieldRootState>
  /** Builds the surface of one segment. Holds typing state: call it once per rendered segment. */
  createInputSurface: (part: MaybeRefOrGetter<SegmentPart>) => PartSurface<TimeFieldInputState>
  context: TimeFieldRootContext
}

/** The `TimeFieldInput` surface. A once-per-segment factory. @internal */
export function createTimeFieldInputSurface(context: TimeFieldRootContext, part: MaybeRefOrGetter<SegmentPart>): PartSurface<TimeFieldInputState> {
  return createSegmentFieldSegmentSurface({
    context,
    segmentValues: context.segmentValues,
    modelValue: context.modelValue,
    setModelValue: context.setModelValue,
    part,
    selectors: () => ({ 'data-reka-time-field-segment': toValue(part) }),
  })
}

/**
 * Headless TimeField logic: the value and placeholder models (a `PlainTime`, or a
 * date-time whose time is edited), the segments, validation and the root /
 * segment surfaces. Typing commits the value with a `TimeFieldChangeReason`.
 *
 * @experimental Signatures may change in 3.x minors.
 * @lifecycle setup — installs watchers and collects the segments on mount.
 */
export function useTimeField(props: UseTimeFieldProps = {}): UseTimeFieldReturn {
  assertTemporal()
  const locale = computed(() => toValue(props.locale) ?? 'en')
  const dir = resolveDirection(props.dir)
  const disabled = computed(() => toValue(props.disabled) ?? false)
  const readonly = computed(() => toValue(props.readonly) ?? false)
  const stepSnapping = computed(() => toValue(props.stepSnapping) ?? false)
  const step = computed(() => normalizeDateStep({ step: toValue(props.step) }))
  const isTimeUnavailable = computed(() => unref(props.isTimeUnavailable))
  const parentElement = props.parentElement ?? ref<HTMLElement>()

  const formatter = useDateFormatter(locale.value, {
    hourCycle: normalizeHourCycle(toValue(props.hourCycle)),
  })

  const { state: rawModelValue, setState, lastChangeDetails, isControlled } = useControllableState<TimeValue | null | undefined, TimeFieldChangeReason>({
    prop: () => toValue(props.modelValue),
    defaultValue: () => props.defaultValue,
    name: 'modelValue',
    emit: props.emit,
    onBeforeUpdate: props.onBeforeUpdate as UseControllableHandler,
    onUpdate: props.onUpdate as UseControllableHandler,
    isEqual: isSameTemporalValue,
  })
  const modelValue = computed(() => rawModelValue.value ?? undefined)
  const convertedModelValue = computed(() => modelValue.value ? timeValueToDateTime(modelValue.value) : undefined)

  const defaultTime = getDefaultTime({
    defaultPlaceholder: toValue(props.placeholder),
    defaultValue: modelValue.value,
  })

  const { state: placeholder, setState: setPlaceholderState } = useControllableState<TimeValue, TimeFieldChangeReason>({
    prop: () => toValue(props.placeholder),
    defaultValue: () => props.defaultPlaceholder ?? defaultTime,
    name: 'placeholder',
    emit: props.emit,
    onBeforeUpdate: props.onBeforeUpdatePlaceholder,
    onUpdate: props.onUpdatePlaceholder,
    isEqual: isSameTemporalValue,
  })
  const convertedPlaceholder = computed(() => timeValueToDateTime(placeholder.value))

  const granularity = computed<TimeGranularity>(() => toValue(props.granularity) ?? 'minute')

  const isInvalid = computed(() => {
    const value = convertedModelValue.value
    if (!value)
      return false
    if (isTimeUnavailable.value?.(value))
      return true
    const min = toValue(props.minValue)
    if (min && isBefore(value, timeValueToDateTime(min)))
      return true
    const max = toValue(props.maxValue)
    if (max && isBefore(timeValueToDateTime(max), value))
      return true
    return false
  })

  const initialSegments = initializeTimeSegmentValues(granularity.value)
  const segmentValues = ref<SegmentValueObj>(convertedModelValue.value ? { ...syncTimeSegmentValues({ value: convertedModelValue.value, formatter }) } : { ...initialSegments })

  const allSegments = computed(() => createContent({
    granularity: granularity.value,
    dateRef: convertedPlaceholder.value,
    formatter,
    hideTimeZone: toValue(props.hideTimeZone) ?? false,
    hourCycle: toValue(props.hourCycle),
    segmentValues: segmentValues.value,
    locale,
    isTimeValue: true,
  }).arr)

  const segments = computed(() => {
    const contents = allSegments.value
    // Convert hour values for 12-hour display
    if (toValue(props.hourCycle) !== 12)
      return contents
    return contents.map((segment) => {
      if (segment.part === 'hour' && 'hour' in segmentValues.value) {
        const hour = segmentValues.value.hour
        if (hour !== null) {
          const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour
          return { ...segment, value: displayHour.toString() }
        }
      }
      return segment
    })
  })
  const editable = editableSegments(segments)

  const navigation = useSegmentFieldNavigation({
    parentElement,
    dir,
    segmentAttribute: 'data-reka-time-field-segment',
    segmentAttributes: ['data-reka-time-field-segment'],
  })

  watchSegmentFieldLocale(locale, formatter, navigation.refreshSegmentElements, () => segments.value)

  function setPlaceholder(value: TimeValue, reason: TimeFieldChangeReason | BaseChangeReason = 'imperative-action', event?: Event) {
    return setPlaceholderState(value, reason, event)
  }

  // A cancelled commit rolls back only the model: the segments keep what the
  // user typed (both ends stay untouched), so typing can continue.
  function setModelValue(value: TimeValue | undefined, reason: TimeFieldChangeReason | BaseChangeReason = 'imperative-action', event?: Event) {
    return setState(value, reason, event)
  }

  /** The segments edit a date-time; write it back in the value's own shape. */
  function setConvertedModelValue(value: DateValue | undefined, reason: TimeFieldChangeReason | BaseChangeReason = 'imperative-action', event?: Event) {
    return setModelValue(value ? dateTimeToTimeValue(value, modelValue.value) : undefined, reason, event)
  }

  function setConvertedPlaceholder(value: DateValue, reason: TimeFieldChangeReason | BaseChangeReason = 'imperative-action', event?: Event) {
    return setPlaceholder(dateTimeToTimeValue(value, placeholder.value), reason, event)
  }

  watch(convertedModelValue, (value) => {
    const current = convertedPlaceholder.value
    // Exact equality: a same-instant change of zone must still move the placeholder (its zone is shown).
    if (value && !isSameTemporalValue(current, value))
      setConvertedPlaceholder(value)
  })

  watch([convertedModelValue, locale], ([value]) => {
    if (value) {
      segmentValues.value = { ...syncTimeSegmentValues({ value, formatter }) }
    }
    // If segment has null value, means that user modified it, thus do not reset the segmentValues
    else if (Object.values(segmentValues.value).every(segment => segment !== null)) {
      segmentValues.value = { ...initialSegments }
    }
  })

  function resetSegments() {
    const value = convertedModelValue.value
    segmentValues.value = value ? { ...syncTimeSegmentValues({ value, formatter }) } : { ...initialSegments }
  }

  const context: TimeFieldRootContext = {
    locale,
    modelValue: computed({
      get: () => convertedModelValue.value,
      set: value => setConvertedModelValue(value),
    }),
    placeholder: computed({
      get: () => convertedPlaceholder.value,
      set: value => setConvertedPlaceholder(value),
    }),
    disabled,
    formatter,
    get hourCycle() { return toValue(props.hourCycle) },
    step,
    stepSnapping,
    readonly,
    segmentValues,
    isInvalid,
    segmentContents: editable,
    elements: navigation.segmentElements,
    setFocusedElement: navigation.setFocusedElement,
    focusNext: navigation.focusNext,
    setModelValue: setConvertedModelValue,
    setPlaceholder: setConvertedPlaceholder,
  }

  const root = createSegmentFieldRootSurface({ disabled, readonly, isInvalid, dir, onKeydown: navigation.onKeydown })

  return {
    modelValue,
    placeholder,
    granularity,
    segments,
    editableSegments: editable,
    segmentValues,
    resetSegments,
    isInvalid,
    setModelValue,
    setPlaceholder,
    setFocusedElement: navigation.setFocusedElement,
    focusFirstSegment: navigation.focusFirstSegment,
    refreshSegmentElements: navigation.refreshSegmentElements,
    segmentElements: navigation.segmentElements,
    lastChangeDetails,
    isControlled,
    root,
    createInputSurface: part => createTimeFieldInputSurface(context, part),
    context,
  }
}

type UseControllableHandler = ((value: TimeValue | null | undefined, details: ChangeEventDetails<TimeFieldChangeReason>) => void) | undefined
