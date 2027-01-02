import type { ComputedRef, MaybeRef, MaybeRefOrGetter, Ref } from 'vue'
import type { DateRangeFieldRootContext, DateRangeType } from './DateRangeFieldRoot.vue'
import type { DateValue, Matcher } from '@/date'
import type { BaseChangeReason, ChangeEventDetails, LastChangeDetails, PartSurface } from '@/shared'
import type { DateRange, DateStep, Granularity, HourCycle, SegmentContents, SegmentFieldRootState, SegmentFieldSegmentState, SegmentPart, SegmentValueObj } from '@/shared/date'
import type { Direction } from '@/shared/types'
import { computed, ref, toValue, unref, watch } from 'vue'
import { areAllDaysBetweenValid, hasTime, isBefore, isBeforeOrSame } from '@/date'
import { assertTemporal } from '@/date/runtime'
import { getterRef, useControllableState, useDateFormatter } from '@/shared'
import {
  createContent,
  createSegmentFieldRootSurface,
  createSegmentFieldSegmentSurface,
  getDefaultDate,
  getSnappedSegmentDate,
  initializeSegmentValues,
  isSameTemporalValue,
  isSegmentDayValid,
  normalizeDateStep,
  normalizeHourCycle,
  syncSegmentValues,
  useSegmentFieldNavigation,
  watchSegmentFieldLocale,
} from '@/shared/date'
import { resolveDirection } from '@/shared/useDirection'

/**
 * Why the DateRangeField value changed; carried as `details.reason` (#2828).
 * The same reasons as `DateFieldChangeReason`, from a start or end segment.
 */
export type DateRangeFieldChangeReason
  = | 'segment-input'
    | 'segment-increment'
    | 'segment-decrement'
    | 'segment-clear'
    | 'step-snap'

/** Semantic state of `DateRangeFieldRoot` (`data-disabled`, `data-readonly`, `data-invalid`). */
export type DateRangeFieldRootState = SegmentFieldRootState
/** Semantic state of `DateRangeFieldInput`. */
export type DateRangeFieldInputState = SegmentFieldSegmentState

const EMPTY_RANGE: DateRange = { start: undefined, end: undefined }

/** Two ranges are equal when both ends are the same value (or both empty). @internal */
export function isSameRange(a: { start?: unknown, end?: unknown } | null | undefined, b: { start?: unknown, end?: unknown } | null | undefined) {
  return isSameTemporalValue(a?.start as DateValue | undefined, b?.start as DateValue | undefined)
    && isSameTemporalValue(a?.end as DateValue | undefined, b?.end as DateValue | undefined)
}

export interface UseDateRangeFieldProps {
  /**
   * Controlled range. A getter resolving to `undefined` is uncontrolled; `null`
   * is a controlled empty range.
   */
  modelValue?: MaybeRefOrGetter<DateRange | null | undefined>
  defaultValue?: DateRange
  placeholder?: MaybeRefOrGetter<DateValue | undefined>
  defaultPlaceholder?: DateValue
  locale?: MaybeRefOrGetter<string | undefined>
  /** Reading direction. Falls back to the nearest `ConfigProvider`, then `'ltr'`. */
  dir?: MaybeRefOrGetter<Direction | undefined>
  hourCycle?: MaybeRefOrGetter<HourCycle | undefined>
  step?: MaybeRefOrGetter<DateStep | undefined>
  stepSnapping?: MaybeRefOrGetter<boolean | undefined>
  granularity?: MaybeRefOrGetter<Granularity | undefined>
  hideTimeZone?: MaybeRefOrGetter<boolean | undefined>
  minValue?: MaybeRefOrGetter<DateValue | undefined>
  maxValue?: MaybeRefOrGetter<DateValue | undefined>
  disabled?: MaybeRefOrGetter<boolean | undefined>
  readonly?: MaybeRefOrGetter<boolean | undefined>
  /** A plain function or a ref to one. */
  isDateUnavailable?: MaybeRef<Matcher | undefined>
  parentElement?: Ref<HTMLElement | undefined>
  emit?: (event: any, ...args: any[]) => void
  onBeforeUpdate?: (value: DateRange, details: ChangeEventDetails<DateRangeFieldChangeReason>) => void
  onUpdate?: (value: DateRange, details: ChangeEventDetails<DateRangeFieldChangeReason>) => void
  onBeforeUpdatePlaceholder?: (value: DateValue, details: ChangeEventDetails<DateRangeFieldChangeReason>) => void
  onUpdatePlaceholder?: (value: DateValue, details: ChangeEventDetails<DateRangeFieldChangeReason>) => void
}

