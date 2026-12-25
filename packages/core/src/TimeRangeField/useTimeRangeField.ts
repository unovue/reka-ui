import type { ComputedRef, MaybeRef, MaybeRefOrGetter, Ref } from 'vue'
import type { TimeRangeFieldRootContext } from './TimeRangeFieldRoot.vue'
import type { DateValue, Matcher } from '@/date'
import type { DateRangeType } from '@/DateRangeField/DateRangeFieldRoot.vue'
import type { BaseChangeReason, ChangeEventDetails, PartSurface } from '@/shared'
import type { DateStep, HourCycle, SegmentContents, SegmentFieldRootState, SegmentFieldSegmentState, SegmentPart, SegmentValueObj, TimeGranularity, TimeRange, TimeValue } from '@/shared/date'
import type { Direction } from '@/shared/types'
import { computed, ref, toValue, unref, watch } from 'vue'
import { isBefore, isBeforeOrSame } from '@/date'
import { assertTemporal } from '@/date/runtime'
import { compareDateValues, isSameDay, isZonedDateTime, toPlainDateTime } from '@/date/temporal'
import { isSameRange } from '@/DateRangeField/useDateRangeField'
import { useControllableState, useDateFormatter } from '@/shared'
import {
  createContent,
  createSegmentFieldRootSurface,
  createSegmentFieldSegmentSurface,
  getDefaultTime,
  initializeTimeSegmentValues,
  isSameTemporalValue,
  normalizeDateStep,
  normalizeHourCycle,
  syncSegmentValues,
  syncTimeSegmentValues,
  useSegmentFieldNavigation,
  watchSegmentFieldLocale,
} from '@/shared/date'
import { resolveDirection } from '@/shared/useDirection'
import { dateTimeToTimeValue, timeValueToDateTime } from '@/TimeField/useTimeField'

/**
 * Why the TimeRangeField value changed; carried as `details.reason` (#2828).
 * The same reasons as `TimeFieldChangeReason`, from a start or end segment.
 */
export type TimeRangeFieldChangeReason
  = | 'segment-input'
    | 'segment-increment'
    | 'segment-decrement'
    | 'segment-clear'
    | 'step-snap'

/** Semantic state of `TimeRangeFieldRoot` (`data-disabled`, `data-readonly`, `data-invalid`). */
export type TimeRangeFieldRootState = SegmentFieldRootState
/** Semantic state of `TimeRangeFieldInput`. */
export type TimeRangeFieldInputState = SegmentFieldSegmentState

const EMPTY_RANGE: TimeRange = { start: undefined, end: undefined }

