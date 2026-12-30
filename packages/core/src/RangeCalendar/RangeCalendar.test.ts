import type { Component } from 'vue'
import type { RangeCalendarRootProps } from './RangeCalendarRoot.vue'
import type { DateValue } from '@/date'
import userEvent from '@testing-library/user-event'
import { fireEvent, render, waitFor } from '@testing-library/vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, effectScope, h, nextTick, shallowRef } from 'vue'
import { DateRangePickerRoot } from '@/DateRangePicker'
import { useTestKbd } from '@/shared'
import { RangeCalendarCellTrigger, RangeCalendarHeader, RangeCalendarHeading, RangeCalendarNext, RangeCalendarPrev, RangeCalendarRoot } from '..'
import RangeCalendar from './story/_RangeCalendar.vue'
import { useRangeCalendar } from './useRangeCalendar'

it('should pass axe accessibility tests', async () => {
  const wrapper = mount(RangeCalendar)
  expect(await axe(wrapper.element)).toHaveNoViolations()
})

const kbd = useTestKbd()

const calendarDateRange = {
  start: new Temporal.PlainDate(1980, 1, 20),
  end: new Temporal.PlainDate(1980, 1, 25),
}

const calendarDateTimeRange = {
  start: new Temporal.PlainDateTime(1980, 1, 20, 12, 30, 0, 0),
  end: new Temporal.PlainDateTime(1980, 1, 25, 12, 30, 0, 0),
}

const zonedDateTimeRange = {
  start: calendarDateTimeRange.start.toZonedDateTime('America/New_York'),
  end: calendarDateTimeRange.end.toZonedDateTime('America/New_York'),
}

const narrowWeekdays = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const shortWeekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const longWeekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
// prettier-ignore
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function getSelectedDays(calendar: HTMLElement) {
  return Array.from(calendar.querySelectorAll<HTMLElement>('[data-selected]'))
}

function getHighlightedDays(calendar: HTMLElement) {
  return Array.from(calendar.querySelectorAll<HTMLElement>('[data-highlighted]'))
}

function setup(props: { calendarProps?: RangeCalendarRootProps, emits?: { 'onUpdate:modelValue'?: (data: DateValue) => void }, triggerAs?: string | Component, triggerAsChild?: boolean } = {}) {
  const user = userEvent.setup()
  const returned = render(RangeCalendar, { props })
  const calendar = returned.getByTestId('calendar')
  expect(calendar).toBeVisible()
  return { ...returned, user, calendar }
}

