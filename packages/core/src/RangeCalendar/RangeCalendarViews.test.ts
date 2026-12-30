import type { RangeCalendarRootProps } from './RangeCalendarRoot.vue'
import type { DateValue } from '@/date'
import type { DateRange } from '@/shared/date'
import userEvent from '@testing-library/user-event'
import { fireEvent, render } from '@testing-library/vue'
import { describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { useTestKbd } from '@/shared'
import RangeCalendarUnitHarness from './story/_RangeCalendarUnit.vue'
import RangeCalendarViews from './story/_RangeCalendarViews.vue'

const kbd = useTestKbd()
const sep5 = new Temporal.PlainDate(2026, 9, 5)
const jan1980 = new Temporal.PlainDate(1980, 1, 20)

type Listeners = Partial<Record<'onUpdate:modelValue' | 'onUpdate:validModelValue' | 'onUpdate:view', (...args: any[]) => void>>

function setupUnit(props: RangeCalendarRootProps = {}, listeners: Listeners = {}) {
  const user = userEvent.setup()
  const returned = render(RangeCalendarUnitHarness, { props: { ...props, ...listeners } })
  return { ...returned, user, calendar: returned.getByTestId('calendar') }
}

function setupViews(props: RangeCalendarRootProps = {}, listeners: Listeners = {}) {
  const user = userEvent.setup()
  const returned = render(RangeCalendarViews, { props: { ...props, ...listeners } })
  return { ...returned, user, calendar: returned.getByTestId('calendar') }
}

const selected = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLElement>('[data-selected]'))
const range = (value: DateRange) => `${value.start?.toString()}..${value.end?.toString()}`

