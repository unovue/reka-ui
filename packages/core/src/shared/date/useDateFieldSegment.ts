import type { MaybeRefOrGetter, Ref } from 'vue'
import type { AnyExceptLiteral, DateStep, HourCycle, SegmentPart, SegmentValueObj } from './types'
import type { DateValue } from '@/date/types'
import type { Formatter } from '@/shared'
import type { Translate } from '@/shared/translations'
import { toValue } from 'vue'
import { getDaysInMonth } from '@/date/comparators'
import { cycleField, getFieldValue, setFields } from '@/date/temporal'
import { snapValueToStep, useKbd } from '@/shared'
import { toLatinDigits } from '@/shared/toLatinDigits'
import { dateFieldMessages, messagesTranslate } from '@/shared/translations'
import { clearPendingInputKey, consumePendingInputKey, dispatchReplayedKeydown, getDedupKey, getReplayTarget, isReplayingInput, recordPendingInputKey, registerPendingInputScope, replaySegmentChars } from './inputReplay'
import { isSegmentDayValid } from './parser'
import { isSegmentPart } from './parts'
import { isAcceptableSegmentKey, isNumberString, isSegmentNavigationKey } from './segment'

const BEFORE_INPUT_DELETE_REG = /^delete(?:Content|Word|SoftLine)Backward$/

/** The length of the longest month in the date's calendar year: 31 in the Gregorian calendar, 30 in the Islamic ones. */
function getDaysInLongestMonth(date: DateValue) {
  let days = 0
  for (let month = 1; month <= date.monthsInYear; month++)
    days = Math.max(days, date.with({ day: 1, month }).daysInMonth)
  return days
}

type MinuteSecondIncrementProps = {
  e: KeyboardEvent
  part: 'minute' | 'second'
  dateRef: DateValue
  prevValue: number | null
}

type DateTimeValueIncrementation = {
  e: KeyboardEvent
  part: 'year' | 'month' | 'day' | 'hour' | 'minute' | 'second'
  dateRef: DateValue
  prevValue: number | null
}

type DisplayedHourCycle = Intl.ResolvedDateTimeFormatOptions['hourCycle']

/**
 * The hour the user sees for an hour stored as 0-23: 15 is 3 in a 12-hour field.
 * Midnight and noon are shown as 12 in `h12`, and as 0 in `h11`.
 */
function getDisplayedHour(hour: number, hourCycle: DisplayedHourCycle) {
  if (hourCycle === 'h12')
    return hour % 12 || 12
  return hourCycle === 'h11' ? hour % 12 : hour
}

/** The hour cycle of each locale. The segments read it in their render, and resolving it is slow. */
const localeHourCycles = new Map<string, DisplayedHourCycle>()
function getLocaleHourCycle(locale: string) {
  if (!localeHourCycles.has(locale))
    localeHourCycles.set(locale, new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hourCycle)
  return localeHourCycles.get(locale)
}

type SegmentAttrProps = {
  disabled: boolean
  segmentValues: SegmentValueObj
  /** The hour cycle the hour is shown in. Only set for the hour segment. */
  hourCycle: DisplayedHourCycle
  placeholder: DateValue
  formatter: Formatter
  t: Translate
}

function commonSegmentAttrs(props: SegmentAttrProps) {
  return {
    role: 'spinbutton',
    contenteditable: true,
    tabindex: props.disabled ? undefined : 0,
    spellcheck: false,
    inputmode: 'numeric',
    autocorrect: 'off',
    enterkeyhint: 'next',
    style: 'caret-color: transparent;',
  }
}

function daySegmentAttrs(props: SegmentAttrProps) {
  const { segmentValues, placeholder } = props
  const isEmpty = segmentValues.day === null

  // Include month from segmentValues to ensure correct max days calculation
  const dateFields: { day?: number, month?: number } = {}
  if (segmentValues.day)
    dateFields.day = segmentValues.day
  if (segmentValues.month)
    dateFields.month = segmentValues.month

  const date = setFields(placeholder, dateFields)

  // The typed day, also while the month doesn't have it (31 November, until the month is typed).
  const valueNow = segmentValues.day ?? date.day
  const valueMin = 1
  const valueMax = Math.max(getDaysInMonth(date), valueNow)
  const valueText = isEmpty ? props.t('dateFieldEmpty') : `${valueNow}`

  return {
    ...commonSegmentAttrs(props),
    'aria-label': props.t('dateFieldDay'),
    'aria-valuemin': valueMin,
    'aria-valuemax': valueMax,
    'aria-valuenow': valueNow,
    'aria-valuetext': valueText,
  }
}

function monthSegmentAttrs(props: SegmentAttrProps) {
  const { segmentValues, placeholder, formatter } = props
  const isEmpty = segmentValues.month === null
  const date = segmentValues.month
    ? setFields(placeholder, { month: segmentValues.month })
    : placeholder
  const valueNow = date.month
  const valueMin = 1
  const valueMax = 12
  const valueText = isEmpty ? props.t('dateFieldEmpty') : `${valueNow} - ${formatter.fullMonth(date)}`

  return {
    ...commonSegmentAttrs(props),
    'aria-label': props.t('dateFieldMonth'),
    'contenteditable': true,
    'aria-valuemin': valueMin,
    'aria-valuemax': valueMax,
    'aria-valuenow': valueNow,
    'aria-valuetext': valueText,
  }
}

