import type { DateValue } from '@internationalized/date'
import type { Component } from 'vue'
import type { YearPickerRootProps } from './YearPickerRoot.vue'
import { CalendarDate, CalendarDateTime, toZoned } from '@internationalized/date'
import userEvent from '@testing-library/user-event'
import { fireEvent, render } from '@testing-library/vue'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, h } from 'vue'
import { useTestKbd } from '@/shared'
import YearPicker from './story/_YearPicker.vue'

const calendarDate = new CalendarDate(1980, 1, 20)
const calendarDateTime = new CalendarDateTime(1980, 1, 20, 12, 30, 0, 0)
const zonedDateTime = toZoned(calendarDateTime, 'America/New_York')

const kbd = useTestKbd()

function setup(props: { pickerProps?: YearPickerRootProps, emits?: { 'onUpdate:modelValue'?: (data: DateValue) => void } } = {}) {
  const user = userEvent.setup()
  const returned = render(YearPicker, { props })
  const picker = returned.getByTestId('year-picker')
  expect(picker).toBeVisible()
  return { ...returned, user, picker }
}

function getSelectedYear(picker: HTMLElement) {
  return picker.querySelector<HTMLElement>('[data-selected]') as HTMLElement
}

function getSelectedYears(picker: HTMLElement) {
  return Array.from(picker.querySelectorAll<HTMLElement>('[data-selected]'))
}

it('should pass axe accessibility tests', async () => {
  const { picker } = setup()
  expect(await axe(picker)).toHaveNoViolations()
})

