import type { CalendarDateTime, DateFields, DateValue, TimeFields } from '@internationalized/date'
import type { Ref } from 'vue'
import type { DateStep, HourCycle, SegmentPart, SegmentValueObj } from './types'
import type { Formatter, Translate } from '@/shared'
import {
  DateFormatter,
} from '@internationalized/date'
import { computed, getCurrentScope, onScopeDispose } from 'vue'
import { getDaysInMonth, toDate } from '@/date'
import { getActiveElement, snapValueToStep, useKbd, useTranslations } from '@/shared'
import { toLatinDigits } from '@/shared/toLatinDigits'
import { isSegmentDayValid } from './parser'
import { isSegmentPart } from './parts'
import { isAcceptableSegmentKey, isNumberString, isSegmentNavigationKey } from './segment'
import { normalizeHourCycle } from './utils'

const DIGIT_REG = /^\d$/
const DAY_PERIOD_REG = /^[ap]$/i
const BEFORE_INPUT_DELETE_REG = /^delete(?:Content|Word|SoftLine)Backward$/

interface PendingInputKey {
  fromKeydown: boolean
  key: string
  doc?: Document | null
  onKeyUp: (e: KeyboardEvent) => void
}

// Track a single in-flight IME keystroke per field root (keyed by `focusNext`,
// shared by all segments of a root including both halves of range fields).
// Browsers with an active IME can emit both `keydown` (keyCode 229) and a
// non-composing `beforeinput` for the same press in either order, and the first
// event may advance focus to the next segment before the paired event arrives.
// Clearing on `keyup`, consumption, or the next keydown avoids fixed timeouts
// across async input delivery.
const pendingInputKeys = new WeakMap<() => void, PendingInputKey>()
const pendingInputScopeCounts = new WeakMap<() => void, number>()

// Distinguishes synthetic `keydown` events dispatched by `beforeinput` /
// `compositionend` replay from browser-originated `keydown` events.
let isReplayingInput = false

function getDedupKey(key: string, allowDayPeriod = true): string | null {
  key = toLatinDigits(key)
  if (key === 'Backspace' || DIGIT_REG.test(key))
    return key
  return allowDayPeriod && DAY_PERIOD_REG.test(key) ? key.toLowerCase() : null
}

function clearPendingInputKey(scope: () => void) {
  const existing = pendingInputKeys.get(scope)
  if (!existing)
    return
  existing.doc?.removeEventListener('keyup', existing.onKeyUp, true)
  pendingInputKeys.delete(scope)
}

function registerPendingInputScope(scope: () => void) {
  if (!getCurrentScope())
    return
  pendingInputScopeCounts.set(scope, (pendingInputScopeCounts.get(scope) ?? 0) + 1)
  onScopeDispose(() => {
    const remaining = (pendingInputScopeCounts.get(scope) ?? 0) - 1
    if (remaining > 0) {
      pendingInputScopeCounts.set(scope, remaining)
    }
    else {
      pendingInputScopeCounts.delete(scope)
      clearPendingInputKey(scope)
    }
  })
}

function recordPendingInputKey(scope: () => void, fromKeydown: boolean, key: string, doc?: Document | null) {
  clearPendingInputKey(scope)
  // The release of another key (the previous digit, when two are rolled) says nothing about this one.
  const onKeyUp = (e: KeyboardEvent) => {
    const released = getDedupKey(e.key)
    if (!released || released === key)
      clearPendingInputKey(scope)
  }
  doc?.addEventListener('keyup', onKeyUp, true)
  pendingInputKeys.set(scope, { fromKeydown, key, doc, onKeyUp })
}

function consumePendingInputKey(scope: () => void, expectKeydown: boolean, key: string): boolean {
  const pending = pendingInputKeys.get(scope)
  if (!pending || pending.fromKeydown !== expectKeydown)
    return false
  clearPendingInputKey(scope)
  return pending.key === getDedupKey(key)
}

function isDayPeriodSegment(el: HTMLElement): boolean {
  return el.dataset.rekaDateFieldSegment === 'dayPeriod' || el.dataset.rekaTimeFieldSegment === 'dayPeriod'
}

function dispatchReplayedKeydown(target: HTMLElement, key: string) {
  isReplayingInput = true
  try {
    target.dispatchEvent(new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
    }))
  }
  finally {
    isReplayingInput = false
  }
}

