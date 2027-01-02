import type { Component } from 'vue'
import type { CalendarRootProps } from './CalendarRoot.vue'
import type { DateValue } from '@/date'
import userEvent from '@testing-library/user-event'
import { fireEvent, render } from '@testing-library/vue'
import { Temporal as BasicTemporal } from 'temporal-polyfill-lite'
import { describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, h } from 'vue'
import { useTestKbd } from '@/shared'
import { handleCalendarInitialFocus } from '@/shared/date'
import Calendar from './story/_Calendar.vue'
import CalendarMultiple from './story/_CalendarMultiple.vue'

const calendarDate = new Temporal.PlainDate(1980, 1, 20)
const edgeCaseCalendarDate = new Temporal.PlainDate(2025, 1, 1)
const calendarDateTime = new Temporal.PlainDateTime(1980, 1, 20, 12, 30, 0, 0)
const zonedDateTime = calendarDateTime.toZonedDateTime('America/New_York')

const narrowWeekdays = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const shortWeekdays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const longWeekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const kbd = useTestKbd()

function setup(props: { calendarProps?: CalendarRootProps, emits?: { 'onUpdate:modelValue'?: (data: DateValue) => void }, triggerAs?: string | Component, triggerAsChild?: boolean } = {}) {
  const user = userEvent.setup()
  const returned = render(Calendar, { props })
  const calendar = returned.getByTestId('calendar')
  expect(calendar).toBeVisible()
  return { ...returned, user, calendar }
}

function setupMulti(props: { calendarProps?: CalendarRootProps, emits?: { 'onUpdate:modelValue'?: (data: DateValue[]) => void } } = { }) {
  const user = userEvent.setup()
  const returned = render(CalendarMultiple, { props })
  const calendar = returned.getByTestId('calendar')
  expect(calendar).toBeVisible()
  return { ...returned, user, calendar }
}

function getSelectedDay(calendar: HTMLElement) {
  return calendar.querySelector<HTMLElement>('[data-selected]') as HTMLElement
}

function getSelectedDays(calendar: HTMLElement) {
  return Array.from(calendar.querySelectorAll<HTMLElement>('[data-selected]'))
}

it('should pass axe accessibility tests', async () => {
  const { calendar } = setup()
  expect(await axe(calendar)).toHaveNoViolations()
})