describe('range calendar — granularity="month" (replaces MonthRangePicker)', () => {
  it('passes axe', async () => {
    const { calendar } = setupUnit({ granularity: 'month', defaultPlaceholder: sep5 })
    expect(await axe(calendar)).toHaveNoViolations()
  })

  it('includes the visible month text in the cell accessible name', () => {
    const { getByTestId } = setupUnit({ granularity: 'month', defaultPlaceholder: jan1980, locale: 'en' })
    const january = getByTestId('cell-1980-01-01')
    expect(january).toHaveTextContent('Jan')
    expect(january).toHaveAttribute('aria-label', 'Jan 1980')
  })

  it('uses the visible short month in the cell accessible name for locales where it differs', () => {
    const { getByTestId } = setupUnit({ granularity: 'month', defaultPlaceholder: jan1980, locale: 'de' })
    const march = getByTestId('cell-1980-03-01')
    expect(march).toHaveTextContent('Mär')
    expect(march).toHaveAttribute('aria-label', 'Mär 1980')
  })

  it('keeps the locale order of month and year in the cell accessible name', () => {
    const { getByTestId } = setupUnit({ granularity: 'month', defaultPlaceholder: jan1980, locale: 'ja' })
    const march = getByTestId('cell-1980-03-01')
    expect(march).toHaveTextContent('3月')
    expect(march).toHaveAttribute('aria-label', '1980年3月')
  })

  it('swaps the visible month into the locale order when the two forms differ', () => {
    const { getByTestId } = setupUnit({ granularity: 'month', defaultPlaceholder: jan1980, locale: 'hu' })
    const march = getByTestId('cell-1980-03-01')
    expect(march).toHaveTextContent('márc.')
    expect(march).toHaveAttribute('aria-label', '1980. márc.')
  })

  it('selects a month range in two clicks and reports it', async () => {
    const onUpdate = vi.fn()
    const onValid = vi.fn()
    const { user, getByTestId, calendar } = setupUnit({ granularity: 'month', defaultPlaceholder: sep5 }, { 'onUpdate:modelValue': onUpdate, 'onUpdate:validModelValue': onValid })

    await user.click(getByTestId('cell-2026-03-01'))
    expect(getByTestId('cell-2026-03-01')).toHaveAttribute('data-selection-start')
    expect(range(onUpdate.mock.calls.at(-1)![0])).toBe('2026-03-01..undefined')
    expect(onUpdate.mock.calls.at(-1)![1].reason).toBe('cell-press')

    await user.click(getByTestId('cell-2026-06-01'))
    expect(getByTestId('cell-2026-06-01')).toHaveAttribute('data-selection-end')
    expect(selected(calendar).map(el => el.getAttribute('data-value'))).toEqual(['2026-03-01', '2026-04-01', '2026-05-01', '2026-06-01'])
    expect(range(onUpdate.mock.calls.at(-1)![0])).toBe('2026-03-01..2026-06-01')
    expect(range(onValid.mock.calls.at(-1)![0])).toBe('2026-03-01..2026-06-01')
  })

  it('orders a backwards selection', async () => {
    const onUpdate = vi.fn()
    const { user, getByTestId } = setupUnit({ granularity: 'month', defaultPlaceholder: sep5 }, { 'onUpdate:modelValue': onUpdate })
    await user.click(getByTestId('cell-2026-08-01'))
    await user.click(getByTestId('cell-2026-02-01'))
    expect(range(onUpdate.mock.calls.at(-1)![0])).toBe('2026-02-01..2026-08-01')
  })

  it('highlights the whole maximumLength window and disables months beyond it', async () => {
    const { user, getByTestId } = setupUnit({ granularity: 'month', defaultPlaceholder: sep5, maximumLength: 3 })
    await user.click(getByTestId('cell-2026-02-01'))
    // Hovering inside the window highlights the full reachable window (v2 `maximumDays` rule).
    await user.hover(getByTestId('cell-2026-03-01'))
    expect(getByTestId('cell-2026-02-01')).toHaveAttribute('data-highlighted-start')
    expect(getByTestId('cell-2026-03-01')).toHaveAttribute('data-highlighted')
    expect(getByTestId('cell-2026-04-01')).toHaveAttribute('data-highlighted-end')
    expect(getByTestId('cell-2026-05-01')).not.toHaveAttribute('data-highlighted')
    expect(getByTestId('cell-2026-05-01')).toHaveAttribute('data-disabled')
    // A disabled month is not a hover target, so the highlight does not follow it.
    await user.hover(getByTestId('cell-2026-09-01'))
    expect(getByTestId('cell-2026-04-01')).toHaveAttribute('data-highlighted-end')
  })

  it('accepts a controlled month range and renders it', () => {
    const { calendar } = setupUnit({ granularity: 'month', modelValue: { start: new Temporal.PlainDate(2026, 4, 1), end: new Temporal.PlainDate(2026, 5, 1) } })
    expect(selected(calendar).map(el => el.getAttribute('data-value'))).toEqual(['2026-04-01', '2026-05-01'])
  })

  it('navigates with the keyboard across the year boundary', async () => {
    const { user, getByTestId } = setupUnit({ granularity: 'month', defaultPlaceholder: sep5 })
    getByTestId('cell-2026-12-01').focus()
    await user.keyboard(kbd.ARROW_RIGHT)
    expect(getByTestId('cell-2027-01-01')).toHaveFocus()
    expect(getByTestId('heading')).toHaveTextContent('2027')
  })

  it('moves to the first and last month of the page on Home and End', async () => {
    const { user, getByTestId } = setupUnit({ granularity: 'month', defaultPlaceholder: sep5 })
    getByTestId('cell-2026-09-01').focus()
    await user.keyboard(kbd.HOME)
    expect(getByTestId('cell-2026-01-01')).toHaveFocus()
    await user.keyboard(kbd.END)
    expect(getByTestId('cell-2026-12-01')).toHaveFocus()
    expect(getByTestId('heading')).toHaveTextContent('2026')
  })

  it('skips disabled and out-of-range months on Home and End', async () => {
    const { user, getByTestId } = setupUnit({
      granularity: 'month',
      defaultPlaceholder: sep5,
      minValue: new Temporal.PlainDate(2026, 2, 10),
      maxValue: new Temporal.PlainDate(2026, 11, 20),
      isDateDisabled: (date, unit) => unit === 'month' && date.month === 2,
    })
    getByTestId('cell-2026-09-01').focus()
    await user.keyboard(kbd.HOME)
    expect(getByTestId('cell-2026-03-01')).toHaveFocus()
    await user.keyboard(kbd.END)
    expect(getByTestId('cell-2026-11-01')).toHaveFocus()
    expect(getByTestId('heading')).toHaveTextContent('2026')
  })
})