function yearSegmentAttrs(props: SegmentAttrProps) {
  const { segmentValues, placeholder } = props
  const isEmpty = segmentValues.year === null
  const date = segmentValues.year ? setFields(placeholder, { year: segmentValues.year }) : placeholder
  const valueMin = 1
  const valueMax = 9999
  const valueNow = getFieldValue(date, 'year')
  const valueText = isEmpty ? props.t('dateFieldEmpty') : `${valueNow}`

  return {
    ...commonSegmentAttrs(props),
    'aria-label': props.t('dateFieldYear'),
    'aria-valuemin': valueMin,
    'aria-valuemax': valueMax,
    'aria-valuenow': valueNow,
    'aria-valuetext': valueText,
  }
}

function hourSegmentAttrs(props: SegmentAttrProps) {
  const { segmentValues, hourCycle, placeholder } = props

  if (!('hour' in segmentValues) || !('hour' in placeholder))
    return {}
  const isEmpty = segmentValues.hour === null
  const is12Hour = hourCycle === 'h11' || hourCycle === 'h12'
  const valueMin = hourCycle === 'h12' ? 1 : 0
  const valueMax = is12Hour ? valueMin + 11 : 23
  // Read through `setFields`, as the shown text is: a typed 24 becomes 23, and a time skipped by DST moves past the gap
  const valueNow = getDisplayedHour(setFields(placeholder, { hour: segmentValues.hour ?? placeholder.hour }).hour, hourCycle)
  const filledText = is12Hour ? `${valueNow} ${segmentValues.dayPeriod ?? ''}`.trim() : `${valueNow}`
  const valueText = isEmpty ? props.t('dateFieldEmpty') : filledText

  return {
    ...commonSegmentAttrs(props),
    'aria-label': props.t('dateFieldHour'),
    'aria-valuemin': valueMin,
    'aria-valuemax': valueMax,
    'aria-valuenow': valueNow,
    'aria-valuetext': valueText,
  }
}

function minuteSegmentAttrs(props: SegmentAttrProps) {
  const { segmentValues, placeholder } = props
  if (!('minute' in segmentValues) || !('minute' in placeholder))
    return {}
  const isEmpty = segmentValues.minute === null
  const valueNow = setFields(placeholder, { minute: segmentValues.minute ?? placeholder.minute }).minute
  const valueMin = 0
  const valueMax = 59
  const valueText = isEmpty ? props.t('dateFieldEmpty') : `${valueNow}`

  return {
    ...commonSegmentAttrs(props),
    'aria-label': props.t('dateFieldMinute'),
    'aria-valuemin': valueMin,
    'aria-valuemax': valueMax,
    'aria-valuenow': valueNow,
    'aria-valuetext': valueText,
  }
}

function secondSegmentAttrs(props: SegmentAttrProps) {
  const { segmentValues, placeholder } = props
  if (!('second' in segmentValues) || !('second' in placeholder))
    return {}
  const isEmpty = segmentValues.second === null
  const valueNow = setFields(placeholder, { second: segmentValues.second ?? placeholder.second }).second
  const valueMin = 0
  const valueMax = 59
  const valueText = isEmpty ? props.t('dateFieldEmpty') : `${valueNow}`

  return {
    ...commonSegmentAttrs(props),
    'aria-label': props.t('dateFieldSecond'),
    'aria-valuemin': valueMin,
    'aria-valuemax': valueMax,
    'aria-valuenow': valueNow,
    'aria-valuetext': valueText,
  }
}

function dayPeriodSegmentAttrs(props: SegmentAttrProps) {
  const { segmentValues } = props
  if (!('dayPeriod' in segmentValues))
    return {}

  const valueMin = 0
  const valueMax = 12
  const valueNow = segmentValues.hour ? (segmentValues.hour > 12 ? segmentValues.hour - 12 : segmentValues.hour) : 0
  const valueText = segmentValues.dayPeriod ?? 'AM'

  return {
    ...commonSegmentAttrs(props),
    'inputmode': 'text',
    'aria-label': props.t('dateFieldDayPeriod'),
    'aria-valuemin': valueMin,
    'aria-valuemax': valueMax,
    'aria-valuenow': valueNow,
    'aria-valuetext': valueText,
  }
}

function literalSegmentAttrs(_props: SegmentAttrProps) {
  return {
    'aria-hidden': true,
  }
}

function timeZoneSegmentAttrs(props: SegmentAttrProps) {
  return {
    'role': 'textbox',
    'aria-label': props.t('dateFieldTimeZoneName'),
    'tabindex': props.disabled ? undefined : 0,
    'style': 'caret-color: transparent;',
  }
}

// The era follows the year, so it is read-only like the time zone.
function eraSegmentAttrs(props: SegmentAttrProps) {
  return {
    ...timeZoneSegmentAttrs(props),
    'aria-label': props.t('dateFieldEra'),
  }
}

export const segmentBuilders = {
  day: {
    attrs: daySegmentAttrs,
  },
  month: {
    attrs: monthSegmentAttrs,
  },
  year: {
    attrs: yearSegmentAttrs,
  },
  hour: {
    attrs: hourSegmentAttrs,
  },
  minute: {
    attrs: minuteSegmentAttrs,
  },
  second: {
    attrs: secondSegmentAttrs,
  },
  dayPeriod: {
    attrs: dayPeriodSegmentAttrs,
  },
  literal: {
    attrs: literalSegmentAttrs,
  },
  timeZoneName: {
    attrs: timeZoneSegmentAttrs,
  },
  era: {
    attrs: eraSegmentAttrs,
  },
}