describe('calendar', async () => {
  it('respects a default value if provided - `CalendarDate`', async () => {
    const { getByTestId, calendar } = setup({ calendarProps: { modelValue: calendarDate } })
    expect(getSelectedDay(calendar)).toHaveTextContent(String(calendarDate.day))
    expect(getByTestId('heading')).toHaveTextContent('January 1980')
  })

  it('respects a default value if provided - `CalendarDateTime`', async () => {
    const { calendar, getByTestId } = setup({ calendarProps: { modelValue: calendarDateTime } })

    expect(getSelectedDay(calendar)).toHaveTextContent(String(calendarDateTime.day))
    expect(getByTestId('heading')).toHaveTextContent('January 1980')
  })

  it('respects a default value if provided - `ZonedDateTime`', async () => {
    const { calendar, getByTestId } = setup({ calendarProps: { modelValue: zonedDateTime } })

    expect(getSelectedDay(calendar)).toHaveTextContent(String(zonedDateTime.day))
    expect(getByTestId('heading')).toHaveTextContent('January 1980')
  })

  it('navigates the months forward using the next button', async () => {
    const { getByTestId, user } = setup({ calendarProps: { modelValue: calendarDate } })

    const heading = getByTestId('heading')
    const nextBtn = getByTestId('next-button')

    for (const month of months) {
      expect(heading).toHaveTextContent(`${month} 1980`)
      await user.click(nextBtn)
    }
    expect(heading).toHaveTextContent('January 1981')
  })

  it('keeps the visible month when modelValue is a new object for the same day', async () => {
    const selected = new Temporal.PlainDate(1980, 1, 20)
    const { getByTestId, user, rerender } = setup({ calendarProps: { modelValue: selected } })
    const heading = getByTestId('heading')

    expect(heading).toHaveTextContent('January 1980')
    await user.click(getByTestId('next-button'))
    expect(heading).toHaveTextContent('February 1980')

    await rerender({ calendarProps: { modelValue: selected } })

    expect(heading).toHaveTextContent('February 1980')
  })

  it('moves the visible month when the selected day changes', async () => {
    const { getByTestId, user, rerender } = setup({ calendarProps: { modelValue: new Temporal.PlainDate(1980, 1, 20) } })

    await user.click(getByTestId('next-button'))
    expect(getByTestId('heading')).toHaveTextContent('February 1980')

    await rerender({ calendarProps: { modelValue: new Temporal.PlainDate(1980, 9, 23) } })

    expect(getByTestId('heading')).toHaveTextContent('September 1980')
  })

  it('navigates 10 years into the past when setting the `prevPage` function to subtract 10 years', async () => {
    const { getByTestId, user } = setup({ calendarProps: { modelValue: calendarDate, prevPage: (date: DateValue) => date.subtract({ years: 10 }) } })

    const heading = getByTestId('heading')
    const prevBtn = getByTestId('prev-button')

    await user.click(prevBtn)

    expect(heading).toHaveTextContent('January 1970')
  })

  it('overwrites the `nextPage` function from `CalendarRoot`', async () => {
    const { getByTestId, user } = setup({ calendarProps: { modelValue: calendarDate, nextPage: (date: DateValue) => date.add({ years: 10 }) } })

    const heading = getByTestId('heading')
    const nextBtn = getByTestId('next-year-button')

    await user.click(nextBtn)

    expect(heading).toHaveTextContent('January 1981')
  })

  it('overwrites the `prevPage` function from `CalendarRoot`', async () => {
    const { getByTestId, user } = setup({ calendarProps: { modelValue: calendarDate, prevPage: (date: DateValue) => date.subtract({ years: 10 }) } })

    const heading = getByTestId('heading')
    const prevBtn = getByTestId('prev-year-button')

    await user.click(prevBtn)

    expect(heading).toHaveTextContent('January 1979')
  })

  it('navigates 10 years into the future when setting the `nextPage` function to add 10 years', async () => {
    const { getByTestId, user } = setup({ calendarProps: { modelValue: calendarDate, nextPage: (date: DateValue) => date.add({ years: 10 }) } })

    const heading = getByTestId('heading')
    const nextBtn = getByTestId('next-button')

    await user.click(nextBtn)

    expect(heading).toHaveTextContent('January 1990')
  })

  it.each([
    ['CalendarDate', new Temporal.PlainDate(2026, 5, 10)],
    ['CalendarDateTime', new Temporal.PlainDateTime(2026, 5, 10, 9)],
    ['ZonedDateTime', new Temporal.PlainDateTime(2026, 5, 10, 9).toZonedDateTime('America/New_York')],
  ])('moves one month when `nextPage` and `prevPage` step by a month - `%s`', async (_, modelValue) => {
    const { getByTestId, user } = setup({ calendarProps: {
      modelValue,
      nextPage: (date: DateValue) => date.add({ months: 1 }),
      prevPage: (date: DateValue) => date.subtract({ months: 1 }),
    } })

    await user.click(getByTestId('next-button'))
    expect(getByTestId('heading')).toHaveTextContent('June 2026')

    await user.click(getByTestId('prev-button'))
    await user.click(getByTestId('prev-button'))
    expect(getByTestId('heading')).toHaveTextContent('April 2026')
  })

  it('disables the page buttons at the limits when `nextPage` and `prevPage` step by a month', async () => {
    const { getByTestId, rerender } = setup()
    const pagingProps = {
      placeholder: new Temporal.PlainDate(2026, 5, 10),
      nextPage: (date: DateValue) => date.add({ months: 1 }),
      prevPage: (date: DateValue) => date.subtract({ months: 1 }),
    }

    await rerender({ calendarProps: { ...pagingProps, minValue: new Temporal.PlainDate(2026, 5, 1), maxValue: new Temporal.PlainDate(2026, 5, 31) } })
    expect(getByTestId('prev-button')).toBeDisabled()
    expect(getByTestId('next-button')).toBeDisabled()

    await rerender({ calendarProps: { ...pagingProps, minValue: new Temporal.PlainDate(2026, 4, 30), maxValue: new Temporal.PlainDate(2026, 6, 1) } })
    expect(getByTestId('prev-button')).toBeEnabled()
    expect(getByTestId('next-button')).toBeEnabled()
  })

  it.each([
    // [months per step, minValue, maxValue, is prev disabled, is next disabled], May and June are in view
    [2, new Temporal.PlainDate(2026, 4, 10), new Temporal.PlainDate(2026, 7, 31), false, false],
    [2, new Temporal.PlainDate(2026, 5, 1), new Temporal.PlainDate(2026, 6, 30), true, true],
    [1, new Temporal.PlainDate(2026, 5, 1), new Temporal.PlainDate(2026, 6, 30), true, true],
    [1, new Temporal.PlainDate(2026, 4, 30), new Temporal.PlainDate(2026, 7, 1), false, false],
    [6, new Temporal.PlainDate(2025, 12, 31), new Temporal.PlainDate(2026, 11, 1), false, false],
    [6, new Temporal.PlainDate(2026, 1, 1), new Temporal.PlainDate(2026, 10, 31), true, true],
  ])('checks the page buttons with two months in view and a step of %i - %s to %s', async (step, minValue, maxValue, isPrevDisabled, isNextDisabled) => {
    const { getByTestId, rerender } = setup()
    await rerender({ calendarProps: {
      placeholder: new Temporal.PlainDate(2026, 5, 10),
      numberOfMonths: 2,
      minValue,
      maxValue,
      nextPage: (date: DateValue) => date.add({ months: step }),
      prevPage: (date: DateValue) => date.subtract({ months: step }),
    } })

    expect(getByTestId('prev-button').hasAttribute('disabled')).toBe(isPrevDisabled)
    expect(getByTestId('next-button').hasAttribute('disabled')).toBe(isNextDisabled)
  })

  it('goes to the first month of the year for a year step in the Islamic calendar', async () => {
    const { getByTestId, user } = setup({ calendarProps: {
      modelValue: new Temporal.PlainDate(2026, 5, 10, 'islamic-umalqura'),
      nextPage: (date: DateValue) => date.add({ years: 1 }),
    } })

    await user.click(getByTestId('next-button'))
    expect(getByTestId('heading')).toHaveTextContent('Muharram 1448')
  })

  it.each(['gregory', 'islamic-umalqura'])('keeps the page buttons enabled when a year step reaches a year with selectable days - %s', (calendar) => {
    const placeholder = new Temporal.PlainDate(2026, 5, 10, calendar)
    const { getByTestId } = setup({ calendarProps: {
      placeholder,
      nextPage: (date: DateValue) => date.add({ years: 1 }),
      prevPage: (date: DateValue) => date.subtract({ years: 1 }),
      minValue: placeholder.subtract({ years: 1 }).with({ month: 12, day: 1 }),
      maxValue: placeholder.add({ years: 1 }).with({ month: 1, day: 10 }),
    } })
    expect(getByTestId('prev-button')).toBeEnabled()
    expect(getByTestId('next-button')).toBeEnabled()
  })

  it('moves to `maxValue` with Shift+PageDown when it is less than a year away', async () => {
    const { getByTestId, user } = setup({ calendarProps: {
      modelValue: new Temporal.PlainDate(2026, 5, 10),
      maxValue: new Temporal.PlainDate(2027, 3, 20),
    } })

    getByTestId('date-5-10').focus()
    await user.keyboard('{Shift>}{PageDown}{/Shift}')

    expect(getByTestId('heading')).toHaveTextContent('March 2027')
    expect(getByTestId('date-3-20')).toHaveFocus()
  })

  it('navigates the months backwards using the prev button', async () => {
    const { getByTestId, user } = setup({ calendarProps: { modelValue: calendarDate } })

    const heading = getByTestId('heading')
    const prevBtn = getByTestId('prev-button')
    const newMonths = [...months].reverse()
    newMonths.pop()

    expect(heading).toHaveTextContent('January 1980')
    await user.click(prevBtn)

    for (const month of newMonths) {
      expect(heading).toHaveTextContent(`${month} 1979`)
      await user.click(prevBtn)
    }
    expect(heading).toHaveTextContent('January 1979')
  })

  it('allows dates to be deselected by clicking the selected date', async () => {
    const { user, calendar, rerender } = setup({ calendarProps: { modelValue: calendarDate }, emits: { 'onUpdate:modelValue': (data: DateValue) => rerender({ modelValue: data }) } })

    const selectedDay = getSelectedDay(calendar)

    expect(selectedDay).toHaveTextContent(String(calendarDate.day))

    await user.click(selectedDay)

    const newSelectedDay = getSelectedDay(calendar)

    expect(newSelectedDay).not.toBeInTheDocument()
  })

  it.each([kbd.ENTER, kbd.SPACE])('allows deselection with %s key', async (key) => {
    const { user, calendar, rerender } = setup({
      calendarProps: { modelValue: calendarDate },
      emits: { 'onUpdate:modelValue': (data: DateValue) => rerender({ modelValue: data }) },
    })

    const selectedDay = getSelectedDay(calendar)

    expect(selectedDay).toHaveTextContent(String(calendarDate.day))

    selectedDay!.focus()

    await user.keyboard(key)
    const newSelectedDay = getSelectedDay(calendar)

    expect(newSelectedDay).not.toBeInTheDocument()
  })

  it('allows selection with mouse', async () => {
    const { getByTestId, user, calendar } = setup({
      calendarProps: { placeholder: zonedDateTime },
    })

    const secondDayInMonth = getByTestId('date-1-2')
    expect(secondDayInMonth).toHaveTextContent('2')
    await user.click(secondDayInMonth)

    const newDate = zonedDateTime.with({ day: 2 })
    const selectedDay = getSelectedDay(calendar)
    expect(selectedDay).toHaveTextContent(String(newDate.day))
  })

  it.each([kbd.ENTER, kbd.SPACE])('allows selection with %s key', async (key) => {
    const { getByTestId, user, calendar } = setup({
      calendarProps: { placeholder: zonedDateTime },
    })

    const secondDayInMonth = getByTestId('date-1-2')
    expect(secondDayInMonth).toHaveTextContent('2')
    secondDayInMonth.focus()
    await user.keyboard(key)

    const newDate = zonedDateTime.with({ day: 2 })
    const selectedDay = getSelectedDay(calendar)
    expect(selectedDay).toHaveTextContent(String(newDate.day))
  })

  it('displays multiple months when `numberOfMonths` is greater than 1', async () => {
    const { getByTestId, calendar, user } = setup({ calendarProps: { modelValue: calendarDateTime, numberOfMonths: 2 } })

    const selectedDay = getSelectedDay(calendar)
    expect(selectedDay).toHaveTextContent(String(calendarDateTime.day))

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January - February 1980')

    const firstMonthDayDateStr = calendarDateTime.with({ day: 12 }).toString()
    const firstMonthDay = getByTestId('date-0-1-12')
    expect(firstMonthDay).toHaveTextContent('12')
    expect(firstMonthDay).toHaveAttribute('data-value', firstMonthDayDateStr)

    const secondMonthDay = getByTestId('date-1-2-15')
    const secondMonthDayDateStr = calendarDateTime.with({ day: 15, month: 2 }).toString()
    expect(secondMonthDay).toHaveTextContent('15')
    expect(secondMonthDay).toHaveAttribute('data-value', secondMonthDayDateStr)

    const prevButton = getByTestId('prev-button')
    const nextButton = getByTestId('next-button')

    await user.click(nextButton)
    expect(heading).toHaveTextContent('February - March 1980')
    expect(firstMonthDay).not.toBeInTheDocument()

    await user.click(prevButton)
    expect(heading).toHaveTextContent('January - February 1980')
    expect(firstMonthDay).toHaveAttribute('data-value', firstMonthDayDateStr)

    await user.click(prevButton)
    expect(heading).toHaveTextContent('December 1979 - January 1980')
    expect(firstMonthDay).not.toBeInTheDocument()
  })

  it('properly handles multiple months correctly', async () => {
    const { getByTestId, calendar, user } = setup({
      calendarProps: {
        modelValue: calendarDateTime,
        numberOfMonths: 2,
      },
    })

    const selectedDay = getSelectedDay(calendar)
    expect(selectedDay).toHaveTextContent(String(calendarDateTime.day))

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January - February 1980')

    const firstMonthDayDateStr = calendarDateTime.with({ day: 12 }).toString()
    const firstMonthDay = getByTestId('date-0-1-12')
    expect(firstMonthDay).toHaveTextContent('12')
    expect(firstMonthDay).toHaveAttribute('data-value', firstMonthDayDateStr)

    const secondMonthDay = getByTestId('date-1-2-15')
    const secondMonthDayDateStr = calendarDateTime.with({ day: 15, month: 2 }).toString()
    expect(secondMonthDay).toHaveTextContent('15')
    expect(secondMonthDay).toHaveAttribute('data-value', secondMonthDayDateStr)

    const prevButton = getByTestId('prev-button')
    const nextButton = getByTestId('next-button')

    await user.click(nextButton)
    expect(heading).toHaveTextContent('February - March 1980')
    expect(firstMonthDay).not.toBeInTheDocument()

    await user.click(prevButton)
    expect(heading).toHaveTextContent('January - February 1980')
    expect(firstMonthDay).not.toBeInTheDocument()

    await user.click(prevButton)
    expect(heading).toHaveTextContent('December 1979 - January 1980')
    expect(firstMonthDay).not.toBeInTheDocument()
  })

  it('properly handles `pagedNavigation` with multiple months', async () => {
    const { getByTestId, calendar, user } = setup({
      calendarProps: {
        modelValue: calendarDateTime,
        numberOfMonths: 2,
        pagedNavigation: true,
      },
    })

    const selectedDay = getSelectedDay(calendar)
    expect(selectedDay).toHaveTextContent(String(calendarDateTime.day))

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January - February 1980')

    const firstMonthDayDateStr = calendarDateTime.with({ day: 12 }).toString()
    const firstMonthDay = getByTestId('date-0-1-12')
    expect(firstMonthDay).toHaveTextContent('12')
    expect(firstMonthDay).toHaveAttribute('data-value', firstMonthDayDateStr)

    const secondMonthDay = getByTestId('date-1-2-15')
    const secondMonthDayDateStr = calendarDateTime.with({ day: 15, month: 2 }).toString()
    expect(secondMonthDay).toHaveTextContent('15')
    expect(secondMonthDay).toHaveAttribute('data-value', secondMonthDayDateStr)

    const prevButton = getByTestId('prev-button')
    const nextButton = getByTestId('next-button')

    await user.click(nextButton)
    expect(heading).toHaveTextContent('March - April 1980')
    expect(firstMonthDay).not.toBeInTheDocument()

    await user.click(prevButton)
    expect(heading).toHaveTextContent('January - February 1980')
    expect(firstMonthDay).not.toBeInTheDocument()

    await user.click(prevButton)
    expect(heading).toHaveTextContent('November - December 1979')
    expect(firstMonthDay).not.toBeInTheDocument()
  })

  it('always renders six weeks when `fixedWeeks` is `true`', async () => {
    const calendarDate = new Temporal.PlainDate(2024, 8, 1)

    const { getByTestId, calendar, user } = setup({
      calendarProps: {
        modelValue: calendarDate,
        fixedWeeks: true,
      },
    })

    function getNumberOfWeeks() {
      return calendar.querySelectorAll('[data-week]').length
    }

    const nextButton = getByTestId('next-button')

    // Check the if the first day of the next month is rendered for the next 14 months starting from edge case August 2024
    for (let i = 0; i < 14; i++) {
      expect(getByTestId(`date-${calendarDate.add({ months: i + 1 }).month}-1`)).toHaveTextContent('1')
      expect(getNumberOfWeeks()).toBe(6)
      await user.click(nextButton)
    }
  })

  it('should not allow navigation before the `minValue` (prev button)', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        modelValue: calendarDate,
        minValue: new Temporal.PlainDate(1979, 11, 25),
      },
    })

    const prevBtn = getByTestId('prev-button')
    await user.click(prevBtn)
    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('December 1979')
    expect(prevBtn).not.toHaveAttribute('aria-disabled', 'true')
    expect(prevBtn).not.toHaveAttribute('data-disabled')

    await user.click(prevBtn)
    expect(heading).toHaveTextContent('November 1979')
    expect(prevBtn).toHaveAttribute('aria-disabled', 'true')
    expect(prevBtn).toHaveAttribute('data-disabled')

    await user.click(prevBtn)
    expect(heading).toHaveTextContent('November 1979')
  })

  it('should navigate one year in the past (prev year button)', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        modelValue: calendarDate,
      },
    })

    const prevBtn = getByTestId('prev-year-button')
    await user.click(prevBtn)
    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January 1979')

    await user.click(prevBtn)
    expect(heading).toHaveTextContent('January 1978')

    await user.click(prevBtn)
    expect(heading).toHaveTextContent('January 1977')
  })

  it('should navigate one year in the future (next year button)', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        modelValue: calendarDate,
      },
    })

    const nextBtn = getByTestId('next-year-button')
    await user.click(nextBtn)
    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January 1981')

    await user.click(nextBtn)
    expect(heading).toHaveTextContent('January 1982')

    await user.click(nextBtn)
    expect(heading).toHaveTextContent('January 1983')
  })

  it('should not allow navigation after the `maxValue` (next button)', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        modelValue: calendarDate,
        maxValue: new Temporal.PlainDate(1980, 3, 25),
      },
    })

    const nextBtn = getByTestId('next-button')
    await user.click(nextBtn)
    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('February 1980')
    expect(nextBtn).not.toHaveAttribute('aria-disabled', 'true')
    expect(nextBtn).not.toHaveAttribute('data-disabled')

    await user.click(nextBtn)
    expect(heading).toHaveTextContent('March 1980')
    expect(nextBtn).toHaveAttribute('aria-disabled', 'true')
    expect(nextBtn).toHaveAttribute('data-disabled')

    await user.click(nextBtn)
    expect(heading).toHaveTextContent('March 1980')
  })

  it('does not navigate after `maxValue` (with keyboard)', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        modelValue: calendarDate,
        maxValue: new Temporal.PlainDate(1980, 3, 31),
      },
    })

    const firstDayInMonth = getByTestId('date-1-1')
    firstDayInMonth.focus()
    expect(firstDayInMonth).toHaveFocus()

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January 1980')

    // five keypresses to February 1980
    await user.keyboard(kbd.ARROW_DOWN)
    expect(getByTestId('date-1-8')).toHaveFocus()
    await user.keyboard(kbd.ARROW_DOWN)
    expect(getByTestId('date-1-15')).toHaveFocus()
    await user.keyboard(kbd.ARROW_DOWN)
    expect(getByTestId('date-1-22')).toHaveFocus()
    await user.keyboard(kbd.ARROW_DOWN)
    expect(getByTestId('date-1-29')).toHaveFocus()
    await user.keyboard(kbd.ARROW_DOWN)
    expect(getByTestId('date-2-5')).toHaveFocus()
    expect(heading).toHaveTextContent('February 1980')

    // four keypresses to March 1980
    await user.keyboard(kbd.ARROW_DOWN)
    expect(getByTestId('date-2-12')).toHaveFocus()
    await user.keyboard(kbd.ARROW_DOWN)
    expect(getByTestId('date-2-19')).toHaveFocus()
    await user.keyboard(kbd.ARROW_DOWN)
    expect(getByTestId('date-2-26')).toHaveFocus()
    await user.keyboard(kbd.ARROW_DOWN)
    expect(getByTestId('date-3-4')).toHaveFocus()
    expect(heading).toHaveTextContent('March 1980')

    // four keypresses to April 1980
    await user.keyboard(kbd.ARROW_DOWN)
    expect(getByTestId('date-3-11')).toHaveFocus()
    await user.keyboard(kbd.ARROW_DOWN)
    expect(getByTestId('date-3-18')).toHaveFocus()
    await user.keyboard(kbd.ARROW_DOWN)
    expect(getByTestId('date-3-25')).toHaveFocus()
    await user.keyboard(kbd.ARROW_DOWN)
    expect(getByTestId('date-3-25')).toHaveFocus()
    expect(heading).toHaveTextContent('March 1980')
  })

  it('does not navigate before `minValue` (with keyboard)', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        modelValue: calendarDate,
        minValue: new Temporal.PlainDate(1979, 12, 1),
      },
    })

    const firstDayInMonth = getByTestId('date-1-1')
    firstDayInMonth.focus()
    expect(firstDayInMonth).toHaveFocus()

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January 1980')

    // one keypress to get to December 1979
    await user.keyboard(kbd.ARROW_UP)
    expect(getByTestId('date-12-25')).toHaveFocus()
    expect(heading).toHaveTextContent('December 1979')

    // four keypresses to November 1979
    await user.keyboard(kbd.ARROW_UP)
    expect(getByTestId('date-12-18')).toHaveFocus()
    await user.keyboard(kbd.ARROW_UP)
    expect(getByTestId('date-12-11')).toHaveFocus()
    await user.keyboard(kbd.ARROW_UP)
    expect(getByTestId('date-12-4')).toHaveFocus()
    await user.keyboard(kbd.ARROW_UP)
    expect(getByTestId('date-12-4')).toHaveFocus()
    expect(heading).toHaveTextContent('December 1979')
  })

  it('stops propagation for plain Enter but lets Ctrl+Enter bubble to parent listeners', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        modelValue: calendarDate,
      },
    })

    const cell = getByTestId('date-1-20')
    cell.focus()
    expect(cell).toHaveFocus()

    let plainEnterBubbled = false
    let ctrlEnterBubbled = false
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        if (e.ctrlKey)
          ctrlEnterBubbled = true
        else
          plainEnterBubbled = true
      }
    }
    document.addEventListener('keydown', handler)
    try {
      await user.keyboard(kbd.ENTER)
      await user.keyboard(`{Control>}${kbd.ENTER}{/Control}`)
    }
    finally {
      document.removeEventListener('keydown', handler)
    }

    // plain Enter is handled by the cell (selection) → propagation stopped
    expect(plainEnterBubbled).toBe(false)
    // Ctrl+Enter is not handled by the cell → bubbles so parents can react
    expect(ctrlEnterBubbled).toBe(true)
  })

  it('handles unavailable dates appropriately', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        placeholder: calendarDate,
        isDateUnavailable: (date: DateValue) => {
          return date.day === 3
        },
      },
    })

    const thirdDayInMonth = getByTestId('date-1-3')
    expect(thirdDayInMonth).toHaveTextContent('3')
    expect(thirdDayInMonth).toHaveAttribute('data-unavailable')
    expect(thirdDayInMonth).toHaveAttribute('aria-disabled', 'true')
    await user.click(thirdDayInMonth)
    expect(thirdDayInMonth).not.toHaveAttribute('data-selected')
  })

  it('handles disabled dates appropriately', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        placeholder: calendarDate,
        isDateDisabled: (date: DateValue) => {
          return date.day === 3
        },
      },
    })

    const thirdDayInMonth = getByTestId('date-1-3')
    expect(thirdDayInMonth).toHaveTextContent('3')
    expect(thirdDayInMonth).toHaveAttribute('data-disabled')
    expect(thirdDayInMonth).toHaveAttribute('aria-disabled', 'true')
    await user.click(thirdDayInMonth)
    expect(thirdDayInMonth).not.toHaveFocus()

    const secondDayInMonth = getByTestId('date-1-2')
    secondDayInMonth.focus()

    expect(secondDayInMonth).toHaveFocus()
    await user.keyboard(kbd.ARROW_RIGHT)
    expect(getByTestId('date-1-4')).toHaveFocus()
    await user.keyboard(kbd.ARROW_LEFT)
    expect(secondDayInMonth).toHaveFocus()

    const tenthDayOfMonth = getByTestId('date-1-10')
    tenthDayOfMonth.focus()
    expect(tenthDayOfMonth).toHaveFocus()

    await user.keyboard(kbd.ARROW_UP)
    expect(getByTestId('date-12-27')).toHaveFocus()

    await user.keyboard(kbd.ARROW_DOWN)
    expect(getByTestId('date-1-10')).toHaveFocus()
  })

  it('doesnt allow focus or interaction when `disabled` is `true`', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        placeholder: calendarDate,
        disabled: true,
      },
    })

    const grid = getByTestId('grid-1')
    expect(grid).toHaveAttribute('aria-disabled', 'true')
    expect(grid).toHaveAttribute('data-disabled')

    const firstDayOfMonth = getByTestId('date-1-1')
    expect(firstDayOfMonth).toHaveAttribute('aria-disabled', 'true')
    expect(firstDayOfMonth).toHaveAttribute('data-disabled')

    await user.click(firstDayOfMonth)
    expect(firstDayOfMonth).not.toHaveAttribute('data-selected')
    firstDayOfMonth.focus()
    expect(firstDayOfMonth).not.toHaveFocus()
    expect(firstDayOfMonth).not.toHaveAttribute('tabindex')

    const tenthDayOfMonth = getByTestId('date-1-10')
    expect(tenthDayOfMonth).toHaveAttribute('aria-disabled', 'true')
    expect(tenthDayOfMonth).toHaveAttribute('data-disabled')
    await user.click(tenthDayOfMonth)
    expect(tenthDayOfMonth).not.toHaveAttribute('data-selected')
    tenthDayOfMonth.focus()
    expect(tenthDayOfMonth).not.toHaveFocus()

    const prevButton = getByTestId('prev-button')
    const nextButton = getByTestId('next-button')
    expect(prevButton).toBeDisabled()
    expect(nextButton).toBeDisabled()
  })

  it('prevents selection but allows focus when `readonly` is `true`', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        placeholder: calendarDate,
        readonly: true,
      },
    })

    const grid = getByTestId('grid-1')
    expect(grid).toHaveAttribute('aria-readonly', 'true')
    expect(grid).toHaveAttribute('data-readonly')

    const firstDayOfMonth = getByTestId('date-1-1')
    await user.click(firstDayOfMonth)
    expect(firstDayOfMonth).not.toHaveAttribute('data-selected')
    firstDayOfMonth.focus()
    expect(firstDayOfMonth).toHaveFocus()

    const tenthDayOfMonth = getByTestId('date-1-10')
    await user.click(tenthDayOfMonth)
    expect(tenthDayOfMonth).not.toHaveAttribute('data-selected')
    tenthDayOfMonth.focus()
    expect(tenthDayOfMonth).toHaveFocus()
  })
  it('formats the weekday labels correctly - `\'narrow\'`', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        placeholder: calendarDate,
        weekdayFormat: 'narrow',
      },
    })
    for (const [i, weekday] of narrowWeekdays.entries()) {
      const weekdayEl = getByTestId(`weekday-1-${i}`)
      expect(weekdayEl).toHaveTextContent(weekday)
    }
  })

  it('formats the weekday labels correctly - `\'short\'`', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        placeholder: calendarDate,
        weekdayFormat: 'short',
      },
    })
    for (const [i, weekday] of shortWeekdays.entries()) {
      const weekdayEl = getByTestId(`weekday-1-${i}`)
      expect(weekdayEl).toHaveTextContent(weekday)
    }
  })

  it('formats the weekday labels correctly - `\'long\'`', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        placeholder: calendarDate,
        weekdayFormat: 'long',
      },
    })
    for (const [i, weekday] of longWeekdays.entries()) {
      const weekdayEl = getByTestId(`weekday-1-${i}`)
      expect(weekdayEl).toHaveTextContent(weekday)
    }
  })

  it('handles maxValue correctly using arrow keys', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        defaultPlaceholder: calendarDate,
        maxValue: new Temporal.PlainDate(1980, 2, 15),
      },
    })

    const lastDayOfMonth = getByTestId('date-1-31')
    lastDayOfMonth.focus()
    expect(lastDayOfMonth).toHaveFocus()

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January 1980')

    await user.keyboard(kbd.ARROW_RIGHT)
    expect(getByTestId('date-2-1')).toHaveFocus()
    await user.keyboard(kbd.ARROW_LEFT)
    expect(getByTestId('date-1-31')).toHaveFocus()
  })

  it('handles minValue correctly using arrow keys', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        defaultPlaceholder: calendarDate,
        minValue: new Temporal.PlainDate(1979, 12, 15),
      },
    })

    const firstDayOfMonth = getByTestId('date-1-1')
    firstDayOfMonth.focus()
    expect(firstDayOfMonth).toHaveFocus()

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January 1980')

    await user.keyboard(kbd.ARROW_LEFT)
    expect(getByTestId('date-12-31')).toHaveFocus()
    await user.keyboard(kbd.ARROW_RIGHT)
    expect(getByTestId('date-1-1')).toHaveFocus()
  })

  describe('keyboard shortcuts', () => {
    it('home moves focus to week start', async () => {
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 1, 10),
          weekStartsOn: 0,
        },
      })

      const midWeekDay = getByTestId('date-1-10')
      midWeekDay.focus()
      await user.keyboard(kbd.HOME)
      expect(getByTestId('date-1-7')).toHaveFocus()
    })

    it('end moves focus to week end', async () => {
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 1, 10),
          weekStartsOn: 0,
        },
      })

      const midWeekDay = getByTestId('date-1-10')
      midWeekDay.focus()
      await user.keyboard(kbd.END)
      expect(getByTestId('date-1-13')).toHaveFocus()
    })

    it('home moves focus to previous-month day when week start is visible', async () => {
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2021, 1, 1),
          weekStartsOn: 0,
        },
      })

      const monthEdgeDay = getByTestId('date-1-1')
      monthEdgeDay.focus()
      await user.keyboard(kbd.HOME)
      expect(getByTestId('date-12-27')).toHaveFocus()
    })

    it('end moves focus to next-month day when week end is visible', async () => {
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2021, 1, 31),
          weekStartsOn: 0,
        },
      })

      const monthEdgeDay = getByTestId('date-1-31')
      monthEdgeDay.focus()
      await user.keyboard(kbd.END)
      expect(getByTestId('date-2-6')).toHaveFocus()
    })

    it('home moves focus to week start with weekStartsOn: 1', async () => {
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 1, 10),
          weekStartsOn: 1,
        },
      })

      const midWeekDay = getByTestId('date-1-10')
      midWeekDay.focus()
      await user.keyboard(kbd.HOME)
      expect(getByTestId('date-1-8')).toHaveFocus()
    })

    it('end moves focus to week end with weekStartsOn: 1', async () => {
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 1, 10),
          weekStartsOn: 1,
        },
      })

      const midWeekDay = getByTestId('date-1-10')
      midWeekDay.focus()
      await user.keyboard(kbd.END)
      expect(getByTestId('date-1-14')).toHaveFocus()
    })

    it('page up navigates to previous month keeping day', async () => {
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 2, 15),
        },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-2-15')
      currentDay.focus()

      await user.keyboard(kbd.PAGE_UP)

      expect(heading).toHaveTextContent('January 2024')
      expect(getByTestId('date-1-15')).toHaveFocus()
    })

    it('page down navigates to next month keeping day', async () => {
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 1, 15),
        },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-1-15')
      currentDay.focus()

      await user.keyboard(kbd.PAGE_DOWN)

      expect(heading).toHaveTextContent('February 2024')
      expect(getByTestId('date-2-15')).toHaveFocus()
    })

    it('page up clamps when target month is shorter', async () => {
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 3, 31),
        },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-3-31')
      currentDay.focus()

      await user.keyboard(kbd.PAGE_UP)

      expect(heading).toHaveTextContent('February 2024')
      expect(getByTestId('date-2-29')).toHaveFocus()
    })

    it('shift+page up moves a year back keeping day', async () => {
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 3, 15),
        },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-3-15')
      currentDay.focus()

      await user.keyboard('{Shift>}{PageUp}{/Shift}')

      expect(heading).toHaveTextContent('March 2023')
      expect(getByTestId('date-3-15')).toHaveFocus()
    })

    it('shift+page down moves a year forward keeping day', async () => {
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 3, 15),
        },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-3-15')
      currentDay.focus()

      await user.keyboard('{Shift>}{PageDown}{/Shift}')

      expect(heading).toHaveTextContent('March 2025')
      expect(getByTestId('date-3-15')).toHaveFocus()
    })

    it('shift year navigation clamps leap day when moving forward', async () => {
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 2, 29),
        },
      })

      const heading = getByTestId('heading')
      const leapDay = getByTestId('date-2-29')
      leapDay.focus()

      await user.keyboard('{Shift>}{PageDown}{/Shift}')

      expect(heading).toHaveTextContent('February 2025')
      expect(getByTestId('date-2-28')).toHaveFocus()
    })

    it('shift year navigation clamps leap day when moving backward', async () => {
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 2, 29),
        },
      })

      const heading = getByTestId('heading')
      const leapDay = getByTestId('date-2-29')
      leapDay.focus()

      await user.keyboard('{Shift>}{PageUp}{/Shift}')

      expect(heading).toHaveTextContent('February 2023')
      expect(getByTestId('date-2-28')).toHaveFocus()
    })

    it('page up respects minValue boundary', async () => {
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 1, 15),
          minValue: new Temporal.PlainDate(2024, 1, 5),
        },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-1-15')
      currentDay.focus()

      await user.keyboard(kbd.PAGE_UP)

      expect(heading).toHaveTextContent('January 2024')
      expect(getByTestId('date-1-5')).toHaveFocus()
    })

    it.each([
      ['has no time', new Temporal.PlainDate(2024, 2, 25)],
      ['has a different time', new Temporal.PlainDateTime(2024, 2, 25, 0, 0)],
    ])('page up keeps focus and the time when minValue %s', async (_, minValue) => {
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDateTime(2024, 3, 20, 10, 30),
          minValue,
        },
      })

      getByTestId('date-3-20').focus()
      await user.keyboard(kbd.PAGE_UP)

      expect(getByTestId('heading')).toHaveTextContent('February 2024')
      expect(getByTestId('date-2-25')).toHaveFocus()
      expect(getByTestId('date-2-25')).toHaveAttribute('data-value', '2024-02-25T10:30:00')
    })

    it('page down respects maxValue boundary', async () => {
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 1, 15),
          maxValue: new Temporal.PlainDate(2024, 1, 20),
        },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-1-15')
      currentDay.focus()

      await user.keyboard(kbd.PAGE_DOWN)

      expect(heading).toHaveTextContent('January 2024')
      expect(getByTestId('date-1-20')).toHaveFocus()
    })

    it('page up falls inward when clamped to unavailable minValue', async () => {
      // Set up a calendar where minValue is 20th, but the 20th is unavailable
      // When PageUp from Feb 15 targets Jan 15, which is < Jan 20 (minValue),
      // it gets clamped to Jan 20. Since Jan 20 is unavailable,
      // focus should fall to the next valid day (21st)
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 2, 15),
          minValue: new Temporal.PlainDate(2024, 1, 20),
          isDateUnavailable: (date: DateValue) => {
            // January 20th is unavailable
            return date.month === 1 && date.day === 20
          },
        },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-2-15')
      currentDay.focus()

      // PageUp from Feb 15 -> Jan 15, but minValue is Jan 20, so clamped to Jan 20
      // Jan 20 is unavailable, so focus should fall to Jan 21 (next valid)
      await user.keyboard(kbd.PAGE_UP)

      expect(heading).toHaveTextContent('January 2024')
      // Should land on the next available day after the clamped minValue
      expect(getByTestId('date-1-21')).toHaveFocus()
    })

    it('page down falls inward when clamped to unavailable maxValue', async () => {
      // Set up a calendar where maxValue is 5th, but the 5th is unavailable
      // When PageDown from Jan 15 targets Feb 15, which is > Feb 5 (maxValue),
      // it gets clamped to Feb 5. Since Feb 5 is unavailable,
      // focus should fall to the previous valid day (4th)
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 1, 15),
          maxValue: new Temporal.PlainDate(2024, 2, 5),
          isDateUnavailable: (date: DateValue) => {
            // February 5th is unavailable
            return date.month === 2 && date.day === 5
          },
        },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-1-15')
      currentDay.focus()

      // PageDown from Jan 15 -> Feb 15, but maxValue is Feb 5, so clamped to Feb 5
      // Feb 5 is unavailable, so focus should fall to Feb 4 (previous valid)
      await user.keyboard(kbd.PAGE_DOWN)

      expect(heading).toHaveTextContent('February 2024')
      // Should land on the previous available day before the clamped maxValue
      expect(getByTestId('date-2-4')).toHaveFocus()
    })

    it('page up falls inward when clamped to disabled minValue', async () => {
      // Same test but with disabled instead of unavailable
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 2, 15),
          minValue: new Temporal.PlainDate(2024, 1, 20),
          isDateDisabled: (date: DateValue) => {
            // January 20th is disabled
            return date.month === 1 && date.day === 20
          },
        },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-2-15')
      currentDay.focus()

      await user.keyboard(kbd.PAGE_UP)

      expect(heading).toHaveTextContent('January 2024')
      expect(getByTestId('date-1-21')).toHaveFocus()
    })

    it('page down falls inward when clamped to disabled maxValue', async () => {
      // Same test but with disabled instead of unavailable
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 1, 15),
          maxValue: new Temporal.PlainDate(2024, 2, 5),
          isDateDisabled: (date: DateValue) => {
            // February 5th is disabled
            return date.month === 2 && date.day === 5
          },
        },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-1-15')
      currentDay.focus()

      await user.keyboard(kbd.PAGE_DOWN)

      expect(heading).toHaveTextContent('February 2024')
      expect(getByTestId('date-2-4')).toHaveFocus()
    })

    it('page up terminates safely when entire boundary window is blocked', async () => {
      // Edge case: minValue equals maxValue and is unavailable - should not hang
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 2, 15),
          minValue: new Temporal.PlainDate(2024, 1, 10),
          maxValue: new Temporal.PlainDate(2024, 1, 10),
          isDateUnavailable: (date: DateValue) => {
            // January 10th is unavailable (the only date in range)
            return date.month === 1 && date.day === 10
          },
        },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-2-15')
      currentDay.focus()

      // Should terminate (a hang here would time out the test) and leave the view
      // unchanged rather than looping over the blocked window.
      await user.keyboard(kbd.PAGE_UP)

      expect(heading).toHaveTextContent('February 2024')
    })

    it('page down terminates safely when entire boundary window is blocked', async () => {
      // Edge case: maxValue equals minValue and is unavailable - should not hang
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 1, 15),
          minValue: new Temporal.PlainDate(2024, 1, 10),
          maxValue: new Temporal.PlainDate(2024, 1, 10),
          isDateUnavailable: (date: DateValue) => {
            // January 10th is unavailable (the only date in range)
            return date.month === 1 && date.day === 10
          },
        },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-1-15')
      currentDay.focus()

      // Should terminate (a hang here would time out the test) and leave the view
      // unchanged rather than looping over the blocked window.
      await user.keyboard(kbd.PAGE_DOWN)

      expect(heading).toHaveTextContent('January 2024')
    })

    it('home falls inward to the next available day when the week start is disabled', async () => {
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 1, 10),
          weekStartsOn: 0,
          isDateDisabled: (date: DateValue) => date.month === 1 && date.day === 7,
        },
      })

      const midWeekDay = getByTestId('date-1-10')
      midWeekDay.focus()
      await user.keyboard(kbd.HOME)

      // Week start (Jan 7) is disabled, so focus stays within the week and moves
      // forward to Jan 8 rather than spilling into the previous week.
      expect(getByTestId('date-1-8')).toHaveFocus()
    })

    it('end falls inward to the previous available day when the week end is disabled', async () => {
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new Temporal.PlainDate(2024, 1, 10),
          weekStartsOn: 0,
          isDateDisabled: (date: DateValue) => date.month === 1 && date.day === 13,
        },
      })

      const midWeekDay = getByTestId('date-1-10')
      midWeekDay.focus()
      await user.keyboard(kbd.END)

      // Week end (Jan 13) is disabled, so focus stays within the week and moves
      // back to Jan 12 rather than spilling into the next week.
      expect(getByTestId('date-1-12')).toHaveFocus()
    })
  })
})