describe('rangeCalendar', () => {
  it('respects a default value if provided - `CalendarDate`', async () => {
    const { calendar, getByTestId } = setup({ calendarProps: { modelValue: calendarDateRange } })

    const selectedDays = calendar.querySelectorAll<HTMLElement>('[data-selected]')
    expect(selectedDays).toHaveLength(6)

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January 1980')
  })

  it('respects a default value if provided - `CalendarDateTime`', async () => {
    const { calendar, getByTestId } = setup({ calendarProps: { modelValue: calendarDateTimeRange } })

    const selectedDays = calendar.querySelectorAll<HTMLElement>('[data-selected]')
    expect(selectedDays).toHaveLength(6)

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January 1980')
  })

  it('respects a default value if provided - `ZonedDateTime`', async () => {
    const { calendar, getByTestId } = setup({ calendarProps: { modelValue: zonedDateTimeRange } })

    const selectedDays = calendar.querySelectorAll<HTMLElement>('[data-selected]')
    expect(selectedDays).toHaveLength(6)

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January 1980')
  })

  it('respects programmatically updated value', async () => {
    const { calendar, getByTestId, rerender } = setup({ calendarProps: { modelValue: undefined } })

    const selectedDays = calendar.querySelectorAll<HTMLElement>('[data-selected]')
    expect(selectedDays).toHaveLength(0)

    // update value programmatically
    await rerender({
      calendarProps: {
        modelValue: zonedDateTimeRange,
      },
    })

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January 1980')
  })

  it('does not crash when modelValue is null', async () => {
    const { calendar, rerender } = setup({ calendarProps: { modelValue: null } })

    expect(getSelectedDays(calendar)).toHaveLength(0)

    await rerender({
      calendarProps: {
        modelValue: zonedDateTimeRange,
      },
    })

    expect(getSelectedDays(calendar)).toHaveLength(6)
  })

  it('resets range on select when a range is already selected', async () => {
    const { getByTestId, calendar, user, rerender } = setup({
      calendarProps: { modelValue: calendarDateRange },
      emits: { 'onUpdate:modelValue': data => rerender({ calendarProps: { modelValue: data } }) },
    })

    let startValue = calendar.querySelector('[data-selection-start]')
    let endValue = calendar.querySelector('[data-selection-end]')

    expect(startValue).toHaveTextContent(String(calendarDateRange.start.day))
    expect(endValue).toHaveTextContent(String(calendarDateRange.end.day))

    const fifthDayInMonth = getByTestId('date-1-5')
    await user.click(fifthDayInMonth)
    expect(getByTestId('date-1-5')).toHaveAttribute('data-focused')

    const selectedDays = getSelectedDays(calendar)
    expect(selectedDays).toHaveLength(1)

    startValue = calendar.querySelector('[data-selection-start]')
    endValue = calendar.querySelector('[data-selection-end]')

    expect(startValue).toBeInTheDocument()
    expect(endValue).not.toBeInTheDocument()

    const seventhDayInMonth = getByTestId('date-1-7')
    await user.click(seventhDayInMonth)
    expect(getSelectedDays(calendar)).toHaveLength(3)

    // Allow select the same day as both start and end.
    const eighthDayInMonth = getByTestId('date-1-8')
    await user.click(eighthDayInMonth)
    await user.click(eighthDayInMonth)
    expect(getSelectedDays(calendar)).toHaveLength(1)
    expect(calendar.querySelector('[data-selection-start]')).toBeInTheDocument()
    expect(calendar.querySelector('[data-selection-end]')).toBeInTheDocument()

    // Allow deselect
    await user.click(eighthDayInMonth)
    expect(getSelectedDays(calendar)).toHaveLength(0)
    expect(calendar.querySelector('[data-selection-start]')).not.toBeInTheDocument()
    expect(calendar.querySelector('[data-selection-end]')).not.toBeInTheDocument()

    // Allow re-select the start day as new start day
    await user.click(seventhDayInMonth)
    await user.click(eighthDayInMonth)
    expect(getSelectedDays(calendar)).toHaveLength(2)
    await user.click(seventhDayInMonth)
    expect(getSelectedDays(calendar)).toHaveLength(1)
    expect(calendar.querySelector('[data-selection-start]')).toBeInTheDocument()
    expect(calendar.querySelector('[data-selection-end]')).not.toBeInTheDocument()

    // Allow re-select the end day as new start day
    await user.click(eighthDayInMonth)
    expect(getSelectedDays(calendar)).toHaveLength(2)
    await user.click(eighthDayInMonth)
    expect(getSelectedDays(calendar)).toHaveLength(1)
    expect(calendar.querySelector('[data-selection-start]')).toBeInTheDocument()
    expect(calendar.querySelector('[data-selection-end]')).not.toBeInTheDocument()
  })

  it('keeps controlled end when parent preserves it after start edit', async () => {
    const preservedEnd = new Temporal.PlainDate(1980, 1, 28)
    const controlledRange = {
      start: new Temporal.PlainDate(1980, 1, 20),
      end: preservedEnd,
    }

    const { getByTestId, calendar, user, rerender } = setup({
      calendarProps: { modelValue: controlledRange },
      emits: {
        'onUpdate:modelValue': (data: any) => {
          rerender({
            calendarProps: {
              modelValue: {
                start: data.start ?? controlledRange.start,
                end: data.end ?? preservedEnd,
              },
            },
          })
        },
      },
    })

    const twentyFourthDay = getByTestId('date-1-24')
    await user.click(twentyFourthDay)

    expect(getByTestId('date-1-24')).toHaveAttribute('data-selection-start')
    expect(getByTestId('date-1-28')).toHaveAttribute('data-selection-end')
    expect(getByTestId('date-1-25')).toHaveAttribute('data-selected')
    expect(getByTestId('date-1-27')).toHaveAttribute('data-selected')
    expect(getSelectedDays(calendar)).toHaveLength(5)
  })

  it('resets range selection when pressing Escape', async () => {
    const { getByTestId, calendar, user, rerender } = setup({
      calendarProps: { modelValue: calendarDateRange },
      emits: { 'onUpdate:modelValue': data => rerender({ calendarProps: { modelValue: data } }) },
    })

    let startValue = calendar.querySelector('[data-selection-start]')
    let endValue = calendar.querySelector('[data-selection-end]')

    expect(startValue).toHaveTextContent(String(calendarDateRange.start.day))
    expect(endValue).toHaveTextContent(String(calendarDateRange.end.day))

    const fifthDayInMonth = getByTestId('date-1-5')
    await user.click(fifthDayInMonth)
    expect(getByTestId('date-1-5')).toHaveAttribute('data-focused')

    const selectedDays = getSelectedDays(calendar)
    expect(selectedDays).toHaveLength(1)

    startValue = calendar.querySelector('[data-selection-start]')
    endValue = calendar.querySelector('[data-selection-end]')

    expect(startValue).toBeInTheDocument()
    expect(endValue).not.toBeInTheDocument()

    await user.keyboard(kbd.ESCAPE)

    startValue = calendar.querySelector('[data-selection-start]')
    endValue = calendar.querySelector('[data-selection-end]')

    expect(startValue).toHaveTextContent(String(calendarDateRange.start.day))
    expect(endValue).toHaveTextContent(String(calendarDateRange.end.day))
  })

  it('resets to latest externally controlled complete range when pressing Escape', async () => {
    const { getByTestId, calendar, user, rerender } = setup({
      calendarProps: { modelValue: calendarDateRange },
      emits: { 'onUpdate:modelValue': data => rerender({ calendarProps: { modelValue: data } }) },
    })

    await rerender({ calendarProps: { modelValue: { start: new Temporal.PlainDate(1980, 1, 10), end: new Temporal.PlainDate(1980, 1, 12) } } })
    await user.click(getByTestId('date-1-5'))
    expect(getSelectedDays(calendar)).toHaveLength(1)

    await user.keyboard(kbd.ESCAPE)

    expect(calendar.querySelector('[data-selection-start]')).toHaveTextContent('10')
    expect(calendar.querySelector('[data-selection-end]')).toHaveTextContent('12')
  })

  it('does not bring back a range that the parent cleared when pressing Escape', async () => {
    const { getByTestId, calendar, user, rerender } = setup({
      calendarProps: { modelValue: calendarDateRange },
      emits: { 'onUpdate:modelValue': data => rerender({ calendarProps: { modelValue: data } }) },
    })

    await rerender({ calendarProps: { modelValue: { start: undefined, end: undefined } } })
    await user.click(getByTestId('date-1-5'))
    expect(getSelectedDays(calendar)).toHaveLength(1)

    await user.keyboard(kbd.ESCAPE)
    expect(getSelectedDays(calendar)).toHaveLength(0)
  })

  it('keeps a start value that the parent set when pressing Escape', async () => {
    const { getByTestId, calendar, user, rerender } = setup({
      calendarProps: { modelValue: calendarDateRange },
      emits: { 'onUpdate:modelValue': data => rerender({ calendarProps: { modelValue: data } }) },
    })

    await rerender({ calendarProps: { modelValue: { start: new Temporal.PlainDate(1980, 1, 10), end: undefined } } })
    getByTestId('date-1-10').focus()
    await user.keyboard(kbd.ESCAPE)
    expect(getSelectedDays(calendar)).toHaveLength(1)
    expect(calendar.querySelector('[data-selection-start]')).toHaveTextContent('10')
  })

  it('emits `update:validModelValue` once for each new complete range', async () => {
    const { getByTestId, rerender, emitted } = render(RangeCalendarRoot, {
      props: { 'modelValue': calendarDateRange, 'onUpdate:modelValue': (data: any) => rerender({ modelValue: data }) },
      slots: {
        default: ({ grid }: any) => grid[0].rows.flat().map((day: DateValue) => h(RangeCalendarCellTrigger, {
          'key': day.toString(),
          'value': day,
          'data-testid': day.toString(),
        })),
      },
    }) as any
    const events = () => (emitted()['update:validModelValue'] ?? []).map(([range]: any) => [range.start.day, range.end.day])

    await rerender({ modelValue: { start: new Temporal.PlainDate(1980, 1, 10), end: new Temporal.PlainDate(1980, 1, 12) } })
    expect(events()).toEqual([[10, 12]])

    await fireEvent.click(getByTestId('1980-01-05'))
    await fireEvent.click(getByTestId('1980-01-07'))
    expect(events()).toEqual([[10, 12], [5, 7]])

    await fireEvent.click(getByTestId('1980-01-22'))
    await fireEvent.click(getByTestId('1980-01-20'))
    expect(events()).toEqual([[10, 12], [5, 7], [20, 22]])

    await rerender({ modelValue: { start: undefined, end: undefined } })
    expect(events()).toHaveLength(3)
  })

  it('caps highlighted range to maximumLength (forward)', async () => {
    const { getByTestId, calendar, user } = setup({
      calendarProps: {
        placeholder: new Temporal.PlainDate(1980, 1, 20),
        maximumLength: 5,
      },
    })

    await user.click(getByTestId('date-1-20'))
    await fireEvent.mouseEnter(getByTestId('date-1-24'))

    await waitFor(() => {
      expect(getHighlightedDays(calendar)).toHaveLength(5)
    })

    expect(getByTestId('date-1-20')).toHaveAttribute('data-highlighted-start')
    expect(getByTestId('date-1-24')).toHaveAttribute('data-highlighted-end')
    expect(getByTestId('date-1-25')).not.toHaveAttribute('data-highlighted')
  })

  it('caps highlighted range to maximumLength (backward)', async () => {
    const { getByTestId, calendar, user } = setup({
      calendarProps: {
        placeholder: new Temporal.PlainDate(1980, 1, 20),
        maximumLength: 5,
      },
    })

    await user.click(getByTestId('date-1-20'))
    await fireEvent.mouseEnter(getByTestId('date-1-16'))

    await waitFor(() => {
      expect(getHighlightedDays(calendar)).toHaveLength(5)
    })

    expect(getByTestId('date-1-16')).toHaveAttribute('data-highlighted-start')
    expect(getByTestId('date-1-20')).toHaveAttribute('data-highlighted-end')
    expect(getByTestId('date-1-15')).not.toHaveAttribute('data-highlighted')
  })

  it('navigates the months forward using the next button', async () => {
    const { getByTestId, user } = setup({ calendarProps: { modelValue: calendarDateTimeRange } })

    const heading = getByTestId('heading')
    const nextBtn = getByTestId('next-button')

    for (const month of months) {
      expect(heading).toHaveTextContent(`${month} 1980`)
      await user.click(nextBtn)
    }
    expect(heading).toHaveTextContent('January 1981')
  })

  it('navigates the months backwards using the prev button', async () => {
    const { getByTestId, user } = setup({ calendarProps: { modelValue: calendarDateTimeRange } })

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

  it('does not navigate when prev is disabled and rendered as div', async () => {
    const user = userEvent.setup()

    const Test = {
      components: {
        RangeCalendarRoot,
        RangeCalendarHeader,
        RangeCalendarPrev,
        RangeCalendarHeading,
        RangeCalendarNext,
      },
      setup() {
        const placeholder = new Temporal.PlainDate(1980, 1, 15)
        const minValue = new Temporal.PlainDate(1980, 1, 1)
        return { placeholder, minValue }
      },
      template: `
        <RangeCalendarRoot
          :placeholder="placeholder"
          :min-value="minValue"
        >
          <RangeCalendarHeader>
            <RangeCalendarPrev as="div" data-testid="prev-button" />
            <RangeCalendarHeading data-testid="heading" />
            <RangeCalendarNext as="div" data-testid="next-button" />
          </RangeCalendarHeader>
        </RangeCalendarRoot>
      `,
    }

    const { getByTestId } = render(Test)
    expect(getByTestId('heading')).toHaveTextContent('January 1980')
    await user.click(getByTestId('prev-button'))
    expect(getByTestId('heading')).toHaveTextContent('January 1980')
  })

  it('should navigate one year in the past (prev year button)', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        modelValue: calendarDateRange,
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
        modelValue: calendarDateRange,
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

  // 36 user clicks: needs more than the default 5s when the full suite runs in parallel
  it('always renders six weeks when `fixedWeeks` is `true`', async () => {
    const { getByTestId, calendar, user } = setup({
      calendarProps: {
        modelValue: calendarDateTimeRange,
        fixedWeeks: true,
      },
    })

    function getNumberOfWeeks() {
      return calendar.querySelectorAll('[data-week]').length
    }

    const nextButton = getByTestId('next-button')

    for (let i = 0; i < 12; i++) {
      expect(getNumberOfWeeks()).toBe(6)
      await user.click(nextButton)
    }

    for (let i = 0; i < 24; i++) {
      expect(getNumberOfWeeks()).toBe(6)
      await user.click(nextButton)
    }
  }, 20_000)

  it('should not allow navigation before the `minValue` (prev button)', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        modelValue: calendarDateRange,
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

  it('should not allow navigation after the `maxValue` (next button)', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        modelValue: calendarDateRange,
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

  it('doesnt allow focus or interaction when `disabled` is `true`', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        modelValue: calendarDateRange,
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

  it('does not navigate after `maxValue` (with keyboard)', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        modelValue: calendarDateRange,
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
        modelValue: calendarDateRange,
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

  it('handles unavailable dates appropriately', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        placeholder: calendarDateRange.start,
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

  it('allows non-contiguous ranges', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        placeholder: calendarDateRange.start,
        allowNonContiguousRanges: true,
        isDateUnavailable: (date: DateValue) => {
          return date.day === 3
        },
      },
    })

    const firstDayInMonth = getByTestId('date-1-1')
    const fourthDayInMonth = getByTestId('date-1-4')
    const fifthDayInMonth = getByTestId('date-1-5')
    await user.click(firstDayInMonth)
    await user.click(fifthDayInMonth)
    expect(fourthDayInMonth).toHaveAttribute('data-selected')
  })

  it('formats the weekday labels correctly - `\'narrow\'`', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        placeholder: calendarDateRange.start,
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
        placeholder: calendarDateRange.start,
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
        placeholder: calendarDateRange.start,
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
        modelValue: calendarDateRange,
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
        modelValue: calendarDateRange,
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
    function getRangeUpdateSpy() {
      let updatedValue: DateValue | undefined
      let callCount = 0
      return {
        emit: (data: DateValue) => {
          callCount++
          updatedValue = data
        },
        get value() {
          return updatedValue
        },
        get callCount() {
          return callCount
        },
      }
    }

    it('home focuses week start without mutating the range', async () => {
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 1, 10),
          weekStartsOn: 0,
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const midWeekDay = getByTestId('date-1-10')
      midWeekDay.focus()
      await user.keyboard(kbd.HOME)

      expect(getByTestId('date-1-7')).toHaveFocus()
      expect(spy.callCount).toBe(0)
    })

    it('end focuses week end without mutating the range', async () => {
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 1, 10),
          weekStartsOn: 0,
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const midWeekDay = getByTestId('date-1-10')
      midWeekDay.focus()
      await user.keyboard(kbd.END)

      expect(getByTestId('date-1-13')).toHaveFocus()
      expect(spy.callCount).toBe(0)
    })

    it('home focuses previous-month day when week start is visible without mutating the range', async () => {
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2021, 1, 1),
          weekStartsOn: 0,
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const monthEdgeDay = getByTestId('date-1-1')
      monthEdgeDay.focus()
      await user.keyboard(kbd.HOME)

      expect(getByTestId('date-12-27')).toHaveFocus()
      expect(spy.callCount).toBe(0)
    })

    it('end focuses next-month day when week end is visible without mutating the range', async () => {
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2021, 1, 31),
          weekStartsOn: 0,
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const monthEdgeDay = getByTestId('date-1-31')
      monthEdgeDay.focus()
      await user.keyboard(kbd.END)

      expect(getByTestId('date-2-6')).toHaveFocus()
      expect(spy.callCount).toBe(0)
    })

    it('home focuses week start with weekStartsOn: 1 without mutating the range', async () => {
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 1, 10),
          weekStartsOn: 1,
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const midWeekDay = getByTestId('date-1-10')
      midWeekDay.focus()
      await user.keyboard(kbd.HOME)

      expect(getByTestId('date-1-8')).toHaveFocus()
      expect(spy.callCount).toBe(0)
    })

    it('end focuses week end with weekStartsOn: 1 without mutating the range', async () => {
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 1, 10),
          weekStartsOn: 1,
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const midWeekDay = getByTestId('date-1-10')
      midWeekDay.focus()
      await user.keyboard(kbd.END)

      expect(getByTestId('date-1-14')).toHaveFocus()
      expect(spy.callCount).toBe(0)
    })

    it('page up navigates to previous month while preserving the range', async () => {
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 2, 15),
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-2-15')
      currentDay.focus()

      await user.keyboard(kbd.PAGE_UP)

      expect(heading).toHaveTextContent('January 2024')
      expect(getByTestId('date-1-15')).toHaveFocus()
      expect(spy.callCount).toBe(0)
    })

    it('page down navigates to next month while preserving the range', async () => {
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 1, 15),
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-1-15')
      currentDay.focus()

      await user.keyboard(kbd.PAGE_DOWN)

      expect(heading).toHaveTextContent('February 2024')
      expect(getByTestId('date-2-15')).toHaveFocus()
      expect(spy.callCount).toBe(0)
    })

    it('page up clamps when target month is shorter while preserving range', async () => {
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 3, 31),
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-3-31')
      currentDay.focus()

      await user.keyboard(kbd.PAGE_UP)

      expect(heading).toHaveTextContent('February 2024')
      expect(getByTestId('date-2-29')).toHaveFocus()
      expect(spy.callCount).toBe(0)
    })

    it('shift+page up moves a year back while preserving range', async () => {
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 3, 15),
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-3-15')
      currentDay.focus()

      await user.keyboard('{Shift>}{PageUp}{/Shift}')

      expect(heading).toHaveTextContent('March 2023')
      expect(getByTestId('date-3-15')).toHaveFocus()
      expect(spy.callCount).toBe(0)
    })

    it('shift+page down moves a year forward while preserving range', async () => {
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 3, 15),
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-3-15')
      currentDay.focus()

      await user.keyboard('{Shift>}{PageDown}{/Shift}')

      expect(heading).toHaveTextContent('March 2025')
      expect(getByTestId('date-3-15')).toHaveFocus()
      expect(spy.callCount).toBe(0)
    })

    it('shift year navigation clamps leap day moving forward', async () => {
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 2, 29),
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const heading = getByTestId('heading')
      const leapDay = getByTestId('date-2-29')
      leapDay.focus()

      await user.keyboard('{Shift>}{PageDown}{/Shift}')

      expect(heading).toHaveTextContent('February 2025')
      expect(getByTestId('date-2-28')).toHaveFocus()
      expect(spy.callCount).toBe(0)
    })

    it('shift year navigation clamps leap day moving backward', async () => {
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 2, 29),
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const heading = getByTestId('heading')
      const leapDay = getByTestId('date-2-29')
      leapDay.focus()

      await user.keyboard('{Shift>}{PageUp}{/Shift}')

      expect(heading).toHaveTextContent('February 2023')
      expect(getByTestId('date-2-28')).toHaveFocus()
      expect(spy.callCount).toBe(0)
    })

    it('page up respects minValue boundary', async () => {
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 1, 15),
          minValue: new Temporal.PlainDate(2024, 1, 5),
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-1-15')
      currentDay.focus()

      await user.keyboard(kbd.PAGE_UP)

      expect(heading).toHaveTextContent('January 2024')
      expect(getByTestId('date-1-5')).toHaveFocus()
      expect(spy.callCount).toBe(0)
    })

    it('page down respects maxValue boundary', async () => {
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 1, 15),
          maxValue: new Temporal.PlainDate(2024, 1, 20),
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-1-15')
      currentDay.focus()

      await user.keyboard(kbd.PAGE_DOWN)

      expect(heading).toHaveTextContent('January 2024')
      expect(getByTestId('date-1-20')).toHaveFocus()
      expect(spy.callCount).toBe(0)
    })

    it('page up falls inward when clamped to unavailable minValue', async () => {
      // Set up a calendar where minValue is 20th, but the 20th is unavailable
      // When PageUp from Feb 15 targets Jan 15, which is < Jan 20 (minValue),
      // it gets clamped to Jan 20. Since Jan 20 is unavailable,
      // focus should fall to the next valid day (21st)
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 2, 15),
          minValue: new Temporal.PlainDate(2024, 1, 20),
          isDateUnavailable: (date: DateValue) => {
            // January 20th is unavailable
            return date.month === 1 && date.day === 20
          },
        },
        emits: { 'onUpdate:modelValue': spy.emit },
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
      expect(spy.callCount).toBe(0)
    })

    it('page down falls inward when clamped to unavailable maxValue', async () => {
      // Set up a calendar where maxValue is 5th, but the 5th is unavailable
      // When PageDown from Jan 15 targets Feb 15, which is > Feb 5 (maxValue),
      // it gets clamped to Feb 5. Since Feb 5 is unavailable,
      // focus should fall to the previous valid day (4th)
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 1, 15),
          maxValue: new Temporal.PlainDate(2024, 2, 5),
          isDateUnavailable: (date: DateValue) => {
            // February 5th is unavailable
            return date.month === 2 && date.day === 5
          },
        },
        emits: { 'onUpdate:modelValue': spy.emit },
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
      expect(spy.callCount).toBe(0)
    })

    it('page up falls inward when clamped to disabled minValue', async () => {
      // Same test but with disabled instead of unavailable
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 2, 15),
          minValue: new Temporal.PlainDate(2024, 1, 20),
          isDateDisabled: (date: DateValue) => {
            // January 20th is disabled
            return date.month === 1 && date.day === 20
          },
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-2-15')
      currentDay.focus()

      await user.keyboard(kbd.PAGE_UP)

      expect(heading).toHaveTextContent('January 2024')
      expect(getByTestId('date-1-21')).toHaveFocus()
      expect(spy.callCount).toBe(0)
    })

    it('page down falls inward when clamped to disabled maxValue', async () => {
      // Same test but with disabled instead of unavailable
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 1, 15),
          maxValue: new Temporal.PlainDate(2024, 2, 5),
          isDateDisabled: (date: DateValue) => {
            // February 5th is disabled
            return date.month === 2 && date.day === 5
          },
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-1-15')
      currentDay.focus()

      await user.keyboard(kbd.PAGE_DOWN)

      expect(heading).toHaveTextContent('February 2024')
      expect(getByTestId('date-2-4')).toHaveFocus()
      expect(spy.callCount).toBe(0)
    })

    it('page up terminates safely when entire boundary window is blocked', async () => {
      // Edge case: minValue equals maxValue and is unavailable - should not hang
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 2, 15),
          minValue: new Temporal.PlainDate(2024, 1, 10),
          maxValue: new Temporal.PlainDate(2024, 1, 10),
          isDateUnavailable: (date: DateValue) => {
            // January 10th is unavailable (the only date in range)
            return date.month === 1 && date.day === 10
          },
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-2-15')
      currentDay.focus()

      // Should terminate (a hang here would time out the test), leave the view
      // unchanged rather than looping, and never mutate the range.
      await user.keyboard(kbd.PAGE_UP)

      expect(heading).toHaveTextContent('February 2024')
      expect(spy.callCount).toBe(0)
    })

    it('page down terminates safely when entire boundary window is blocked', async () => {
      // Edge case: maxValue equals minValue and is unavailable - should not hang
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 1, 15),
          minValue: new Temporal.PlainDate(2024, 1, 10),
          maxValue: new Temporal.PlainDate(2024, 1, 10),
          isDateUnavailable: (date: DateValue) => {
            // January 10th is unavailable (the only date in range)
            return date.month === 1 && date.day === 10
          },
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const heading = getByTestId('heading')
      const currentDay = getByTestId('date-1-15')
      currentDay.focus()

      // Should terminate (a hang here would time out the test), leave the view
      // unchanged rather than looping, and never mutate the range.
      await user.keyboard(kbd.PAGE_DOWN)

      expect(heading).toHaveTextContent('January 2024')
      expect(spy.callCount).toBe(0)
    })

    it('home falls inward to the next available day when the week start is disabled', async () => {
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 1, 10),
          weekStartsOn: 0,
          isDateDisabled: (date: DateValue) => date.month === 1 && date.day === 7,
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const midWeekDay = getByTestId('date-1-10')
      midWeekDay.focus()
      await user.keyboard(kbd.HOME)

      // Week start (Jan 7) is disabled, so focus stays within the week and moves
      // forward to Jan 8 rather than spilling into the previous week.
      expect(getByTestId('date-1-8')).toHaveFocus()
      expect(spy.callCount).toBe(0)
    })

    it('end falls inward to the previous available day when the week end is disabled', async () => {
      const spy = getRangeUpdateSpy()
      const { getByTestId, user } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
          placeholder: new Temporal.PlainDate(2024, 1, 10),
          weekStartsOn: 0,
          isDateDisabled: (date: DateValue) => date.month === 1 && date.day === 13,
        },
        emits: { 'onUpdate:modelValue': spy.emit },
      })

      const midWeekDay = getByTestId('date-1-10')
      midWeekDay.focus()
      await user.keyboard(kbd.END)

      // Week end (Jan 13) is disabled, so focus stays within the week and moves
      // back to Jan 12 rather than spilling into the next week.
      expect(getByTestId('date-1-12')).toHaveFocus()
      expect(spy.callCount).toBe(0)
    })
  })
})