/**
 * Why a segmented field's value changed (#2828); shared by DateField,
 * DateRangeField, TimeField and TimeRangeField.
 *
 * - `segment-input`: a digit, or `a` / `p` on the day period, completed or edited the value.
 * - `segment-increment` / `segment-decrement`: ArrowUp / ArrowDown on a segment.
 * - `segment-clear`: Backspace removed a digit or cleared the value, or `0` typed over the month or day cleared it.
 * - `step-snap`: `stepSnapping` rounded a segment to its step when it lost focus.
 */
export type SegmentFieldChangeReason
  = | 'segment-input'
    | 'segment-increment'
    | 'segment-decrement'
    | 'segment-clear'
    | 'step-snap'

export type UseDateFieldSegmentProps = {
  placeholder: Ref<DateValue>
  /** The field's context, read for its hour cycle: an accessor per segment would cost each of them memory. */
  context: { readonly hourCycle: HourCycle }
  step: Ref<DateStep>
  stepSnapping?: Ref<boolean>
  formatter: Formatter
  segmentValues: Ref<SegmentValueObj>
  disabled: Ref<boolean>
  readonly: Ref<boolean>
  part: MaybeRefOrGetter<SegmentPart>
  modelValue: Readonly<Ref<DateValue | undefined>>
  /** Every value change goes through here, with the interaction that caused it. */
  setModelValue: (value: DateValue | undefined, reason: SegmentFieldChangeReason, event?: Event) => void
  focusNext: () => void
  /** Looks the segment names up. @default the built-in English */
  translate?: Translate
}

const kbd = useKbd()

/** The reason a committing keydown reports. */
function keydownReason(key: string): SegmentFieldChangeReason {
  if (key === kbd.ARROW_UP)
    return 'segment-increment'
  if (key === kbd.ARROW_DOWN)
    return 'segment-decrement'
  if (key === kbd.BACKSPACE)
    return 'segment-clear'
  return 'segment-input'
}

/**
 * The per-segment keyboard / IME logic every segmented field shares. Writes
 * segment values in place and commits a complete value through
 * `setModelValue(value, reason, event)`.
 *
 * One instance per rendered segment: the handlers are prototype methods, so a
 * segment costs one object rather than ~20 closures. Bind `handleEvent` (one
 * function for every event the segment listens to) on the element.
 *
 * @internal
 */
export class DateFieldSegmentController {
  /** Set when the segment loses focus: the next digit starts the value over. */
  hasLeftFocus = true
  /** Set after a leading `0`: the next digit completes the segment. */
  lastKeyZero = false
  /**
   * Set by a segment's key handler when the typed value is complete. Focus moves once the
   * value is committed: moving it first can take focus out of the field, which commits a
   * snapped date that the commit of the same keystroke would then overwrite.
   */
  private shouldFocusNext = false

  constructor(readonly props: UseDateFieldSegmentProps) {}

  minuteSecondIncrementation({ e, part, dateRef, prevValue }: MinuteSecondIncrementProps): number {
    const step = this.props.step.value[part] ?? 1
    const sign = e.key === kbd.ARROW_UP ? step : -step
    const min = 0
    const max = 59

    if (prevValue === null)
      return sign > 0 ? min : max

    return getFieldValue(cycleField(setFields(dateRef, { [part]: prevValue }), part, sign), part)
  }

  deleteValue(prevValue: number | null, e: KeyboardEvent) {
    this.hasLeftFocus = false
    // Backspace takes a pending leading 0 back with the rest: the next digit starts the segment anew.
    this.lastKeyZero = false
    if (prevValue === null)
      return prevValue

    const str = prevValue.toString()
    if (str.length === 1) {
      this.props.setModelValue(undefined, 'segment-clear', e)
      return null
    }

    return Number.parseInt(str.slice(0, -1))
  }

  dateTimeValueIncrementation({ e, part, dateRef, prevValue }: DateTimeValueIncrementation): number {
    const step = this.props.step.value[part] ?? 1
    const sign = e.key === kbd.ARROW_UP ? step : -step

    if (prevValue === null)
      return getFieldValue(dateRef, part)

    if (part === 'hour' && 'hour' in dateRef) {
      // Don't pass hourCycle to cycle - internal representation is always 24-hour
      // The hourCycle prop only affects display, not internal cycling
      return getFieldValue(cycleField(setFields(dateRef, { [part]: prevValue }), part, sign), part)
    }

    if (part === 'day') {
      return getFieldValue(cycleField(setFields(dateRef, {
        [part]: prevValue,
        /**
         * Edge case for the day field:
         *
         * 1. If the month is filled,
         *   we need to ensure that the day snaps to the maximum value of that month.
         * 2. If the month is not filled,
         *   we default to the month with the maximum number of days (here just using January, 31 days),
         *   so that user can input any possible day.
         */
        month: this.props.segmentValues.value.month ?? 1,
      }), part, sign), part)
    }

    return getFieldValue(cycleField(setFields(dateRef, { [part]: prevValue }), part, sign), part)
  }