export interface UseDateRangeFieldReturn {
  modelValue: ComputedRef<DateRange>
  startValue: ComputedRef<DateValue | undefined>
  endValue: ComputedRef<DateValue | undefined>
  placeholder: ComputedRef<DateValue>
  granularity: ComputedRef<Granularity>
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
  setModelValue: (value: DateRange, reason?: DateRangeFieldChangeReason | BaseChangeReason, event?: Event) => boolean
  /** Change one end of the range, keeping the other. */
  setRangeValue: (type: DateRangeType, value: DateValue | undefined, reason?: DateRangeFieldChangeReason | BaseChangeReason, event?: Event) => boolean
  setPlaceholder: (value: DateValue, reason?: DateRangeFieldChangeReason | BaseChangeReason, event?: Event) => boolean
  setFocusedElement: (el: HTMLElement) => void
  focusFirstSegment: () => void
  refreshSegmentElements: () => void
  segmentElements: Ref<Set<HTMLElement>>
  lastChangeDetails: Readonly<Ref<LastChangeDetails<DateRangeFieldChangeReason>>>
  isControlled: ComputedRef<boolean>
  root: PartSurface<DateRangeFieldRootState>
  /** Builds the surface of one segment of the start or end date. Call it once per rendered segment. */
  createInputSurface: (part: MaybeRefOrGetter<SegmentPart>, type: MaybeRefOrGetter<DateRangeType>) => PartSurface<DateRangeFieldInputState>
  context: DateRangeFieldRootContext
}

const SEGMENT_TYPE_ATTRIBUTE = 'data-reka-date-range-field-segment-type'

/** The `DateRangeFieldInput` surface. A once-per-segment factory. @internal */
export function createDateRangeFieldInputSurface(
  context: DateRangeFieldRootContext,
  part: MaybeRefOrGetter<SegmentPart>,
  type: MaybeRefOrGetter<DateRangeType>,
): PartSurface<DateRangeFieldInputState> {
  // The segment's end of the range is fixed for its lifetime (v2 read `type` once too).
  const end = toValue(type)
  return createSegmentFieldSegmentSurface({
    context,
    segmentValues: context.segmentValues[end],
    modelValue: end === 'start' ? context.startValue : context.endValue,
    setModelValue: (value, reason, event) => context.setRangeValue(end, value, reason, event),
    part,
    selectors: () => ({
      'data-reka-date-field-segment': toValue(part),
      [SEGMENT_TYPE_ATTRIBUTE]: toValue(type),
    }),
  })
}

/**
 * Headless DateRangeField logic: the range and placeholder models, the start
 * and end segments, validation and the root / segment surfaces. Typing in a
 * start or end segment commits the whole range with a `DateRangeFieldChangeReason`.
 *
 * @experimental Signatures may change in 3.x minors.
 * @lifecycle setup — installs watchers and collects the segments on mount.
 */