function replaySegmentChars(data: string): string | null {
  let lastDispatched: string | null = null
  for (const char of toLatinDigits(data)) {
    // Dispatch to the focused segment so subsequent digits follow focus
    // after `focusNext()` advances to the next segment (e.g. "34" → 3 in day, 4 in month).
    const target = getActiveElement()
    if (!(target instanceof HTMLElement))
      break

    if (!DIGIT_REG.test(char) && !(isDayPeriodSegment(target) && DAY_PERIOD_REG.test(char)))
      continue

    dispatchReplayedKeydown(target, char)
    lastDispatched = char
  }
  return lastDispatched
}

/** The length of the longest month in the date's calendar year: 31 in the Gregorian calendar, 30 in the Islamic ones. */
function getDaysInLongestMonth(date: DateValue) {
  let days = 0
  for (let month = 1; month <= date.calendar.getMonthsInYear(date); month++)
    days = Math.max(days, getDaysInMonth(date.set({ day: 1, month })))
  return days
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

type MinuteSecondIncrementProps = {
  e: KeyboardEvent
  part: keyof TimeFields
  dateRef: DateValue
  prevValue: number | null
}

type DateTimeValueIncrementation = {
  e: KeyboardEvent
  part: keyof Omit<DateFields, 'era'> | keyof TimeFields
  dateRef: DateValue
  prevValue: number | null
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

  const date = Object.keys(dateFields).length > 0 ? placeholder.set(dateFields) : placeholder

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
    'data-placeholder': isEmpty ? '' : undefined,
  }
}

function monthSegmentAttrs(props: SegmentAttrProps) {
  const { segmentValues, placeholder, formatter } = props
  const isEmpty = segmentValues.month === null
  const date = segmentValues.month
    ? placeholder.set({ month: segmentValues.month })
    : placeholder
  const valueNow = date.month
  const valueMin = 1
  const valueMax = 12
  const valueText = isEmpty ? props.t('dateFieldEmpty') : `${valueNow} - ${formatter.fullMonth(toDate(date))}`

  return {
    ...commonSegmentAttrs(props),
    'aria-label': props.t('dateFieldMonth'),
    'contenteditable': true,
    'aria-valuemin': valueMin,
    'aria-valuemax': valueMax,
    'aria-valuenow': valueNow,
    'aria-valuetext': valueText,
    'data-placeholder': isEmpty ? '' : undefined,
  }
}

function yearSegmentAttrs(props: SegmentAttrProps) {
  const { segmentValues, placeholder } = props
  const isEmpty = segmentValues.year === null
  const date = segmentValues.year ? placeholder.set({ year: segmentValues.year }) : placeholder
  const valueMin = 1
  const valueMax = 9999
  const valueNow = date.year
  const valueText = isEmpty ? props.t('dateFieldEmpty') : `${valueNow}`

  return {
    ...commonSegmentAttrs(props),
    'aria-label': props.t('dateFieldYear'),
    'aria-valuemin': valueMin,
    'aria-valuemax': valueMax,
    'aria-valuenow': valueNow,
    'aria-valuetext': valueText,
    'data-placeholder': isEmpty ? '' : undefined,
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
  // Read through `set`, as the shown text is: a typed 24 becomes 23, and a time skipped by DST moves past the gap
  const valueNow = getDisplayedHour(placeholder.set({ hour: segmentValues.hour ?? placeholder.hour }).hour, hourCycle)
  const filledText = is12Hour ? `${valueNow} ${segmentValues.dayPeriod ?? ''}`.trim() : `${valueNow}`
  const valueText = isEmpty ? props.t('dateFieldEmpty') : filledText

  return {
    ...commonSegmentAttrs(props),
    'aria-label': props.t('dateFieldHour'),
    'aria-valuemin': valueMin,
    'aria-valuemax': valueMax,
    'aria-valuenow': valueNow,
    'aria-valuetext': valueText,
    'data-placeholder': isEmpty ? '' : undefined,
  }
}

function minuteSegmentAttrs(props: SegmentAttrProps) {
  const { segmentValues, placeholder } = props
  if (!('minute' in segmentValues) || !('minute' in placeholder))
    return {}
  const isEmpty = segmentValues.minute === null
  const valueNow = placeholder.set({ minute: segmentValues.minute ?? placeholder.minute }).minute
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
    'data-placeholder': isEmpty ? '' : undefined,
  }
}