  updateDayOrMonth(max: number, num: number, prev: number | null, e?: KeyboardEvent): { value: number | null, moveToNext: boolean } {
    let moveToNext = false
    const maxStart = Math.floor(max / 10)

    /**
     * If the user has left the segment, we want to reset the
     * `prev` value so that we can start the segment over again
     * when the user types a number.
     */
    if (this.hasLeftFocus) {
      this.hasLeftFocus = false
      this.lastKeyZero = false
      prev = null
    }

    if (prev === null) {
      /**
       * If the user types a 0 as the first number, we want
       * to keep track of that so that when they type the next
       * number, we can move to the next segment.
       */

      if (num === 0) {
        this.lastKeyZero = true
        // The segment is emptied, so the field no longer holds a date (same as Backspace).
        // Nothing to report when it holds none already.
        if (this.props.modelValue.value !== undefined)
          this.props.setModelValue(undefined, 'segment-clear', e)
        return { value: null, moveToNext }
      }
      /**
       * If the last key was a 0, or if the first number is
       * greater than the max start digit (0-3 in most cases), then
       * we want to move to the next segment, since it's not possible
       * to continue typing a valid number in this segment.
       */

      if (this.lastKeyZero || num > maxStart) {
        // move to next
        moveToNext = true
      }
      this.lastKeyZero = false
      /**
       * If none of the above conditions are met, then we can just
       * return the number as the segment value and continue typing
       * in this segment.
       */
      return { value: num, moveToNext }
    }

    /**
     * If the number of digits is 2, or if the total with the existing digit
     * and the pressed digit is greater than the maximum value for this
     * month, then we will reset the segment as if the user had pressed the
     * backspace key and then typed the number.
     */
    const digits = prev.toString().length
    const total = Number.parseInt(prev.toString() + num.toString())
    /**
     * If the number of digits is 2, or if the total with the existing digit
     * and the pressed digit is greater than the maximum value for this
     * month, then we will reset the segment as if the user had pressed the
     * backspace key and then typed the number.
     */

    if (digits === 2 || total > max) {
      /**
       * As we're doing elsewhere, we're checking if the number is greater
       * than the max start digit (0-3 in most months), and if so, we're
       * going to move to the next segment.
       */
      // A 0 that starts the segment over is a first 0: no month or day is 0.
      if (num === 0)
        return this.updateDayOrMonth(max, num, null, e)
      if (num > maxStart || total > max) {
        // move to next
        moveToNext = true
      }
      return { value: num, moveToNext }
    }
    // move to next
    moveToNext = true
    return { value: total, moveToNext }
  }

  updateMinuteOrSecond(num: number, prev: number | null) {
    const max = 59
    let moveToNext = false
    const maxStart = Math.floor(max / 10)

    /**
     * If the user has left the segment, we want to reset the
     * `prev` value so that we can start the segment over again
     * when the user types a number.
     */
    if (this.hasLeftFocus) {
      this.hasLeftFocus = false
      this.lastKeyZero = false
      prev = null
    }

    if (prev === null) {
      /**
       * If the user types a 0 as the first number, we want
       * to keep track of that so that when they type the next
       * number, we can move to the next segment.
       */

      if (num === 0) {
        this.lastKeyZero = true
        return { value: 0, moveToNext }
      }
      /**
       * If the last key was a 0, or if the first number is
       * greater than the max start digit (0-3 in most cases), then
       * we want to move to the next segment, since it's not possible
       * to continue typing a valid number in this segment.
       */

      if (this.lastKeyZero || num > maxStart) {
        // move to next
        moveToNext = true
      }
      this.lastKeyZero = false
      /**
       * If none of the above conditions are met, then we can just
       * return the number as the segment value and continue typing
       * in this segment.
       */
      return { value: num, moveToNext }
    }

    /**
     * If the number of digits is 2, or if the total with the existing digit
     * and the pressed digit is greater than the maximum value for this
     * month, then we will reset the segment as if the user had pressed the
     * backspace key and then typed the number.
     */
    const digits = prev.toString().length
    const total = Number.parseInt(prev.toString() + num.toString())

    /**
     * If the number of digits is 2, or if the total with the existing digit
     * and the pressed digit is greater than the maximum value for this
     * month, then we will reset the segment as if the user had pressed the
     * backspace key and then typed the number.
     */

    if (digits === 2 || total > max) {
      /**
       * As we're doing elsewhere, we're checking if the number is greater
       * than the max start digit (0-3 in most months), and if so, we're
       * going to move to the next segment.
       */
      if (num > maxStart) {
        // move to next
        moveToNext = true
      }
      return { value: num, moveToNext }
    }
    // move to next
    moveToNext = true
    return { value: total, moveToNext }
  }

  updateHour(max: number, num: number, prev: number | null) {
    let moveToNext = false
    const maxStart = Math.floor(max / 10)

    /**
     * If the user has left the segment, we want to reset the
     * `prev` value so that we can start the segment over again
     * when the user types a number.
     */
    // probably not implement, kind of weird
    if (this.hasLeftFocus) {
      this.hasLeftFocus = false
      this.lastKeyZero = false
      prev = null
    }

    if (prev === null) {
      /**
       * If the user types a 0 as the first number, we want
       * to keep track of that so that when they type the next
       * number, we can move to the next segment.
       */

      if (num === 0) {
        this.lastKeyZero = true
        return { value: 0, moveToNext }
      }
      /**
       * If the last key was a 0, or if the first number is
       * greater than the max start digit (0-3 in most cases), then
       * we want to move to the next segment, since it's not possible
       * to continue typing a valid number in this segment.
       */

      if (this.lastKeyZero || num > maxStart) {
        // move to next
        moveToNext = true
      }
      this.lastKeyZero = false
      /**
       * If none of the above conditions are met, then we can just
       * return the number as the segment value and continue typing
       * in this segment.
       */
      return { value: num, moveToNext }
    }

    /**
     * If the number of digits is 2, or if the total with the existing digit
     * and the pressed digit is greater than the maximum value for this
     * month, then we will reset the segment as if the user had pressed the
     * backspace key and then typed the number.
     */
    const digits = prev.toString().length
    const total = Number.parseInt(prev.toString() + num.toString())

    /**
     * If the number of digits is 2, or if the total with the existing digit
     * and the pressed digit is greater than the maximum value for this
     * month, then we will reset the segment as if the user had pressed the
     * backspace key and then typed the number.
     */

    if (digits === 2 || total > max) {
      /**
       * As we're doing elsewhere, we're checking if the number is greater
       * than the max start digit (0-3 in most months), and if so, we're
       * going to move to the next segment.
       */
      if (num > maxStart) {
        // move to next
        moveToNext = true
      }
      return { value: num, moveToNext }
    }
    // move to next
    moveToNext = true
    return { value: total, moveToNext }
  }