describe('numberOfMonths > 1', () => {
  it('properly handles multiple months correctly', async () => {
    const { getByTestId, calendar, user } = setup({
      calendarProps: {
        modelValue: calendarDateRange,
        numberOfMonths: 2,
      },
    })

    const selectedDays = getSelectedDays(calendar)
    expect(selectedDays.at(0)).toHaveTextContent(String(calendarDateRange.start.day))
    expect(selectedDays.at(-1)).toHaveTextContent(String(calendarDateRange.end.day))

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January - February 1980')

    const firstMonthDayDateStr = calendarDateRange.start.with({ day: 12 }).toString()
    const firstMonthDay = getByTestId('date-0-1-12')
    expect(firstMonthDay).toHaveTextContent('12')
    expect(firstMonthDay).toHaveAttribute('data-value', firstMonthDayDateStr)

    const secondMonthDay = getByTestId('date-1-2-15')
    const secondMonthDayDateStr = calendarDateRange.start.with({ day: 15, month: 2 }).toString()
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

  it('properly handles `pagedNavigation`', async () => {
    const { getByTestId, calendar, user } = setup({
      calendarProps: {
        modelValue: calendarDateRange,
        numberOfMonths: 2,
        pagedNavigation: true,
      },
    })

    const selectedDays = getSelectedDays(calendar)
    expect(selectedDays.at(0)).toHaveTextContent(String(calendarDateRange.start.day))
    expect(selectedDays.at(-1)).toHaveTextContent(String(calendarDateRange.end.day))

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January - February 1980')

    const firstMonthDayDateStr = calendarDateRange.start.with({ day: 12 }).toString()
    const firstMonthDay = getByTestId('date-0-1-12')
    expect(firstMonthDay).toHaveTextContent('12')
    expect(firstMonthDay).toHaveAttribute('data-value', firstMonthDayDateStr)

    const secondMonthDay = getByTestId('date-1-2-15')
    const secondMonthDayDateStr = calendarDateRange.start.with({ day: 15, month: 2 }).toString()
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

  it('handles maxValue correctly using arrow keys', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        modelValue: calendarDateRange,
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
        modelValue: calendarDateRange,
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

  it('handles fixedDate with start correctly', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        defaultValue: calendarDateRange,
        fixedDate: 'start',
      },
    })

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January 1980')

    const nextDay = getByTestId('date-1-27')
    await user.click(nextDay)

    expect(getByTestId('date-1-26')).toHaveAttribute('data-selected')
    expect(getByTestId('date-1-20')).toHaveAttribute('data-selection-start')
    expect(getByTestId('date-1-27')).toHaveAttribute('data-selection-end')

    await user.click(getByTestId('date-1-26'))
    expect(getByTestId('date-1-20')).toHaveAttribute('data-selection-start')
    expect(getByTestId('date-1-26')).toHaveAttribute('data-selection-end')
  })

  it('handles fixedDate with end correctly', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        defaultValue: calendarDateRange,
        fixedDate: 'end',
      },
    })

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('January 1980')

    const nextDay = getByTestId('date-1-27')
    await user.click(nextDay)

    expect(getByTestId('date-1-26')).toHaveAttribute('data-selected')
    expect(getByTestId('date-1-20')).toHaveAttribute('data-selection-start')
    expect(getByTestId('date-1-27')).toHaveAttribute('data-selection-end')

    await user.click(getByTestId('date-1-26'))
    expect(getByTestId('date-1-26')).toHaveAttribute('data-selection-start')
    expect(getByTestId('date-1-27')).toHaveAttribute('data-selection-end')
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

describe('handles maximumLength', () => {
  it('has no `maximumDays` prop', () => {
    expect((RangeCalendarRoot as any).props).toHaveProperty('maximumLength')
    expect((RangeCalendarRoot as any).props).not.toHaveProperty('maximumDays')
    expect((DateRangePickerRoot as any).props).toHaveProperty('maximumLength')
    expect((DateRangePickerRoot as any).props).not.toHaveProperty('maximumDays')
  })

  it('limits the maximum number of days that can be selected', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        placeholder: new Temporal.PlainDate(1980, 1, 15),
        maximumLength: 5,
      },
    })

    const startDay = getByTestId('date-1-15')
    const maximumDay = getByTestId('date-1-19') // 5 days ahead
    const beyondMaximumDay = getByTestId('date-1-20') // 6 days ahead

    await user.click(startDay)
    expect(startDay).toHaveAttribute('data-selection-start')

    // Attempt to select an end date beyond the maximum days (more than 5 days ahead)
    await user.click(beyondMaximumDay)

    expect(beyondMaximumDay).toHaveAttribute('data-disabled')
    expect(beyondMaximumDay).not.toHaveAttribute('data-selected')

    // Should be limited to 5 days
    expect(getByTestId('date-1-19')).not.toHaveAttribute('data-disabled')

    await user.click(maximumDay)

    // Check that all days within the maximum range are selected
    for (let day = 15; day < 20; day++) {
      expect(getByTestId(`date-1-${day}`)).toHaveAttribute('data-selected')
    }
  })

  it('dynamically updates disabled dates based on the selection and clears constraints after completing a range', async () => {
    const { getByTestId, user, rerender } = setup({
      calendarProps: {
        placeholder: new Temporal.PlainDate(1980, 1, 10),
        maximumLength: 3,
      },
      emits: { 'onUpdate:modelValue': data => rerender({ calendarProps: { placeholder: new Temporal.PlainDate(1980, 1, 10), maximumLength: 3, modelValue: data } }) },
    })

    // No dates should be disabled due to maximumLength
    expect(getByTestId('date-1-14')).not.toHaveAttribute('aria-disabled', 'true')
    expect(getByTestId('date-1-20')).not.toHaveAttribute('aria-disabled', 'true')

    // Select a start date (10th of January)
    const startDay = getByTestId('date-1-10')
    await user.click(startDay)
    expect(startDay).toHaveAttribute('data-selection-start')

    // Days beyond the maximum limit are now disabled
    expect(getByTestId('date-1-14')).toHaveAttribute('aria-disabled', 'true')

    // Days within the limit should not be disabled
    expect(getByTestId('date-1-12')).not.toHaveAttribute('aria-disabled', 'true')

    // Complete the range selection with a date within the limit
    await user.click(getByTestId('date-1-12'))

    // Distant dates should no longer be disabled
    expect(getByTestId('date-1-20')).not.toHaveAttribute('aria-disabled', 'true')

    // Select a new range
    await user.click(getByTestId('date-1-15'))
    expect(getByTestId('date-1-15')).toHaveAttribute('data-selection-start')

    // Days beyond the maximum limit from the new start date should be disabled
    expect(getByTestId('date-1-18')).toHaveAttribute('aria-disabled', 'true')
    expect(getByTestId('date-1-17')).not.toHaveAttribute('aria-disabled', 'true')
  })

  it('highlights dates within the maximum range identical to disabled dates range', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        placeholder: new Temporal.PlainDate(1980, 1, 15),
        maximumLength: 4,
      },
    })
    const startDay = getByTestId('date-1-15')
    const secondDay = getByTestId('date-1-16') // same day
    const maximumDay = getByTestId('date-1-18') // 4 days ahead
    const beyondMaximumDay = getByTestId('date-1-19') // 5 days ahead
    await user.click(startDay)
    await user.hover(secondDay)
    expect(startDay).toHaveAttribute('data-selection-start')
    expect(secondDay).toHaveAttribute('data-highlighted')
    expect(maximumDay).toHaveAttribute('data-highlighted-end')
    expect(maximumDay).toHaveAttribute('data-highlighted')
    expect(beyondMaximumDay).not.toHaveAttribute('data-highlighted')
  })

  it('keeps backward highlight and disabled boundaries coherent with maximumLength', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        placeholder: new Temporal.PlainDate(1980, 1, 10),
        maximumLength: 3,
      },
    })

    const startDay = getByTestId('date-1-10')
    const day8 = getByTestId('date-1-8')
    const day7 = getByTestId('date-1-7')

    await user.click(startDay)
    expect(startDay).toHaveAttribute('data-selection-start')
    expect(day7).toHaveAttribute('aria-disabled', 'true')
    expect(day8).not.toHaveAttribute('aria-disabled', 'true')

    await user.hover(day8)

    expect(day8).toHaveAttribute('data-highlighted-start')
    expect(getByTestId('date-1-9')).toHaveAttribute('data-highlighted')
    expect(startDay).toHaveAttribute('data-highlighted-end')
    expect(day7).not.toHaveAttribute('data-highlighted')
  })

  describe('a11y', async () => {
    it('should pass axe accessibility tests when closed', async () => {
      const { calendar } = setup({
        calendarProps: {
          modelValue: calendarDateRange,
        },
      })

      expect(await axe(calendar)).toHaveNoViolations()
    })

    it('should pass axe accessibility tests when open', async () => {
      const { calendar } = setup({
        calendarProps: {
        },
      })

      calendar.click()

      expect(await axe(calendar)).toHaveNoViolations()
    })
  })
})