export function useDateRangeField(props: UseDateRangeFieldProps = {}): UseDateRangeFieldReturn {
  assertTemporal()
  const locale = getterRef(() => toValue(props.locale) ?? 'en')
  const dir = resolveDirection(props.dir)
  const disabled = getterRef(() => toValue(props.disabled) ?? false)
  const readonly = getterRef(() => toValue(props.readonly) ?? false)
  const stepSnapping = getterRef(() => toValue(props.stepSnapping) ?? false)
  const step = computed(() => normalizeDateStep({ step: toValue(props.step) }))
  const isDateUnavailable = getterRef(() => unref(props.isDateUnavailable))
  const parentElement = props.parentElement ?? ref<HTMLElement>()

  const formatter = useDateFormatter(locale.value, {
    hourCycle: normalizeHourCycle(toValue(props.hourCycle)),
  })

  const { state: rawModelValue, setState, lastChangeDetails, isControlled } = useControllableState<DateRange | null | undefined, DateRangeFieldChangeReason>({
    prop: () => toValue(props.modelValue),
    defaultValue: () => props.defaultValue ?? { ...EMPTY_RANGE },
    name: 'modelValue',
    emit: props.emit,
    onBeforeUpdate: props.onBeforeUpdate as UseControllableHandler,
    onUpdate: props.onUpdate as UseControllableHandler,
    isEqual: isSameRange,
  })
  // `null` (a controlled empty range) and a cleared controlled model read as an empty range.
  const modelValue = computed<DateRange>(() => rawModelValue.value ?? EMPTY_RANGE)
  const startValue = computed(() => modelValue.value.start)
  const endValue = computed(() => modelValue.value.end)

  const defaultDate = getDefaultDate({
    defaultPlaceholder: toValue(props.placeholder),
    granularity: toValue(props.granularity),
    defaultValue: modelValue.value.start,
    locale: locale.value,
  })

  const { state: placeholder, setState: setPlaceholderState } = useControllableState<DateValue, DateRangeFieldChangeReason>({
    prop: () => toValue(props.placeholder),
    defaultValue: () => props.defaultPlaceholder ?? defaultDate,
    name: 'placeholder',
    emit: props.emit,
    onBeforeUpdate: props.onBeforeUpdatePlaceholder,
    onUpdate: props.onUpdatePlaceholder,
    isEqual: isSameTemporalValue,
  })

  const granularity = computed<Granularity>(() => {
    const requested = toValue(props.granularity)
    if (requested)
      return !hasTime(placeholder.value) ? 'day' : requested
    return hasTime(placeholder.value) ? 'minute' : 'day'
  })

  function isEndInvalid(value: DateValue | undefined) {
    if (!value)
      return false
    if (isDateUnavailable.value?.(value))
      return true
    const min = toValue(props.minValue)
    if (min && isBefore(value, min))
      return true
    const max = toValue(props.maxValue)
    if (max && isBefore(max, value))
      return true
    return false
  }

  const isInvalid = computed(() => {
    const { start, end } = modelValue.value
    if (isEndInvalid(start) || isEndInvalid(end))
      return true
    if (!start || !end)
      return false
    if (!isBeforeOrSame(start, end))
      return true
    if (isDateUnavailable.value !== undefined && !areAllDaysBetweenValid(start, end, isDateUnavailable.value, undefined))
      return true
    return false
  })

  const initialSegments = initializeSegmentValues(granularity.value)
  const segmentValues: Record<DateRangeType, Ref<SegmentValueObj>> = {
    start: ref<SegmentValueObj>(startValue.value ? { ...syncSegmentValues({ value: startValue.value, formatter }) } : { ...initialSegments }),
    end: ref<SegmentValueObj>(endValue.value ? { ...syncSegmentValues({ value: endValue.value, formatter }) } : { ...initialSegments }),
  }

  function contentFor(type: DateRangeType) {
    return createContent({
      granularity: granularity.value,
      dateRef: placeholder.value,
      formatter,
      hideTimeZone: toValue(props.hideTimeZone) ?? false,
      hourCycle: toValue(props.hourCycle),
      segmentValues: segmentValues[type].value,
      locale,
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
    segmentAttribute: 'data-reka-date-field-segment',
    segmentAttributes: ['data-reka-date-field-segment', SEGMENT_TYPE_ATTRIBUTE],
  })

  watchSegmentFieldLocale(locale, formatter, navigation.refreshSegmentElements)

  function setPlaceholder(value: DateValue, reason: DateRangeFieldChangeReason | BaseChangeReason = 'imperative-action', event?: Event) {
    return setPlaceholderState(value, reason, event)
  }

  function syncSegments(type: DateRangeType, value: DateValue | undefined, force = false) {
    if (value)
      segmentValues[type].value = { ...syncSegmentValues({ value, formatter }) }
    // If segment has null value, means that user modified it, thus do not reset the segmentValues
    // nor when every segment is filled with a day the month doesn't have: that is held back, not cleared
    else if (force || (Object.values(segmentValues[type].value).every(segment => segment !== null) && isSegmentDayValid(placeholder.value, segmentValues[type].value)))
      segmentValues[type].value = { ...initialSegments }
  }

  // A typed day the month doesn't have (31 November) is kept, and that date held back,
  // while focus is in its half of the range: the month or year may be typed next. Once
  // focus leaves that half, for the other half or for outside the field, the day snaps to
  // the month's last day and the date is committed.
  function onFocusout(event: FocusEvent) {
    if (disabled.value || readonly.value)
      return
    const type = (event.target as HTMLElement | null)?.getAttribute?.(SEGMENT_TYPE_ATTRIBUTE)
    if (type !== 'start' && type !== 'end')
      return
    const next = event.relatedTarget as HTMLElement | null
    if (next && parentElement.value?.contains(next) && next.getAttribute(SEGMENT_TYPE_ATTRIBUTE) === type)
      return
    const snapped = getSnappedSegmentDate(placeholder.value, segmentValues[type].value)
    if (!snapped)
      return
    // The model already holds the snapped date when the commit that held the typed day
    // back was refused: only the segments are left to put right.
    const current = type === 'start' ? startValue.value : endValue.value
    if (!setRangeValue(type, snapped, 'segment-input', event) && isSameTemporalValue(current, snapped))
      syncSegments(type, snapped)
  }

  function resetSegments() {
    syncSegments('start', startValue.value, true)
    syncSegments('end', endValue.value, true)
  }

  // A cancelled commit rolls back only the model: the segments keep what the
  // user typed (both ends stay untouched), so typing can continue.
  function setModelValue(value: DateRange, reason: DateRangeFieldChangeReason | BaseChangeReason = 'imperative-action', event?: Event) {
    return setState({ start: value.start, end: value.end }, reason, event)
  }

  function setRangeValue(type: DateRangeType, value: DateValue | undefined, reason: DateRangeFieldChangeReason | BaseChangeReason = 'imperative-action', event?: Event) {
    const current = modelValue.value
    return setModelValue(type === 'start' ? { start: value, end: current.end } : { start: current.start, end: value }, reason, event)
  }

  // Kept apart from the watcher's previous range, which a parent may have edited in place.
  let lastStart = modelValue.value.start
  watch(modelValue, (value) => {
    const previousStart = lastStart
    lastStart = value.start
    // Only a new start moves the placeholder, so a DateRangePicker calendar stays on the month
    // where the end date was picked.
    if (isSameTemporalValue(value.start, previousStart))
      return
    // Exact equality, as in DateField: a same-instant change of zone must still move the placeholder.
    if (value.start && !isSameTemporalValue(placeholder.value, value.start))
      setPlaceholder(value.start)
  })

  // Each end resyncs only when its own value (or the locale) changes: a new
  // range object for an unchanged start must not reset a half-typed start.
  for (const type of ['start', 'end'] as const) {
    const value = type === 'start' ? startValue : endValue
    watch([value, locale], ([next, nextLocale], [previous, previousLocale]) => {
      if (nextLocale === previousLocale && isSameTemporalValue(next, previous))
        return
      syncSegments(type, next)
    })
  }

  const context: DateRangeFieldRootContext = {
    get isDateUnavailable() {
      return isDateUnavailable.value
    },
    locale,
    startValue: computed({
      get: () => startValue.value,
      set: value => setRangeValue('start', value),
    }),
    endValue: computed({
      get: () => endValue.value,
      set: value => setRangeValue('end', value),
    }),
    placeholder: computed({
      get: () => placeholder.value,
      set: value => setPlaceholder(value),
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
    onSegmentFocusout: onFocusout,
    setModelValue,
    setRangeValue,
    setPlaceholder,
  }

  const root = createSegmentFieldRootSurface({ disabled, readonly, isInvalid, dir, onKeydown: navigation.onKeydown })

  return {
    modelValue,
    startValue,
    endValue,
    placeholder,
    granularity,
    segments,
    editableSegments: editable,
    segmentValues,
    resetSegments,
    isInvalid,
    setModelValue,
    setRangeValue,
    setPlaceholder,
    setFocusedElement: navigation.setFocusedElement,
    focusFirstSegment: navigation.focusFirstSegment,
    refreshSegmentElements: navigation.refreshSegmentElements,
    segmentElements: navigation.segmentElements,
    lastChangeDetails,
    isControlled,
    root,
    createInputSurface: (part, type) => createDateRangeFieldInputSurface(context, part, type),
    context,
  }
}

type UseControllableHandler = ((value: DateRange | null | undefined, details: ChangeEventDetails<DateRangeFieldChangeReason>) => void) | undefined