describe('numberOfMonths > 1', () => {
  it.each([
    ['en', 'January - February 2026', 'December 2025 - January 2026'],
    ['de', 'Januar - Februar 2026', 'Dezember 2025 - Januar 2026'],
    ['es', 'enero - febrero de 2026', 'diciembre de 2025 - enero de 2026'],
    ['el', 'Ιανουάριος - Φεβρουάριος 2026', 'Δεκέμβριος 2025 - Ιανουάριος 2026'],
    ['hu', '2026. január - február', '2025. december - 2026. január'],
    ['ja', '2026年1月 - 2月', '2025年12月 - 2026年1月'],
    ['ko', '2026년 1월 - 2월', '2025년 12월 - 2026년 1월'],
    ['zh-CN', '2026年1月 - 2月', '2025年12月 - 2026年1月'],
  ])('writes the months and the year of the heading in the order of the locale: %s', (locale, sameYear, twoYears) => {
    const january = setup({ calendarProps: { placeholder: new Temporal.PlainDate(2026, 1, 1), numberOfMonths: 2, locale } })
    expect(january.getByTestId('heading')).toHaveTextContent(sameYear)
    january.unmount()

    const december = setup({ calendarProps: { placeholder: new Temporal.PlainDate(2025, 12, 1), numberOfMonths: 2, locale } })
    expect(december.getByTestId('heading')).toHaveTextContent(twoYears)
  })

  // These calendars name their years, so the formatted date has no `year` part.
  it('compares the named years of the Chinese calendar in the heading', () => {
    const placeholder = (date: string) => Temporal.PlainDate.from(date).withCalendar('chinese')
    const twoYears = setup({ calendarProps: { placeholder: placeholder('2026-01-20'), numberOfMonths: 2, locale: 'zh-CN' } })
    expect(twoYears.getByTestId('heading')).toHaveTextContent('2025乙巳年腊月 - 2026丙午年正月')
    twoYears.unmount()

    const sameYear = setup({ calendarProps: { placeholder: placeholder('2026-02-20'), numberOfMonths: 2, locale: 'zh-CN' } })
    expect(sameYear.getByTestId('heading')).toHaveTextContent('2026丙午年正月 - 二月')
  })

  it('writes both years of the heading in the time zone of a ZonedDateTime', () => {
    // 31 December in Los Angeles, already 1 January in every zone ahead of it.
    const placeholder = Temporal.ZonedDateTime.from('2025-12-31T23:30[America/Los_Angeles]')
    const { getByTestId } = setup({ calendarProps: { placeholder, numberOfMonths: 2, locale: 'en' } })
    expect(getByTestId('heading')).toHaveTextContent('December 2025 - January 2026')
  })

  it('handles maxValue correctly using arrow keys', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        defaultPlaceholder: calendarDate,
        numberOfMonths: 2,
        maxValue: new Temporal.PlainDate(1980, 3, 15),
      },
    })

    const lastDayOfMonth = getByTestId('date-1-2-29')
    lastDayOfMonth.focus()
    expect(lastDayOfMonth).toHaveFocus()

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January - February 1980')

    await user.keyboard(kbd.ARROW_RIGHT)
    expect(getByTestId('date-1-3-1')).toHaveFocus()
    await user.keyboard(kbd.ARROW_LEFT)
    expect(getByTestId('date-0-2-29')).toHaveFocus()
  })

  it('handles minValue correctly using arrow keys', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        defaultPlaceholder: calendarDate,
        numberOfMonths: 2,
        minValue: new Temporal.PlainDate(1979, 12, 15),
      },
    })

    const firstDayOfMonth = getByTestId('date-0-1-1')
    firstDayOfMonth.focus()
    expect(firstDayOfMonth).toHaveFocus()

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January - February 1980')

    await user.keyboard(kbd.ARROW_LEFT)
    expect(getByTestId('date-0-12-31')).toHaveFocus()
    await user.keyboard(kbd.ARROW_RIGHT)
    expect(getByTestId('date-1-1-1')).toHaveFocus()
  })
  it('end moves focus to the in-month day, not the outside-view copy in the previous grid', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        placeholder: new Temporal.PlainDate(2025, 9, 1),
        numberOfMonths: 2,
        weekStartsOn: 0,
      },
    })

    getByTestId('date-0-9-30').focus()
    await user.keyboard(kbd.END)
    expect(getByTestId('date-1-10-4')).toHaveFocus()
  })

  it('end moves focus to the in-month day when `disableDaysOutsideCurrentView` is set', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        placeholder: new Temporal.PlainDate(2025, 9, 1),
        numberOfMonths: 2,
        weekStartsOn: 0,
        disableDaysOutsideCurrentView: true,
      },
    })

    getByTestId('date-0-9-30').focus()
    await user.keyboard(kbd.END)
    expect(getByTestId('date-1-10-4')).toHaveFocus()
  })
})