const ButtonCell = defineComponent({
  setup(_, { slots }) {
    return () => h('button', { type: 'button' }, slots.default?.())
  },
})

describe('range calendar - tabindex states', () => {
  it('sets tabindex to 0 for first can tab selected date when has modelValue', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        modelValue: calendarDateRange,
        minValue: new Temporal.PlainDate(1980, 1, 15),
        maxValue: new Temporal.PlainDate(1980, 1, 18),
      },
    })

    const firstCanTabSelectedDate = getByTestId('date-1-15')
    expect(firstCanTabSelectedDate).toHaveAttribute('tabindex', '0')
  })

  it('sets tabindex to 0 for focused date when start within the allowed time range', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        modelValue: calendarDateRange,
        minValue: new Temporal.PlainDate(1980, 1, 15),
        maxValue: new Temporal.PlainDate(1980, 1, 21),
      },
    })

    const focusedDay = getByTestId('date-1-20')
    expect(focusedDay).toHaveAttribute('tabindex', '0')
  })

  it('sets tabindex to 0 for focused date when end within the allowed time range', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        modelValue: calendarDateRange,
        minValue: new Temporal.PlainDate(1980, 1, 21),
        maxValue: new Temporal.PlainDate(1980, 1, 26),
      },
    })

    const focusedDay = getByTestId('date-1-25')
    expect(focusedDay).toHaveAttribute('tabindex', '0')
  })

  it('sets tabindex to 0 for first can tab selected date', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        placeholder: new Temporal.PlainDate(1980, 1, 20),
        maxValue: new Temporal.PlainDate(1980, 1, 19),
      },
    })

    const firstCanTabSelectedDate = getByTestId('date-1-1')
    expect(firstCanTabSelectedDate).toHaveAttribute('tabindex', '0')
  })

  it('sets tabindex to -1 for disabled and outside view dates when rendered as a button', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        modelValue: calendarDateRange,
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
        modelValue: calendarDateRange,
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
        modelValue: calendarDateRange,
        isDateDisabled: (date: DateValue) => date.day === 15,
      },
    })

    expect(getByTestId('date-1-15')).not.toHaveAttribute('tabindex')
    expect(getByTestId('date-12-31')).not.toHaveAttribute('tabindex')
  })

  it('sets tabindex to -1 for disabled and outside view dates when rendered as a child button', async () => {
    const { getByTestId } = setup({
      calendarProps: {
        modelValue: calendarDateRange,
        isDateDisabled: (date: DateValue) => date.day === 15,
      },
      triggerAsChild: true,
    })

    expect(getByTestId('date-1-15').tagName).toBe('BUTTON')
    expect(getByTestId('date-1-15')).toHaveAttribute('tabindex', '-1')
    expect(getByTestId('date-12-31')).toHaveAttribute('tabindex', '-1')
  })
})

