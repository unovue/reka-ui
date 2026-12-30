import type { DateRangeFieldRootProps } from './DateRangeFieldRoot.vue'
import type { DateRange } from '@/shared/date'
import userEvent from '@testing-library/user-event'
import { fireEvent, render } from '@testing-library/vue'
import { describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { useTestKbd } from '@/shared'
import { DateRangeFieldRoot } from '.'
import DateRangeField from './story/_DateRangeField.vue'

const calendarDate = {
  start: new Temporal.PlainDate(2022, 1, 1),
  end: new Temporal.PlainDate(2022, 3, 1),
}

const calendarDateTime = {
  start: new Temporal.PlainDateTime(2022, 1, 1, 12, 30),
  end: new Temporal.PlainDateTime(2022, 3, 1, 12, 30),
}
const zonedDateTime = {
  start: calendarDateTime.start.toZonedDateTime('America/New_York'),
  end: calendarDateTime.end.toZonedDateTime('America/New_York'),
}

const kbd = useTestKbd()

function setup(props: { dateFieldProps?: DateRangeFieldRootProps, emits?: { 'onUpdate:modelValue'?: (data: DateRange) => void } } = {}) {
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

// #2789: the range field had about a sixth of DateField's coverage. These port
// the DateField cases that matter per end, plus the range-only rules.
describe('dateRangeField (parity with DateField)', () => {
  const emptyRange = { start: undefined, end: undefined }

  it('orders both ends by `locale`', () => {
    const { input } = setup({ dateFieldProps: { locale: 'en-GB' } })
    const parts = Array.from(input.querySelectorAll('[data-reka-date-field-segment]'))
      .map(el => el.getAttribute('data-reka-date-field-segment'))
      .filter(part => part !== 'literal')
    expect(parts).toEqual(['day', 'month', 'year', 'day', 'month', 'year'])
  })

  it('focuses the first start segment on label click', async () => {
    const { user, label, start } = setup()
    await user.click(label)
    expect(start.month).toHaveFocus()
  })

  it('increments and decrements each end on its own', async () => {
    const { user, start, end } = setup({ dateFieldProps: { defaultValue: calendarDate } })

    await user.click(start.day)
    await user.keyboard(kbd.ARROW_UP)
    expect(start.day).toHaveTextContent('2')
    expect(end.day).toHaveTextContent('1')

    await user.click(end.month)
    await user.keyboard(kbd.ARROW_DOWN)
    expect(end.month).toHaveTextContent('2')
    expect(start.month).toHaveTextContent('1')
  })

  it('emits the whole range once both ends are complete, and only then', async () => {
    const emitted: DateRange[] = []
    const { user, start, end } = setup({
      dateFieldProps: { placeholder: new Temporal.PlainDate(2024, 1, 1) },
      emits: { 'onUpdate:modelValue': value => emitted.push(value) },
    })

    await user.click(start.month)
    await user.keyboard('3151999')
    // The start is complete, the end is still empty.
    expect(end.month).toHaveFocus()
    expect(emitted.at(-1)?.end).toBeUndefined()

    await user.keyboard('4202000')
    const last = emitted.at(-1)!
    expect(last.start?.toString()).toBe('1999-03-15')
    expect(last.end?.toString()).toBe('2000-04-20')
    expect(start.month).toHaveTextContent('3')
  })

  it('keeps the other segments when one is deleted', async () => {
    const { user, start, end } = setup({ dateFieldProps: { defaultValue: calendarDate } })

    await user.click(end.day)
    await user.keyboard(kbd.BACKSPACE)
    expect(end.day).toHaveTextContent('dd')
    expect(end.month).toHaveTextContent('3')
    expect(start.day).toHaveTextContent('1')
  })

  it('clears both ends when `modelValue` is set to nullish', async () => {
    const { start, end, rerender } = setup({ dateFieldProps: { modelValue: calendarDate } })
    expect(start.month).not.toHaveTextContent('mm')

    await rerender({ dateFieldProps: { modelValue: emptyRange } })
    expect(start.month).toHaveTextContent('mm')
    expect(end.year).toHaveTextContent('yyyy')

    await rerender({ dateFieldProps: { modelValue: calendarDate } })
    await rerender({ dateFieldProps: { modelValue: null } })
    expect(start.day).toHaveTextContent('dd')
    expect(end.day).toHaveTextContent('dd')
  })

  it('prevents interaction when `disabled`', async () => {
    const { user, start, end, input } = setup({ dateFieldProps: { modelValue: calendarDate, disabled: true } })
    expect(input).toHaveAttribute('data-disabled')
    for (const segment of [start.month, start.day, end.year]) {
      await user.click(segment)
      expect(segment).not.toHaveFocus()
      expect(segment).not.toHaveAttribute('tabindex')
    }
  })

  it('prevents modification when `readonly`', async () => {
    const { user, start, end, input } = setup({ dateFieldProps: { modelValue: calendarDate, readonly: true } })
    expect(input).toHaveAttribute('data-readonly')
    for (const segment of [start.day, end.month]) {
      await user.click(segment)
      expect(segment).toHaveFocus()
      const before = segment.textContent
      await user.keyboard(kbd.ARROW_UP)
      expect(segment).toHaveTextContent(before!)
    }
  })

  it('is invalid when the start is after the end', () => {
    const { input, start, end } = setup({
      dateFieldProps: { modelValue: { start: calendarDate.end, end: calendarDate.start } },
    })
    expect(input).toHaveAttribute('data-invalid')
    expect(start.month).toHaveAttribute('aria-invalid', 'true')
    expect(end.month).toHaveAttribute('aria-invalid', 'true')
  })

  it('is invalid when a day in the range is unavailable', () => {
    const { input } = setup({
      dateFieldProps: { modelValue: calendarDate, isDateUnavailable: date => date.month === 2 && date.day === 14 },
    })
    expect(input).toHaveAttribute('data-invalid')
  })

  it('is invalid when an end is outside `minValue` / `maxValue`', async () => {
    const { input, rerender } = setup({
      dateFieldProps: { modelValue: calendarDate, minValue: new Temporal.PlainDate(2022, 1, 2) },
    })
    expect(input).toHaveAttribute('data-invalid')

    await rerender({ dateFieldProps: { modelValue: calendarDate, maxValue: new Temporal.PlainDate(2022, 2, 28) } })
    expect(input).toHaveAttribute('data-invalid')

    await rerender({ dateFieldProps: { modelValue: calendarDate, minValue: new Temporal.PlainDate(2022, 1, 1), maxValue: new Temporal.PlainDate(2022, 3, 1) } })
    expect(input).not.toHaveAttribute('data-invalid')
  })

  it('follows `granularity` and `hourCycle` on both ends', () => {
    const { queryByTestId } = setup({
      dateFieldProps: { modelValue: calendarDateTime, granularity: 'minute', hourCycle: 24 },
    })
    for (const end of ['start', 'end']) {
      expect(queryByTestId(`${end}-hour`)).toHaveTextContent('12')
      expect(queryByTestId(`${end}-minute`)).toHaveTextContent('30')
      expect(queryByTestId(`${end}-second`)).toBeNull()
      expect(queryByTestId(`${end}-dayPeriod`)).toBeNull()
    }
  })

  it('shows the day period for a 12-hour locale', () => {
    const { queryByTestId } = setup({ dateFieldProps: { modelValue: calendarDateTime } })
    expect(queryByTestId('start-dayPeriod')).toHaveTextContent('PM')
    expect(queryByTestId('end-dayPeriod')).toHaveTextContent('PM')
  })

  it('passes axe with a value and while invalid', async () => {
    const valid = setup({ dateFieldProps: { modelValue: calendarDateTime, granularity: 'minute' } })
    expect(await axe(valid.container)).toHaveNoViolations()
    valid.unmount()

    const invalid = setup({ dateFieldProps: { modelValue: { start: calendarDate.end, end: calendarDate.start } } })
    expect(await axe(invalid.container)).toHaveNoViolations()
  })
})

describe('coderabbit review (#3088)', () => {
  const hiddenInput = (container: Element) => container.querySelector<HTMLInputElement>('input[name="range"]')!

  it('submits nothing for a half-filled range or an empty range (#3228)', async () => {
    const start = new Temporal.PlainDate(2024, 1, 1)
    const partial = render(DateRangeField, { props: { dateFieldProps: { name: 'range', modelValue: { start, end: undefined } } } })
    expect(hiddenInput(partial.container).value).toBe('')
    partial.unmount()

    const empty = render(DateRangeField, { props: { dateFieldProps: { name: 'range', modelValue: { start: undefined, end: undefined } } } })
    expect(hiddenInput(empty.container).value).toBe('')
  })

  it('follows a same-instant change of time zone of the start', async () => {
    const start = Temporal.ZonedDateTime.from('2024-07-10T12:30[America/New_York]')
    const end = start.add({ days: 1 })
    const { getByTestId, rerender } = render(DateRangeField, { props: { dateFieldProps: { modelValue: { start, end }, granularity: 'minute', locale: 'en-US' } } })
    expect(getByTestId('start-timeZoneName')).toHaveTextContent('EDT')

    await rerender({ dateFieldProps: { modelValue: { start: start.withTimeZone('America/Chicago'), end }, granularity: 'minute', locale: 'en-US' } })
    await vi.waitFor(() => expect(getByTestId('start-timeZoneName')).toHaveTextContent('CDT'))
  })
})

describe('unavailable days inside the range', () => {
  // 2024-01-15 is a Monday, 2024-01-19 a Friday.
  const isDateUnavailable = (date: any) => date.dayOfWeek >= 6

  it('does not mark a single-day range invalid when the next day is unavailable', () => {
    const friday = new Temporal.PlainDate(2024, 1, 19)
    const { input, start } = setup({ dateFieldProps: { modelValue: { start: friday, end: friday }, isDateUnavailable } })
    expect(input).not.toHaveAttribute('data-invalid')
    expect(start.day).not.toHaveAttribute('aria-invalid')
  })

  it('does not check the day after the end of a date-time range', () => {
    const { input } = setup({
      dateFieldProps: {
        modelValue: { start: new Temporal.PlainDateTime(2024, 1, 15, 9), end: new Temporal.PlainDateTime(2024, 1, 19, 17) },
        granularity: 'hour',
        isDateUnavailable,
      },
    })
    expect(input).not.toHaveAttribute('data-invalid')
  })

  it('marks a range with an unavailable day inside invalid', () => {
    const { input } = setup({
      dateFieldProps: { modelValue: { start: new Temporal.PlainDate(2024, 1, 18), end: new Temporal.PlainDate(2024, 1, 22) }, isDateUnavailable },
    })
    expect(input).toHaveAttribute('data-invalid', '')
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

/** A range as plain strings, to compare what was emitted (`undefined` for an empty end). */
function rangeText(range: { start?: { toString: () => string }, end?: { toString: () => string } }) {
  return { start: range.start?.toString(), end: range.end?.toString() }
}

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
    expect(emitted.map(rangeText)).toEqual([{ ...rangeText(calendarDate), [type]: undefined }])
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
    expect(emitted.map(rangeText)).toEqual([{ ...rangeText(calendarDate), start: undefined }])
  })
})

describe('a typed day the month doesn\'t have', () => {
  const range = { start: new Temporal.PlainDate(2026, 11, 30), end: new Temporal.PlainDate(2026, 12, 5) }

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
    expect(rangeText(emitted.at(-1))).toEqual({ start: undefined, end: '2026-12-05' })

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
      dateFieldProps: { locale: 'en-GB', placeholder: new Temporal.PlainDate(2026, 1, 1) },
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
    const timed = { start: new Temporal.PlainDateTime(2026, 11, 30, 10, 30), end: new Temporal.PlainDateTime(2026, 12, 5, 10, 30) }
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

it('moves the placeholder to a start that was edited in place before the range was replaced', async () => {
  const range = { start: new Temporal.PlainDate(2022, 1, 1), end: new Temporal.PlainDate(2022, 12, 1) }
  const onPlaceholder = vi.fn()
  const { rerender } = render(DateRangeFieldRoot, { props: { 'modelValue': range, 'onUpdate:placeholder': onPlaceholder } })

  range.start = new Temporal.PlainDate(2022, 9, 23)
  await rerender({ modelValue: { ...range } })
  expect(onPlaceholder.mock.lastCall?.[0]?.toString()).toBe('2022-09-23')
})