describe('calendar - `multiple`', () => {
  it('handles default value when `value` prop is provided - `CalendarDate[]`', async () => {
    const d1 = new Temporal.PlainDate(1980, 1, 2)
    const d2 = new Temporal.PlainDate(1980, 1, 5)

    const { calendar } = setupMulti({
      calendarProps: { modelValue: [d1, d2] },
    } as { calendarProps: CalendarRootProps & { multiple: true } })

    const selectedDays = getSelectedDays(calendar)
    expect(selectedDays.length).toBe(2)
    expect(selectedDays[0]).toHaveTextContent(String(d1.day))
    expect(selectedDays[1]).toHaveTextContent(String(d2.day))
  })

  it('handles default value when `value` prop is provided - `CalendarDateTime[]`', async () => {
    const d1 = new Temporal.PlainDateTime(1980, 1, 2)
    const d2 = new Temporal.PlainDateTime(1980, 1, 5)

    const { calendar } = setupMulti({
      calendarProps: { modelValue: [d1, d2] },
    } as { calendarProps: CalendarRootProps & { multiple: true } })

    const selectedDays = getSelectedDays(calendar)
    expect(selectedDays.length).toBe(2)
    expect(selectedDays[0]).toHaveTextContent(String(d1.day))
    expect(selectedDays[1]).toHaveTextContent(String(d2.day))
  })

  it('handles default value when `value` prop is provided - `ZonedDateTime[]`', async () => {
    const d1 = new Temporal.PlainDateTime(1980, 1, 2).toZonedDateTime('America/New_York')
    const d2 = new Temporal.PlainDateTime(1980, 1, 5).toZonedDateTime('America/New_York')

    const { calendar } = setupMulti({
      calendarProps: { modelValue: [d1, d2] },
    } as { calendarProps: CalendarRootProps & { multiple: true } })

    const selectedDays = getSelectedDays(calendar)
    expect(selectedDays.length).toBe(2)
    expect(selectedDays[0]).toHaveTextContent(String(d1.day))
    expect(selectedDays[1]).toHaveTextContent(String(d2.day))
  })

  it('sets placeholder to last value in `value` prop', async () => {
    const d1 = new Temporal.PlainDate(1980, 1, 2)
    const d2 = new Temporal.PlainDate(1980, 5, 5)

    const { calendar, rerender, getByTestId } = setupMulti({
      calendarProps: { modelValue: [d1, d2] } as CalendarRootProps & { multiple: true },
      emits: { 'onUpdate:modelValue': (data: DateValue[]) => rerender({ modelValue: data }) },
    })

    const heading = getByTestId('heading')
    const selectedDays = getSelectedDays(calendar)
    expect(selectedDays.length).toBe(1)
    expect(heading).toHaveTextContent('May 1980')
  })

  it('keeps the visible month when multiple modelValue is a new array for the same days', async () => {
    const dates = [new Temporal.PlainDate(1980, 1, 2), new Temporal.PlainDate(1980, 5, 5)]
    const { getByTestId, user, rerender } = setupMulti({
      calendarProps: { modelValue: dates } as CalendarRootProps & { multiple: true },
    })
    const heading = getByTestId('heading')

    expect(heading).toHaveTextContent('May 1980')
    await user.click(getByTestId('next-button'))
    expect(heading).toHaveTextContent('June 1980')

    await rerender({ calendarProps: { modelValue: dates.map(date => date), multiple: true } })

    expect(heading).toHaveTextContent('June 1980')
  })

  it('allows deselection', async () => {
    const d1 = new Temporal.PlainDate(1980, 1, 2)
    const d2 = new Temporal.PlainDate(1980, 1, 5)
    const { calendar, user, rerender } = setupMulti({
      calendarProps: { modelValue: [d1, d2] } as CalendarRootProps & { multiple: true },
      emits: { 'onUpdate:modelValue': (data: DateValue[]) => rerender({ modelValue: data }) },
    })

    const selectedDays = getSelectedDays(calendar)
    expect(selectedDays.length).toBe(2)
    await user.click(selectedDays[0])
    const newSelectedDays = getSelectedDays(calendar)
    expect(newSelectedDays.length).toBe(1)
  })

  it('prevents deselection when only one date is selected and `preventDeselect` is `true`', async () => {
    const d1 = new Temporal.PlainDate(1980, 1, 2)

    const { calendar, user } = setupMulti({
      calendarProps: {
        modelValue: [d1],
        preventDeselect: true,
      },
    } as { calendarProps: CalendarRootProps & { multiple: true } })
    const selectedDays = getSelectedDays(calendar)
    await user.click(selectedDays[0])
    const selectedDays2 = getSelectedDays(calendar)
    expect(selectedDays2.length).toBe(1)
    await user.click(selectedDays2[0])
    expect(getSelectedDays(calendar).length).toBe(1)
  })
})