describe('update:startValue details', () => {
  it('carries the press reason and event, and the placeholder follows with it', async () => {
    const onStart = vi.fn()
    const onPlaceholder = vi.fn()
    const user = userEvent.setup()
    const { getByTestId } = render(RangeCalendar, {
      props: { calendarProps: { 'modelValue': calendarDateRange, 'onUpdate:startValue': onStart, 'onUpdate:placeholder': onPlaceholder } as any },
    })
    await user.click(getByTestId('date-1-5'))
    const [value, details] = onStart.mock.lastCall!
    expect(value.toString()).toBe('1980-01-05')
    expect(details.reason).toBe('cell-press')
    expect(details.event).toBeInstanceOf(MouseEvent)
    expect(onPlaceholder).toHaveBeenLastCalledWith(new Temporal.PlainDate(1980, 1, 5), expect.objectContaining({ reason: 'cell-press' }))
  })

  it('a press that changes nothing leaves no reason behind for a later programmatic change', async () => {
    const onStart = vi.fn()
    const model = shallowRef<{ start: DateValue | undefined, end: DateValue | undefined }>({ start: new Temporal.PlainDate(1980, 1, 20), end: undefined })
    const calendar = effectScope().run(() => useRangeCalendar({ modelValue: () => model.value, locale: 'en-US', weekStartsOn: 0, onUpdateStartValue: onStart }))!
    // A start without an end and no hovered day: the press only records itself.
    calendar.select(new Temporal.PlainDate(1980, 1, 22), 'cell-press')
    await nextTick()
    expect(onStart).not.toHaveBeenCalled()

    model.value = { start: new Temporal.PlainDate(1980, 1, 5), end: new Temporal.PlainDate(1980, 1, 9) }
    await nextTick()
    await nextTick()
    expect(onStart).toHaveBeenLastCalledWith(new Temporal.PlainDate(1980, 1, 5), expect.objectContaining({ reason: 'imperative-action' }))
  })
})