describe('year picker', async () => {
  it('respects a default value if provided - `CalendarDate`', async () => {
    const { getByTestId, picker } = setup({ pickerProps: { modelValue: calendarDate } })
    expect(getSelectedYear(picker)).toHaveTextContent('1980')
    expect(getByTestId('heading')).toHaveTextContent('1980 - 1991')
  })

  it('respects a default value if provided - `CalendarDateTime`', async () => {
    const { picker, getByTestId } = setup({ pickerProps: { modelValue: calendarDateTime } })
    expect(getSelectedYear(picker)).toHaveTextContent('1980')
    expect(getByTestId('heading')).toHaveTextContent('1980 - 1991')
  })

  it('respects a default value if provided - `ZonedDateTime`', async () => {
    const { picker, getByTestId } = setup({ pickerProps: { modelValue: zonedDateTime } })
    expect(getSelectedYear(picker)).toHaveTextContent('1980')
    expect(getByTestId('heading')).toHaveTextContent('1980 - 1991')
  })

  it('does not crash when modelValue is null', async () => {
    const { picker, rerender } = setup({ pickerProps: { modelValue: null } })

    expect(getSelectedYears(picker)).toHaveLength(0)

    await rerender({
      pickerProps: {
        modelValue: calendarDate,
      },
    })

    expect(getSelectedYear(picker)).toHaveTextContent('1980')
  })

  it('navigates to next decade using next button', async () => {
    const { getByTestId, user } = setup({ pickerProps: { modelValue: calendarDate } })

    const heading = getByTestId('heading')
    const nextBtn = getByTestId('next-button')

    expect(heading).toHaveTextContent('1980 - 1991')
    await user.click(nextBtn)
    expect(heading).toHaveTextContent('1992 - 2003')
    await user.click(nextBtn)
    expect(heading).toHaveTextContent('2004 - 2015')
  })

  it('keeps the visible decade when modelValue is a new object for the same year', async () => {
    const selected = new CalendarDate(1980, 1, 20)
    const { getByTestId, user, rerender } = setup({ pickerProps: { modelValue: selected } })
    const heading = getByTestId('heading')

    await user.click(getByTestId('next-button'))
    expect(heading).toHaveTextContent('1992 - 2003')

    await rerender({ pickerProps: { modelValue: selected.copy() } })

    expect(heading).toHaveTextContent('1992 - 2003')
  })

  it('moves the visible decade when the selected year changes', async () => {
    const { getByTestId, user, rerender } = setup({ pickerProps: { modelValue: new CalendarDate(1980, 1, 20) } })

    await user.click(getByTestId('next-button'))
    expect(getByTestId('heading')).toHaveTextContent('1992 - 2003')

    await rerender({ pickerProps: { modelValue: new CalendarDate(2010, 1, 1) } })

    expect(getByTestId('heading')).toHaveTextContent('2010 - 2021')
  })

  it('navigates to prev decade using prev button', async () => {
    const { getByTestId, user } = setup({ pickerProps: { modelValue: calendarDate } })

    const heading = getByTestId('heading')
    const prevBtn = getByTestId('prev-button')

    expect(heading).toHaveTextContent('1980 - 1991')
    await user.click(prevBtn)
    expect(heading).toHaveTextContent('1968 - 1979')
    await user.click(prevBtn)
    expect(heading).toHaveTextContent('1956 - 1967')
  })

  it('allows years to be deselected by clicking the selected year', async () => {
    const { user, picker, rerender } = setup({
      pickerProps: { modelValue: calendarDate },
      emits: { 'onUpdate:modelValue': (data: DateValue) => rerender({ pickerProps: { modelValue: data } }) },
    })

    const selectedYear = getSelectedYear(picker)
    expect(selectedYear).toHaveTextContent('1980')
    await user.click(selectedYear)
    expect(getSelectedYear(picker)).toBe(null)
  })

  it.each([kbd.ENTER, kbd.SPACE])('allows deselection with %s key', async (key) => {
    const { user, picker, rerender } = setup({
      pickerProps: { modelValue: calendarDate },
      emits: { 'onUpdate:modelValue': (data: DateValue) => rerender({ pickerProps: { modelValue: data } }) },
    })

    const selectedYear = getSelectedYear(picker)
    expect(selectedYear).toHaveTextContent('1980')
    selectedYear!.focus()
    await user.keyboard(key)
    expect(getSelectedYear(picker)).toBe(null)
  })

  it('allows selection with mouse', async () => {
    const { getByTestId, user, picker } = setup({
      pickerProps: { placeholder: zonedDateTime },
    })

    const year1985 = getByTestId('year-1985')
    expect(year1985).toHaveTextContent('1985')
    await user.click(year1985)

    const selectedYear = getSelectedYear(picker)
    expect(selectedYear).toHaveTextContent('1985')
  })

  it.each([kbd.ENTER, kbd.SPACE])('allows selection with %s key', async (key) => {
    const { getByTestId, user, picker } = setup({
      pickerProps: { placeholder: zonedDateTime },
    })

    const year1985 = getByTestId('year-1985')
    year1985.focus()
    await user.keyboard(key)

    const selectedYear = getSelectedYear(picker)
    expect(selectedYear).toHaveTextContent('1985')
  })

  it('should not allow navigation before the `minValue` (prev button)', async () => {
    const { getByTestId, user } = setup({
      pickerProps: {
        modelValue: calendarDate,
        minValue: new CalendarDate(1980, 1, 1),
      },
    })

    const prevBtn = getByTestId('prev-button')
    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('1980 - 1991')
    expect(prevBtn).toHaveAttribute('aria-disabled', 'true')
    expect(prevBtn).toHaveAttribute('data-disabled')

    await user.click(prevBtn)
    expect(heading).toHaveTextContent('1980 - 1991')
  })

  it('should not allow navigation after the `maxValue` (next button)', async () => {
    const { getByTestId, user } = setup({
      pickerProps: {
        modelValue: calendarDate,
        maxValue: new CalendarDate(1991, 12, 31),
      },
    })

    const nextBtn = getByTestId('next-button')
    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('1980 - 1991')
    expect(nextBtn).toHaveAttribute('aria-disabled', 'true')
    expect(nextBtn).toHaveAttribute('data-disabled')

    await user.click(nextBtn)
    expect(heading).toHaveTextContent('1980 - 1991')
  })

  it('handles unavailable years appropriately', async () => {
    const { getByTestId, user } = setup({
      pickerProps: {
        placeholder: calendarDate,
        isYearUnavailable: (date: DateValue) => {
          return date.year === 1985
        },
      },
    })

    const year1985 = getByTestId('year-1985')
    expect(year1985).toHaveTextContent('1985')
    expect(year1985).toHaveAttribute('data-unavailable')
    expect(year1985).toHaveAttribute('aria-disabled', 'true')
    await user.click(year1985)
    expect(year1985).not.toHaveAttribute('data-selected')
  })

  it('handles disabled years appropriately', async () => {
    const { getByTestId, user } = setup({
      pickerProps: {
        placeholder: calendarDate,
        isYearDisabled: (date: DateValue) => {
          return date.year === 1985
        },
      },
    })

    const year1985 = getByTestId('year-1985')
    expect(year1985).toHaveTextContent('1985')
    expect(year1985).toHaveAttribute('data-disabled')
    expect(year1985).toHaveAttribute('aria-disabled', 'true')
    await user.click(year1985)
    expect(year1985).not.toHaveAttribute('data-selected')
  })

  it('doesnt allow focus or interaction when `disabled` is `true`', async () => {
    const { getByTestId, user } = setup({
      pickerProps: {
        placeholder: calendarDate,
        disabled: true,
      },
    })

    const grid = getByTestId('grid')
    expect(grid).toHaveAttribute('aria-disabled', 'true')
    expect(grid).toHaveAttribute('data-disabled')

    const year1980 = getByTestId('year-1980')
    expect(year1980).toHaveAttribute('aria-disabled', 'true')
    expect(year1980).toHaveAttribute('data-disabled')

    await user.click(year1980)
    expect(year1980).not.toHaveAttribute('data-selected')
    year1980.focus()
    expect(year1980).not.toHaveFocus()

    const prevButton = getByTestId('prev-button')
    const nextButton = getByTestId('next-button')
    expect(prevButton).toBeDisabled()
    expect(nextButton).toBeDisabled()
  })

  it('prevents selection but allows focus when `readonly` is `true`', async () => {
    const { getByTestId, user } = setup({
      pickerProps: {
        placeholder: calendarDate,
        readonly: true,
      },
    })

    const grid = getByTestId('grid')
    expect(grid).toHaveAttribute('aria-readonly', 'true')
    expect(grid).toHaveAttribute('data-readonly')

    const year1980 = getByTestId('year-1980')
    await user.click(year1980)
    expect(year1980).not.toHaveAttribute('data-selected')
    year1980.focus()
    expect(year1980).toHaveFocus()
  })
})