  updateYear(num: number, prev: number | null) {
    let moveToNext = false

    /**
     * If the user has left the segment, we want to reset the
     * `prev` value so that we can start the segment over again
     * when the user types a number.
     */
    // probably not implement, kind of weird
    if (this.hasLeftFocus) {
      this.hasLeftFocus = false
      prev = null
    }

    if (prev === null)
      return { value: num === 0 ? 1 : num, moveToNext }

    const str = prev.toString() + num.toString()

    if (str.length > 4)
      return { value: num === 0 ? 1 : num, moveToNext }

    if (str.length === 4)
      moveToNext = true

    const int = Number.parseInt(str)
    return { value: int, moveToNext }
  }

  /** The spinbutton aria of the segment; read in the render (no computed per segment). */
  attributes(): Record<string, unknown> {
    const props = this.props
    return segmentBuilders[toValue(props.part)]?.attrs({
      disabled: props.disabled.value,
      placeholder: props.placeholder.value,
      hourCycle: toValue(props.part) === 'hour' ? this.getDisplayedHourCycle() : undefined,
      segmentValues: props.segmentValues.value,
      formatter: props.formatter,
      t: props.translate ?? messagesTranslate(dateFieldMessages),
    }) ?? {}
  }

  // TODO: look into abstracting segment keydown functions since they have the same structure (checks -> arrow_up, arrow_down update -> number string update -> move to next -> backspace update)
  handleDaySegmentKeydown(e: KeyboardEvent) {
    if (!isAcceptableSegmentKey(e.key) || isSegmentNavigationKey(e.key))
      return

    const prevValue = this.props.segmentValues.value.day

    if (e.key === kbd.ARROW_DOWN || e.key === kbd.ARROW_UP) {
      this.props.segmentValues.value.day = this.dateTimeValueIncrementation({ e, part: 'day', dateRef: this.props.placeholder.value, prevValue })
      return
    }

    if (isNumberString(e.key)) {
      const num = Number.parseInt(toLatinDigits(e.key))
      // Any day a month of this calendar can have: whether the month has it is checked once every segment is filled.
      const { value, moveToNext } = this.updateDayOrMonth(getDaysInLongestMonth(this.props.placeholder.value), num, prevValue, e)

      this.props.segmentValues.value.day = value

      if (moveToNext)
        this.shouldFocusNext = true
    }

    if (e.key === kbd.BACKSPACE) {
      this.hasLeftFocus = false
      this.props.segmentValues.value.day = this.deleteValue(prevValue, e)
    }
  }

  handleMonthSegmentKeydown(e: KeyboardEvent) {
    if (!isAcceptableSegmentKey(e.key) || isSegmentNavigationKey(e.key))
      return

    const prevValue = this.props.segmentValues.value.month

    if (e.key === kbd.ARROW_DOWN || e.key === kbd.ARROW_UP) {
      this.props.segmentValues.value.month = this.dateTimeValueIncrementation({ e, part: 'month', dateRef: this.props.placeholder.value, prevValue })
      return
    }

    if (isNumberString(e.key)) {
      const num = Number.parseInt(toLatinDigits(e.key))
      const { value, moveToNext } = this.updateDayOrMonth(12, num, prevValue, e)

      this.props.segmentValues.value.month = value

      if (moveToNext)
        this.shouldFocusNext = true
    }

    if (e.key === kbd.BACKSPACE) {
      this.hasLeftFocus = false
      this.props.segmentValues.value.month = this.deleteValue(prevValue, e)
    }
  }

  handleYearSegmentKeydown(e: KeyboardEvent) {
    if (!isAcceptableSegmentKey(e.key) || isSegmentNavigationKey(e.key))
      return

    const prevValue = this.props.segmentValues.value.year

    if (e.key === kbd.ARROW_DOWN || e.key === kbd.ARROW_UP) {
      this.props.segmentValues.value.year = this.dateTimeValueIncrementation({ e, part: 'year', dateRef: this.props.placeholder.value, prevValue })
      return
    }

    if (isNumberString(e.key)) {
      const num = Number.parseInt(toLatinDigits(e.key))
      const { value, moveToNext } = this.updateYear(num, prevValue)

      this.props.segmentValues.value.year = value

      if (moveToNext)
        this.shouldFocusNext = true
    }

    if (e.key === kbd.BACKSPACE) {
      this.hasLeftFocus = false
      this.props.segmentValues.value.year = this.deleteValue(prevValue, e)
    }
  }

  getDisplayedHourCycle(): DisplayedHourCycle {
    const { hourCycle } = this.props.context
    if (hourCycle !== undefined)
      return hourCycle === 12 ? 'h12' : 'h23'
    return getLocaleHourCycle(this.props.formatter.getLocale())
  }

  is12Hour() {
    const hourCycle = this.getDisplayedHourCycle()
    return hourCycle === 'h11' || hourCycle === 'h12'
  }

  /** The hour as the segment shows it: 3 PM is stored as 15. */
  toDisplayHour(value: number | null) {
    return value === null ? value : getDisplayedHour(value, this.getDisplayedHourCycle())
  }