describe('unavailable day after the range', () => {
  // 2024-01-18 is a Thursday, 2024-01-19 a Friday, 2024-01-20 a Saturday.
  const isDateUnavailable = (date: DateValue) => date.day === 20

  it('selects a single day before an unavailable day', async () => {
    const { getByTestId, calendar, user } = setup({
      calendarProps: { placeholder: new Temporal.PlainDate(2024, 1, 1), isDateUnavailable },
    })

    await user.click(getByTestId('date-1-19'))
    await user.click(getByTestId('date-1-19'))

    expect(getSelectedDays(calendar)).toHaveLength(1)
    expect(getByTestId('date-1-19')).toHaveAttribute('data-selection-start')
    expect(getByTestId('date-1-19')).toHaveAttribute('data-selection-end')
  })

  it('selects an end day whose time is later than the start time', async () => {
    const { getByTestId, calendar, user } = setup({
      calendarProps: {
        defaultValue: { start: new Temporal.PlainDateTime(2024, 1, 18, 8), end: undefined },
        placeholder: new Temporal.PlainDateTime(2024, 1, 18, 12),
        isDateUnavailable,
      },
    })

    await user.click(getByTestId('date-1-19'))

    expect(getSelectedDays(calendar)).toHaveLength(2)
    expect(getByTestId('date-1-19')).toHaveAttribute('data-selection-end')
  })
})