describe('year picker - keyboard navigation', () => {
  it('navigates with arrow keys within the grid', async () => {
    const { getByTestId, user } = setup({
      pickerProps: { placeholder: calendarDate },
    })

    const year1980 = getByTestId('year-1980')
    year1980.focus()
    expect(year1980).toHaveFocus()

    await user.keyboard(kbd.ARROW_RIGHT)
    expect(getByTestId('year-1981')).toHaveFocus()

    await user.keyboard(kbd.ARROW_DOWN)
    expect(getByTestId('year-1985')).toHaveFocus()

    await user.keyboard(kbd.ARROW_LEFT)
    expect(getByTestId('year-1984')).toHaveFocus()

    await user.keyboard(kbd.ARROW_UP)
    expect(getByTestId('year-1980')).toHaveFocus()
  })

  it('navigates to next/prev page with PageDown/PageUp', async () => {
    const { getByTestId, user } = setup({
      pickerProps: { placeholder: calendarDate },
    })

    const year1980 = getByTestId('year-1980')
    year1980.focus()
    expect(year1980).toHaveFocus()
    expect(getByTestId('heading')).toHaveTextContent('1980 - 1991')

    await user.keyboard(kbd.PAGE_DOWN)
    expect(getByTestId('heading')).toHaveTextContent('1992 - 2003')

    await user.keyboard(kbd.PAGE_UP)
    expect(getByTestId('heading')).toHaveTextContent('1980 - 1991')
  })

  it('skips disabled candidate year when navigating to next page', async () => {
    const { getByTestId, user } = setup({
      pickerProps: {
        placeholder: calendarDate,
        isYearDisabled: (date: DateValue) => date.year === 1992,
      },
    })

    const year1980 = getByTestId('year-1980')
    year1980.focus()
    expect(year1980).toHaveFocus()

    await user.keyboard(kbd.PAGE_DOWN)
    expect(getByTestId('heading')).toHaveTextContent('1992 - 2003')
    expect(getByTestId('year-1992')).toHaveAttribute('data-disabled')
    expect(getByTestId('year-1993')).toHaveFocus()
  })

  it('falls back to the nearest enabled year when paged candidate is missing on PageDown', async () => {
    const { getByTestId, user } = setup({
      pickerProps: {
        placeholder: calendarDate,
        nextPage: date => date.add({ years: 13 }),
      },
    })

    const year1980 = getByTestId('year-1980')
    year1980.focus()
    expect(year1980).toHaveFocus()

    await user.keyboard(kbd.PAGE_DOWN)

    expect(getByTestId('heading')).toHaveTextContent('1993 - 2004')
    expect(getByTestId('year-1993')).toHaveFocus()
  })

  it('falls back to the nearest enabled year when paged candidate is missing on PageUp', async () => {
    const { getByTestId, user } = setup({
      pickerProps: {
        placeholder: calendarDate,
        prevPage: date => date.subtract({ years: 24 }),
      },
    })

    const year1980 = getByTestId('year-1980')
    year1980.focus()
    expect(year1980).toHaveFocus()

    await user.keyboard(kbd.PAGE_UP)

    expect(getByTestId('heading')).toHaveTextContent('1956 - 1967')
    expect(getByTestId('year-1967')).toHaveFocus()
  })

  it.each([
    { navigation: 'default', nextPage: undefined, prevPage: undefined },
    { navigation: 'custom', nextPage: (date: DateValue) => date.add({ years: 12 }), prevPage: (date: DateValue) => date.subtract({ years: 12 }) },
  ])('can open a page that is only partly in range with $navigation navigation', async ({ nextPage, prevPage }) => {
    const { getByTestId, user } = setup({
      pickerProps: {
        defaultPlaceholder: calendarDate,
        minValue: new CalendarDate(1975, 6, 1),
        maxValue: new CalendarDate(1995, 6, 1),
        nextPage,
        prevPage,
      },
    })
    const next = getByTestId('next-button')
    const prev = getByTestId('prev-button')
    expect(getByTestId('heading')).toHaveTextContent('1980 - 1991')
    expect(next).not.toHaveAttribute('data-disabled')
    expect(prev).not.toHaveAttribute('data-disabled')

    await user.click(next)
    expect(getByTestId('heading')).toHaveTextContent('1992 - 2003')
    expect(getByTestId('year-1995')).not.toHaveAttribute('data-disabled')
    expect(next).toHaveAttribute('data-disabled')

    await user.click(prev)
    await user.click(prev)
    expect(getByTestId('heading')).toHaveTextContent('1968 - 1979')
    expect(getByTestId('year-1975')).not.toHaveAttribute('data-disabled')
    expect(prev).toHaveAttribute('data-disabled')
  })

  it('disables a custom page button when it brings no selectable year into view', async () => {
    const { getByTestId } = setup({
      pickerProps: {
        defaultPlaceholder: calendarDate,
        minValue: new CalendarDate(1982, 6, 1),
        maxValue: new CalendarDate(1985, 6, 1),
        nextPage: date => date.add({ years: 1 }),
        prevPage: date => date.subtract({ years: 1 }),
      },
    })
    expect(getByTestId('next-button')).toHaveAttribute('data-disabled')
    expect(getByTestId('prev-button')).toHaveAttribute('data-disabled')
  })

  it('wraps around years when navigating past boundaries', async () => {
    const { getByTestId, user } = setup({
      pickerProps: { placeholder: calendarDate },
    })

    const year1991 = getByTestId('year-1991')
    year1991.focus()
    expect(year1991).toHaveFocus()

    await user.keyboard(kbd.ARROW_RIGHT)
    expect(getByTestId('heading')).toHaveTextContent('1992 - 2003')
    expect(getByTestId('year-1992')).toHaveFocus()
  })
})

