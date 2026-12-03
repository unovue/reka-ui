import type { Ref } from 'vue'
import type { Granularity } from './comparators'
import type { DateInputType, DateStep, DateValue, HourCycle } from './types'
import { defu } from 'defu'

export function getOptsByGranularity(granularity: Granularity, hourCycle: HourCycle, isTimeValue: boolean = false) {
  const opts: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZoneName: 'short',
    hourCycle: normalizeHourCycle(hourCycle),
    hour12: normalizeHour12(hourCycle),
  }
  if (isTimeValue) {
    delete opts.year
    delete opts.month
    delete opts.day
  }

  if (granularity === 'day') {
    delete opts.second
    delete opts.hour
    delete opts.minute
    delete opts.timeZoneName
  }
  if (granularity === 'hour') {
    delete opts.minute
    delete opts.second
  }

  if (granularity === 'minute')
    delete opts.second

  return opts
}

type GetDefaultDateStepProps = {
  step?: DateStep
}

export function normalizeDateStep(props?: GetDefaultDateStepProps): DateStep {
  return defu(props?.step, {
    year: 1,
    month: 1,
    day: 1,
    hour: 1,
    minute: 1,
    second: 1,
    millisecond: 1,
  } satisfies DateStep)
}

export function handleCalendarInitialFocus(calendar: HTMLElement | undefined) {
  if (!calendar)
    return

  const selectedDay = calendar.querySelector<HTMLElement>('[data-selected]')
  if (selectedDay)
    return selectedDay.focus()

  const today = calendar.querySelector<HTMLElement>('[data-today]')
  if (today)
    return today.focus()

  const firstDay = calendar.querySelector<HTMLElement>('[data-value]:not([data-outside-view]):not([data-disabled])')
  if (firstDay)
    return firstDay.focus()
}

export function normalizeHourCycle(hourCycle: HourCycle) {
  if (hourCycle === 24)
    return 'h23'
  if (hourCycle === 12)
    return 'h11'
  return undefined
}

export function normalizeHour12(hourCycle: HourCycle) {
  if (hourCycle === 24)
    return false
  if (hourCycle === 12)
    return true
  return undefined
}

export function getInputType(granularity: Granularity): DateInputType {
  return granularity === 'day' ? 'date' : 'datetime-local'
}

export function normalizeInputValue(date: DateValue | undefined, granularity: Granularity): string {
  if (!date)
    return ''

  const type = getInputType(granularity)

  const year = String(date.year).padStart(4, '0')
  const month = String(date.month).padStart(2, '0')
  const day = String(date.day).padStart(2, '0')

  if (type === 'date')
    return `${year}-${month}-${day}`

  const hour = String('hour' in date ? date.hour : 0).padStart(2, '0')
  const minute = String('minute' in date ? date.minute : 0).padStart(2, '0')

  if (granularity === 'second') {
    const second = String('second' in date ? date.second : 0).padStart(2, '0')
    return `${year}-${month}-${day}T${hour}:${minute}:${second}`
  }

  return `${year}-${month}-${day}T${hour}:${minute}`
}

/**
 * A setter for a root's `useVModel` value that also reports the one write a passive
 * `useVModel` skips. Passive mode emits only when the new value differs from the prop,
 * so clearing a root that has no `modelValue` bound (the prop is `undefined` already)
 * would go unreported. Nothing extra is emitted for a bound or controlled value, or
 * when there is no value to clear.
 */
export function createModelValueSetter<T>(options: {
  modelValue: Ref<T | undefined>
  /** Whether `useVModel` was created in passive mode. */
  isPassive: boolean
  /** The current `modelValue` prop. */
  getProp: () => unknown
  emitClear: () => void
}) {
  const { modelValue, isPassive, getProp, emitClear } = options
  return (value: T | undefined) => {
    const isUnreportedClear = isPassive && value === undefined && getProp() === undefined && modelValue.value !== undefined
    modelValue.value = value
    if (isUnreportedClear)
      emitClear()
  }
}

// Combining marks stay with their letter ("जुलाई" is one word, not three).
const NON_WORD_CHARACTERS = /[^\p{L}\p{M}\p{N}]+/gu
const DIGIT_LETTER_BOUNDARY = /(?<=\p{N})(?=\p{L})|(?<=\p{L})(?=\p{N})/gu

function toWords(text: string): string[] {
  const cleaned = text.toLowerCase().replace(NON_WORD_CHARACTERS, ' ').trim()
  if (typeof Intl.Segmenter === 'function')
    return Array.from(new Intl.Segmenter(undefined, { granularity: 'word' }).segment(cleaned), part => part.segment.trim()).filter(Boolean)
  // Without a word segmenter, split where digits meet letters as well, so
  // "1980年3月" still contains "3月" as whole words.
  return cleaned.replace(DIGIT_LETTER_BOUNDARY, ' ').split(' ').filter(Boolean)
}

function containsWords(text: string, visible: string): boolean {
  const haystack = toWords(text)
  const needle = toWords(visible)
  for (let start = 0; start + needle.length <= haystack.length; start++) {
    if (needle.every((word, offset) => word === haystack[start + offset]))
      return true
  }
  return false
}

/**
 * Accessible name for a month cell that shows `shortMonth` as its text.
 *
 * The locale's own "month year" wording is used whenever it already contains the
 * visible text as whole words ("1980年3月" for "3月", "tháng 3 năm 1980" for
 * "Tháng 3"). Where it does not ("January 1980" for "Jan", "März 1980" for
 * "Mär"), the visible text takes the month's place, so the name still contains
 * what is shown and keeps the locale's order of month and year.
 */
export function getMonthCellLabel(parts: Intl.DateTimeFormatPart[], shortMonth: string): string {
  const label = parts.map(part => part.value).join('')
  if (containsWords(label, shortMonth))
    return label
  return parts.map(part => part.type === 'month' ? shortMonth : part.value).join('')
}