describe('rangeCalendar - numeric keypad', () => {
  it('starts a range with the numeric keypad Enter', async () => {
    const { getByTestId, calendar } = setup({ calendarProps: { placeholder: new Temporal.PlainDate(1980, 1, 20) } })
    const cell = getByTestId('date-1-5')
    cell.focus()

    await fireEvent.keyDown(cell, { key: 'Enter', code: 'NumpadEnter' })

    expect(calendar.querySelector('[data-selection-start]')).toBe(cell)
  })

  // Without NumLock the keypad sends the navigation keys with a `Numpad*` code.
  it('moves focus with the numeric keypad arrows', async () => {
    const { getByTestId } = setup({ calendarProps: { placeholder: new Temporal.PlainDate(1980, 1, 20) } })
    const cell = getByTestId('date-1-5')
    cell.focus()

    await fireEvent.keyDown(cell, { key: 'ArrowRight', code: 'Numpad6' })

    expect(getByTestId('date-1-6')).toHaveFocus()
  })
})

describe('bounded selections across unavailable days', () => {
  it.each([[1, 5], [5, 1]])('rejects a selection from day %i to %i across an unavailable day', async (start, end) => {
    const { getByTestId, user, calendar } = setup({
      calendarProps: {
        placeholder: calendarDateRange.start,
        maximumLength: 5,
        isDateUnavailable: date => date.day === 3,
      },
    })

    await user.click(getByTestId(`date-1-${start}`))
    // Click-only activation can leave the highlight on the originally focused day.
    await fireEvent.click(getByTestId(`date-1-${end}`))
    expect(calendar.querySelector('[data-selection-end]')).toBeNull()
    expect(getByTestId(`date-1-${start}`)).toHaveAttribute('data-selection-start')

    const adjacentDay = getByTestId(`date-1-${start === 1 ? 2 : 4}`)
    await user.click(adjacentDay)
    expect(getSelectedDays(calendar)).toHaveLength(2)
  })

  it.each([
    { fixedDate: 'start' as const, start: 1, end: 2, blocked: 4, allowed: 1 },
    { fixedDate: 'end' as const, start: 5, end: 6, blocked: 2, allowed: 4 },
  ])('validates edits to a completed range with a fixed $fixedDate', async ({ fixedDate, start, end, blocked, allowed }) => {
    const { getByTestId } = setup({
      calendarProps: {
        defaultValue: { start: new Temporal.PlainDate(1980, 1, start), end: new Temporal.PlainDate(1980, 1, end) },
        fixedDate,
        maximumLength: 6,
        isDateUnavailable: date => date.day === 3,
      },
    })

    await fireEvent.click(getByTestId(`date-1-${blocked}`))
    expect(getByTestId(`date-1-${start}`)).toHaveAttribute('data-selection-start')
    expect(getByTestId(`date-1-${end}`)).toHaveAttribute('data-selection-end')

    await fireEvent.click(getByTestId(`date-1-${allowed}`))
    expect(getByTestId(`date-1-${allowed}`)).toHaveAttribute(fixedDate === 'start' ? 'data-selection-end' : 'data-selection-start')
  })

  it('can trim an unavailable day out of a fixed-end range', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        defaultValue: { start: new Temporal.PlainDate(1980, 1, 1), end: new Temporal.PlainDate(1980, 1, 5) },
        fixedDate: 'end',
        isDateUnavailable: date => date.day === 3,
      },
    })

    const newStart = getByTestId('date-1-4')
    await user.hover(newStart)
    expect(newStart).toHaveAttribute('data-highlighted-start')
    await user.click(newStart)
    expect(newStart).toHaveAttribute('data-selection-start')
    expect(getByTestId('date-1-5')).toHaveAttribute('data-selection-end')
  })

  it('allows selection across an unavailable day when non-contiguous ranges are enabled', async () => {
    const { getByTestId, user } = setup({
      calendarProps: {
        placeholder: calendarDateRange.start,
        maximumLength: 5,
        isDateUnavailable: date => date.day === 3,
        allowNonContiguousRanges: true,
      },
    })
    await user.click(getByTestId('date-1-1'))
    await user.click(getByTestId('date-1-5'))
    expect(getByTestId('date-1-5')).toHaveAttribute('data-selection-end')
  })
})