describe('range calendar — month view, ported MonthRangePicker cases', () => {
  const cells = (calendar: HTMLElement) => calendar.querySelectorAll<HTMLElement>('[data-reka-calendar-cell-trigger]')

  it('counts the thirteenth month of a Hebrew leap year towards maximumLength', () => {
    const hebrew = (year: number, month: number) => Temporal.PlainDate.from({ calendar: 'hebrew', year, month, day: 1 })
    const { calendar, getByTestId } = setupUnit({
      granularity: 'month',
      modelValue: { start: hebrew(5784, 12), end: hebrew(5785, 1) },
      fixedDate: 'start',
      maximumLength: 3,
      locale: 'en-US-u-ca-hebrew',
    })

    // The range already spans months 12, 13 and 1, so no earlier month fits.
    expect(getByTestId('heading')).toHaveTextContent('5784')
    expect(cells(calendar)).toHaveLength(13)
    expect(cells(calendar)[12]).not.toHaveAttribute('data-disabled')
    expect(cells(calendar)[10]).toHaveAttribute('data-disabled')
  })

  it('keeps a range across the first year of a Japanese era within maximumLength', () => {
    const japanese = (era: string, eraYear: number, month: number) => Temporal.PlainDate.from({ calendar: 'japanese', era, eraYear, month, day: 1 })
    const { calendar } = setupUnit({
      granularity: 'month',
      modelValue: { start: japanese('reiwa', 1, 12), end: japanese('reiwa', 2, 1) },
      fixedDate: 'start',
      maximumLength: 2,
    })

    const december = cells(calendar)[11]
    expect(december).toHaveAttribute('data-selection-start')
    expect(december).not.toHaveAttribute('data-disabled')
  })

  it('handles the numeric keypad: keypad arrows move and Enter starts a range', async () => {
    const { getByTestId, calendar } = setupUnit({ granularity: 'month', defaultPlaceholder: sep5 })
    const cell = getByTestId('cell-2026-09-01')
    cell.focus()

    await fireEvent.keyDown(cell, { key: 'ArrowRight', code: 'Numpad6' })
    expect(getByTestId('cell-2026-10-01')).toHaveFocus()
    await fireEvent.keyDown(getByTestId('cell-2026-10-01'), { key: 'Enter', code: 'NumpadEnter' })
    expect(calendar.querySelector('[data-selection-start]')).toBe(getByTestId('cell-2026-10-01'))
  })
})

describe.each([
  { granularity: 'month', cell: 'cell-2026-05-01', start: new Temporal.PlainDate(2026, 6, 20), end: new Temporal.PlainDate(2026, 8, 25), startText: 'Jun', endText: 'Aug' },
  { granularity: 'year', cell: 'cell-2021-01-01', start: new Temporal.PlainDate(2026, 1, 20), end: new Temporal.PlainDate(2028, 3, 25), startText: '2026', endText: '2028' },
] as const)('range calendar — Escape after the parent changed a $granularity range', ({ granularity, cell, start, end, startText, endText }) => {
  async function setupParentChange(modelValue: DateRange) {
    let current: DateRange = { start: new Temporal.PlainDate(2026, 1, 20), end: new Temporal.PlainDate(2026, 3, 25) }
    const returned = setupUnit({ granularity, modelValue: current, defaultPlaceholder: sep5 }, {
      'onUpdate:modelValue': (value: DateRange) => {
        current = value
        returned.rerender({ modelValue: current })
      },
    })
    await returned.rerender({ modelValue })
    return returned
  }

  it('restores the range the parent set', async () => {
    const { user, getByTestId, calendar } = await setupParentChange({ start, end })
    await user.click(getByTestId(cell))
    expect(selected(calendar)).toHaveLength(1)
    await user.keyboard(kbd.ESCAPE)
    expect(calendar.querySelector('[data-selection-start]')).toHaveTextContent(startText)
    expect(calendar.querySelector('[data-selection-end]')).toHaveTextContent(endText)
  })

  it('does not bring back a range the parent cleared', async () => {
    const { user, getByTestId, calendar } = await setupParentChange({ start: undefined, end: undefined })
    await user.click(getByTestId(cell))
    expect(selected(calendar)).toHaveLength(1)
    await user.keyboard(kbd.ESCAPE)
    expect(selected(calendar)).toHaveLength(0)
  })
})

