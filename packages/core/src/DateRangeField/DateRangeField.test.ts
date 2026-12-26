import type { DateValue } from '@internationalized/date'

import type { DateRangeFieldRootProps } from './DateRangeFieldRoot.vue'
import { CalendarDate, CalendarDateTime, isWeekend, toZoned } from '@internationalized/date'
import userEvent from '@testing-library/user-event'
import { fireEvent, render } from '@testing-library/vue'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { useTestKbd } from '@/shared'
import DateRangeField from './story/_DateRangeField.vue'

const calendarDate = {
  start: new CalendarDate(2022, 1, 1),
  end: new CalendarDate(2022, 3, 1),
}

const calendarDateTime = {
  start: new CalendarDateTime(2022, 1, 1, 12, 30),
  end: new CalendarDateTime(2022, 3, 1, 12, 30),
}
const zonedDateTime = {
  start: toZoned(calendarDateTime.start, 'America/New_York'),
  end: toZoned(calendarDateTime.end, 'America/New_York'),
}

const kbd = useTestKbd()

function setup(props: { dateFieldProps?: DateRangeFieldRootProps, emits?: { 'onUpdate:modelValue'?: (data: DateValue) => void } } = {}) {
  const user = userEvent.setup()
  const returned = render(DateRangeField, { props })

  const start = {
    month: returned.getByTestId('start-month'),
    day: returned.getByTestId('start-day'),
    year: returned.getByTestId('start-year'),
  }

  const end = {
    month: returned.getByTestId('end-month'),
    day: returned.getByTestId('end-day'),
    year: returned.getByTestId('end-year'),
  }

  const input = returned.getByTestId('input')
  const label = returned.getByTestId('label')

  return { ...returned, user, start, end, input, label }
}

it('should pass axe accessibility tests', async () => {
  const { container } = setup()
  expect(await axe(container)).toHaveNoViolations()
})