  /** The 24-hour value of an hour as the segment shows it. */
  toInternalHour(value: number | null) {
    if (value === null || !this.is12Hour())
      return value
    const values = this.props.segmentValues.value
    return value % 12 + ('dayPeriod' in values && values.dayPeriod === 'PM' ? 12 : 0)
  }

  /** In 24-hour mode the day period follows the hour: it isn't shown, but it is once the hour cycle becomes 12. */
  syncHiddenDayPeriod() {
    const values = this.props.segmentValues.value
    if ('dayPeriod' in values && 'hour' in values && values.hour !== null && !this.is12Hour())
      values.dayPeriod = values.hour >= 12 ? 'PM' : 'AM'
  }

  handleHourSegmentKeydown(e: KeyboardEvent) {
    const dateRef = this.props.placeholder.value
    if (!isAcceptableSegmentKey(e.key) || isSegmentNavigationKey(e.key) || !('hour' in dateRef) || !('hour' in this.props.segmentValues.value))
      return

    const prevValue = this.props.segmentValues.value.hour

    if (e.key === kbd.ARROW_UP || e.key === kbd.ARROW_DOWN) {
      const newHour = this.dateTimeValueIncrementation({ e, part: 'hour', dateRef: this.props.placeholder.value, prevValue })
      this.props.segmentValues.value.hour = newHour

      if ('dayPeriod' in this.props.segmentValues.value && newHour !== null) {
        // Determine AM/PM based on internal 24-hour value
        // Hour 0-11 = AM, Hour 12-23 = PM
        this.props.segmentValues.value.dayPeriod = newHour >= 12 ? 'PM' : 'AM'
      }

      return
    }

    if (isNumberString(e.key)) {
      const num = Number.parseInt(toLatinDigits(e.key))
      const is12Hour = this.is12Hour()
      const max = is12Hour ? 12 : 24

      let displayPrev = prevValue
      if (is12Hour && prevValue !== null) {
        // 12 AM/PM should be treated as 0 internally even if it doesn't match the display
        // otherwise repeatedly typing 0 will not advance to the next segment
        displayPrev = prevValue % 12 === 0 ? 0 : (prevValue > 12 ? prevValue - 12 : prevValue)
      }

      const { value, moveToNext } = this.updateHour(max, num, displayPrev)

      this.props.segmentValues.value.hour = this.toInternalHour(value)
      this.syncHiddenDayPeriod()

      if (moveToNext)
        this.shouldFocusNext = true
    }

    if (e.key === kbd.BACKSPACE) {
      this.hasLeftFocus = false
      this.props.segmentValues.value.hour = this.toInternalHour(this.deleteValue(this.toDisplayHour(prevValue), e))
      this.syncHiddenDayPeriod()
    }
  }

  handleMinuteSegmentKeydown(e: KeyboardEvent) {
    const dateRef = this.props.placeholder.value

    if (!isAcceptableSegmentKey(e.key) || isSegmentNavigationKey(e.key) || !('minute' in dateRef) || !('minute' in this.props.segmentValues.value))
      return

    const prevValue = this.props.segmentValues.value.minute

    if (e.key === kbd.ARROW_UP || e.key === kbd.ARROW_DOWN) {
      this.props.segmentValues.value.minute = this.minuteSecondIncrementation({ e, part: 'minute', dateRef: this.props.placeholder.value, prevValue })
    }

    if (isNumberString(e.key)) {
      const num = Number.parseInt(toLatinDigits(e.key))

      const { value, moveToNext } = this.updateMinuteOrSecond(num, prevValue)

      this.props.segmentValues.value.minute = value

      if (moveToNext)
        this.shouldFocusNext = true
    }

    if (e.key === kbd.BACKSPACE) {
      this.hasLeftFocus = false
      this.props.segmentValues.value.minute = this.deleteValue(prevValue, e)
    }
  }

  handleSecondSegmentKeydown(e: KeyboardEvent) {
    const dateRef = this.props.placeholder.value

    if (!isAcceptableSegmentKey(e.key) || isSegmentNavigationKey(e.key) || !('second' in dateRef) || !('second' in this.props.segmentValues.value))
      return

    const prevValue = this.props.segmentValues.value.second

    if (e.key === kbd.ARROW_UP || e.key === kbd.ARROW_DOWN) {
      this.props.segmentValues.value.second = this.minuteSecondIncrementation({ e, part: 'second', dateRef: this.props.placeholder.value, prevValue })
    }

    if (isNumberString(e.key)) {
      const num = Number.parseInt(toLatinDigits(e.key))
      const { value, moveToNext } = this.updateMinuteOrSecond(num, prevValue)

      this.props.segmentValues.value.second = value

      if (moveToNext)
        this.shouldFocusNext = true
    }

    if (e.key === kbd.BACKSPACE) {
      this.hasLeftFocus = false
      this.props.segmentValues.value.second = this.deleteValue(prevValue, e)
    }
  }