function secondSegmentAttrs(props: SegmentAttrProps) {
  const { segmentValues, placeholder } = props
  if (!('second' in segmentValues) || !('second' in placeholder))
    return {}
  const isEmpty = segmentValues.second === null
  const valueNow = placeholder.set({ second: segmentValues.second ?? placeholder.second }).second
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
    'data-placeholder': isEmpty ? '' : undefined,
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
    'data-segment': 'literal',
  }
}

function readOnlySegmentAttrs(props: SegmentAttrProps, part: 'era' | 'timeZoneName') {
  return {
    'role': 'textbox',
    'aria-label': props.t(part === 'era' ? 'dateFieldEra' : 'dateFieldTimeZoneName'),
    'data-readonly': true,
    'data-segment': part,
    'tabindex': props.disabled ? undefined : 0,
    'style': 'caret-color: transparent;',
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
    attrs: (props: SegmentAttrProps) => readOnlySegmentAttrs(props, 'timeZoneName'),
  },
  era: {
    attrs: (props: SegmentAttrProps) => readOnlySegmentAttrs(props, 'era'),
  },
}

export type UseDateFieldProps = {
  hasLeftFocus: Ref<boolean>
  lastKeyZero: Ref<boolean>
  placeholder: Ref<DateValue>
  hourCycle: HourCycle
  step: Ref<DateStep>
  stepSnapping?: Ref<boolean>
  formatter: Formatter
  segmentValues: Ref<SegmentValueObj>
  disabled: Ref<boolean>
  readonly: Ref<boolean>
  part: SegmentPart
  modelValue: Ref<DateValue | undefined>
  focusNext: () => void
}