describe('year picker - multiple', () => {
  it('handles multiple selection', async () => {
    const d1 = new CalendarDate(1980, 1, 1)
    const d2 = new CalendarDate(1985, 1, 1)

    const { picker, getByTestId, user, rerender } = setup({
      pickerProps: { modelValue: [d1, d2], multiple: true },
      emits: { 'onUpdate:modelValue': (data: DateValue) => rerender({ pickerProps: { modelValue: data as any, multiple: true } }) },
    } as any)

    const selectedYears = getSelectedYears(picker)
    expect(selectedYears.length).toBe(2)

    const year1988 = getByTestId('year-1988')
    await user.click(year1988)

    expect(getSelectedYears(picker).length).toBe(3)
  })

  it('allows deselection in multiple mode', async () => {
    const d1 = new CalendarDate(1980, 1, 1)
    const d2 = new CalendarDate(1985, 1, 1)

    const { picker, user, rerender } = setup({
      pickerProps: { modelValue: [d1, d2], multiple: true },
      emits: { 'onUpdate:modelValue': (data: DateValue) => rerender({ pickerProps: { modelValue: data as any, multiple: true } }) },
    } as any)

    const selectedYears = getSelectedYears(picker)
    expect(selectedYears.length).toBe(2)

    await user.click(selectedYears[0])
    expect(getSelectedYears(picker).length).toBe(1)
  })
})