describe('calendar - edge cases', () => {
  it('handles february correctly using arrow keys', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        defaultPlaceholder: edgeCaseCalendarDate,
        numberOfMonths: 2,
      },
    })

    const lastDayOfMonth = getByTestId('date-1-2-28')
    lastDayOfMonth.focus()
    expect(lastDayOfMonth).toHaveFocus()

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January - February 2025')

    await user.keyboard(kbd.ARROW_RIGHT)
    expect(getByTestId('date-1-3-1')).toHaveFocus()
    await user.keyboard(kbd.ARROW_LEFT)
    expect(getByTestId('date-0-2-28')).toHaveFocus()
  })

  it('handles multiple number of months properly', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        defaultPlaceholder: edgeCaseCalendarDate,
        numberOfMonths: 4,
      },
    })

    const lastDayOfMonth = getByTestId('date-3-4-30')
    lastDayOfMonth.focus()
    expect(lastDayOfMonth).toHaveFocus()

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January - April 2025')

    await user.keyboard(kbd.ARROW_RIGHT)
    expect(getByTestId('heading')).toHaveTextContent('February - May 2025')
    expect(getByTestId('date-3-5-1')).toHaveFocus()

    const firstDayOfMonth = getByTestId('date-0-2-1')
    firstDayOfMonth.focus()
    expect(firstDayOfMonth).toHaveFocus()

    await user.keyboard(kbd.ARROW_LEFT)
    expect(getByTestId('date-0-1-31')).toHaveFocus()
  })

  it('handles initial focus when no date is selected and today is out of view', async () => {
    const { calendar, getByTestId } = setup({
      calendarProps: { defaultPlaceholder: edgeCaseCalendarDate },
    })

    expect(calendar.querySelector('[data-selected]')).toBeNull()
    expect(calendar.querySelector('[data-today]')).toBeNull()

    handleCalendarInitialFocus(calendar)

    expect(getByTestId('date-1-1')).toHaveFocus()
  })
})

