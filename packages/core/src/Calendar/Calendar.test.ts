import type { DateValue } from '@internationalized/date'
import type { Component } from 'vue'
import type { CalendarRootEmits, CalendarRootProps } from './CalendarRoot.vue'
import type { DateRange } from '@/shared'
import { CalendarDate, CalendarDateTime, toZoned } from '@internationalized/date'
import userEvent from '@testing-library/user-event'
import { fireEvent, render } from '@testing-library/vue'
import { describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, h, nextTick, shallowReactive } from 'vue'
import { useTestKbd } from '@/shared'
import { handleCalendarInitialFocus } from '@/shared/date'
import Calendar from './story/_Calendar.vue'
import CalendarMultiple from './story/_CalendarMultiple.vue'

const calendarDate = new CalendarDate(1980, 1, 20)
const edgeCaseCalendarDate = new CalendarDate(2025, 1, 1)
const calendarDateTime = new CalendarDateTime(1980, 1, 20, 12, 30, 0, 0)
const zonedDateTime = toZoned(calendarDateTime, 'America/New_York')

const narrowWeekdays = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const shortWeekdays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const longWeekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const kbd = useTestKbd()

function setup<S extends 'day' | 'week' = 'day', M extends boolean = S extends 'week' ? false : boolean>(props: { calendarProps?: CalendarRootProps<S, M>, emits?: { 'onUpdate:modelValue'?: (...args: CalendarRootEmits<S, M>['update:modelValue']) => void }, triggerAs?: string | Component, triggerAsChild?: boolean } = {}) {
  const user = userEvent.setup()
  const returned = render(Calendar<S, M>, { props })
  const calendar = returned.getByTestId('calendar')
  expect(calendar).toBeVisible()
  return { ...returned, user, calendar }
}

