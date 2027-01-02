import { describe, expect, it } from 'vitest'
import { createDecade, createYear, getWeekNumber } from './calendar'

describe('createDecade', () => {
  const dateObj = new Temporal.PlainDate(2025, 8, 18)

  function expectYears(startIndex: number | undefined, endIndex: number, years: readonly number[]) {
    // Temporal dates carry no enumerable fields, so compare their ISO strings.
    expect(createDecade({ dateObj, startIndex, endIndex }).map(String))
      .toEqual(years.map(year => String(new Temporal.PlainDate(year, 1, 1))))
  }

  it.each([
    [-2, 5, [2023, 2024, 2025, 2026, 2027, 2028, 2029]],
    [undefined, 3, [2025, 2026, 2027]],
    [-2, 2, [2023, 2024, 2025, 2026]],
  ] as const)('lists the years from offset %s up to %i (exclusive)', expectYears)

  it('keeps the years in chronological order across eras', () => {
    const years = createDecade({ dateObj: Temporal.PlainDate.from({ year: 1, month: 8, day: 18, calendar: 'gregory' }), startIndex: -2, endIndex: 2 })
    expect(years.map(date => [date.era, date.eraYear])).toEqual([['bce', 2], ['bce', 1], ['ce', 1], ['ce', 2]])
  })
})

describe('createYear', () => {
  const dateObj = new Temporal.PlainDate(2025, 8, 18)

  it('includes the last partial page when pagedNavigation does not divide the year', () => {
    const months = createYear({ dateObj, numberOfMonths: 5, pagedNavigation: true })
    expect(months.map(date => date.month)).toEqual([1, 6, 11])
  })

  it('returns the first page when numberOfMonths exceeds the months in a year', () => {
    const months = createYear({ dateObj, numberOfMonths: 13, pagedNavigation: true })
    expect(months.map(date => date.month)).toEqual([1])
  })
})

describe('getWeekNumber', () => {
  describe('iSO week (de-DE locale)', () => {
    it.each([
      [[2025, 12, 31], 1],
      [[2025, 12, 29], 1],
      [[2025, 12, 28], 52],
      [[2024, 12, 31], 1],
      [[2024, 1, 1], 1],
      [[2023, 1, 1], 52],
      [[2023, 1, 2], 1],
      [[2021, 1, 4], 1],
      [[2020, 12, 31], 53],
      [[2005, 1, 2], 53],
      [[2008, 12, 29], 1],
      [[2016, 1, 1], 53],
      [[2016, 5, 1], 17],
      [[2016, 5, 2], 18],
      [[2016, 5, 31], 22],
      [[2014, 7, 14], 29],
    ] as const)('%j → week %d', ([y, m, d], week) => {
      expect(getWeekNumber(new Temporal.PlainDate(y, m, d), 'de-DE')).toBe(week)
    })
  })

  describe('non-ISO week (en-US locale)', () => {
    it.each([
      [[2025, 12, 31], 1],
      [[2025, 1, 1], 1],
      [[2025, 1, 4], 1],
      [[2005, 1, 2], 2],
      [[2005, 1, 4], 2],
      [[2008, 12, 29], 1],
    ] as const)('%j → week %d', ([y, m, d], week) => {
      expect(getWeekNumber(new Temporal.PlainDate(y, m, d), 'en-US')).toBe(week)
    })
  })

  describe('firstDayOfWeek override', () => {
    it('should use locale for ISO detection, not firstDayOfWeek override', () => {
      // en-US with Monday override should still use non-ISO week numbering (Jan 1 in week 1)
      // Jan 1, 2023 is a Sunday. In non-ISO (en-US style), it's week 1.
      // In ISO 8601, Jan 1, 2023 would be week 52 of 2022.
      expect(getWeekNumber(new Temporal.PlainDate(2023, 1, 1), 'en-US', 'mon')).toBe(1)
    })

    it('should respect firstDayOfWeek for week boundaries', () => {
      // de-DE with Sunday override: week boundaries shift to Sunday
      // Jan 2, 2005 (Sunday) with Sunday start → week is Jan 2-8, contains Jan 4 → week 1
      // Without override (Monday start) → week is Dec 27-Jan 2, no Jan 4 → week 53
      expect(getWeekNumber(new Temporal.PlainDate(2005, 1, 2), 'de-DE', 'sun')).toBe(1)
      expect(getWeekNumber(new Temporal.PlainDate(2005, 1, 2), 'de-DE')).toBe(53)
    })
  })

  it('should start the week on Saturday in locales that do (ar-EG)', () => {
    // Jan 3, 2026 is a Saturday
    expect(getWeekNumber(new Temporal.PlainDate(2026, 1, 2), 'ar-EG')).toBe(1)
    expect(getWeekNumber(new Temporal.PlainDate(2026, 1, 3), 'ar-EG')).toBe(2)
    expect(getWeekNumber(new Temporal.PlainDate(2026, 1, 9), 'ar-EG')).toBe(2)
    expect(getWeekNumber(new Temporal.PlainDate(2026, 1, 10), 'ar-EG')).toBe(3)
  })

  describe('other calendar systems', () => {
    it('should match the Gregorian week for a Buddhist date', () => {
      const date = new Temporal.PlainDate(2025, 8, 18)
      expect(getWeekNumber(date.withCalendar('buddhist'), 'en-US')).toBe(getWeekNumber(date, 'en-US'))
    })

    it('should count from the first day of the year of the calendar', () => {
      const firstDay = Temporal.PlainDate.from({ year: 1404, month: 1, day: 1, calendar: 'persian' })
      // 1 Farvardin 1404 is a Friday, so the second week starts a day later
      expect(getWeekNumber(firstDay, 'fa-IR')).toBe(1)
      expect(getWeekNumber(firstDay.add({ days: 1 }), 'fa-IR')).toBe(2)
    })
  })
})