const ButtonCell = defineComponent({
  setup(_, { slots }) {
    return () => h('button', { type: 'button' }, slots.default?.())
  },
})

describe('calendar - tabindex states', () => {
  it('sets tabindex to 0 for focused date', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        modelValue: calendarDate,
      },
    })

    const focusedDay = getByTestId('date-1-20')
    expect(focusedDay).toHaveAttribute('tabindex', '0')
  })

  it('sets tabindex to -1 for non-focused dates in current view', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        modelValue: calendarDate,
      },
    })

    const nonFocusedDay = getByTestId('date-1-15')
    expect(nonFocusedDay).toHaveAttribute('tabindex', '-1')
  })

  it('sets tabindex to undefined for dates outside current view', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        modelValue: calendarDate,
      },
    })

    const outsideViewDay = getByTestId('date-12-31')
    expect(outsideViewDay).not.toHaveAttribute('tabindex')
  })

  it('sets tabindex to undefined for disabled dates', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        modelValue: calendarDate,
        isDateDisabled: (date: DateValue) => date.day === 15,
      },
    })

    const disabledDay = getByTestId('date-1-15')
    expect(disabledDay).not.toHaveAttribute('tabindex')
  })

  it('sets tabindex to undefined for dates outside visible view', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        modelValue: calendarDate,
        numberOfMonths: 1,
      },
    })

    // Dates outside visible view have data-outside-visible-view
    const outsideVisibleDay = getByTestId('date-0-12-30')
    expect(outsideVisibleDay).toHaveAttribute('data-outside-visible-view')
    expect(outsideVisibleDay).not.toHaveAttribute('tabindex')
  })

  it('sets tabindex to 0 for first can tab selected date when has modelValue', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        modelValue: calendarDate,
        minValue: new Temporal.PlainDate(1980, 1, 15),
        maxValue: new Temporal.PlainDate(1980, 1, 19),
      },
    })

    const firstCanTabSelectedDate = getByTestId('date-1-15')
    expect(firstCanTabSelectedDate).toHaveAttribute('tabindex', '0')
  })

  it('sets tabindex to 0 for first can tab selected date', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        placeholder: calendarDate,
        maxValue: new Temporal.PlainDate(1980, 1, 19),
      },
    })

    const firstCanTabSelectedDate = getByTestId('date-1-1')
    expect(firstCanTabSelectedDate).toHaveAttribute('tabindex', '0')
  })

  it('sets tabindex to -1 for disabled and outside view dates when rendered as a button', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        modelValue: calendarDate,
        isDateDisabled: (date: DateValue) => date.day === 15,
      },
      triggerAs: 'button',
    })

    expect(getByTestId('date-1-15')).toHaveAttribute('tabindex', '-1')
    expect(getByTestId('date-12-31')).toHaveAttribute('tabindex', '-1')
  })

  it('sets tabindex to -1 for disabled and outside view dates when rendered as a component', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        modelValue: calendarDate,
        isDateDisabled: (date: DateValue) => date.day === 15,
      },
      triggerAs: ButtonCell,
    })

    expect(getByTestId('date-1-15').tagName).toBe('BUTTON')
    expect(getByTestId('date-1-15')).toHaveAttribute('tabindex', '-1')
    expect(getByTestId('date-12-31')).toHaveAttribute('tabindex', '-1')
  })

  it('omits tabindex on disabled and outside view dates rendered as the default div', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        modelValue: calendarDate,
        isDateDisabled: (date: DateValue) => date.day === 15,
      },
    })

    expect(getByTestId('date-1-15')).not.toHaveAttribute('tabindex')
    expect(getByTestId('date-12-31')).not.toHaveAttribute('tabindex')
  })

  it('sets tabindex to -1 for disabled and outside view dates when rendered as a child button', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        modelValue: calendarDate,
        isDateDisabled: (date: DateValue) => date.day === 15,
      },
      triggerAsChild: true,
    })

    expect(getByTestId('date-1-15').tagName).toBe('BUTTON')
    expect(getByTestId('date-1-15')).toHaveAttribute('tabindex', '-1')
    expect(getByTestId('date-12-31')).toHaveAttribute('tabindex', '-1')
  })
})