export interface UseTimeRangeFieldProps {
  /**
   * Controlled range. A getter resolving to `undefined` is uncontrolled; `null`
   * is a controlled empty range.
   */
  modelValue?: MaybeRefOrGetter<TimeRange | null | undefined>
  defaultValue?: TimeRange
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
   * Receives a time as a date-time (a `PlainTime` is placed on today's date). A plain function or a ref to one.
   *
   * It is asked about both ends and, unless `allowNonContiguousRanges` is set,
   * about the times between them: every unit of the `granularity` (each minute
   * by default), whatever the `step`, at most 1,440 times per range between the ends. A longer
   * range is sampled at a whole multiple of the unit, so a full day at `second`
   * granularity is checked once a minute and can miss a shorter unavailable time.
   */
  isTimeUnavailable?: MaybeRef<Matcher | undefined>
  /**
   * When combined with `isTimeUnavailable`, whether the range may contain
   * unavailable times between its ends. The ends themselves are always checked.
   * @default false
   */
  allowNonContiguousRanges?: MaybeRefOrGetter<boolean | undefined>
  /**
   * Whether a range whose end is earlier than its start is allowed, for a daily
   * window that wraps past midnight such as `22:00` to `06:00`. Only within one
   * calendar day (always the case for `PlainTime` values); `minValue` and
   * `maxValue` still bound each end separately.
   * @default false
   */
  allowWrap?: MaybeRefOrGetter<boolean | undefined>
  parentElement?: Ref<HTMLElement | undefined>
  emit?: (event: any, ...args: any[]) => void
  onBeforeUpdate?: (value: TimeRange, details: ChangeEventDetails<TimeRangeFieldChangeReason>) => void
  onUpdate?: (value: TimeRange, details: ChangeEventDetails<TimeRangeFieldChangeReason>) => void
  onBeforeUpdatePlaceholder?: (value: TimeValue, details: ChangeEventDetails<TimeRangeFieldChangeReason>) => void
  onUpdatePlaceholder?: (value: TimeValue, details: ChangeEventDetails<TimeRangeFieldChangeReason>) => void
}

export interface UseTimeRangeFieldReturn {
  modelValue: ComputedRef<TimeRange>
  placeholder: ComputedRef<TimeValue>
  granularity: ComputedRef<TimeGranularity>
  segments: ComputedRef<Record<DateRangeType, SegmentContents>>
  editableSegments: ComputedRef<Record<DateRangeType, SegmentContents>>
  segmentValues: Record<DateRangeType, Ref<SegmentValueObj>>
  /**
   * Shows the current value in every segment again (the empty segments without one), dropping what was typed
   * without completing a value. A form reset calls it: the model may already hold its default, so nothing else
   * would put the segments back.
   */
  resetSegments: () => void
  isInvalid: ComputedRef<boolean>
  setModelValue: (value: TimeRange, reason?: TimeRangeFieldChangeReason | BaseChangeReason, event?: Event) => boolean
  setPlaceholder: (value: TimeValue, reason?: TimeRangeFieldChangeReason | BaseChangeReason, event?: Event) => boolean
  setFocusedElement: (el: HTMLElement) => void
  focusFirstSegment: () => void
  refreshSegmentElements: () => void
  segmentElements: Ref<Set<HTMLElement>>
  lastChangeDetails: Readonly<Ref<ChangeEventDetails<TimeRangeFieldChangeReason>>>
  isControlled: ComputedRef<boolean>
  root: PartSurface<TimeRangeFieldRootState>
  /** Builds the surface of one segment of the start or end time. Call it once per rendered segment. */
  createInputSurface: (part: MaybeRefOrGetter<SegmentPart>, type: MaybeRefOrGetter<DateRangeType>) => PartSurface<TimeRangeFieldInputState>
  context: TimeRangeFieldRootContext
}

/** The `TimeRangeFieldInput` surface. A once-per-segment factory. @internal */
export function createTimeRangeFieldInputSurface(
  context: TimeRangeFieldRootContext,
  part: MaybeRefOrGetter<SegmentPart>,
  type: MaybeRefOrGetter<DateRangeType>,
): PartSurface<TimeRangeFieldInputState> {
  const end = toValue(type)
  return createSegmentFieldSegmentSurface({
    context,
    segmentValues: context.segmentValues[end],
    modelValue: end === 'start' ? context.startValue : context.endValue,
    setModelValue: (value, reason, event) => context.setRangeValue(end, value, reason, event),
    part,
    selectors: () => ({
      'data-reka-time-field-segment': toValue(part),
      'data-reka-time-range-field-segment-type': toValue(type),
    }),
  })
}

/** The most times one range asks `isTimeUnavailable` about between its ends: a full day of minutes. */
const MAX_SAMPLES_BETWEEN = 1440

/**
 * Whether a time strictly between `start` and `end` is unavailable. The times
 * asked about lie on a grid counted from midnight of `start`'s day: every
 * unit of `granularity`, widened to a whole multiple of that when the range
 * holds more than `MAX_SAMPLES_BETWEEN` of them. `step` is not used: a range
 * between two stepped ends still spans the times the step skips.
 */
function hasUnavailableTimeBetween(start: DateValue, end: DateValue, isUnavailable: Matcher, granularity: TimeGranularity) {
  // Both ends carry a time. A zoned start is measured against a zoned end only.
  const first = (isZonedDateTime(end) ? start : toPlainDateTime(start)) as Temporal.PlainDateTime
  const span = first.until(end as Temporal.PlainDateTime, { largestUnit: 'second' }).seconds
  const base = granularity === 'hour' ? 3600 : granularity === 'minute' ? 60 : 1
  const interval = base * Math.max(1, Math.ceil(span / base / MAX_SAMPLES_BETWEEN))

  let current = first
    .with({ millisecond: 0, microsecond: 0, nanosecond: 0 })
    .add({ seconds: interval - (first.hour * 3600 + first.minute * 60 + first.second) % interval })
  while (compareDateValues(current, end) < 0) {
    if (isUnavailable(current))
      return true
    current = current.add({ seconds: interval })
  }
  return false
}

/**
 * Headless TimeRangeField logic: the range and placeholder models, the start
 * and end segments, validation and the root / segment surfaces.
 *
 * @experimental Signatures may change in 3.x minors.
 * @lifecycle setup — installs watchers and collects the segments on mount.
 */
export function useTimeRangeField(props: UseTimeRangeFieldProps = {}): UseTimeRangeFieldReturn {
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

  const { state: rawModelValue, setState, lastChangeDetails, isControlled } = useControllableState<TimeRange | null | undefined, TimeRangeFieldChangeReason>({
    prop: () => toValue(props.modelValue),
    defaultValue: () => props.defaultValue ?? { ...EMPTY_RANGE },
    name: 'modelValue',
    emit: props.emit,
    onBeforeUpdate: props.onBeforeUpdate as UseControllableHandler,
    onUpdate: props.onUpdate as UseControllableHandler,
    isEqual: isSameRange,
  })
  const modelValue = computed<TimeRange>(() => rawModelValue.value ?? EMPTY_RANGE)
  const convertedStart = computed(() => modelValue.value.start ? timeValueToDateTime(modelValue.value.start) : undefined)
  const convertedEnd = computed(() => modelValue.value.end ? timeValueToDateTime(modelValue.value.end) : undefined)

  const defaultTime = getDefaultTime({
    defaultPlaceholder: toValue(props.placeholder),
    defaultValue: modelValue.value.start,
  })

  const { state: placeholder, setState: setPlaceholderState } = useControllableState<TimeValue, TimeRangeFieldChangeReason>({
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

  function isEndInvalid(value: DateValue | undefined) {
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
  }

  const isInvalid = computed(() => {
    const start = convertedStart.value
    const end = convertedEnd.value
    if (isEndInvalid(start) || isEndInvalid(end))
      return true
    if (!start || !end)
      return false
    if (!isBeforeOrSame(start, end)) {
      // Only a time-of-day wrap within one calendar day is allowed. `PlainTime`
      // values are placed on today, so they always qualify; date-carrying values
      // on different days stay invalid. A wrapped range has no forward span to
      // sample, so the times between the ends are not checked.
      return !(toValue(props.allowWrap) && isSameDay(start, end))
    }
    // Sampled last and only for a complete, ordered range with a matcher: see `isTimeUnavailable`.
    const matcher = isTimeUnavailable.value
    if (matcher === undefined || toValue(props.allowNonContiguousRanges))
      return false
    return hasUnavailableTimeBetween(start, end, matcher, granularity.value)
  })

  const initialSegments = initializeTimeSegmentValues(granularity.value)
  const segmentValues: Record<DateRangeType, Ref<SegmentValueObj>> = {
    start: ref<SegmentValueObj>(convertedStart.value ? { ...syncTimeSegmentValues({ value: convertedStart.value, formatter }) } : { ...initialSegments }),
    end: ref<SegmentValueObj>(convertedEnd.value ? { ...syncTimeSegmentValues({ value: convertedEnd.value, formatter }) } : { ...initialSegments }),
  }

  function contentFor(type: DateRangeType) {
    return createContent({
      granularity: granularity.value,
      dateRef: convertedPlaceholder.value,
      formatter,
      hideTimeZone: toValue(props.hideTimeZone) ?? false,
      hourCycle: toValue(props.hourCycle),
      segmentValues: segmentValues[type].value,
      locale,
      isTimeValue: true,
    }).arr
  }

  const segments = computed(() => ({ start: contentFor('start'), end: contentFor('end') }))
  const editable = computed(() => ({
    start: segments.value.start.filter(({ part }) => part !== 'literal'),
    end: segments.value.end.filter(({ part }) => part !== 'literal'),
  }))

  const navigation = useSegmentFieldNavigation({
    parentElement,
    dir,
    segmentAttribute: 'data-reka-time-field-segment',
    segmentAttributes: ['data-reka-time-field-segment', 'data-reka-time-range-field-segment-type'],
  })

  watchSegmentFieldLocale(locale, formatter, navigation.refreshSegmentElements, () => [...segments.value.start, ...segments.value.end])

  function setPlaceholder(value: TimeValue, reason: TimeRangeFieldChangeReason | BaseChangeReason = 'imperative-action', event?: Event) {
    return setPlaceholderState(value, reason, event)
  }

  function syncSegments(type: DateRangeType, value: DateValue | undefined, force = false) {
    if (value)
      segmentValues[type].value = { ...syncSegmentValues({ value, formatter }) }
    // If segment has null value, means that user modified it, thus do not reset the segmentValues
    else if (force || Object.values(segmentValues[type].value).every(segment => segment !== null))
      segmentValues[type].value = { ...initialSegments }
  }

  function resetSegments() {
    syncSegments('start', convertedStart.value, true)
    syncSegments('end', convertedEnd.value, true)
  }

  // A cancelled commit rolls back only the model: the segments keep what the
  // user typed (both ends stay untouched), so typing can continue.
  function setModelValue(value: TimeRange, reason: TimeRangeFieldChangeReason | BaseChangeReason = 'imperative-action', event?: Event) {
    return setState({ start: value.start, end: value.end }, reason, event)
  }

  /** The segments edit a date-time; each end is written back in its own shape. */
  function setRangeValue(type: DateRangeType, value: DateValue | undefined, reason: TimeRangeFieldChangeReason | BaseChangeReason = 'imperative-action', event?: Event) {
    const current = modelValue.value
    const next = value ? dateTimeToTimeValue(value, current[type]) : undefined
    return setModelValue(type === 'start' ? { start: next, end: current.end } : { start: current.start, end: next }, reason, event)
  }

  function setConvertedPlaceholder(value: DateValue, reason: TimeRangeFieldChangeReason | BaseChangeReason = 'imperative-action', event?: Event) {
    return setPlaceholder(dateTimeToTimeValue(value, placeholder.value), reason, event)
  }

  watch(convertedStart, (start) => {
    // Exact equality: a same-instant change of zone must still move the placeholder (its zone is shown).
    if (start && !isSameTemporalValue(convertedPlaceholder.value, start))
      setConvertedPlaceholder(start)
  })

  // Each end resyncs only when its own value (or the locale) changes: a new
  // range object for an unchanged start must not reset a half-typed start.
  for (const type of ['start', 'end'] as const) {
    const value = type === 'start' ? convertedStart : convertedEnd
    watch([value, locale], ([next, nextLocale], [previous, previousLocale]) => {
      if (nextLocale === previousLocale && isSameTemporalValue(next, previous))
        return
      syncSegments(type, next)
    })
  }

  const context: TimeRangeFieldRootContext = {
    locale,
    startValue: computed({
      get: () => convertedStart.value,
      set: value => setRangeValue('start', value),
    }),
    endValue: computed({
      get: () => convertedEnd.value,
      set: value => setRangeValue('end', value),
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
    isInvalid,
    segmentValues,
    segmentContents: editable,
    elements: navigation.segmentElements,
    setFocusedElement: navigation.setFocusedElement,
    focusNext: navigation.focusNext,
    setModelValue,
    setRangeValue,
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
    createInputSurface: (part, type) => createTimeRangeFieldInputSurface(context, part, type),
    context,
  }
}

type UseControllableHandler = ((value: TimeRange | null | undefined, details: ChangeEventDetails<TimeRangeFieldChangeReason>) => void) | undefined