describe('year picker - yearsPerPage', () => {
  it('respects custom yearsPerPage prop', async () => {
    const { getByTestId } = setup({
      pickerProps: {
        placeholder: calendarDate,
        yearsPerPage: 16,
      },
    })

    const heading = getByTestId('heading')
    expect(heading).toHaveTextContent('1980 - 1995')
  })
})

const ButtonCell = defineComponent({
  setup(_, { slots }) {
    return () => h('button', { type: 'button' }, slots.default?.())
  },
})

describe('year picker - tabindex states', () => {
  function renderPicker(triggerAs?: string | Component) {
    return render(YearPicker, {
      props: {
        pickerProps: {
          modelValue: new CalendarDate(2000, 1, 1),
          isYearDisabled: (date: DateValue) => date.year === 2002,
        },
        triggerAs,
      },
    })
  }

  it('keeps an enabled year in the tab order when the placeholder year is disabled', async () => {
    const { getByTestId, user } = setup({
      pickerProps: { defaultPlaceholder: new CalendarDate(1986, 1, 1), minValue: new CalendarDate(1982, 1, 1), maxValue: new CalendarDate(1985, 12, 31) },
    })
    expect(getByTestId('year-1986')).not.toHaveAttribute('tabindex')

    // Both navigation buttons are disabled, so the grid is the first tab stop.
    await user.tab()
    expect(getByTestId('year-1982')).toHaveFocus()
    await user.keyboard(kbd.ARROW_RIGHT)
    expect(getByTestId('year-1983')).toHaveFocus()
  })

  it('omits tabindex on disabled years rendered as the default div', () => {
    const { getByTestId } = renderPicker()
    expect(getByTestId('year-2000')).toHaveAttribute('tabindex', '0')
    expect(getByTestId('year-2001')).toHaveAttribute('tabindex', '-1')
    expect(getByTestId('year-2002')).not.toHaveAttribute('tabindex')
  })

  it.each([
    ['a button', 'button'],
    ['a component that renders a button', ButtonCell],
  ])('sets tabindex -1 on disabled years rendered as %s', (_, triggerAs) => {
    const { getByTestId } = renderPicker(triggerAs)
    expect(getByTestId('year-2000')).toHaveAttribute('tabindex', '0')
    expect(getByTestId('year-2002').tagName).toBe('BUTTON')
    expect(getByTestId('year-2002')).toHaveAttribute('tabindex', '-1')
  })
})

describe('year picker - Home, End and the numeric keypad', () => {
  const placeholder = new CalendarDate(1980, 1, 20)

  it('moves to the first and last year of the row with Home and End', async () => {
    const { getByTestId, user } = setup({ pickerProps: { placeholder } })
    getByTestId('year-1986').focus()

    await user.keyboard(kbd.END)
    expect(getByTestId('year-1987')).toHaveFocus()

    await user.keyboard(kbd.HOME)
    expect(getByTestId('year-1984')).toHaveFocus()

    // Already at the start of the row: stays put.
    await user.keyboard(kbd.HOME)
    expect(getByTestId('year-1984')).toHaveFocus()
  })

  it('skips a disabled year at the row boundary', async () => {
    const { getByTestId, user } = setup({
      pickerProps: { placeholder, isYearDisabled: date => date.year === 1984 },
    })
    getByTestId('year-1986').focus()

    await user.keyboard(kbd.HOME)
    expect(getByTestId('year-1985')).toHaveFocus()
  })

  it('selects with the numeric keypad Enter', async () => {
    const { getByTestId, picker } = setup({ pickerProps: { placeholder } })
    const cell = getByTestId('year-1986')
    cell.focus()

    await fireEvent.keyDown(cell, { key: 'Enter', code: 'NumpadEnter' })

    expect(picker.querySelector('[data-selected]')).toBe(cell)
  })

  it('moves focus with the numeric keypad arrows', async () => {
    const { getByTestId } = setup({ pickerProps: { placeholder } })
    const cell = getByTestId('year-1986')
    cell.focus()

    await fireEvent.keyDown(cell, { key: 'ArrowRight', code: 'Numpad6' })

    expect(getByTestId('year-1987')).toHaveFocus()
  })
})