describe('temporal values', () => {
  it('renders and selects in the value\'s calendar system', async () => {
    const onUpdate = vi.fn()
    // Month 7 of the leap year 5784 is Adar II.
    const adarII = Temporal.PlainDate.from({ calendar: 'hebrew', year: 5784, month: 7, day: 1 })
    const { getByTestId, user, calendar } = setup({ calendarProps: { modelValue: adarII, locale: 'en-US' }, emits: { 'onUpdate:modelValue': onUpdate } })
    expect(getByTestId('heading')).toHaveTextContent('Adar II 5784')

    // `data-value` is the ISO date; the cell shows the Hebrew day.
    expect(calendar.querySelector('[data-value="2024-03-11"]')).toHaveTextContent('1')
    await user.click(calendar.querySelector<HTMLElement>('[data-value="2024-03-12"]')!)
    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalled())
    const selected = onUpdate.mock.lastCall![0] as Temporal.PlainDate
    expect(selected.calendarId).toBe('hebrew')
    expect([selected.monthCode, selected.day]).toEqual(['M06', 2])

    await user.click(getByTestId('next-button'))
    expect(getByTestId('heading')).toHaveTextContent('Nisan 5784')
  })

  it('keeps the zone and wall-clock time of a ZonedDateTime across a DST change', async () => {
    const onUpdate = vi.fn()
    const value = Temporal.ZonedDateTime.from('2024-03-01T09:15[America/Los_Angeles]')
    const { user, calendar } = setup({ calendarProps: { modelValue: value }, emits: { 'onUpdate:modelValue': onUpdate } })

    // Clocks in Los Angeles spring forward on 2024-03-10. A zoned cell's
    // `data-value` is the full ZonedDateTime string.
    const cell = calendar.querySelector<HTMLElement>('[data-value^="2024-03-10T"]')!
    expect(cell).toHaveAttribute('data-value', '2024-03-10T09:15:00-07:00[America/Los_Angeles]')
    await user.click(cell)
    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalled())
    const selected = onUpdate.mock.lastCall![0] as Temporal.ZonedDateTime
    expect(selected.toString()).toBe('2024-03-10T09:15:00-07:00[America/Los_Angeles]')
  })

  it('throws a descriptive error in development when Temporal is missing', () => {
    const temporal = globalThis.Temporal
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      // @ts-expect-error simulate a runtime without Temporal and without a polyfill
      delete globalThis.Temporal
      expect(() => render(Calendar)).toThrow(/need the Temporal API/)
    }
    finally {
      globalThis.Temporal = temporal
      warn.mockRestore()
    }
  })
})