  handleDayPeriodSegmentKeydown(e: KeyboardEvent) {
    if (((!isAcceptableSegmentKey(e.key) || isSegmentNavigationKey(e.key)) && e.key !== 'a' && e.key !== 'p') || !('hour' in this.props.placeholder.value) || !('dayPeriod' in this.props.segmentValues.value))
      return

    if (e.key === kbd.ARROW_UP || e.key === kbd.ARROW_DOWN) {
      if (this.props.segmentValues.value.dayPeriod === 'AM') {
        this.props.segmentValues.value.dayPeriod = 'PM'
        this.props.segmentValues.value.hour = this.props.segmentValues.value.hour! + 12
        return
      }
      this.props.segmentValues.value.dayPeriod = 'AM'
      this.props.segmentValues.value.hour = this.props.segmentValues.value.hour! - 12
      return
    }

    if (['a', 'A'].includes(e.key) && this.props.segmentValues.value.dayPeriod !== 'AM') {
      this.props.segmentValues.value.dayPeriod = 'AM'
      this.props.segmentValues.value.hour = this.props.segmentValues.value.hour! - 12
      return
    }

    if (['p', 'P'].includes(e.key) && this.props.segmentValues.value.dayPeriod !== 'PM') {
      this.props.segmentValues.value.dayPeriod = 'PM'
      this.props.segmentValues.value.hour = this.props.segmentValues.value.hour! + 12
    }
  }

  handleSegmentClick(e: MouseEvent) {
    const disabled = this.props.disabled.value
    if (disabled)
      e.preventDefault()
  }

  handleSegmentKeydown(e: KeyboardEvent) {
    const replayed = isReplayingInput()
    if (!replayed) {
      // A genuine composition keydown sets `isComposing` or reports `key === 'Process'`.
      // Mobile virtual keyboards (notably Android Chromium/Edge) report `key === 'Unidentified'`
      // and deliver the actual text or deletion via `beforeinput` / `compositionend`.
      // Don't use `keyCode === 229` alone: a CJK IME (e.g. Pinyin) keeps that flag set
      // while passing a directly-typed key through, so a real digit (`key === '1'`)
      // would be dropped and leak into the contenteditable as raw text.
      if (e.isComposing || e.key === 'Process' || e.key === 'Unidentified') {
        clearPendingInputKey(this.props.focusNext)
        return
      }

      if (e.keyCode === 229 && consumePendingInputKey(this.props.focusNext, false, e.key)) {
        e.preventDefault()
        return
      }

      clearPendingInputKey(this.props.focusNext)
    }

    const disabled = this.props.disabled.value
    const readonly = this.props.readonly.value
    if (disabled || readonly)
      return
    // A character typed with Control or Command held is a shortcut of the browser or of the page
    // (copy, paste, select all, find, reload), not input for the segment. Named keys are handled
    // as before, modifier or not: an arrow still steps. Control with Alt is AltGr on Windows,
    // which some layouts type characters with.
    if ((e.ctrlKey || e.metaKey) && !e.altKey && toLatinDigits(e.key).length === 1)
      return
    // Segments don't use Escape; leave it to an enclosing layer such as a Dialog.
    if (e.key !== kbd.TAB && e.key !== kbd.ESCAPE)
      e.preventDefault()
    const part = toValue(this.props.part)
    if (!isSegmentPart(part))
      return
    this.shouldFocusNext = false
    switch (part) {
      case 'day':
        this.handleDaySegmentKeydown(e)
        break
      case 'month':
        this.handleMonthSegmentKeydown(e)
        break
      case 'year':
        this.handleYearSegmentKeydown(e)
        break
      case 'hour':
        this.handleHourSegmentKeydown(e)
        break
      case 'minute':
        this.handleMinuteSegmentKeydown(e)
        break
      case 'second':
        this.handleSecondSegmentKeydown(e)
        break
      case 'dayPeriod':
        this.handleDayPeriodSegmentKeydown(e)
        break
    }

    if (![kbd.ARROW_LEFT, kbd.ARROW_RIGHT].includes(e.key) && e.key !== kbd.TAB && e.key !== kbd.SHIFT && isAcceptableSegmentKey(e.key)) {
      if (Object.values(this.props.segmentValues.value).every(item => item !== null)) {
        const updateObject = { ...this.props.segmentValues.value as Record<AnyExceptLiteral, number> }

        // Set all date fields at once to avoid order-dependent constraints
        // (e.g., setting day: 31 before month: 3 would incorrectly constrain the day)
        const dateRef = setFields(this.props.placeholder.value, updateObject)

        // A typed day is held back while the month doesn't have it, as the month or year
        // may be typed next. Stepping the day, month or year with the arrow keys commits
        // right away, so the day snaps to the month's length as it always did. Stepping a
        // time segment says nothing about the date, and leaves the typed day alone.
        const isStep = (e.key === kbd.ARROW_UP || e.key === kbd.ARROW_DOWN) && (part === 'day' || part === 'month' || part === 'year')
        const isValid = isStep || isSegmentDayValid(this.props.placeholder.value, this.props.segmentValues.value)
        this.props.setModelValue(isValid ? dateRef : undefined, keydownReason(e.key), e)
      }
    }

    if (!replayed && e.keyCode === 229) {
      const dedupKey = getDedupKey(e.key, part === 'dayPeriod')
      if (dedupKey)
        recordPendingInputKey(this.props.focusNext, true, dedupKey, (e.target as Node | null)?.ownerDocument)
    }

    if (this.shouldFocusNext)
      this.props.focusNext()
  }

