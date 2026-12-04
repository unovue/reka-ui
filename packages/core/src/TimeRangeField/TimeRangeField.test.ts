import type { TimeRangeFieldRootProps } from './TimeRangeFieldRoot.vue'
import type { TimeValue } from '@/shared/date'
import userEvent from '@testing-library/user-event'
import { render } from '@testing-library/vue'
import { describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { useTestKbd } from '@/shared'
import TimeField from './story/_TimeRangeField.vue'

const time = { start: new Temporal.PlainTime(9, 15, 29), end: new Temporal.PlainTime(17, 45, 0) }
const calendarDateTime = {
  start: new Temporal.PlainDateTime(2022, 1, 1, 9, 15),
  end: new Temporal.PlainDateTime(2022, 1, 1, 17, 45),
}
const zonedDateTime = {
  start: calendarDateTime.start.toZonedDateTime('America/New_York'),
  end: calendarDateTime.end.toZonedDateTime('America/New_York'),
}

const kbd = useTestKbd()

function setup(props: { timeRangeFieldProps?: TimeRangeFieldRootProps, emits?: { 'onUpdate:modelValue'?: (data: TimeValue) => void } } = {}) {
  const user = userEvent.setup()
  const returned = render(TimeField, { props })
  const value = returned.getByTestId('value')

  const start = {
    hour: returned.getByTestId('start-hour'),
    minute: returned.getByTestId('start-minute'),
  }

  const end = {
    hour: returned.getByTestId('end-hour'),
    minute: returned.getByTestId('end-minute'),
  }

  const input = returned.getByTestId('input')
  const label = returned.getByTestId('label')

  return { ...returned, user, input, start, end, label, value }
}

it('should pass axe accessibility tests', async () => {
  const { container } = setup()
  expect(await axe(container)).toHaveNoViolations()
})

describe('timeField', () => {
  it('advances focus through segments in DOM order when typing in RTL', async () => {
    const { user, start, end } = setup({
      timeRangeFieldProps: {
        dir: 'rtl',
        locale: 'en-GB',
      },
    })

    await user.click(start.hour)
    expect(start.hour).toHaveFocus()
    await user.keyboard('{11}')
    expect(start.minute).toHaveFocus()
    await user.keyboard('{45}')
    expect(end.hour).toHaveFocus()
  })

  it('populates segment with value - `Time`', async () => {
    const { start, end } = setup({
      timeRangeFieldProps: { modelValue: time, locale: 'en-GB' },
    })

    expect(start.hour).toHaveTextContent(String(time.start.hour).padStart(2, '0'))
    expect(end.hour).toHaveTextContent(String(time.end.hour).padStart(2, '0'))
  })

  it('populates segment with value - `CalendarDateTime`', async () => {
    const { start, end } = setup({
      timeRangeFieldProps: { modelValue: calendarDateTime, locale: 'en-GB' },
    })

    expect(start.hour).toHaveTextContent(String(calendarDateTime.start.hour))
    expect(start.minute).toHaveTextContent(String(calendarDateTime.start.minute))
    expect(end.hour).toHaveTextContent(String(calendarDateTime.end.hour).padStart(2, '0'))
    expect(end.minute).toHaveTextContent(String(calendarDateTime.end.minute))
  })

  it('populates segment with value - `ZonedDateTime`', async () => {
    const { start, end, getByTestId } = setup({
      timeRangeFieldProps: { modelValue: zonedDateTime, locale: 'en-US', hourCycle: 12 },
    })

    expect(start.hour).toHaveTextContent(String(zonedDateTime.start.hour))
    expect(start.minute).toHaveTextContent(String(zonedDateTime.start.minute))
    expect(end.hour).toHaveTextContent(String(zonedDateTime.end.hour - 12))
    expect(end.minute).toHaveTextContent(String(zonedDateTime.end.minute))
    expect(getByTestId('start-dayPeriod')).toHaveTextContent('AM')
    expect(getByTestId('start-timeZoneName')).toHaveTextContent('EST')
    expect(getByTestId('end-dayPeriod')).toHaveTextContent('PM')
    expect(getByTestId('end-timeZoneName')).toHaveTextContent('EST')
  })
  it('navigates between the fields', async () => {
    const { getByTestId, user } = setup({
      timeRangeFieldProps: { modelValue: time, locale: 'en-GB' },
    })

    const fields = ['start', 'end'] as const
    const segments = ['hour', 'minute'] as const

    await user.click(getByTestId('start-hour'))

    for (const field of fields) {
      for (const segment of segments) {
        if (field === 'start' && segment === 'hour')
          continue
        const seg = getByTestId(`${field}-${segment}`)
        await user.keyboard(kbd.ARROW_RIGHT)
        expect(seg).toHaveFocus()
      }
    }

    await user.click(getByTestId('start-hour'))

    for (const field of fields) {
      for (const segment of segments) {
        if (field === 'start' && segment === 'hour')
          continue
        const seg = getByTestId(`${field}-${segment}`)
        await user.keyboard(kbd.TAB)
        expect(seg).toHaveFocus()
      }
    }
  })

  it('navigates between the fields - right to left', async () => {
    const { getByTestId, user } = setup({
      timeRangeFieldProps: { modelValue: time, locale: 'en-GB' },
    })

    const fields = ['end', 'start'] as const
    const segments = ['minute', 'hour'] as const

    await user.click(getByTestId('end-minute'))

    for (const field of fields) {
      for (const segment of segments) {
        if (field === 'end' && segment === 'minute')
          continue
        const seg = getByTestId(`${field}-${segment}`)
        await user.keyboard(kbd.ARROW_LEFT)
        expect(seg).toHaveFocus()
      }
    }

    await user.click(getByTestId('end-minute'))

    for (const field of fields) {
      for (const segment of segments) {
        if (field === 'end' && segment === 'minute')
          continue
        const seg = getByTestId(`${field}-${segment}`)
        await user.keyboard(kbd.SHIFT_TAB)
        expect(seg).toHaveFocus()
      }
    }
  })

  it('binds to the value', async () => {
    const { start, end, user } = setup({
      timeRangeFieldProps: { modelValue: time, locale: 'en-GB' },
    })
    expect(start.hour).toHaveTextContent(String(time.start.hour))
    expect(end.hour).toHaveTextContent(String(time.end.hour))

    await user.click(start.minute)
    await user.keyboard('2')
    expect(start.minute).toHaveTextContent('2')
    expect(end.minute).toHaveTextContent(String(time.end.minute))
  })

  it('updates segments when the value changes externally', async () => {
    const { start, end, rerender } = setup({
      timeRangeFieldProps: { modelValue: time, locale: 'en-GB' },
    })

    const nextTime = { start: new Temporal.PlainTime(10, 0), end: new Temporal.PlainTime(11, 30) }
    await rerender({ timeRangeFieldProps: { modelValue: nextTime, locale: 'en-GB' } })

    expect(start.hour).toHaveTextContent(String(nextTime.start.hour))
    expect(start.minute).toHaveTextContent(String(nextTime.start.minute).padStart(2, '0'))
    expect(end.hour).toHaveTextContent(String(nextTime.end.hour))
    expect(end.minute).toHaveTextContent(String(nextTime.end.minute))
  })

  it('clears segments when the value is reset externally', async () => {
    const { start, end, rerender } = setup({
      timeRangeFieldProps: { modelValue: time, locale: 'en-GB' },
    })

    await rerender({ timeRangeFieldProps: { modelValue: null, locale: 'en-GB' } })

    expect(start.hour).toHaveTextContent('––')
    expect(end.minute).toHaveTextContent('––')
  })

  it('modifying end value does not affect start value', async () => {
    const { start, end, user } = setup({
      timeRangeFieldProps: { modelValue: time, locale: 'en-GB' },
    })

    await user.click(end.hour)
    await user.keyboard(kbd.ARROW_UP)
    expect(start.hour).toHaveTextContent(String(time.start.hour).padStart(2, '0'))
    expect(start.minute).toHaveTextContent(String(time.start.minute))
  })

  it('increments start hour on arrow up', async () => {
    const { start, user } = setup({
      timeRangeFieldProps: { modelValue: time, locale: 'en-GB' },
    })

    await user.click(start.hour)
    await user.keyboard(kbd.ARROW_UP)
    expect(start.hour).toHaveTextContent(String(time.start.hour + 1).padStart(2, '0'))
  })

  it('decrements end minute on arrow down', async () => {
    const { end, user } = setup({
      timeRangeFieldProps: { modelValue: time, locale: 'en-GB' },
    })

    await user.click(end.minute)
    await user.keyboard(kbd.ARROW_DOWN)
    expect(end.minute).toHaveTextContent(String(time.end.minute - 1))
  })

  it('types a digit into start segment', async () => {
    const { start, user } = setup({
      timeRangeFieldProps: { modelValue: time, locale: 'en-GB' },
    })

    await user.click(start.hour)
    await user.keyboard('{1}{4}')
    expect(start.hour).toHaveTextContent('14')
  })

  it('types a digit into end segment', async () => {
    const { end, user } = setup({
      timeRangeFieldProps: { modelValue: time, locale: 'en-GB' },
    })

    await user.click(end.minute)
    await user.keyboard('{3}{0}')
    expect(end.minute).toHaveTextContent('30')
  })

  it('prevents interaction when disabled', async () => {
    const { start, end, user } = setup({
      timeRangeFieldProps: { modelValue: time, locale: 'en-GB', disabled: true },
    })

    const segments = [start.hour, start.minute, end.hour, end.minute]
    for (const seg of segments) {
      await user.click(seg)
      expect(seg).not.toHaveFocus()
    }
  })

  it('prevents modification when readonly', async () => {
    const { start, end, user } = setup({
      timeRangeFieldProps: { modelValue: time, locale: 'en-GB', readonly: true },
    })

    await user.click(start.hour)
    expect(start.hour).toHaveFocus()
    await user.keyboard(kbd.ARROW_UP)
    expect(start.hour).toHaveTextContent(String(time.start.hour).padStart(2, '0'))

    await user.click(end.hour)
    expect(end.hour).toHaveFocus()
    await user.keyboard(kbd.ARROW_UP)
    expect(end.hour).toHaveTextContent(String(time.end.hour).padStart(2, '0'))
  })

  it('displays data-invalid when start is after end', async () => {
    const invalidTime = {
      start: new Temporal.PlainTime(17, 0),
      end: new Temporal.PlainTime(9, 0),
    }
    const { input } = setup({
      timeRangeFieldProps: { modelValue: invalidTime, locale: 'en-GB' },
    })

    expect(input).toHaveAttribute('data-invalid', '')
  })

  it('does not display data-invalid for valid range', async () => {
    const { input } = setup({
      timeRangeFieldProps: { modelValue: time, locale: 'en-GB' },
    })

    expect(input).not.toHaveAttribute('data-invalid')
  })

  it('displays data-invalid when value is outside min/max', async () => {
    const { input } = setup({
      timeRangeFieldProps: {
        modelValue: time,
        locale: 'en-GB',
        minValue: new Temporal.PlainTime(10, 0),
      },
    })

    // start time is 9:15 which is before min of 10:00
    expect(input).toHaveAttribute('data-invalid', '')
  })

  it('displays data-invalid when an unavailable time lies between the ends', async () => {
    const isTimeUnavailable = (date: any) => date.hour === 12
    const { input, rerender } = setup({
      timeRangeFieldProps: { modelValue: time, locale: 'en-GB', isTimeUnavailable },
    })
    expect(input).toHaveAttribute('data-invalid', '')

    await rerender({ timeRangeFieldProps: { modelValue: time, locale: 'en-GB', isTimeUnavailable, allowNonContiguousRanges: true } })
    expect(input).not.toHaveAttribute('data-invalid')

    await rerender({ timeRangeFieldProps: { modelValue: { start: new Temporal.PlainTime(13), end: time.end }, locale: 'en-GB', isTimeUnavailable } })
    expect(input).not.toHaveAttribute('data-invalid')
  })

  it('does not display data-invalid when start is after end and allowWrap is set', async () => {
    const overnight = { start: new Temporal.PlainTime(23, 0), end: new Temporal.PlainTime(7, 0) }
    const { input } = setup({
      timeRangeFieldProps: { modelValue: overnight, locale: 'en-GB', allowWrap: true },
    })

    expect(input).not.toHaveAttribute('data-invalid')
  })

  it('still displays data-invalid for an out-of-range bound when allowWrap is set', async () => {
    const overnight = { start: new Temporal.PlainTime(23, 0), end: new Temporal.PlainTime(7, 0) }
    const { input } = setup({
      timeRangeFieldProps: {
        modelValue: overnight,
        locale: 'en-GB',
        allowWrap: true,
        maxValue: new Temporal.PlainTime(22, 0),
      },
    })

    // allowWrap only lifts the ordering rule, start is still after the max of 22:00
    expect(input).toHaveAttribute('data-invalid', '')
  })

  it('allows a same-day date-carrying range to wrap when allowWrap is set', async () => {
    const { input } = setup({
      timeRangeFieldProps: {
        modelValue: {
          start: new Temporal.PlainDateTime(2024, 1, 5, 22, 0),
          end: new Temporal.PlainDateTime(2024, 1, 5, 6, 0),
        },
        locale: 'en-GB',
        allowWrap: true,
      },
    })

    expect(input).not.toHaveAttribute('data-invalid')
  })

  it('does not sample the times of a wrapped range when allowWrap is set', async () => {
    const isTimeUnavailable = vi.fn(() => false)
    const { input } = setup({
      timeRangeFieldProps: {
        modelValue: { start: new Temporal.PlainTime(23, 0), end: new Temporal.PlainTime(7, 0) },
        locale: 'en-GB',
        allowWrap: true,
        isTimeUnavailable,
      },
    })

    expect(input).not.toHaveAttribute('data-invalid')
    // Only the two ends are asked about.
    expect(isTimeUnavailable.mock.calls.length).toBeLessThanOrEqual(4)
  })

  it('still displays data-invalid for a backwards range across days when allowWrap is set', async () => {
    const { input } = setup({
      timeRangeFieldProps: {
        modelValue: {
          start: new Temporal.PlainDateTime(2024, 1, 5, 10, 0),
          end: new Temporal.PlainDateTime(2024, 1, 1, 9, 0),
        },
        locale: 'en-GB',
        allowWrap: true,
      },
    })

    expect(input).toHaveAttribute('data-invalid', '')
  })

  it('still displays data-invalid for a backwards zoned range across days when allowWrap is set', async () => {
    const { input } = setup({
      timeRangeFieldProps: {
        modelValue: {
          start: new Temporal.PlainDateTime(2024, 1, 5, 10, 0).toZonedDateTime('America/New_York'),
          end: new Temporal.PlainDateTime(2024, 1, 1, 9, 0).toZonedDateTime('America/New_York'),
        },
        locale: 'en-GB',
        allowWrap: true,
      },
    })

    expect(input).toHaveAttribute('data-invalid', '')
  })

  it('focuses first segment on label click', async () => {
    const { user, label, start } = setup({
      timeRangeFieldProps: { modelValue: time, locale: 'en-GB' },
    })

    await user.click(label)
    expect(start.hour).toHaveFocus()
  })

  it('renders with second granularity', async () => {
    const { getByTestId } = setup({
      timeRangeFieldProps: {
        modelValue: time,
        locale: 'en-GB',
        granularity: 'second',
      },
    })

    expect(getByTestId('start-second')).toHaveTextContent(String(time.start.second))
    expect(getByTestId('end-second')).toHaveTextContent(String(time.end.second).padStart(2, '0'))
  })

  it('renders with hour granularity', async () => {
    const returned = render(TimeField, {
      props: {
        timeRangeFieldProps: {
          modelValue: time,
          locale: 'en-GB',
          granularity: 'hour',
        },
      },
    })

    expect(returned.getByTestId('start-hour')).toBeVisible()
    expect(returned.getByTestId('end-hour')).toBeVisible()
    expect(returned.queryByTestId('start-minute')).toBeNull()
    expect(returned.queryByTestId('end-minute')).toBeNull()
  })

  it('navigates from start to end with keyboard typing', async () => {
    const { start, end, user } = setup({
      timeRangeFieldProps: { modelValue: time, locale: 'en-GB' },
    })

    // Type into start hour (value > 2 auto-advances), then start minute
    await user.click(start.hour)
    await user.keyboard('{0}{9}')
    expect(start.minute).toHaveFocus()
    await user.keyboard('{1}{5}')
    // After finishing start minute, focus should move to end hour
    expect(end.hour).toHaveFocus()
  })
})

describe('coderabbit review (#3088)', () => {
  const hiddenInput = (container: Element) => container.querySelector<HTMLInputElement>('input[name="range"]')!

  it('submits nothing for a half-filled range or an empty range (#3228)', async () => {
    const partial = render(TimeField, { props: { timeRangeFieldProps: { name: 'range', modelValue: { start: new Temporal.PlainTime(9, 15), end: undefined } } } })
    expect(hiddenInput(partial.container).value).toBe('')
    partial.unmount()

    const empty = render(TimeField, { props: { timeRangeFieldProps: { name: 'range', modelValue: { start: undefined, end: undefined } } } })
    expect(hiddenInput(empty.container).value).toBe('')
  })

  it('follows a same-instant change of time zone of the start', async () => {
    const start = Temporal.ZonedDateTime.from('2024-07-10T12:30[America/New_York]')
    const end = start.add({ hours: 2 })
    const { getByTestId, rerender } = render(TimeField, { props: { timeRangeFieldProps: { modelValue: { start, end }, locale: 'en-US' } } })
    expect(getByTestId('start-timeZoneName')).toHaveTextContent('EDT')

    await rerender({ timeRangeFieldProps: { modelValue: { start: start.withTimeZone('America/Chicago'), end }, locale: 'en-US' } })
    await vi.waitFor(() => expect(getByTestId('start-timeZoneName')).toHaveTextContent('CDT'))
  })
})

describe('unavailable days inside the range', () => {
  it.each([
    ['PlainDateTime', calendarDateTime],
    ['ZonedDateTime', zonedDateTime],
  ])('does not check the next day for a same-day `%s` range', (_, { start, end }) => {
    // The day after the range, 2 January, is unavailable.
    const isTimeUnavailable = (value: any) => value.day === 2
    const { input } = setup({
      timeRangeFieldProps: { modelValue: { start, end }, locale: 'en-GB', isTimeUnavailable },
    })
    expect(input).not.toHaveAttribute('data-invalid')
  })

  it('marks a date-time range with an unavailable day inside invalid', () => {
    const isTimeUnavailable = (value: any) => value.day === 2
    const { input } = setup({
      timeRangeFieldProps: { modelValue: { start: calendarDateTime.start, end: calendarDateTime.end.add({ days: 2 }) }, locale: 'en-GB', isTimeUnavailable },
    })
    expect(input).toHaveAttribute('data-invalid', '')
  })
})

describe('hidden input value', () => {
  it.each([
    { label: 'no value', modelValue: undefined, expected: '' },
    { label: 'only a start', modelValue: { start: time.start, end: undefined }, expected: '' },
    { label: 'only an end', modelValue: { start: undefined, end: time.end }, expected: '' },
    { label: 'a complete range', modelValue: time, expected: '09:15:29 - 17:45:00' },
  ])('is "$expected" for $label', ({ modelValue, expected }) => {
    const { container } = setup({ timeRangeFieldProps: { modelValue, name: 'range' } })
    expect(container.querySelector('input')).toHaveValue(expected)
  })
})

describe('clearing one end of the range with no `modelValue` bound', () => {
  it('emits the range without its start once when Backspace empties a segment', async () => {
    const emitted: any[] = []
    const { user, start } = setup({
      timeRangeFieldProps: { defaultValue: time, hourCycle: 24 },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await user.click(start.hour)
    await user.keyboard(kbd.BACKSPACE)
    await new Promise(resolve => setTimeout(resolve))

    expect(emitted).toHaveLength(1)
    expect(emitted[0].start).toBeUndefined()
    expect(emitted[0].end.toString()).toBe(time.end.toString())
  })
})