describe('dateField', async () => {
  it('clears midnight and noon, shown as 0 in an `h11` locale, with backspace', async () => {
    const { user, getByTestId } = setup({
      dateFieldProps: {
        defaultValue: { start: new CalendarDateTime(2024, 1, 20, 0, 30), end: new CalendarDateTime(2024, 1, 21, 12, 30) },
        locale: 'en-US-u-hc-h11',
      },
    })

    for (const testId of ['start-hour', 'end-hour']) {
      expect(getByTestId(testId).textContent).toBe('0')
      await user.click(getByTestId(testId))
      await user.keyboard(kbd.BACKSPACE)
      expect(getByTestId(testId)).toHaveAttribute('data-placeholder', '')
    }
  })

  it('advances focus through segments in DOM order when typing in RTL', async () => {
    const { user, start, end } = setup({
      dateFieldProps: {
        dir: 'rtl',
      },
    })

    await user.click(start.month)
    expect(start.month).toHaveFocus()
    await user.keyboard('{2}')
    expect(start.day).toHaveFocus()
    await user.keyboard('{19}')
    expect(start.year).toHaveFocus()
    await user.keyboard('1980')
    expect(end.month).toHaveFocus()
  })

  it('populates segment with value - `CalendarDate`', async () => {
    const { start, end } = setup({
      dateFieldProps: { modelValue: calendarDate },
    })

    expect(start.month).toHaveTextContent(String(calendarDate.start.month))
    expect(start.day).toHaveTextContent(String(calendarDate.start.day))
    expect(start.year).toHaveTextContent(String(calendarDate.start.year))

    expect(end.month).toHaveTextContent(String(calendarDate.end.month))
    expect(end.day).toHaveTextContent(String(calendarDate.end.day))
    expect(end.year).toHaveTextContent(String(calendarDate.end.year))
  })

  it('populates segment with value - `CalendarDateTime`', async () => {
    const { start, end, getByTestId } = setup({
      dateFieldProps: {
        modelValue: calendarDateTime,
        granularity: 'second',
      },
    })

    expect(start.month).toHaveTextContent(String(calendarDateTime.start.month))
    expect(start.day).toHaveTextContent(String(calendarDateTime.start.day))
    expect(start.year).toHaveTextContent(String(calendarDateTime.start.year))
    expect(getByTestId('start-hour')).toHaveTextContent(String(calendarDateTime.start.hour))
    expect(getByTestId('start-minute')).toHaveTextContent(String(calendarDateTime.start.minute))
    expect(getByTestId('start-second')).toHaveTextContent(String(calendarDateTime.start.second))

    expect(end.month).toHaveTextContent(String(calendarDateTime.end.month))
    expect(end.day).toHaveTextContent(String(calendarDateTime.end.day))
    expect(end.year).toHaveTextContent(String(calendarDateTime.end.year))
    expect(getByTestId('end-hour')).toHaveTextContent(String(calendarDateTime.end.hour))
    expect(getByTestId('end-minute')).toHaveTextContent(String(calendarDateTime.end.minute))
    expect(getByTestId('end-second')).toHaveTextContent(String(calendarDateTime.end.second))
  })

  it('populates segment with value - `ZonedDateTime`', async () => {
    const { start, end, getByTestId } = setup({
      dateFieldProps: {
        modelValue: zonedDateTime,
        granularity: 'second',
      },
    })

    expect(start.month).toHaveTextContent(String(calendarDateTime.start.month))
    expect(start.day).toHaveTextContent(String(calendarDateTime.start.day))
    expect(start.year).toHaveTextContent(String(calendarDateTime.start.year))
    expect(getByTestId('start-hour')).toHaveTextContent(String(calendarDateTime.start.hour))
    expect(getByTestId('start-minute')).toHaveTextContent(String(calendarDateTime.start.minute))
    expect(getByTestId('start-second')).toHaveTextContent(String(calendarDateTime.start.second))

    expect(end.month).toHaveTextContent(String(calendarDateTime.end.month))
    expect(end.day).toHaveTextContent(String(calendarDateTime.end.day))
    expect(end.year).toHaveTextContent(String(calendarDateTime.end.year))
    expect(getByTestId('end-hour')).toHaveTextContent(String(calendarDateTime.end.hour))
    expect(getByTestId('end-minute')).toHaveTextContent(String(calendarDateTime.end.minute))
    expect(getByTestId('end-second')).toHaveTextContent(String(calendarDateTime.end.second))
  })

  it('navigates between the fields', async () => {
    const { getByTestId, user } = setup({
      dateFieldProps: { modelValue: calendarDate },
    })

    const fields = ['start', 'end'] as const
    const segments = ['month', 'day', 'year'] as const

    await user.click(getByTestId('start-month'))

    for (const field of fields) {
      for (const segment of segments) {
        if (field === 'start' && segment === 'month')
          continue
        const seg = getByTestId(`${field}-${segment}`)
        await user.keyboard(kbd.ARROW_RIGHT)
        expect(seg).toHaveFocus()
      }
    }

    await user.click(getByTestId('start-month'))

    for (const field of fields) {
      for (const segment of segments) {
        if (field === 'start' && segment === 'month')
          continue
        const seg = getByTestId(`${field}-${segment}`)
        await user.keyboard(kbd.TAB)
        expect(seg).toHaveFocus()
      }
    }
  })

  it('navigates between the fields - right to left', async () => {
    const { getByTestId, user } = setup({
      dateFieldProps: { modelValue: calendarDate },
    })

    const fields = ['end', 'start'] as const
    const segments = ['year', 'day', 'month'] as const

    await user.click(getByTestId('end-year'))

    for (const field of fields) {
      for (const segment of segments) {
        if (field === 'end' && segment === 'year')
          continue
        const seg = getByTestId(`${field}-${segment}`)
        await user.keyboard(kbd.ARROW_LEFT)
        expect(seg).toHaveFocus()
      }
    }

    await user.click(getByTestId('end-year'))

    for (const field of fields) {
      for (const segment of segments) {
        if (field === 'end' && segment === 'year')
          continue
        const seg = getByTestId(`${field}-${segment}`)
        await user.keyboard(kbd.SHIFT_TAB)
        expect(seg).toHaveFocus()
      }
    }
  })

  it('binds to the value', async () => {
    const { start, end, user } = setup({
      dateFieldProps: { modelValue: calendarDate },
    })
    expect(start.month).toHaveTextContent(String(calendarDate.start.month))
    expect(end.month).toHaveTextContent(String(calendarDate.end.month))

    await user.click(start.month)
    await user.keyboard('2')
    expect(start.month).toHaveTextContent('2')
    expect(end.month).toHaveTextContent(String(calendarDate.end.month))
  })
})