describe('temporal regressions (#3088 review)', () => {
  it('names the months of an ISO value in the Gregorian calendar, whatever the locale\'s default calendar', () => {
    // fa-IR defaults to the Persian calendar and th-TH to the Buddhist one; an
    // ISO grid of December 2024 must still be headed "December 2024".
    const december = Temporal.PlainDate.from('2024-12-15')
    const persian = setup({ calendarProps: { placeholder: december, locale: 'fa-IR' } })
    expect(persian.getByTestId('heading')).toHaveTextContent('دسامبر')
    persian.unmount()

    const thai = setup({ calendarProps: { placeholder: december, locale: 'th-TH' } })
    expect(thai.getByTestId('heading')).toHaveTextContent('ธันวาคม 2024')
  })

  it('mounts without a value with a polyfill that only knows the ISO and Gregorian calendars', () => {
    const temporal = globalThis.Temporal
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      globalThis.Temporal = BasicTemporal as unknown as typeof Temporal
      for (const locale of ['th-TH', 'fa-IR', 'ja-JP-u-ca-japanese']) {
        const { calendar, unmount } = setup({ calendarProps: { locale } })
        expect(calendar.querySelector('[data-value]')).toBeTruthy()
        unmount()
      }
    }
    finally {
      globalThis.Temporal = temporal
      warn.mockRestore()
    }
  })
})

describe('calendar - numeric keypad', () => {
  it('selects a date with the numeric keypad Enter', async () => {
    const { getByTestId, calendar } = setup({ calendarProps: { placeholder: new Temporal.PlainDate(1980, 1, 20) } })
    const cell = getByTestId('date-1-2')
    cell.focus()

    await fireEvent.keyDown(cell, { key: 'Enter', code: 'NumpadEnter' })

    expect(getSelectedDay(calendar)).toHaveTextContent('2')
  })

  // Without NumLock the keypad sends the navigation keys with a `Numpad*` code.
  it('moves focus with the numeric keypad arrows', async () => {
    const { getByTestId } = setup({ calendarProps: { placeholder: new Temporal.PlainDate(1980, 1, 20) } })
    const cell = getByTestId('date-1-2')
    cell.focus()

    await fireEvent.keyDown(cell, { key: 'ArrowRight', code: 'Numpad6' })

    expect(getByTestId('date-1-3')).toHaveFocus()
  })

  it('moves to the week end with the numeric keypad End', async () => {
    const { getByTestId } = setup({ calendarProps: { placeholder: new Temporal.PlainDate(1980, 1, 20) } })
    const cell = getByTestId('date-1-2')
    cell.focus()

    await fireEvent.keyDown(cell, { key: 'End', code: 'Numpad1' })

    expect(getByTestId('date-1-5')).toHaveFocus()
  })
})
