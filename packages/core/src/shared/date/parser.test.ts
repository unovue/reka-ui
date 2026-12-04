import type { SegmentValueObj } from './types'
import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { useDateFormatter } from '@/shared/useDateFormatter'
import { createContent, getSnappedSegmentDate, initializeSegmentValues, initializeTimeSegmentValues, isSegmentDayValid, syncSegmentValues, syncTimeSegmentValues } from './parser'

// #2789: direct tests for the segment model the date and time fields share.

describe('initializeSegmentValues', () => {
  it('day granularity: only the date parts, all empty', () => {
    expect(initializeSegmentValues('day')).toEqual({ day: null, month: null, year: null })
  })

  it('hour / minute / second granularity add the time parts down to the granularity, dayPeriod defaulting to AM', () => {
    expect(initializeSegmentValues('hour')).toEqual({ day: null, month: null, year: null, hour: null, dayPeriod: 'AM' })
    expect(initializeSegmentValues('minute')).toEqual({ day: null, month: null, year: null, hour: null, minute: null, dayPeriod: 'AM' })
    expect(initializeSegmentValues('second')).toEqual({ day: null, month: null, year: null, hour: null, minute: null, second: null, dayPeriod: 'AM' })
  })
})

describe('initializeTimeSegmentValues', () => {
  it('has no date parts', () => {
    expect(initializeTimeSegmentValues('hour')).toEqual({ hour: null, dayPeriod: 'AM' })
    expect(initializeTimeSegmentValues('minute')).toEqual({ hour: null, minute: null, dayPeriod: 'AM' })
    expect(initializeTimeSegmentValues('second')).toEqual({ hour: null, minute: null, second: null, dayPeriod: 'AM' })
  })
})

describe('syncSegmentValues', () => {
  const formatter = useDateFormatter('en-US')

  it('reads the date parts of a PlainDate', () => {
    expect(syncSegmentValues({ value: new Temporal.PlainDate(2024, 2, 29), formatter })).toEqual({ day: 29, month: 2, year: 2024 })
  })

  it('adds the time parts and the day period of a PlainDateTime', () => {
    expect(syncSegmentValues({ value: new Temporal.PlainDateTime(2024, 2, 29, 14, 5, 9), formatter })).toEqual({
      day: 29,
      month: 2,
      year: 2024,
      hour: 14,
      minute: 5,
      second: 9,
      dayPeriod: 'PM',
    })
  })

  it('reads the day period in the value\'s own time zone', () => {
    // 18:00 in Tokyo is 09:00 UTC: a formatter that ignored the value's zone
    // would report AM on a UTC runner.
    const zoned = new Temporal.PlainDateTime(2024, 2, 29, 18, 0).toZonedDateTime('Asia/Tokyo')
    expect(syncSegmentValues({ value: zoned, formatter })).toMatchObject({ hour: 18, dayPeriod: 'PM' })
  })
})

describe('syncTimeSegmentValues', () => {
  it('reads only the time parts', () => {
    const formatter = useDateFormatter('en-US')
    const value = new Temporal.PlainDateTime(2024, 1, 1, 0, 30, 0)
    expect(syncTimeSegmentValues({ value, formatter })).toEqual({ hour: 0, minute: 30, second: 0, dayPeriod: 'AM' })
  })
})