describe('range calendar — granularity="year" (replaces YearRangePicker)', () => {
  it('selects a year range', async () => {
    const onUpdate = vi.fn()
    const { user, getByTestId, calendar } = setupUnit({ granularity: 'year', defaultPlaceholder: sep5 }, { 'onUpdate:modelValue': onUpdate })
    expect(getByTestId('heading')).toHaveTextContent('2020 - 2031')
    await user.click(getByTestId('cell-2024-01-01'))
    await user.click(getByTestId('cell-2027-01-01'))
    expect(selected(calendar)).toHaveLength(4)
    expect(range(onUpdate.mock.calls.at(-1)![0])).toBe('2024-01-01..2027-01-01')
  })

  it('moves to the first and last year of the page on Home and End', async () => {
    const { user, getByTestId } = setupUnit({ granularity: 'year', defaultPlaceholder: sep5 })
    getByTestId('cell-2026-01-01').focus()
    await user.keyboard(kbd.HOME)
    expect(getByTestId('cell-2020-01-01')).toHaveFocus()
    await user.keyboard(kbd.END)
    expect(getByTestId('cell-2031-01-01')).toHaveFocus()
    expect(getByTestId('heading')).toHaveTextContent('2020 - 2031')
  })

  it('skips disabled and out-of-range years on Home and End', async () => {
    const { user, getByTestId } = setupUnit({
      granularity: 'year',
      defaultPlaceholder: sep5,
      minValue: new Temporal.PlainDate(2021, 6, 1),
      maxValue: new Temporal.PlainDate(2029, 6, 1),
      isDateDisabled: (date, unit) => unit === 'year' && date.year === 2021,
    })
    getByTestId('cell-2026-01-01').focus()
    await user.keyboard(kbd.HOME)
    expect(getByTestId('cell-2022-01-01')).toHaveFocus()
    await user.keyboard(kbd.END)
    expect(getByTestId('cell-2029-01-01')).toHaveFocus()
  })
})

describe('range calendar — views and drill-down', () => {
  it('passes axe', async () => {
    const { calendar } = setupViews({ defaultPlaceholder: sep5 })
    expect(await axe(calendar)).toHaveNoViolations()
  })

  it('drills up and down without touching the range, then selects days', async () => {
    const onUpdate = vi.fn()
    const onView = vi.fn()
    const { user, getByTestId, queryByTestId, calendar } = setupViews({ defaultPlaceholder: sep5 }, { 'onUpdate:modelValue': onUpdate, 'onUpdate:view': onView })

    await user.click(getByTestId('view-trigger'))
    expect(getByTestId('view-month')).toBeInTheDocument()
    await user.click(getByTestId('view-trigger'))
    expect(getByTestId('view-year')).toBeInTheDocument()
    expect(getByTestId('view-trigger')).toHaveAttribute('disabled')

    await user.click(getByTestId('year-2027-01-01'))
    expect(getByTestId('view-month')).toBeInTheDocument()
    await user.click(getByTestId('month-2027-03-01'))
    expect(getByTestId('view-day')).toBeInTheDocument()
    expect(queryByTestId('view-month')).toBeNull()
    expect(onUpdate).not.toHaveBeenCalled()
    expect(onView).toHaveBeenLastCalledWith('day', expect.objectContaining({ reason: 'view-drill' }))

    await user.click(getByTestId('day-2027-03-10'))
    await user.click(getByTestId('day-2027-03-14'))
    expect(selected(calendar)).toHaveLength(5)
    expect(range(onUpdate.mock.calls.at(-1)![0])).toBe('2027-03-10..2027-03-14')
  })

  it('keeps focus in the calendar when a cell drills down from the keyboard', async () => {
    const { user, getByTestId } = setupViews({ defaultPlaceholder: sep5, defaultView: 'month' })
    getByTestId('month-2026-03-01').focus()
    await user.keyboard(kbd.ENTER)
    expect(getByTestId('view-day')).toBeInTheDocument()
    expect(getByTestId('day-2026-03-05')).toHaveFocus()
  })

  it('shows no range state in views coarser than the granularity', async () => {
    const { user, getByTestId, calendar } = setupViews({ defaultPlaceholder: sep5, modelValue: { start: new Temporal.PlainDate(2026, 9, 3), end: new Temporal.PlainDate(2026, 9, 8) } })
    expect(selected(calendar)).toHaveLength(6)
    await user.click(getByTestId('view-trigger'))
    expect(selected(calendar)).toHaveLength(0)
    expect(getByTestId('month-2026-09-01')).not.toHaveAttribute('data-selected')
  })

  it('honours beforeUpdate:modelValue cancellation', async () => {
    const onUpdate = vi.fn()
    const cancel = vi.fn((_value: unknown, details: { cancel: () => void }) => details.cancel())
    const user = userEvent.setup()
    const { getByTestId, container } = render(RangeCalendarViews, {
      props: { 'defaultPlaceholder': sep5, 'onBeforeUpdate:modelValue': cancel, 'onUpdate:modelValue': onUpdate } as any,
    })
    await user.click(getByTestId('day-2026-09-10'))
    expect(cancel).toHaveBeenCalledTimes(1)
    expect(onUpdate).not.toHaveBeenCalled()
    expect(container.querySelector('[data-selection-start]')).toBeNull()
  })
})