  handleSegmentFocusOut(event?: FocusEvent) {
    if (!this.props.stepSnapping?.value)
      return

    const part = toValue(this.props.part)
    if (!isSegmentPart(part))
      return
    if (part === 'hour' && 'hour' in this.props.segmentValues.value && this.props.segmentValues.value.hour !== null && this.props.step.value.hour && this.props.step.value.hour > 1) {
      this.props.segmentValues.value.hour = snapValueToStep(this.props.segmentValues.value.hour, 0, 23, this.props.step.value.hour)
      if ('dayPeriod' in this.props.segmentValues.value) {
        if (this.props.segmentValues.value.hour < 12)
          this.props.segmentValues.value.dayPeriod = 'AM'
        else if (this.props.segmentValues.value.hour)
          this.props.segmentValues.value.dayPeriod = 'PM'
      }
    }
    else if (part === 'minute' && 'minute' in this.props.segmentValues.value && this.props.segmentValues.value.minute !== null && this.props.step.value.minute && this.props.step.value.minute > 1) {
      this.props.segmentValues.value.minute = snapValueToStep(this.props.segmentValues.value.minute, 0, 59, this.props.step.value.minute)
    }
    else if (part === 'second' && 'second' in this.props.segmentValues.value && this.props.segmentValues.value.second !== null && this.props.step.value.second && this.props.step.value.second > 1) {
      this.props.segmentValues.value.second = snapValueToStep(this.props.segmentValues.value.second, 0, 59, this.props.step.value.second)
    }

    if (Object.values(this.props.segmentValues.value).every(item => item !== null)) {
      const dateRef = setFields(this.props.placeholder.value, { ...this.props.segmentValues.value as Record<AnyExceptLiteral, number> })
      // A typed day the month doesn't have stays held back; leaving the field snaps it.
      this.props.setModelValue(isSegmentDayValid(this.props.placeholder.value, this.props.segmentValues.value) ? dateRef : undefined, 'step-snap', event)
    }
  }

  // Snapshot of the segment's child nodes (and their text) before the IME mutates
  // the contenteditable. Vue renders the value into one text node but may keep
  // empty sibling text nodes around it, so we must preserve EVERY node it owns and
  // restore them verbatim on `compositionend`. Recreating nodes (textContent) would
  // detach Vue's binding and freeze the segment; recreating the element isn't an
  // option either, since the root captures segment elements once via
  // `getSegmentElements` and a fresh node would break navigation.
  private preCompositionNodes: { node: ChildNode, value: string | null }[] | null = null

  handleSegmentBeforeInput(e: InputEvent) {
    // Composition input keeps `isComposing` true, so let it through and reconcile
    // on `compositionend`.
    if (e.isComposing)
      return

    // The segment's text is driven programmatically (keydown -> segmentValues ->
    // Vue render), so the contenteditable must never be edited directly.
    e.preventDefault()

    if (this.props.disabled.value || this.props.readonly.value)
      return

    const { focusNext } = this.props
    const doc = (e.target as Node | null)?.ownerDocument

    if (e.inputType === 'insertText' || e.inputType === 'insertReplacementText') {
      // Converted first: some scripts have digits of two UTF-16 units, such as Adlam.
      const data = toLatinDigits(e.data ?? e.dataTransfer?.getData('text/plain') ?? '')
      if (data) {
        if (data.length === 1 && consumePendingInputKey(focusNext, true, data))
          return
        clearPendingInputKey(focusNext)
        const handled = replaySegmentChars(data, e.target)
        if (handled && data.length === 1)
          recordPendingInputKey(focusNext, false, handled.toLowerCase(), doc)
      }
      return
    }

    if (BEFORE_INPUT_DELETE_REG.test(e.inputType)) {
      if (consumePendingInputKey(focusNext, true, kbd.BACKSPACE))
        return
      clearPendingInputKey(focusNext)
      const target = getReplayTarget(e.target)
      if (target) {
        dispatchReplayedKeydown(target, kbd.BACKSPACE)
        recordPendingInputKey(focusNext, false, kbd.BACKSPACE, doc)
      }
    }
  }

  handleSegmentCompositionStart(e: CompositionEvent) {
    clearPendingInputKey(this.props.focusNext)
    const el = e.target as HTMLElement
    this.preCompositionNodes = Array.from(el.childNodes, node => ({ node, value: node.nodeValue }))
  }

  handleSegmentCompositionEnd(e: CompositionEvent) {
    clearPendingInputKey(this.props.focusNext)
    const el = e.target as HTMLElement
    const original = this.preCompositionNodes
    this.preCompositionNodes = null

    // Restore Vue's original nodes (with their text) and drop anything the IME
    // inserted, keeping Vue's bindings intact so later renders still patch the DOM.
    // When no composition was tracked (e.g. synthetic events in tests) leave it be.
    if (original) {
      for (const { node, value } of original)
        node.nodeValue = value
      el.replaceChildren(...original.map(o => o.node))
    }

    const data = e.data
    if (!data)
      return

    replaySegmentChars(data, el)
  }

  /**
   * The one listener of a segment element: dispatches on `event.type`, so a
   * segment binds a single function for all its events.
   */
  handleEvent(event: Event) {
    switch (event.type) {
      case 'keydown':
        this.handleSegmentKeydown(event as KeyboardEvent)
        break
      case 'mousedown':
        this.handleSegmentClick(event as MouseEvent)
        break
      case 'beforeinput':
        this.handleSegmentBeforeInput(event as InputEvent)
        break
      case 'compositionstart':
        this.handleSegmentCompositionStart(event as CompositionEvent)
        break
      case 'compositionend':
        this.handleSegmentCompositionEnd(event as CompositionEvent)
        break
      case 'focusout':
        this.handleSegmentFocusOut(event as FocusEvent)
        break
    }
  }
}

/**
 * The per-segment keyboard / IME logic every segmented field shares, as a
 * `DateFieldSegmentController`.
 *
 * @internal
 */
export function useDateFieldSegment(props: UseDateFieldSegmentProps): DateFieldSegmentController {
  registerPendingInputScope(props.focusNext)
  return new DateFieldSegmentController(props)
}
