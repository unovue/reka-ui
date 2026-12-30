import type { DateRangePickerRootProps } from './DateRangePickerRoot.vue'
import type { DateValue } from '@/date'
import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/vue'
import { describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, h } from 'vue'
import { ConfigProvider } from '@/ConfigProvider'
import { useTestKbd } from '@/shared'
import { DateRangePickerContent, DateRangePickerRoot, DateRangePickerTrigger } from '.'
import DateRangePicker from './story/_DateRangePicker.vue'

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

function setup(props: { dateFieldProps?: DateRangePickerRootProps, emits?: { 'onUpdate:modelValue'?: (data: DateValue) => void } } = {}) {
  const user = userEvent.setup()
  const returned = render(DateRangePicker, { props })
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
  const trigger = returned.getByTestId('trigger')

  return { ...returned, user, start, end, input, label, trigger }
}

it('should pass axe accessibility tests', async () => {
  const { container } = setup()
  expect(await axe(container)).toHaveNoViolations()
})

it('should pass axe accessibility tests with the calendar open', async () => {
  const { user, trigger, getByTestId, baseElement } = setup()
  await user.click(trigger)
  expect(getByTestId('calendar')).toBeInTheDocument()
  expect(await axe(baseElement)).toHaveNoViolations()
})

describe('dateRangePicker', async () => {
  it('keeps the visible month when the end date is picked in a later month', async () => {
    const { user, trigger, getByTestId } = setup({
      dateFieldProps: { defaultPlaceholder: new Temporal.PlainDate(2024, 1, 20) },
    })

    await user.click(trigger)

    const heading = await screen.findByTestId('heading')
    await user.click(getByTestId('date-1-20'))
    await user.click(getByTestId('next-button'))
    expect(heading).toHaveTextContent('February 2024')

    await user.click(getByTestId('date-2-15'))
    expect(heading).toHaveTextContent('February 2024')
    expect(getByTestId('date-2-15')).toHaveFocus()
  })

  it('moves the visible month when the start date changes', async () => {
    const { user, trigger, getByTestId, rerender } = setup({
      dateFieldProps: { modelValue: calendarDate },
    })

    await user.click(trigger)
    await user.click(await screen.findByTestId('next-button'))
    expect(getByTestId('heading')).toHaveTextContent('February 2022')

    await rerender({
      dateFieldProps: { modelValue: { start: new Temporal.PlainDate(2022, 9, 23), end: new Temporal.PlainDate(2022, 10, 1) } },
    })

    expect(getByTestId('heading')).toHaveTextContent('September 2022')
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

  it('focuses first segment on label click', async () => {
    const { user, input, label } = setup()
    await user.click(label)
    expect(input.firstElementChild).toHaveFocus()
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

  it('prevents interaction and picker to be opened when `disabled` is `true`', async () => {
    const { getByTestId, trigger } = setup({
      dateFieldProps: {
        disabled: true,
      },
    })
    expect(trigger).toBeDisabled()

    const fields = ['end', 'start'] as const
    const segments = ['year', 'day', 'month'] as const

    for (const field of fields) {
      for (const segment of segments) {
        if (field === 'end' && segment === 'year')
          continue
        const seg = getByTestId(`${field}-${segment}`)
        expect(seg).not.toHaveAttribute('tabindex')
      }
    }
  })

  it('should close the picker on select when `closeOnSelect` is true', async () => {
    const { user, trigger, getByTestId } = setup({
      dateFieldProps: {
        defaultValue: calendarDate,
        closeOnSelect: true,
      },
    })

    await user.click(trigger)

    const popoverContent = getByTestId('popover-content')
    expect(popoverContent).toBeVisible()

    const startDay = getByTestId('date-1-1')
    const endDay = getByTestId('date-1-10')
    await user.click(startDay)
    await user.click(endDay)
    expect(popoverContent).not.toBeVisible()
  })

  it('should not close the picker on select when `closeOnSelect` is true', async () => {
    const { user, trigger, getByTestId } = setup({
      dateFieldProps: {
        defaultValue: calendarDate,
        closeOnSelect: false,
      },
    })

    await user.click(trigger)

    const popoverContent = getByTestId('popover-content')
    expect(popoverContent).toBeVisible()

    const startDay = getByTestId('date-1-1')
    const endDay = getByTestId('date-1-10')
    await user.click(startDay)
    await user.click(endDay)
    expect(popoverContent).toBeVisible()
  })

  describe('locale integration with ConfigProvider', () => {
    it('uses locale from ConfigProvider when no locale prop is provided', async () => {
      const user = userEvent.setup()
      const { getByTestId } = render({
        components: { ConfigProvider, DateRangePicker },
        template: `
          <ConfigProvider locale="de">
            <DateRangePicker :dateFieldProps="{
              modelValue: {
                start: new Temporal.PlainDate(2024, 1, 15),
                end: new Temporal.PlainDate(2024, 1, 20)
              }
            }" />
          </ConfigProvider>
        `,
        setup() {
          return { Temporal }
        },
      })

      const trigger = getByTestId('trigger')
      await user.click(trigger)

      const heading = getByTestId('heading')
      // German locale should display month name in German (e.g., "Januar" not "January")
      expect(heading).toHaveTextContent('Januar')
    })

    it('locale prop overrides ConfigProvider locale', async () => {
      const user = userEvent.setup()
      const { getByTestId } = render({
        components: { ConfigProvider, DateRangePicker },
        template: `
          <ConfigProvider locale="de">
            <DateRangePicker :dateFieldProps="{
              modelValue: {
                start: new Temporal.PlainDate(2024, 1, 15),
                end: new Temporal.PlainDate(2024, 1, 20)
              },
              locale: 'en-US'
            }" />
          </ConfigProvider>
        `,
        setup() {
          return { Temporal }
        },
      })

      const trigger = getByTestId('trigger')
      await user.click(trigger)

      const heading = getByTestId('heading')
      // Even though ConfigProvider sets 'de', explicit prop should use 'en-US'
      expect(heading).toHaveTextContent('January')
    })

    it('uses default locale when no ConfigProvider and no locale prop', async () => {
      const { user, trigger, getByTestId } = setup({
        dateFieldProps: { modelValue: calendarDate },
      })

      await user.click(trigger)

      const heading = getByTestId('heading')
      // Should use browser default locale (typically 'en' in test environment)
      // January 2022 should be displayed
      expect(heading).toHaveTextContent('January')
      expect(heading).toHaveTextContent('2022')
    })
  })
})

describe('given a DateRangePickerContent with an openAutoFocus listener', () => {
  it('should emit openAutoFocus once per open', async () => {
    const user = userEvent.setup()
    const onOpenAutoFocus = vi.fn()
    const { getByTestId } = render(defineComponent({
      setup: () => () => h(DateRangePickerRoot, null, () => [
        h(DateRangePickerTrigger, { 'data-testid': 'trigger' }, () => 'Open'),
        h(DateRangePickerContent, { onOpenAutoFocus }, () => h('button', 'Inside')),
      ]),
    }))

    for (let cycle = 1; cycle <= 2; cycle++) {
      await user.click(getByTestId('trigger'))
      await screen.findByRole('dialog')
      expect(onOpenAutoFocus).toHaveBeenCalledTimes(cycle)

      await user.keyboard('{Escape}')
      await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    }
  })
})

/** A range as plain strings, to compare what was emitted (`undefined` for an empty end). */
function rangeText(range: { start?: { toString: () => string }, end?: { toString: () => string } }) {
  return { start: range.start?.toString(), end: range.end?.toString() }
}

describe('typing 0 over a month or day', () => {
  it('clears that end of the range', async () => {
    const emitted: any[] = []
    const { user, start } = setup({
      dateFieldProps: { modelValue: calendarDate },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await user.click(start.month)
    await user.keyboard('{0}')

    expect(start.month).toHaveTextContent('mm')
    expect(emitted.map(rangeText)).toEqual([{ ...rangeText(calendarDate), start: undefined }])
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
  it('snaps to the month\'s last day when focus moves from that half to the trigger', async () => {
    const emitted: any[] = []
    const { user, start, getByTestId, rerender } = setup({
      dateFieldProps: { modelValue: { start: new Temporal.PlainDate(2026, 11, 30), end: new Temporal.PlainDate(2026, 12, 5) }, locale: 'en-GB' },
      emits: {
        'onUpdate:modelValue': (data) => {
          emitted.push(data)
          return rerender({ dateFieldProps: { modelValue: data as any, locale: 'en-GB' } })
        },
      },
    })

    await user.click(start.day)
    await user.keyboard('31')
    expect(start.month).toHaveFocus()
    expect(start.day).toHaveTextContent('31')
    emitted.length = 0

    getByTestId('trigger').focus()
    await vi.waitFor(() => expect(start.day).toHaveTextContent('30'))
    expect(emitted).toHaveLength(1)
    expect(String(emitted[0].start)).toBe('2026-11-30')
    expect(String(emitted[0].end)).toBe('2026-12-05')
  })
})

it('moves the placeholder to a start that was edited in place before the range was replaced', async () => {
  const range = { start: new Temporal.PlainDate(2022, 1, 1), end: new Temporal.PlainDate(2022, 12, 1) }
  const onPlaceholder = vi.fn()
  const { rerender } = render(DateRangePickerRoot, { props: { 'modelValue': range, 'onUpdate:placeholder': onPlaceholder } })

  range.start = new Temporal.PlainDate(2022, 9, 23)
  await rerender({ modelValue: { ...range } })
  expect(onPlaceholder.mock.lastCall?.[0]?.toString()).toBe('2022-09-23')
})