export function useDateField(props: UseDateFieldProps) {
  const kbd = useKbd()
  const t = useTranslations()

  function minuteSecondIncrementation({ e, part, dateRef, prevValue }: MinuteSecondIncrementProps): number {
    const step = props.step.value[part] ?? 1
    const sign = e.key === kbd.ARROW_UP ? step : -step
    const min = 0
    const max = 59

    if (prevValue === null)
      return sign > 0 ? min : max

    const cycleArgs: [keyof TimeFields, number] = [part, sign]
    return (dateRef as CalendarDateTime).set({ [part]: prevValue }).cycle(...cycleArgs)[part]
  }

  function deleteValue(prevValue: number | null) {
    props.hasLeftFocus.value = false
    if (prevValue === null)
      return prevValue

    const str = prevValue.toString()
    if (str.length === 1) {
      props.modelValue.value = undefined
      return null
    }

    return Number.parseInt(str.slice(0, -1))
  }
  function dateTimeValueIncrementation({ e, part, dateRef, prevValue }: DateTimeValueIncrementation): number {
    const step = props.step.value[part] ?? 1
    const sign = e.key === kbd.ARROW_UP ? step : -step

    if (prevValue === null)
      return dateRef[part as keyof Omit<DateFields, 'era'>]

    if (part === 'hour' && 'hour' in dateRef) {
      // Don't pass hourCycle to cycle - internal representation is always 24-hour
      // The hourCycle prop only affects display, not internal cycling
      const cycleArgs: [keyof DateFields | keyof TimeFields, number] = [part, sign]
      return dateRef.set({ [part as keyof DateValue]: prevValue }).cycle(...cycleArgs)[part]
    }

    const cycleArgs: [keyof DateFields, number] = [part as keyof DateFields, sign]
    if (part === 'day') {
      return dateRef.set({
        [part as keyof DateValue]: prevValue,
        /**
         * Edge case for the day field:
         *
         * 1. If the month is filled,
         *   we need to ensure that the day snaps to the maximum value of that month.
         * 2. If the month is not filled,
         *   we default to the month with the maximum number of days (here just using January, 31 days),
         *   so that user can input any possible day.
         */
        month: props.segmentValues.value.month ?? 1,
      }).cycle(...cycleArgs)[part as keyof Omit<DateFields, 'era'>]
    }

    return dateRef.set({ [part as keyof DateValue]: prevValue }).cycle(...cycleArgs)[part as keyof Omit<DateFields, 'era'>]
  }
  function updateDayOrMonth(max: number, num: number, prev: number | null) {
    let moveToNext = false
    const maxStart = Math.floor(max / 10)

    /**
     * If the user has left the segment, we want to reset the
     * `prev` value so that we can start the segment over again
     * when the user types a number.
     */
    if (props.hasLeftFocus.value) {
      props.hasLeftFocus.value = false
      props.lastKeyZero.value = false
      prev = null
    }

    if (prev === null) {
      /**
       * If the user types a 0 as the first number, we want
       * to keep track of that so that when they type the next
       * number, we can move to the next segment.
       */

      if (num === 0) {
        props.lastKeyZero.value = true
        // The segment is emptied, so the field no longer holds a date (same as Backspace).
        // Nothing to report when it holds none already.
        if (props.modelValue.value !== undefined)
          props.modelValue.value = undefined
        return { value: null, moveToNext }
      }
      /**
       * If the last key was a 0, or if the first number is
       * greater than the max start digit (0-3 in most cases), then
       * we want to move to the next segment, since it's not possible
       * to continue typing a valid number in this segment.
       */

      if (props.lastKeyZero.value || num > maxStart) {
        // move to next
        moveToNext = true
      }
      props.lastKeyZero.value = false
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

  function updateMinuteOrSecond(num: number, prev: number | null) {
    const max = 59
    let moveToNext = false
    const maxStart = Math.floor(max / 10)

    /**
     * If the user has left the segment, we want to reset the
     * `prev` value so that we can start the segment over again
     * when the user types a number.
     */
    if (props.hasLeftFocus.value) {
      props.hasLeftFocus.value = false
      props.lastKeyZero.value = false
      prev = null
    }

    if (prev === null) {
      /**
       * If the user types a 0 as the first number, we want
       * to keep track of that so that when they type the next
       * number, we can move to the next segment.
       */

      if (num === 0) {
        props.lastKeyZero.value = true
        return { value: 0, moveToNext }
      }
      /**
       * If the last key was a 0, or if the first number is
       * greater than the max start digit (0-3 in most cases), then
       * we want to move to the next segment, since it's not possible
       * to continue typing a valid number in this segment.
       */

      if (props.lastKeyZero.value || num > maxStart) {
        // move to next
        moveToNext = true
      }
      props.lastKeyZero.value = false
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

  function updateHour(max: number, num: number, prev: number | null) {
    let moveToNext = false
    const maxStart = Math.floor(max / 10)

    /**
     * If the user has left the segment, we want to reset the
     * `prev` value so that we can start the segment over again
     * when the user types a number.
     */
    // probably not implement, kind of weird
    if (props.hasLeftFocus.value) {
      props.hasLeftFocus.value = false
      props.lastKeyZero.value = false
      prev = null
    }

    if (prev === null) {
      /**
       * If the user types a 0 as the first number, we want
       * to keep track of that so that when they type the next
       * number, we can move to the next segment.
       */

      if (num === 0) {
        props.lastKeyZero.value = true
        return { value: 0, moveToNext }
      }
      /**
       * If the last key was a 0, or if the first number is
       * greater than the max start digit (0-3 in most cases), then
       * we want to move to the next segment, since it's not possible
       * to continue typing a valid number in this segment.
       */

      if (props.lastKeyZero.value || num > maxStart) {
        // move to next
        moveToNext = true
      }
      props.lastKeyZero.value = false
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

  function updateYear(num: number, prev: number | null) {
    let moveToNext = false

    /**
     * If the user has left the segment, we want to reset the
     * `prev` value so that we can start the segment over again
     * when the user types a number.
     */
    // probably not implement, kind of weird
    if (props.hasLeftFocus.value) {
      props.hasLeftFocus.value = false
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

  const readonly = computed(() => props.readonly.value || (props.part !== 'literal' && !isSegmentPart(props.part)))

  registerPendingInputScope(props.focusNext)

  const attributes = computed(() => segmentBuilders[props.part]?.attrs({
    disabled: props.disabled.value,
    placeholder: props.placeholder.value,
    hourCycle: props.part === 'hour' ? getDisplayedHourCycle() : undefined,
    segmentValues: props.segmentValues.value,
    formatter: props.formatter,
    t,
  }) ?? {})

  // Set by a segment's key handler when the typed value is complete. Focus moves once the
  // value is committed: moving it first can take focus out of the field, which commits a
  // snapped date that the commit of the same keystroke would then overwrite.
  let shouldFocusNext = false

  // TODO: look into abstracting segment keydown functions since they have the same structure (checks -> arrow_up, arrow_down update -> number string update -> move to next -> backspace update)
  function handleDaySegmentKeydown(e: KeyboardEvent) {
    if (!isAcceptableSegmentKey(e.key) || isSegmentNavigationKey(e.key))
      return

    const prevValue = props.segmentValues.value.day

    if (e.key === kbd.ARROW_DOWN || e.key === kbd.ARROW_UP) {
      props.segmentValues.value.day = dateTimeValueIncrementation({ e, part: 'day', dateRef: props.placeholder.value, prevValue })
      return
    }

    if (isNumberString(e.key)) {
      const num = Number.parseInt(toLatinDigits(e.key))
      // allow any day a month of this calendar can have, whether it exists in the month is checked once every segment is filled
      const { value, moveToNext } = updateDayOrMonth(getDaysInLongestMonth(props.placeholder.value), num, prevValue)

      props.segmentValues.value.day = value

      if (moveToNext)
        shouldFocusNext = true
    }

    if (e.key === kbd.BACKSPACE) {
      props.hasLeftFocus.value = false
      props.segmentValues.value.day = deleteValue(prevValue)
    }
  }

  function handleMonthSegmentKeydown(e: KeyboardEvent) {
    if (!isAcceptableSegmentKey(e.key) || isSegmentNavigationKey(e.key))
      return

    const prevValue = props.segmentValues.value.month

    if (e.key === kbd.ARROW_DOWN || e.key === kbd.ARROW_UP) {
      props.segmentValues.value.month = dateTimeValueIncrementation({ e, part: 'month', dateRef: props.placeholder.value, prevValue })
      return
    }

    if (isNumberString(e.key)) {
      const num = Number.parseInt(toLatinDigits(e.key))
      const { value, moveToNext } = updateDayOrMonth(12, num, prevValue)

      props.segmentValues.value.month = value

      if (moveToNext)
        shouldFocusNext = true
    }

    if (e.key === kbd.BACKSPACE) {
      props.hasLeftFocus.value = false
      props.segmentValues.value.month = deleteValue(prevValue)
    }
  }

  function handleYearSegmentKeydown(e: KeyboardEvent) {
    if (!isAcceptableSegmentKey(e.key) || isSegmentNavigationKey(e.key))
      return

    const prevValue = props.segmentValues.value.year

    if (e.key === kbd.ARROW_DOWN || e.key === kbd.ARROW_UP) {
      props.segmentValues.value.year = dateTimeValueIncrementation({ e, part: 'year', dateRef: props.placeholder.value, prevValue })
      return
    }

    if (isNumberString(e.key)) {
      const num = Number.parseInt(toLatinDigits(e.key))
      const { value, moveToNext } = updateYear(num, prevValue)

      props.segmentValues.value.year = value

      if (moveToNext)
        shouldFocusNext = true
    }

    if (e.key === kbd.BACKSPACE) {
      props.hasLeftFocus.value = false
      props.segmentValues.value.year = deleteValue(prevValue)
    }
  }

  // The hour cycle the hour is shown in: the one of the locale, unless the `hourCycle` prop is set
  function getDisplayedHourCycle() {
    return normalizeHourCycle(props.hourCycle)
      ?? new DateFormatter(props.formatter.getLocale(), { hour: 'numeric' }).resolvedOptions().hourCycle
  }

  function handleHourSegmentKeydown(e: KeyboardEvent) {
    const dateRef = props.placeholder.value
    if (!isAcceptableSegmentKey(e.key) || isSegmentNavigationKey(e.key) || !('hour' in dateRef) || !('hour' in props.segmentValues.value))
      return

    const prevValue = props.segmentValues.value.hour

    if (e.key === kbd.ARROW_UP || e.key === kbd.ARROW_DOWN) {
      const newHour = dateTimeValueIncrementation({ e, part: 'hour', dateRef: props.placeholder.value, prevValue })
      props.segmentValues.value.hour = newHour

      if ('dayPeriod' in props.segmentValues.value && newHour !== null) {
        // Determine AM/PM based on internal 24-hour value
        // Hour 0-11 = AM, Hour 12-23 = PM
        props.segmentValues.value.dayPeriod = newHour >= 12 ? 'PM' : 'AM'
      }

      return
    }

    const displayedHourCycle = getDisplayedHourCycle()
    const is12Hour = displayedHourCycle === 'h11' || displayedHourCycle === 'h12'

    // Convert a 12-hour display hour back to the internal 24-hour format
    const toInternalHour = (value: number | null) => {
      if (!is12Hour || value === null)
        return value
      const isPM = 'dayPeriod' in props.segmentValues.value && props.segmentValues.value.dayPeriod === 'PM'
      return value % 12 + (isPM ? 12 : 0)
    }

    if (isNumberString(e.key)) {
      const num = Number.parseInt(toLatinDigits(e.key))
      const max = is12Hour ? 12 : 24

      let displayPrev = prevValue
      if (is12Hour && prevValue !== null) {
        // 12 AM/PM should be treated as 0 internally even if it doesn't match the display
        // otherwise repeatedly typing 0 will not advance to the next segment
        displayPrev = prevValue % 12 === 0 ? 0 : (prevValue > 12 ? prevValue - 12 : prevValue)
      }

      const { value, moveToNext } = updateHour(max, num, displayPrev)

      props.segmentValues.value.hour = toInternalHour(value)

      if (moveToNext)
        shouldFocusNext = true
    }

    if (e.key === kbd.BACKSPACE) {
      props.hasLeftFocus.value = false
      // Delete from the hour the user sees: 3 PM is stored as 15, but only has one digit to remove.
      const displayPrev = prevValue === null ? prevValue : getDisplayedHour(prevValue, displayedHourCycle)
      props.segmentValues.value.hour = toInternalHour(deleteValue(displayPrev))
    }
  }

  function handleMinuteSegmentKeydown(e: KeyboardEvent) {
    const dateRef = props.placeholder.value

    if (!isAcceptableSegmentKey(e.key) || isSegmentNavigationKey(e.key) || !('minute' in dateRef) || !('minute' in props.segmentValues.value))
      return

    const prevValue = props.segmentValues.value.minute

    if (e.key === kbd.ARROW_UP || e.key === kbd.ARROW_DOWN) {
      props.segmentValues.value.minute = minuteSecondIncrementation({ e, part: 'minute', dateRef: props.placeholder.value, prevValue })
    }

    if (isNumberString(e.key)) {
      const num = Number.parseInt(toLatinDigits(e.key))

      const { value, moveToNext } = updateMinuteOrSecond(num, prevValue)

      props.segmentValues.value.minute = value

      if (moveToNext)
        shouldFocusNext = true
    }

    if (e.key === kbd.BACKSPACE) {
      props.hasLeftFocus.value = false
      props.segmentValues.value.minute = deleteValue(prevValue)
    }
  }

  function handleSecondSegmentKeydown(e: KeyboardEvent) {
    const dateRef = props.placeholder.value

    if (!isAcceptableSegmentKey(e.key) || isSegmentNavigationKey(e.key) || !('second' in dateRef) || !('second' in props.segmentValues.value))
      return

    const prevValue = props.segmentValues.value.second

    if (e.key === kbd.ARROW_UP || e.key === kbd.ARROW_DOWN) {
      props.segmentValues.value.second = minuteSecondIncrementation({ e, part: 'second', dateRef: props.placeholder.value, prevValue })
    }

    if (isNumberString(e.key)) {
      const num = Number.parseInt(toLatinDigits(e.key))
      const { value, moveToNext } = updateMinuteOrSecond(num, prevValue)

      props.segmentValues.value.second = value

      if (moveToNext)
        shouldFocusNext = true
    }

    if (e.key === kbd.BACKSPACE) {
      props.hasLeftFocus.value = false
      props.segmentValues.value.second = deleteValue(prevValue)
    }
  }

  function handleDayPeriodSegmentKeydown(e: KeyboardEvent) {
    if (((!isAcceptableSegmentKey(e.key) || isSegmentNavigationKey(e.key)) && e.key !== 'a' && e.key !== 'p') || !('hour' in props.placeholder.value) || !('dayPeriod' in props.segmentValues.value))
      return

    if (e.key === kbd.ARROW_UP || e.key === kbd.ARROW_DOWN) {
      if (props.segmentValues.value.dayPeriod === 'AM') {
        props.segmentValues.value.dayPeriod = 'PM'
        props.segmentValues.value.hour = props.segmentValues.value.hour! + 12
        return
      }
      props.segmentValues.value.dayPeriod = 'AM'
      props.segmentValues.value.hour = props.segmentValues.value.hour! - 12
      return
    }

    if (['a', 'A'].includes(e.key) && props.segmentValues.value.dayPeriod !== 'AM') {
      props.segmentValues.value.dayPeriod = 'AM'
      props.segmentValues.value.hour = props.segmentValues.value.hour! - 12
      return
    }

    if (['p', 'P'].includes(e.key) && props.segmentValues.value.dayPeriod !== 'PM') {
      props.segmentValues.value.dayPeriod = 'PM'
      props.segmentValues.value.hour = props.segmentValues.value.hour! + 12
    }
  }

  function handleSegmentClick(e: MouseEvent) {
    const disabled = props.disabled.value
    if (disabled)
      e.preventDefault()
  }

  function handleSegmentKeydown(e: KeyboardEvent) {
    if (!isReplayingInput) {
      // A genuine composition keydown sets `isComposing` or reports `key === 'Process'`.
      // Mobile virtual keyboards (notably Android Chromium/Edge) report `key === 'Unidentified'`
      // and deliver the actual text or deletion via `beforeinput` / `compositionend`.
      // Don't use `keyCode === 229` alone: a CJK IME (e.g. Pinyin) keeps that flag set
      // while passing a directly-typed key through, so a real digit (`key === '1'`)
      // would be dropped and leak into the contenteditable as raw text.
      if (e.isComposing || e.key === 'Process' || e.key === 'Unidentified') {
        clearPendingInputKey(props.focusNext)
        return
      }

      if (e.keyCode === 229 && consumePendingInputKey(props.focusNext, false, e.key)) {
        e.preventDefault()
        return
      }

      clearPendingInputKey(props.focusNext)
    }

    if (props.disabled.value || props.readonly.value)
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
    if (!isSegmentPart(props.part))
      return

    const segmentKeydownHandlers = {
      day: handleDaySegmentKeydown,
      month: handleMonthSegmentKeydown,
      year: handleYearSegmentKeydown,
      hour: handleHourSegmentKeydown,
      minute: handleMinuteSegmentKeydown,
      second: handleSecondSegmentKeydown,
      dayPeriod: handleDayPeriodSegmentKeydown,
    } as const

    shouldFocusNext = false
    segmentKeydownHandlers[props.part](e)

    if (![kbd.ARROW_LEFT, kbd.ARROW_RIGHT].includes(e.key) && e.key !== kbd.TAB && e.key !== kbd.SHIFT && isAcceptableSegmentKey(e.key)) {
      if (Object.values(props.segmentValues.value).every(item => item !== null)) {
        const updateObject = { ...props.segmentValues.value as DateFields & TimeFields }

        // Set all date fields at once to avoid order-dependent constraints
        // (e.g., setting day: 31 before month: 3 would incorrectly constrain the day)
        const dateRef = props.placeholder.value.set(updateObject)

        // A typed day is held back while the month doesn't have it, as the month or year
        // may be typed next. Stepping the day, month or year with the arrow keys commits
        // right away, so the day snaps to the month's length as it always did. Stepping a
        // time segment says nothing about the date, and leaves the typed day alone.
        const isStep = (e.key === kbd.ARROW_UP || e.key === kbd.ARROW_DOWN) && (props.part === 'day' || props.part === 'month' || props.part === 'year')
        props.modelValue.value = isStep || isSegmentDayValid(props.placeholder.value, props.segmentValues.value) ? dateRef.copy() : undefined
      }
    }

    if (!isReplayingInput && e.keyCode === 229) {
      const dedupKey = getDedupKey(e.key, props.part === 'dayPeriod')
      if (dedupKey)
        recordPendingInputKey(props.focusNext, true, dedupKey, (e.target as Node | null)?.ownerDocument)
    }

    if (shouldFocusNext)
      props.focusNext()
  }

  function handleSegmentFocusOut() {
    if (!props.stepSnapping?.value || !isSegmentPart(props.part))
      return

    if (props.part === 'hour' && 'hour' in props.segmentValues.value && props.segmentValues.value.hour !== null && props.step.value.hour && props.step.value.hour > 1) {
      props.segmentValues.value.hour = snapValueToStep(props.segmentValues.value.hour, 0, 23, props.step.value.hour)
      if ('dayPeriod' in props.segmentValues.value) {
        if (props.segmentValues.value.hour < 12)
          props.segmentValues.value.dayPeriod = 'AM'
        else if (props.segmentValues.value.hour)
          props.segmentValues.value.dayPeriod = 'PM'
      }
    }
    else if (props.part === 'minute' && 'minute' in props.segmentValues.value && props.segmentValues.value.minute !== null && props.step.value.minute && props.step.value.minute > 1) {
      props.segmentValues.value.minute = snapValueToStep(props.segmentValues.value.minute, 0, 59, props.step.value.minute)
    }
    else if (props.part === 'second' && 'second' in props.segmentValues.value && props.segmentValues.value.second !== null && props.step.value.second && props.step.value.second > 1) {
      props.segmentValues.value.second = snapValueToStep(props.segmentValues.value.second, 0, 59, props.step.value.second)
    }

    if (Object.values(props.segmentValues.value).every(item => item !== null)) {
      const dateRef = props.placeholder.value.set({ ...props.segmentValues.value as DateFields & TimeFields })
      props.modelValue.value = isSegmentDayValid(props.placeholder.value, props.segmentValues.value) ? dateRef.copy() : undefined
    }
  }

  // Snapshot of the segment's child nodes (and their text) before the IME mutates
  // the contenteditable. Vue renders the value into one text node but may keep
  // empty sibling text nodes around it, so we must preserve EVERY node it owns and
  // restore them verbatim on `compositionend`. Recreating nodes (textContent) would
  // detach Vue's binding and freeze the segment; recreating the element isn't an
  // option either, since the root captures segment elements once via
  // `getSegmentElements` and a fresh node would break navigation.
  let preCompositionNodes: { node: ChildNode, value: string | null }[] | null = null

  function handleSegmentBeforeInput(e: InputEvent) {
    // Composition input keeps `isComposing` true, so let it through and reconcile
    // on `compositionend`.
    if (e.isComposing)
      return

    // The segment's text is driven programmatically (keydown -> segmentValues ->
    // Vue render), so the contenteditable must never be edited directly.
    e.preventDefault()

    if (props.disabled.value || readonly.value)
      return

    const doc = (e.target as Node | null)?.ownerDocument

    if (e.inputType === 'insertText' || e.inputType === 'insertReplacementText') {
      // Converted first: some scripts have digits of two UTF-16 units, such as Adlam.
      const data = toLatinDigits(e.data ?? e.dataTransfer?.getData('text/plain') ?? '')
      if (data) {
        if (data.length === 1 && consumePendingInputKey(props.focusNext, true, data))
          return
        clearPendingInputKey(props.focusNext)
        const handled = replaySegmentChars(data)
        if (handled && data.length === 1)
          recordPendingInputKey(props.focusNext, false, handled.toLowerCase(), doc)
      }
      return
    }

    if (BEFORE_INPUT_DELETE_REG.test(e.inputType)) {
      if (consumePendingInputKey(props.focusNext, true, kbd.BACKSPACE))
        return
      clearPendingInputKey(props.focusNext)
      const target = getActiveElement()
      if (target instanceof HTMLElement) {
        dispatchReplayedKeydown(target, kbd.BACKSPACE)
        recordPendingInputKey(props.focusNext, false, kbd.BACKSPACE, doc)
      }
    }
  }

  function handleSegmentCompositionStart(e: CompositionEvent) {
    clearPendingInputKey(props.focusNext)
    const el = e.target as HTMLElement
    preCompositionNodes = Array.from(el.childNodes, node => ({ node, value: node.nodeValue }))
  }

  function handleSegmentCompositionEnd(e: CompositionEvent) {
    clearPendingInputKey(props.focusNext)
    const el = e.target as HTMLElement
    const original = preCompositionNodes
    preCompositionNodes = null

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

    replaySegmentChars(data)
  }

  return {
    readonly,
    handleSegmentClick,
    handleSegmentKeydown,
    handleSegmentBeforeInput,
    handleSegmentCompositionStart,
    handleSegmentCompositionEnd,
    handleSegmentFocusOut,
    attributes,
  }
}