describe('range calendar — coarser views are navigation only', () => {
  const weekend = (d: DateValue) => d.dayOfWeek >= 6

  it('applies day matchers only in the day view: a weekend matcher leaves every month reachable', async () => {
    const { user, getByTestId, calendar } = setupViews({ defaultPlaceholder: sep5, defaultView: 'month', isDateDisabled: weekend, isDateUnavailable: weekend })
    expect(calendar.querySelectorAll('[data-view="month"] [data-disabled], [data-view="month"] [data-unavailable]')).toHaveLength(0)
    // 1 February 2026 is a Sunday.
    await user.click(getByTestId('month-2026-02-01'))
    expect(getByTestId('view-day')).toBeInTheDocument()
    expect(getByTestId('day-2026-02-01')).toHaveAttribute('data-disabled')
  })

  it('moves to the page edges on Home and End in the coarser views, within minValue / maxValue', async () => {
    const { user, getByTestId, unmount } = setupViews({ defaultPlaceholder: sep5, defaultView: 'month', maxValue: new Temporal.PlainDate(2026, 10, 15) })
    getByTestId('month-2026-09-01').focus()
    await user.keyboard(kbd.END)
    expect(getByTestId('month-2026-10-01')).toHaveFocus()
    await user.keyboard(kbd.HOME)
    expect(getByTestId('month-2026-01-01')).toHaveFocus()
    unmount()

    const views = setupViews({ defaultPlaceholder: sep5, defaultView: 'year', minValue: new Temporal.PlainDate(2023, 1, 1) })
    views.getByTestId('year-2026-01-01').focus()
    await views.user.keyboard(kbd.HOME)
    expect(views.getByTestId('year-2023-01-01')).toHaveFocus()
    await views.user.keyboard(kbd.END)
    expect(views.getByTestId('year-2031-01-01')).toHaveFocus()
  })

  it('sets aria-selected on no gridcell in views coarser than the granularity', () => {
    const { calendar } = setupViews({ defaultView: 'month', modelValue: { start: new Temporal.PlainDate(2026, 1, 15), end: new Temporal.PlainDate(2026, 3, 10) } })
    expect(calendar.querySelectorAll('[role="gridcell"][aria-selected]')).toHaveLength(0)
  })

  it('drops a hover from another view when the view changes', async () => {
    // A controlled view change moves no focus, so only the stale hover could highlight.
    const { user, getByTestId, calendar, rerender } = setupViews({ defaultPlaceholder: sep5, view: 'month', modelValue: { start: new Temporal.PlainDate(2026, 9, 3), end: undefined } })
    await user.hover(getByTestId('month-2026-11-01'))
    await rerender({ view: 'day' })
    expect(getByTestId('view-day')).toBeInTheDocument()
    expect(calendar.querySelectorAll('[data-highlighted]')).toHaveLength(0)
  })
})