describe('createContent', () => {
  function content(options: {
    granularity: 'day' | 'hour' | 'minute' | 'second'
    segmentValues: SegmentValueObj
    locale?: string
    dateRef?: Temporal.PlainDate | Temporal.PlainDateTime
    hourCycle?: 12 | 24
    hideTimeZone?: boolean
  }) {
    const locale = ref(options.locale ?? 'en-US')
    return createContent({
      granularity: options.granularity,
      dateRef: options.dateRef ?? (options.granularity === 'day' ? new Temporal.PlainDate(2024, 1, 1) : new Temporal.PlainDateTime(2024, 1, 1)),
      formatter: useDateFormatter(locale.value),
      hideTimeZone: options.hideTimeZone ?? false,
      hourCycle: options.hourCycle,
      segmentValues: options.segmentValues,
      locale,
    })
  }

  it('shows the locale placeholders for empty parts, in the locale order', () => {
    const { obj, arr } = content({ granularity: 'day', segmentValues: { day: null, month: null, year: null } })
    expect(obj).toEqual({ day: 'dd', month: 'mm', year: 'yyyy' })
    expect(arr.map(s => s.part)).toEqual(['month', 'literal', 'day', 'literal', 'year'])

    const { arr: de } = content({ granularity: 'day', locale: 'de-DE', segmentValues: { day: null, month: null, year: null } })
    expect(de.map(s => s.part)).toEqual(['day', 'literal', 'month', 'literal', 'year'])
  })

  it('formats the filled parts and keeps placeholders for the rest', () => {
    const { obj } = content({ granularity: 'day', segmentValues: { day: 5, month: null, year: 2024 } })
    expect(obj).toEqual({ day: '5', month: 'mm', year: '2024' })
  })

  it('formats a day the month cannot hold against January, so any day can be typed first', () => {
    const { obj } = content({ granularity: 'day', dateRef: new Temporal.PlainDate(2024, 2, 1), segmentValues: { day: 31, month: null, year: null } })
    expect(obj.day).toBe('31')
  })

  it('shows a typed day the filled month does not have as typed', () => {
    const { obj } = content({ granularity: 'day', dateRef: new Temporal.PlainDate(2023, 2, 1), segmentValues: { day: 31, month: 2, year: null } })
    expect(obj.day).toBe('31')
  })

  it('formats the day in the typed year', () => {
    const { obj } = content({ granularity: 'day', dateRef: new Temporal.PlainDate(2023, 1, 1), segmentValues: { day: 29, month: 2, year: 2028 } })
    expect(obj.day).toBe('29')
  })

  it('time parts: placeholders, hour cycle and day period', () => {
    const empty = content({ granularity: 'minute', segmentValues: { day: null, month: null, year: null, hour: null, minute: null, dayPeriod: null } })
    expect(empty.obj).toMatchObject({ hour: '––', minute: '––', dayPeriod: 'AM' })

    const h12 = content({ granularity: 'minute', hourCycle: 12, segmentValues: { day: 1, month: 1, year: 2024, hour: 13, minute: 7, dayPeriod: 'PM' } })
    expect(h12.obj).toMatchObject({ hour: '1', minute: '07', dayPeriod: 'PM' })
    expect(h12.arr.map(s => s.part)).toContain('dayPeriod')

    const h24 = content({ granularity: 'minute', hourCycle: 24, segmentValues: { day: 1, month: 1, year: 2024, hour: 13, minute: 7, dayPeriod: 'PM' } })
    expect(h24.obj).toMatchObject({ hour: '13', minute: '07' })
    expect(h24.arr.map(s => s.part)).not.toContain('dayPeriod')
  })

  it('drops the time zone segment for a value without a zone', () => {
    const { arr } = content({ granularity: 'minute', segmentValues: { day: 1, month: 1, year: 2024, hour: 9, minute: 0, dayPeriod: 'AM' } })
    expect(arr.map(s => s.part)).not.toContain('timeZoneName')
  })

  it('formats a Time value with no date parts', () => {
    const locale = ref('en-US')
    const { arr } = createContent({
      granularity: 'minute',
      // The time fields format a `Time` through a date-time reference.
      dateRef: new Temporal.PlainDateTime(2024, 1, 1, 9, 5),
      formatter: useDateFormatter(locale.value),
      hideTimeZone: true,
      hourCycle: 24,
      isTimeValue: true,
      // The time fields start from the time-only segment values, as `useTimeField` does.
      segmentValues: { ...initializeTimeSegmentValues('minute'), hour: 9, minute: 5 },
      locale,
    })
    expect(arr.filter(s => s.part !== 'literal').map(s => [s.part, s.value])).toEqual([['hour', '09'], ['minute', '05']])
  })
})

describe('a day the month does not have', () => {
  const dateRef = new Temporal.PlainDate(2026, 1, 1)

  it('isSegmentDayValid checks the day against the month and year in the segments', () => {
    expect(isSegmentDayValid(dateRef, { day: 30, month: 11, year: 2026 })).toBe(true)
    expect(isSegmentDayValid(dateRef, { day: 31, month: 11, year: 2026 })).toBe(false)
    expect(isSegmentDayValid(dateRef, { day: 29, month: 2, year: 2026 })).toBe(false)
    expect(isSegmentDayValid(dateRef, { day: 29, month: 2, year: 2028 })).toBe(true)
    // An empty day has nothing to check, and time segments have no day.
    expect(isSegmentDayValid(dateRef, { day: null, month: 2, year: 2026 })).toBe(true)
    expect(isSegmentDayValid(dateRef, { hour: 9, minute: 30, dayPeriod: 'AM' } as never)).toBe(true)
  })

  it('getSnappedSegmentDate gives the month\'s last day, and nothing when there is nothing to snap', () => {
    expect(getSnappedSegmentDate(dateRef, { day: 31, month: 11, year: 2026 })?.toString()).toBe('2026-11-30')
    expect(getSnappedSegmentDate(dateRef, { day: 30, month: 2, year: 2028 })?.toString()).toBe('2028-02-29')
    expect(getSnappedSegmentDate(dateRef, { day: 30, month: 11, year: 2026 })).toBeUndefined()
    expect(getSnappedSegmentDate(dateRef, { day: 31, month: 11, year: null })).toBeUndefined()
  })

  it('getSnappedSegmentDate keeps the time of a date with one', () => {
    const snapped = getSnappedSegmentDate(new Temporal.PlainDateTime(2026, 1, 1, 0, 0), { day: 31, month: 11, year: 2026, hour: 14, minute: 5, dayPeriod: 'PM' })
    expect(snapped?.toString()).toBe('2026-11-30T14:05:00')
  })
})