function setupMulti(props: { calendarProps?: CalendarRootProps, emits?: { 'onUpdate:modelValue'?: (data: DateValue[]) => void } } = { }) {
  const user = userEvent.setup()
  const returned = render(CalendarMultiple, { props: { ...props, multiple: true } })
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
    const selected = new CalendarDate(1980, 1, 20)
    const { getByTestId, user, rerender } = setup({ calendarProps: { modelValue: selected } })
    const heading = getByTestId('heading')

    expect(heading).toHaveTextContent('January 1980')
    await user.click(getByTestId('next-button'))
    expect(heading).toHaveTextContent('February 1980')

    await rerender({ calendarProps: { modelValue: selected.copy() } })

    expect(heading).toHaveTextContent('February 1980')
  })

  it('moves the visible month when the selected day changes', async () => {
    const { getByTestId, user, rerender } = setup({ calendarProps: { modelValue: new CalendarDate(1980, 1, 20) } })

    await user.click(getByTestId('next-button'))
    expect(getByTestId('heading')).toHaveTextContent('February 1980')

    await rerender({ calendarProps: { modelValue: new CalendarDate(1980, 9, 23) } })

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
    const { user, calendar, rerender } = setup({ calendarProps: { modelValue: calendarDate }, emits: { 'onUpdate:modelValue': data => rerender({ modelValue: data }) } })

    const selectedDay = getSelectedDay(calendar)

    expect(selectedDay).toHaveTextContent(String(calendarDate.day))

    await user.click(selectedDay)

    const newSelectedDay = getSelectedDay(calendar)

    expect(newSelectedDay).not.toBeInTheDocument()
  })

  it.each([kbd.ENTER, kbd.SPACE])('allows deselection with %s key', async (key) => {
    const { user, calendar, rerender } = setup({
      calendarProps: { modelValue: calendarDate },
      emits: { 'onUpdate:modelValue': data => rerender({ modelValue: data }) },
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

    const newDate = zonedDateTime.set({ day: 2 })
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

    const newDate = zonedDateTime.set({ day: 2 })
    const selectedDay = getSelectedDay(calendar)
    expect(selectedDay).toHaveTextContent(String(newDate.day))
  })

  it('displays multiple months when `numberOfMonths` is greater than 1', async () => {
    const { getByTestId, calendar, user } = setup({ calendarProps: { modelValue: calendarDateTime, numberOfMonths: 2 } })

    const selectedDay = getSelectedDay(calendar)
    expect(selectedDay).toHaveTextContent(String(calendarDateTime.day))

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January - February 1980')

    const firstMonthDayDateStr = calendarDateTime.set({ day: 12 }).toString()
    const firstMonthDay = getByTestId('date-0-1-12')
    expect(firstMonthDay).toHaveTextContent('12')
    expect(firstMonthDay).toHaveAttribute('data-value', firstMonthDayDateStr)

    const secondMonthDay = getByTestId('date-1-2-15')
    const secondMonthDayDateStr = calendarDateTime.set({ day: 15, month: 2 }).toString()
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

    const firstMonthDayDateStr = calendarDateTime.set({ day: 12 }).toString()
    const firstMonthDay = getByTestId('date-0-1-12')
    expect(firstMonthDay).toHaveTextContent('12')
    expect(firstMonthDay).toHaveAttribute('data-value', firstMonthDayDateStr)

    const secondMonthDay = getByTestId('date-1-2-15')
    const secondMonthDayDateStr = calendarDateTime.set({ day: 15, month: 2 }).toString()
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

    const firstMonthDayDateStr = calendarDateTime.set({ day: 12 }).toString()
    const firstMonthDay = getByTestId('date-0-1-12')
    expect(firstMonthDay).toHaveTextContent('12')
    expect(firstMonthDay).toHaveAttribute('data-value', firstMonthDayDateStr)

    const secondMonthDay = getByTestId('date-1-2-15')
    const secondMonthDayDateStr = calendarDateTime.set({ day: 15, month: 2 }).toString()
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
    const calendarDate = new CalendarDate(2024, 8, 1)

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
        minValue: new CalendarDate(1979, 11, 25),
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
        maxValue: new CalendarDate(1980, 3, 25),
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
        maxValue: new CalendarDate(1980, 3, 31),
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
        minValue: new CalendarDate(1979, 12, 1),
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

  it('follows date matchers that are replaced after mount', async () => {
    const onChange = vi.fn()
    const props = { placeholder: calendarDate }
    const { getByTestId, rerender, user } = setup({ calendarProps: props, emits: { 'onUpdate:modelValue': onChange } })
    const disabledDay = getByTestId('date-1-3')
    const unavailableDay = getByTestId('date-1-4')

    await rerender({ calendarProps: {
      ...props,
      isDateDisabled: (date: DateValue) => date.day === 3,
      isDateUnavailable: (date: DateValue) => date.day === 4,
    } })
    expect(disabledDay).toHaveAttribute('data-disabled')
    expect(unavailableDay).toHaveAttribute('data-unavailable')
    await user.click(disabledDay)
    await user.click(unavailableDay)
    expect(onChange).not.toHaveBeenCalled()

    await rerender({ calendarProps: props })
    expect(disabledDay).not.toHaveAttribute('data-disabled')
    expect(unavailableDay).not.toHaveAttribute('data-unavailable')
    await user.click(disabledDay)
    expect(onChange).toHaveBeenCalledWith(calendarDate.set({ day: 3 }))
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
        maxValue: new CalendarDate(1980, 2, 15),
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
        minValue: new CalendarDate(1979, 12, 15),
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
          placeholder: new CalendarDate(2024, 1, 10),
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
          placeholder: new CalendarDate(2024, 1, 10),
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
          placeholder: new CalendarDate(2021, 1, 1),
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
          placeholder: new CalendarDate(2021, 1, 31),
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
          placeholder: new CalendarDate(2024, 1, 10),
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
          placeholder: new CalendarDate(2024, 1, 10),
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
          placeholder: new CalendarDate(2024, 2, 15),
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
          placeholder: new CalendarDate(2024, 1, 15),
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
          placeholder: new CalendarDate(2024, 3, 31),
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
          placeholder: new CalendarDate(2024, 3, 15),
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
          placeholder: new CalendarDate(2024, 3, 15),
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
          placeholder: new CalendarDate(2024, 2, 29),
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
          placeholder: new CalendarDate(2024, 2, 29),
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
          placeholder: new CalendarDate(2024, 1, 15),
          minValue: new CalendarDate(2024, 1, 5),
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
      ['has no time', new CalendarDate(2024, 2, 25)],
      ['has a different time', new CalendarDateTime(2024, 2, 25, 0, 0)],
    ])('page up keeps focus and the time when minValue %s', async (_, minValue) => {
      const { getByTestId, user } = setup({
        calendarProps: {
          placeholder: new CalendarDateTime(2024, 3, 20, 10, 30),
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
          placeholder: new CalendarDate(2024, 1, 15),
          maxValue: new CalendarDate(2024, 1, 20),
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
          placeholder: new CalendarDate(2024, 2, 15),
          minValue: new CalendarDate(2024, 1, 20),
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
          placeholder: new CalendarDate(2024, 1, 15),
          maxValue: new CalendarDate(2024, 2, 5),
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
          placeholder: new CalendarDate(2024, 2, 15),
          minValue: new CalendarDate(2024, 1, 20),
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
          placeholder: new CalendarDate(2024, 1, 15),
          maxValue: new CalendarDate(2024, 2, 5),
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
          placeholder: new CalendarDate(2024, 2, 15),
          minValue: new CalendarDate(2024, 1, 10),
          maxValue: new CalendarDate(2024, 1, 10),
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
          placeholder: new CalendarDate(2024, 1, 15),
          minValue: new CalendarDate(2024, 1, 10),
          maxValue: new CalendarDate(2024, 1, 10),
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
          placeholder: new CalendarDate(2024, 1, 10),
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
          placeholder: new CalendarDate(2024, 1, 10),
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
  it('handles maxValue correctly using arrow keys', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        defaultPlaceholder: calendarDate,
        numberOfMonths: 2,
        maxValue: new CalendarDate(1980, 3, 15),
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
        minValue: new CalendarDate(1979, 12, 15),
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
        placeholder: new CalendarDate(2025, 9, 1),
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
        placeholder: new CalendarDate(2025, 9, 1),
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

describe('calendar - week selection', () => {
  function getInMonthDay(calendar: HTMLElement, date: string) {
    return calendar.querySelector<HTMLElement>(`[data-value="${date}"]:not([data-outside-view])`)!
  }

  const crossMonthWeek = { start: new CalendarDate(2025, 1, 27), end: new CalendarDate(2025, 2, 2) }

  it.each(['click', kbd.ENTER, kbd.SPACE])('selects the same week from either displayed month with %s', async (action) => {
    const update = vi.fn()
    const { calendar, getByTestId, user } = setup({
      calendarProps: {
        selectionMode: 'week',
        defaultPlaceholder: edgeCaseCalendarDate,
        locale: 'en-US',
        weekStartsOn: 1,
        numberOfMonths: 2,
        disableDaysOutsideCurrentView: true,
      },
      emits: { 'onUpdate:modelValue': update },
    })

    if (action === 'click') {
      await user.click(getInMonthDay(calendar, '2025-01-31'))
    }
    else {
      const februaryDay = getInMonthDay(calendar, '2025-02-01')
      februaryDay.focus()
      await user.keyboard(action)
      expect(februaryDay).toHaveFocus()
    }

    expect(update).toHaveBeenCalledExactlyOnceWith(crossMonthWeek)
    expect(getByTestId('heading')).toHaveTextContent('January - February 2025')
    const selectedDays = getSelectedDays(calendar).filter(day => !day.hasAttribute('data-outside-view'))
    expect(selectedDays.map(day => day.getAttribute('data-value'))).toEqual([
      '2025-01-27',
      '2025-01-28',
      '2025-01-29',
      '2025-01-30',
      '2025-01-31',
      '2025-02-01',
      '2025-02-02',
    ])
    expect(getInMonthDay(calendar, '2025-02-01').closest('[role="gridcell"]')).toHaveAttribute('aria-selected', 'true')
    expect(getInMonthDay(calendar, '2025-02-01').closest('[role="gridcell"]')).toHaveAttribute('aria-disabled', 'false')
  })

  it('disables a partial week at the edge of the displayed months', async () => {
    const update = vi.fn()
    const { calendar, user } = setup({
      calendarProps: {
        selectionMode: 'week',
        defaultPlaceholder: edgeCaseCalendarDate,
        locale: 'en-GB',
        disableDaysOutsideCurrentView: true,
      },
      emits: { 'onUpdate:modelValue': update },
    })

    const blockedDay = getInMonthDay(calendar, '2025-01-02')
    expect(blockedDay).toHaveAttribute('aria-disabled', 'true')
    expect(getInMonthDay(calendar, '2025-01-06')).toHaveAttribute('tabindex', '0')
    await user.click(blockedDay)
    await user.click(getInMonthDay(calendar, '2025-01-31'))
    expect(update).not.toHaveBeenCalled()

    await user.click(getInMonthDay(calendar, '2025-01-09'))
    expect(update).toHaveBeenCalledExactlyOnceWith({
      start: new CalendarDate(2025, 1, 6),
      end: new CalendarDate(2025, 1, 12),
    })
  })

  const blockedWeekOptions: CalendarRootProps<'week'>[] = [
    { minValue: new CalendarDate(2025, 1, 7) },
    { maxValue: new CalendarDate(2025, 1, 11) },
    { isDateDisabled: date => date.day === 7 },
    { isDateUnavailable: date => date.day === 7 },
  ]

  it.each(blockedWeekOptions)('blocks the whole week when one day is restricted by %o', async (options) => {
    const update = vi.fn()
    const { calendar, user } = setup({
      calendarProps: {
        selectionMode: 'week',
        defaultPlaceholder: edgeCaseCalendarDate,
        locale: 'en-GB',
        ...options,
      },
      emits: { 'onUpdate:modelValue': update },
    })

    const day = getInMonthDay(calendar, '2025-01-09')
    expect(day).toHaveAttribute('aria-disabled', 'true')
    await user.click(day)
    expect(update).not.toHaveBeenCalled()
  })

  it('gives the first complete week a tab stop when a minimum date falls midweek', async () => {
    const { calendar, user } = setup({
      calendarProps: {
        selectionMode: 'week',
        defaultPlaceholder: edgeCaseCalendarDate,
        minValue: new CalendarDate(2025, 1, 7),
        locale: 'en-GB',
      },
    })

    const firstEligibleDay = getInMonthDay(calendar, '2025-01-13')
    expect(firstEligibleDay).toHaveAttribute('tabindex', '0')
    firstEligibleDay.focus()
    await user.keyboard(kbd.ENTER)
    expect(getSelectedDays(calendar)).toHaveLength(7)
  })

  it('selects a week across the edge of the view when outside days are enabled', async () => {
    const update = vi.fn()
    const { calendar, user, getByTestId } = setup({
      calendarProps: { selectionMode: 'week', defaultPlaceholder: edgeCaseCalendarDate, locale: 'en-GB' },
      emits: { 'onUpdate:modelValue': update },
    })

    await user.click(getInMonthDay(calendar, '2025-01-02'))

    expect(update).toHaveBeenCalledExactlyOnceWith({
      start: new CalendarDate(2024, 12, 30),
      end: new CalendarDate(2025, 1, 5),
    })
    expect(getByTestId('heading')).toHaveTextContent('January 2025')
  })

  it.each([false, true])('handles activating the selected week with preventDeselect=%s', async (preventDeselect) => {
    const update = vi.fn()
    const { calendar, user } = setup({
      calendarProps: {
        selectionMode: 'week',
        defaultValue: crossMonthWeek,
        weekStartsOn: 1,
        preventDeselect,
      },
      emits: { 'onUpdate:modelValue': update },
    })

    const day = getInMonthDay(calendar, '2025-01-30')
    expect(day).toHaveAttribute('data-selected')
    await user.click(day)

    if (preventDeselect) {
      expect(day).toHaveAttribute('data-selected')
      expect(update).not.toHaveBeenCalled()
    }
    else {
      expect(day).not.toHaveAttribute('data-selected')
      expect(update).toHaveBeenCalledExactlyOnceWith(null)
    }
  })

  it('allows replacing and clearing a controlled week', async () => {
    const calendarProps = { selectionMode: 'week', defaultPlaceholder: edgeCaseCalendarDate, locale: 'en-GB' } as const
    const update = vi.fn<(value: DateRange | null) => void>()
    const { calendar, rerender, user } = setup({
      calendarProps: { ...calendarProps, modelValue: null },
      emits: { 'onUpdate:modelValue': update },
    })
    update.mockImplementation((value) => {
      void rerender({ calendarProps: { ...calendarProps, modelValue: value } })
    })
    const firstWeek = getInMonthDay(calendar, '2025-01-08')
    const secondWeek = getInMonthDay(calendar, '2025-01-15')

    await user.click(firstWeek)
    expect(firstWeek).toHaveAttribute('data-selected')
    await user.click(secondWeek)
    expect(firstWeek).not.toHaveAttribute('data-selected')
    expect(secondWeek).toHaveAttribute('data-selected')
    await user.click(getInMonthDay(calendar, '2025-01-17'))
    expect(getSelectedDays(calendar)).toHaveLength(0)
    expect(update).toHaveBeenLastCalledWith(null)
  })

  it('adds and removes weeks independently with multiple selection', async () => {
    const update = vi.fn<(value: DateRange[]) => void>()
    const { calendar, user } = setup({
      calendarProps: {
        selectionMode: 'week',
        multiple: true,
        defaultPlaceholder: edgeCaseCalendarDate,
        weekStartsOn: 1,
        numberOfMonths: 2,
        disableDaysOutsideCurrentView: true,
      },
      emits: { 'onUpdate:modelValue': update },
    })
    const january15 = getInMonthDay(calendar, '2025-01-15')
    const january31 = getInMonthDay(calendar, '2025-01-31')
    const february1 = getInMonthDay(calendar, '2025-02-01')
    const middleWeek = { start: new CalendarDate(2025, 1, 13), end: new CalendarDate(2025, 1, 19) }

    await user.click(january31)
    await user.click(january15)
    expect(update).toHaveBeenLastCalledWith([crossMonthWeek, middleWeek])
    expect(getSelectedDays(calendar).filter(day => !day.hasAttribute('data-outside-view'))).toHaveLength(14)

    february1.focus()
    await user.keyboard(kbd.SPACE)
    expect(update).toHaveBeenLastCalledWith([middleWeek])
    expect(january31).not.toHaveAttribute('data-selected')
    expect(january15).toHaveAttribute('data-selected')
    expect(february1).toHaveFocus()
    expect(february1).toHaveAttribute('tabindex', '0')

    await user.click(january15)
    expect(update).toHaveBeenLastCalledWith([])
    expect(getSelectedDays(calendar)).toHaveLength(0)
  })

  it('renders controlled weeks and prevents removing them with preventDeselect', async () => {
    const update = vi.fn<(value: DateRange[]) => void>()
    const middleWeek = { start: new CalendarDate(2025, 1, 13), end: new CalendarDate(2025, 1, 19) }
    const { calendar, user } = setup({
      calendarProps: {
        selectionMode: 'week',
        multiple: true,
        preventDeselect: true,
        modelValue: [middleWeek, crossMonthWeek],
        defaultPlaceholder: edgeCaseCalendarDate,
        weekStartsOn: 1,
        numberOfMonths: 2,
      },
      emits: { 'onUpdate:modelValue': update },
    })
    const january15 = getInMonthDay(calendar, '2025-01-15')
    const february1 = getInMonthDay(calendar, '2025-02-01')
    expect(january15).toHaveAttribute('data-selected')
    expect(february1).toHaveAttribute('data-selected')

    await user.click(february1)
    expect(update).not.toHaveBeenCalled()
    expect(january15).toHaveAttribute('data-selected')
    expect(february1).toHaveAttribute('data-selected')
  })

  it('preserves the page after removing a week and moves to a newly selected week', async () => {
    const firstWeek = { start: new CalendarDate(2025, 1, 6), end: new CalendarDate(2025, 1, 12) }
    const secondWeek = { start: new CalendarDate(2025, 1, 13), end: new CalendarDate(2025, 1, 19) }
    const marchWeek = { start: new CalendarDate(2025, 3, 3), end: new CalendarDate(2025, 3, 9) }
    const calendarProps = { selectionMode: 'week', multiple: true, weekStartsOn: 1 } as const
    const { calendar, user, getByTestId, rerender } = setup({
      calendarProps: { ...calendarProps, modelValue: [firstWeek, secondWeek] },
    })

    await user.click(getByTestId('next-button'))
    await rerender({ calendarProps: { ...calendarProps, modelValue: [secondWeek] } })
    expect(getByTestId('heading')).toHaveTextContent('February 2025')

    await rerender({ calendarProps: { ...calendarProps, modelValue: [firstWeek, secondWeek] } })
    await rerender({ calendarProps: { ...calendarProps, modelValue: [marchWeek] } })
    expect(getByTestId('heading')).toHaveTextContent('March 2025')
    expect(getInMonthDay(calendar, '2025-03-03')).toHaveAttribute('data-selected')
  })

  it.each([false, true])('follows a reactive week when its bounds change with multiple=%s', async (multiple) => {
    const week = shallowReactive({
      start: new CalendarDate(2025, 1, 6),
      end: new CalendarDate(2025, 1, 12),
    })
    const { calendar, getByTestId } = setup({
      calendarProps: {
        selectionMode: 'week',
        multiple,
        weekStartsOn: 1,
        modelValue: multiple ? [week] : week,
      },
    })
    expect(getByTestId('heading')).toHaveTextContent('January 2025')
    expect(getInMonthDay(calendar, '2025-01-06')).toHaveAttribute('data-selected')

    week.start = new CalendarDate(2025, 3, 3)
    week.end = new CalendarDate(2025, 3, 9)
    await nextTick()

    expect(getByTestId('heading')).toHaveTextContent('March 2025')
    expect(getInMonthDay(calendar, '2025-03-03')).toHaveAttribute('data-selected')
  })

  it('keeps the selection valid and the calendar tabbable when paging away', async () => {
    const { calendar, user, getByTestId } = setup({
      calendarProps: {
        selectionMode: 'week',
        modelValue: crossMonthWeek,
        weekStartsOn: 1,
        numberOfMonths: 2,
        disableDaysOutsideCurrentView: true,
        pagedNavigation: true,
      },
    })

    await user.click(getByTestId('next-button'))
    expect(calendar).not.toHaveAttribute('data-invalid')
    expect(getInMonthDay(calendar, '2025-03-03')).toHaveAttribute('tabindex', '0')
  })
})

describe('calendar - `multiple`', () => {
  it('handles default value when `value` prop is provided - `CalendarDate[]`', async () => {
    const d1 = new CalendarDate(1980, 1, 2)
    const d2 = new CalendarDate(1980, 1, 5)

    const { calendar } = setupMulti({
      calendarProps: { modelValue: [d1, d2] },
    } as { calendarProps: CalendarRootProps & { multiple: true } })

    const selectedDays = getSelectedDays(calendar)
    expect(selectedDays.length).toBe(2)
    expect(selectedDays[0]).toHaveTextContent(String(d1.day))
    expect(selectedDays[1]).toHaveTextContent(String(d2.day))
  })

  it('handles default value when `value` prop is provided - `CalendarDateTime[]`', async () => {
    const d1 = new CalendarDateTime(1980, 1, 2)
    const d2 = new CalendarDateTime(1980, 1, 5)

    const { calendar } = setupMulti({
      calendarProps: { modelValue: [d1, d2] },
    } as { calendarProps: CalendarRootProps & { multiple: true } })

    const selectedDays = getSelectedDays(calendar)
    expect(selectedDays.length).toBe(2)
    expect(selectedDays[0]).toHaveTextContent(String(d1.day))
    expect(selectedDays[1]).toHaveTextContent(String(d2.day))
  })

  it('handles default value when `value` prop is provided - `ZonedDateTime[]`', async () => {
    const d1 = toZoned(new CalendarDateTime(1980, 1, 2), 'America/New_York')
    const d2 = toZoned(new CalendarDateTime(1980, 1, 5), 'America/New_York')

    const { calendar } = setupMulti({
      calendarProps: { modelValue: [d1, d2] },
    } as { calendarProps: CalendarRootProps & { multiple: true } })

    const selectedDays = getSelectedDays(calendar)
    expect(selectedDays.length).toBe(2)
    expect(selectedDays[0]).toHaveTextContent(String(d1.day))
    expect(selectedDays[1]).toHaveTextContent(String(d2.day))
  })

  it('sets placeholder to last value in `value` prop', async () => {
    const d1 = new CalendarDate(1980, 1, 2)
    const d2 = new CalendarDate(1980, 5, 5)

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
    const dates = [new CalendarDate(1980, 1, 2), new CalendarDate(1980, 5, 5)]
    const { getByTestId, user, rerender } = setupMulti({
      calendarProps: { modelValue: dates } as CalendarRootProps & { multiple: true },
    })
    const heading = getByTestId('heading')

    expect(heading).toHaveTextContent('May 1980')
    await user.click(getByTestId('next-button'))
    expect(heading).toHaveTextContent('June 1980')

    await rerender({ calendarProps: { modelValue: dates.map(date => date.copy()), multiple: true } })

    expect(heading).toHaveTextContent('June 1980')
  })

  it('allows deselection', async () => {
    const d1 = new CalendarDate(1980, 1, 2)
    const d2 = new CalendarDate(1980, 1, 5)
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
    const d1 = new CalendarDate(1980, 1, 2)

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
        minValue: new CalendarDate(1980, 1, 15),
        maxValue: new CalendarDate(1980, 1, 19),
      },
    })

    const firstCanTabSelectedDate = getByTestId('date-1-15')
    expect(firstCanTabSelectedDate).toHaveAttribute('tabindex', '0')
  })

  it('sets tabindex to 0 for first can tab selected date', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        placeholder: calendarDate,
        maxValue: new CalendarDate(1980, 1, 19),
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

    expect(getByTestId('date-1-15')).toHaveAttribute('tabindex', '-1')
    expect(getByTestId('date-12-31')).toHaveAttribute('tabindex', '-1')
  })
})

describe('calendar - numeric keypad', () => {
  it('selects a date with the numeric keypad Enter', async () => {
    const { getByTestId, calendar } = setup({ calendarProps: { placeholder: new CalendarDate(1980, 1, 20) } })
    const cell = getByTestId('date-1-2')
    cell.focus()

    await fireEvent.keyDown(cell, { key: 'Enter', code: 'NumpadEnter' })

    expect(getSelectedDay(calendar)).toHaveTextContent('2')
  })

  // Without NumLock the keypad sends the navigation keys with a `Numpad*` code.
  it('moves focus with the numeric keypad arrows', async () => {
    const { getByTestId } = setup({ calendarProps: { placeholder: new CalendarDate(1980, 1, 20) } })
    const cell = getByTestId('date-1-2')
    cell.focus()

    await fireEvent.keyDown(cell, { key: 'ArrowRight', code: 'Numpad6' })

    expect(getByTestId('date-1-3')).toHaveFocus()
  })
})