describe('range calendar — month ranges across unavailable months', () => {
  it.each([
    { fixedDate: 'start' as const, start: 1, end: 2, blocked: 4, allowed: 1 },
    { fixedDate: 'end' as const, start: 5, end: 6, blocked: 2, allowed: 4 },
  ])('rejects an edit of a completed range with a fixed $fixedDate across an unavailable month', async ({ fixedDate, start, end, blocked, allowed }) => {
    const { getByTestId } = setupUnit({
      granularity: 'month',
      defaultValue: { start: new Temporal.PlainDate(1980, start, 1), end: new Temporal.PlainDate(1980, end, 1) },
      fixedDate,
      isDateUnavailable: date => date.month === 3,
    })

    await fireEvent.click(getByTestId(`cell-1980-0${blocked}-01`))
    expect(getByTestId(`cell-1980-0${start}-01`)).toHaveAttribute('data-selection-start')
    expect(getByTestId(`cell-1980-0${end}-01`)).toHaveAttribute('data-selection-end')

    await fireEvent.click(getByTestId(`cell-1980-0${allowed}-01`))
    expect(getByTestId(`cell-1980-0${allowed}-01`)).toHaveAttribute(fixedDate === 'start' ? 'data-selection-end' : 'data-selection-start')
  })

  it('previews a fixed-end edit up to the end that stays', async () => {
    const { getByTestId, user } = setupUnit({
      granularity: 'month',
      defaultValue: { start: new Temporal.PlainDate(1980, 4, 1), end: new Temporal.PlainDate(1980, 8, 1) },
      fixedDate: 'end',
    })

    await user.hover(getByTestId('cell-1980-02-01'))
    expect(getByTestId('cell-1980-02-01')).toHaveAttribute('data-highlighted-start')
    expect(getByTestId('cell-1980-08-01')).toHaveAttribute('data-highlighted-end')

    await user.hover(getByTestId('cell-1980-06-01'))
    expect(getByTestId('cell-1980-06-01')).toHaveAttribute('data-highlighted-start')
    expect(getByTestId('cell-1980-08-01')).toHaveAttribute('data-highlighted-end')
  })

  it('can trim an unavailable month out of a fixed-end range', async () => {
    const { getByTestId, user } = setupUnit({
      granularity: 'month',
      defaultValue: { start: new Temporal.PlainDate(1980, 1, 1), end: new Temporal.PlainDate(1980, 5, 1) },
      fixedDate: 'end',
      isDateUnavailable: date => date.month === 3,
    })

    const newStart = getByTestId('cell-1980-04-01')
    await user.hover(newStart)
    expect(newStart).toHaveAttribute('data-highlighted-start')
    await user.click(newStart)
    expect(newStart).toHaveAttribute('data-selection-start')
    expect(getByTestId('cell-1980-05-01')).toHaveAttribute('data-selection-end')
  })

  it('allows a fixed-start edit across an unavailable month when non-contiguous ranges are enabled', async () => {
    const { getByTestId, user } = setupUnit({
      granularity: 'month',
      defaultValue: { start: new Temporal.PlainDate(1980, 1, 1), end: new Temporal.PlainDate(1980, 2, 1) },
      fixedDate: 'start',
      isDateUnavailable: date => date.month === 3,
      allowNonContiguousRanges: true,
    })

    await user.click(getByTestId('cell-1980-04-01'))
    expect(getByTestId('cell-1980-01-01')).toHaveAttribute('data-selection-start')
    expect(getByTestId('cell-1980-04-01')).toHaveAttribute('data-selection-end')
  })

  it.each([[1, 5], [5, 1]])('rejects a selection from month %i to %i across an unavailable month', async (start, end) => {
    const { getByTestId, user, calendar } = setupUnit({
      granularity: 'month',
      placeholder: new Temporal.PlainDate(1980, 3, 15),
      maximumLength: 5,
      isDateUnavailable: date => date.month === 3,
    })

    await user.click(getByTestId(`cell-1980-0${start}-01`))
    await user.click(getByTestId(`cell-1980-0${end}-01`))
    expect(calendar.querySelector('[data-selection-end]')).toBeNull()
    expect(getByTestId(`cell-1980-0${start}-01`)).toHaveAttribute('data-selection-start')

    const adjacentMonth = getByTestId(`cell-1980-0${start === 1 ? 2 : 4}-01`)
    await user.click(adjacentMonth)
    expect(adjacentMonth).toHaveAttribute(start === 1 ? 'data-selection-end' : 'data-selection-start')
  })

  it('allows a selection across an unavailable month when non-contiguous ranges are enabled', async () => {
    const { getByTestId, user } = setupUnit({
      granularity: 'month',
      placeholder: new Temporal.PlainDate(1980, 3, 15),
      maximumLength: 5,
      isDateUnavailable: date => date.month === 3,
      allowNonContiguousRanges: true,
    })

    await user.click(getByTestId('cell-1980-01-01'))
    await user.click(getByTestId('cell-1980-05-01'))
    expect(getByTestId('cell-1980-05-01')).toHaveAttribute('data-selection-end')
  })
})