describe('a typed day the month doesn\'t have', () => {
  const range = { start: new CalendarDate(2026, 11, 30), end: new CalendarDate(2026, 12, 5) }

  function setupRange() {
    const emitted: any[] = []
    const returned = setup({
      dateFieldProps: { modelValue: range, locale: 'en-GB' },
      emits: {
        'onUpdate:modelValue': (data) => {
          emitted.push(data)
          return returned.rerender({ dateFieldProps: { modelValue: data as any, locale: 'en-GB' } })
        },
      },
    })
    return { ...returned, emitted }
  }

  it('is kept while focus stays in its half of the range', async () => {
    const { user, start, emitted } = setupRange()

    await user.click(start.day)
    await user.keyboard('31')
    expect(start.month).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(start.year).toHaveFocus()

    expect(start.day).toHaveTextContent('31')
    expect(emitted.at(-1)).toEqual({ start: undefined, end: range.end })

    await user.keyboard('{ArrowLeft}')
    await user.keyboard('12')
    expect(start.day).toHaveTextContent('31')
    expect(String(emitted.at(-1).start)).toBe('2026-12-31')
  })

  it('snaps to the month\'s last day when focus moves to the other half', async () => {
    const { user, start, end, emitted } = setupRange()

    await user.click(start.day)
    await user.keyboard('31')
    emitted.length = 0
    await user.click(end.day)

    expect(start.day).toHaveTextContent('30')
    expect(emitted).toHaveLength(1)
    expect(String(emitted[0].start)).toBe('2026-11-30')
    expect(String(emitted[0].end)).toBe('2026-12-05')
  })

  it('snaps when typing the last digit moves focus on to the other half', async () => {
    const emitted: any[] = []
    const { user, start, end } = setup({
      dateFieldProps: { locale: 'en-GB', placeholder: new CalendarDate(2026, 1, 1) },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await user.click(start.day)
    await user.keyboard('31112026')

    expect(end.day).toHaveFocus()
    expect(start.day).toHaveTextContent('30')
    expect(emitted).toHaveLength(1)
    expect(String(emitted[0].start)).toBe('2026-11-30')
  })

  it('snaps the end when focus leaves the field', async () => {
    const { user, end, emitted } = setupRange()

    await user.click(end.month)
    await user.keyboard('02')
    await user.click(end.day)
    await user.keyboard('30')
    expect(end.day).toHaveTextContent('30')
    expect(end.month).toHaveFocus()
    emitted.length = 0
    await user.tab()
    expect(end.day).toHaveTextContent('30')
    await user.tab()

    expect(end.day).toHaveTextContent('28')
    expect(emitted).toHaveLength(1)
    expect(String(emitted[0].start)).toBe('2026-11-30')
    expect(String(emitted[0].end)).toBe('2026-02-28')
  })

  it('emits nothing when focus leaves a range whose dates exist', async () => {
    const { user, start, end, emitted } = setupRange()

    await user.click(start.day)
    await user.click(end.year)
    await user.tab()

    expect(emitted).toEqual([])
  })

  it.each(['hour', 'minute'])('is kept, and that date held back, when the %s is stepped with the arrow keys', async (part) => {
    const emitted: any[] = []
    const timed = { start: new CalendarDateTime(2026, 11, 30, 10, 30), end: new CalendarDateTime(2026, 12, 5, 10, 30) }
    const returned = setup({
      dateFieldProps: { modelValue: timed, locale: 'en-GB', hourCycle: 24 },
      emits: {
        'onUpdate:modelValue': (data) => {
          emitted.push(data)
          return returned.rerender({ dateFieldProps: { modelValue: data as any, locale: 'en-GB', hourCycle: 24 } })
        },
      },
    })
    const { user, start, getByTestId } = returned

    await user.click(start.day)
    await user.keyboard('31')
    expect(start.day).toHaveTextContent('31')
    expect(emitted.at(-1).start).toBeUndefined()
    emitted.length = 0

    const segment = getByTestId(`start-${part}`)
    const before = segment.textContent
    await user.click(segment)
    await user.keyboard('{ArrowUp}')

    expect(segment.textContent).not.toBe(before)
    expect(start.day).toHaveTextContent('31')
    expect(emitted.filter(data => data.start)).toEqual([])
  })

  it('is left alone when the field has become readonly', async () => {
    const { user, start, emitted, rerender } = setupRange()

    await user.click(start.day)
    await user.keyboard('31')
    emitted.length = 0
    await rerender({ dateFieldProps: { modelValue: { start: undefined, end: range.end } as any, locale: 'en-GB', readonly: true } })
    await fireEvent.focusOut(start.month)

    expect(start.day).toHaveTextContent('31')
    expect(emitted).toEqual([])
  })
})

describe('typing 0 over a month or day', () => {
  it.each(['start', 'end'] as const)('clears the %s of the range', async (type) => {
    const emitted: any[] = []
    const returned = setup({
      dateFieldProps: { modelValue: calendarDate },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await returned.user.click(returned[type].month)
    await returned.user.keyboard('{0}')

    expect(returned[type].month).toHaveTextContent('mm')
    expect(emitted).toEqual([{ ...calendarDate, [type]: undefined }])
  })
})

describe('clearing one end of the range with no `modelValue` bound', () => {
  it.each([
    { name: '0 typed over the month', keys: '{0}' },
    { name: 'Backspace over a one-digit month', keys: '{Backspace}' },
  ])('emits the range without its start once for $name', async ({ keys }) => {
    const emitted: any[] = []
    const { user, start } = setup({
      dateFieldProps: { defaultValue: calendarDate },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await user.click(start.month)
    await user.keyboard(keys)
    await new Promise(resolve => setTimeout(resolve))

    expect(start.month).toHaveTextContent('mm')
    expect(emitted).toEqual([{ ...calendarDate, start: undefined }])
  })
})

describe('hidden input value', () => {
  it.each([
    { label: 'no value', modelValue: undefined, expected: '' },
    { label: 'only a start', modelValue: { start: calendarDate.start, end: undefined }, expected: '' },
    { label: 'only an end', modelValue: { start: undefined, end: calendarDate.end }, expected: '' },
    { label: 'a complete date range', modelValue: calendarDate, expected: '2022-01-01 - 2022-03-01' },
    { label: 'a complete date time range', modelValue: calendarDateTime, expected: '2022-01-01T12:30:00 - 2022-03-01T12:30:00' },
  ])('is "$expected" for $label', ({ modelValue, expected }) => {
    const { container } = setup({ dateFieldProps: { modelValue, name: 'range' } })
    expect(container.querySelector('input')).toHaveValue(expected)
  })

  it('is filled once the second date is typed and emptied when a date is cleared', async () => {
    const { container, start, end, user } = setup({ dateFieldProps: { name: 'range', locale: 'en-US' } })
    const input = container.querySelector('input')

    await user.click(start.month)
    await user.keyboard('01012022')
    expect(input).toHaveValue('')

    await user.keyboard('03012022')
    expect(input).toHaveValue('2022-01-01 - 2022-03-01')

    await user.click(end.day)
    await user.keyboard(kbd.BACKSPACE)
    expect(input).toHaveValue('')
  })
})

describe('unavailable days inside the range', () => {
  // 2024-01-15 is a Monday, 2024-01-19 a Friday.
  const isDateUnavailable = (date: DateValue) => isWeekend(date, 'en-US')

  it('does not mark a single-day range invalid when the next day is unavailable', () => {
    const friday = new CalendarDate(2024, 1, 19)
    const { input, start } = setup({ dateFieldProps: { modelValue: { start: friday, end: friday }, isDateUnavailable } })
    expect(input).not.toHaveAttribute('data-invalid')
    expect(start.day).not.toHaveAttribute('aria-invalid')
  })

  it('does not check the day after the end of a date-time range', () => {
    const { input } = setup({
      dateFieldProps: {
        modelValue: { start: new CalendarDateTime(2024, 1, 15, 9), end: new CalendarDateTime(2024, 1, 19, 17) },
        granularity: 'hour',
        isDateUnavailable,
      },
    })
    expect(input).not.toHaveAttribute('data-invalid')
  })

  it('marks a range with an unavailable day inside invalid', () => {
    const { input } = setup({
      dateFieldProps: { modelValue: { start: new CalendarDate(2024, 1, 18), end: new CalendarDate(2024, 1, 22) }, isDateUnavailable },
    })
    expect(input).toHaveAttribute('data-invalid', '')
  })
})
