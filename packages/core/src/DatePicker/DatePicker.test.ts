import type { DateFields, DateValue, TimeFields } from '@internationalized/date'

import type { DatePickerRootProps } from './DatePickerRoot.vue'
import { CalendarDate, CalendarDateTime, toZoned } from '@internationalized/date'
import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, h, nextTick } from 'vue'
import { ConfigProvider } from '@/ConfigProvider'
import { useTestKbd } from '@/shared'
import { DatePickerContent, DatePickerRoot, DatePickerTrigger } from '.'
import DatePicker from './story/_DatePicker.vue'

const calendarDate = new CalendarDate(1980, 1, 20)
const calendarDateTime = new CalendarDateTime(1980, 1, 20, 12, 30, 0, 0)
const zonedDateTime = toZoned(calendarDateTime, 'America/New_York')

const kbd = useTestKbd()

function getTimeSegments(getByTestId: (...args: any[]) => HTMLElement) {
  return {
    hour: getByTestId('hour'),
    minute: getByTestId('minute'),
    second: getByTestId('second'),
    dayPeriod: getByTestId('dayPeriod'),
    timeZoneName: getByTestId('timeZoneName'),
  }
}

function setup(props: { datePickerProps?: DatePickerRootProps, emits?: { 'onUpdate:modelValue'?: (data: DateValue | undefined) => void } } = {}) {
  const user = userEvent.setup()
  const returned = render(DatePicker, { props })
  const month = returned.getByTestId('month')
  const day = returned.getByTestId('day')
  const year = returned.getByTestId('year')
  const input = returned.getByTestId('input')
  const label = returned.getByTestId('label')
  const trigger = returned.getByTestId('trigger')

  return { ...returned, user, month, day, year, input, label, trigger }
}

it('should pass axe accessibility tests', async () => {
  const { container } = setup()
  expect(await axe(container)).toHaveNoViolations()
})

describe('datePicker', async () => {
  it('updates the field and calendar when date matchers change while open', async () => {
    const props = { modelValue: calendarDate, isDateDisabled: () => false, isDateUnavailable: () => false }
    const onChange = vi.fn()
    const { rerender, user, trigger, input } = setup({ datePickerProps: props, emits: { 'onUpdate:modelValue': onChange } })
    await user.click(trigger)
    const target = await screen.findByTestId('date-1-3')
    const selected = screen.getByTestId('date-1-20')

    await rerender({ datePickerProps: {
      ...props,
      isDateDisabled: (date: DateValue) => date.day === 3,
      isDateUnavailable: (date: DateValue) => date.day === 20,
    } })
    expect(target).toHaveAttribute('data-disabled')
    expect(selected).toHaveAttribute('data-unavailable')
    expect(input).toHaveAttribute('data-invalid')
    await user.click(target)
    expect(onChange).not.toHaveBeenCalled()

    await rerender({ datePickerProps: { modelValue: calendarDate } })
    expect(target).not.toHaveAttribute('data-disabled')
    expect(selected).not.toHaveAttribute('data-unavailable')
    expect(input).not.toHaveAttribute('data-invalid')
    await user.click(target)
    expect(onChange).toHaveBeenCalledWith(calendarDate.set({ day: 3 }))
  })

  it('populates segment with value - `CalendarDate`', async () => {
    const { month, day, year } = setup({
      datePickerProps: { modelValue: calendarDate },
    })

    expect(month).toHaveTextContent(String(calendarDate.month))
    expect(day).toHaveTextContent(String(calendarDate.day))
    expect(year).toHaveTextContent(String(calendarDate.year))
  })

  it('populates segment with value - `CalendarDateTime`', async () => {
    const { month, day, year, getByTestId } = setup({
      datePickerProps: { modelValue: calendarDateTime },
    })

    expect(month).toHaveTextContent(String(calendarDateTime.month))
    expect(day).toHaveTextContent(String(calendarDateTime.day))
    expect(year).toHaveTextContent(String(calendarDateTime.year))
    expect(getByTestId('hour')).toHaveTextContent(String(calendarDateTime.hour))
    expect(getByTestId('minute')).toHaveTextContent(String(calendarDateTime.minute))
  })

  it('populates segment with value - `ZonedDateTime`', async () => {
    const { month, day, year, getByTestId } = setup({
      datePickerProps: { modelValue: zonedDateTime },
    })

    expect(month).toHaveTextContent(String(zonedDateTime.month))
    expect(day).toHaveTextContent(String(zonedDateTime.day))
    expect(year).toHaveTextContent(String(zonedDateTime.year))
    expect(getByTestId('hour')).toHaveTextContent(String(zonedDateTime.hour))
    expect(getByTestId('minute')).toHaveTextContent(String(zonedDateTime.minute))
    expect(getByTestId('dayPeriod')).toHaveTextContent('PM')
    expect(getByTestId('timeZoneName')).toHaveTextContent('EST')
  })

  it('syncs a same-day time zone change from `modelValue`', async () => {
    const { getByTestId, rerender } = setup({
      datePickerProps: { modelValue: zonedDateTime },
    })
    expect(getByTestId('timeZoneName')).toHaveTextContent('EST')

    await rerender({
      datePickerProps: { modelValue: toZoned(calendarDateTime, 'Asia/Tokyo') },
    })
    expect(getByTestId('timeZoneName')).toHaveTextContent('GMT+9')
  })

  it('focuses first segment on label click', async () => {
    const { user, input, label } = setup()
    await user.click(label)
    expect(input.firstElementChild).toHaveFocus()
  })

  it('focuses segments on click', async () => {
    const { user, day, month, year, getByTestId } = setup({
      datePickerProps: { modelValue: zonedDateTime },
    })

    const hour = getByTestId('hour')
    const minute = getByTestId('minute')
    const dayPeriod = getByTestId('dayPeriod')
    const timeZoneName = getByTestId('timeZoneName')
    const segments = [day, month, year, hour, minute, dayPeriod, timeZoneName]

    for (const segment of segments) {
      await user.click(segment)
      expect(segment).toHaveFocus()
    }
  })

  it('increments segment on arrow up', async () => {
    const { user, day, month, year, getByTestId } = setup({
      datePickerProps: {
        modelValue: zonedDateTime,
        granularity: 'second',
      },
    })

    const hour = getByTestId('hour')
    const minute = getByTestId('minute')
    const second = getByTestId('second')

    function cycle(segment: keyof TimeFields | keyof DateFields) {
      return String(zonedDateTime.cycle(segment, 1)[segment])
    }

    await user.click(day)
    await user.keyboard(kbd.ARROW_UP)
    expect(day).toHaveTextContent(cycle('day'))
    await user.click(month)
    await user.keyboard(kbd.ARROW_UP)
    expect(month).toHaveTextContent(cycle('month'))
    await user.click(year)
    await user.keyboard(kbd.ARROW_UP)
    expect(year).toHaveTextContent(cycle('year'))
    await user.click(hour)
    await user.keyboard(kbd.ARROW_UP)
    expect(hour).toHaveTextContent('1')
    await user.click(minute)
    await user.keyboard(kbd.ARROW_UP)
    expect(minute).toHaveTextContent(cycle('minute'))
    await user.click(second)
    await user.keyboard(kbd.ARROW_UP)
    expect(second).toHaveTextContent(cycle('second'))
  })

  it('decrements segment on arrow down', async () => {
    const { user, day, month, year, getByTestId } = setup({
      datePickerProps: {
        modelValue: zonedDateTime,
        granularity: 'second',
      },
    })

    const hour = getByTestId('hour')
    const minute = getByTestId('minute')
    const second = getByTestId('second')

    function cycle(segment: keyof TimeFields | keyof DateFields) {
      return String(zonedDateTime.cycle(segment, -1)[segment])
    }

    await user.click(day)
    await user.keyboard(kbd.ARROW_DOWN)
    expect(day).toHaveTextContent(cycle('day'))
    await user.click(month)
    await user.keyboard(kbd.ARROW_DOWN)
    expect(month).toHaveTextContent(cycle('month'))
    await user.click(year)
    await user.keyboard(kbd.ARROW_DOWN)
    expect(year).toHaveTextContent(cycle('year'))
    await user.click(hour)
    await user.keyboard(kbd.ARROW_DOWN)
    expect(hour).toHaveTextContent(cycle('hour'))
    await user.click(minute)
    await user.keyboard(kbd.ARROW_DOWN)
    expect(minute).toHaveTextContent(cycle('minute'))
    await user.click(second)
    await user.keyboard(kbd.ARROW_DOWN)
    expect(second).toHaveTextContent(cycle('second'))
  })

  it('navigates segments using the arrow keys', async () => {
    const { getByTestId, user, day, month, year, trigger } = setup({
      datePickerProps: {
        modelValue: zonedDateTime,
        granularity: 'second',
      },
    })
    const { hour, minute, second, dayPeriod, timeZoneName } = getTimeSegments(getByTestId)

    const segments = [month, day, year, hour, minute, second, dayPeriod, timeZoneName, trigger]

    await user.click(month)

    for (const seg of segments) {
      expect(seg).toHaveFocus()
      await user.keyboard(kbd.ARROW_RIGHT)
    }
    expect(trigger).toHaveFocus()

    for (const seg of segments.reverse()) {
      expect(seg).toHaveFocus()
      await user.keyboard(kbd.ARROW_LEFT)
    }
    expect(month).toHaveFocus()
  })

  it('navigates the segments using tab', async () => {
    const { getByTestId, user, day, month, year, trigger } = setup({
      datePickerProps: {
        modelValue: zonedDateTime,
        granularity: 'second',
      },
    })
    const { hour, minute, second, dayPeriod, timeZoneName } = getTimeSegments(getByTestId)

    const segments = [month, day, year, hour, minute, second, dayPeriod, timeZoneName]

    await user.click(month)

    for (const seg of segments) {
      expect(seg).toHaveFocus()
      await user.keyboard(kbd.TAB)
    }
    expect(trigger).toHaveFocus()

    for (const seg of segments.reverse()) {
      await user.keyboard(kbd.SHIFT_TAB)
      expect(seg).toHaveFocus()
    }
  })

  it('prevents interaction and picker to be opened when `disabled` is `true`', async () => {
    const { trigger, day, month, year } = setup({
      datePickerProps: {
        disabled: true,
      },
    })
    expect(trigger).toBeDisabled()
    expect(day).not.toHaveAttribute('tabindex')
    expect(month).not.toHaveAttribute('tabindex')
    expect(year).not.toHaveAttribute('tabindex')
  })

  it('should select and deselect a date', async () => {
    const { user, trigger, getByTestId } = setup()

    await user.click(trigger)
    const calendar = await screen.findByTestId('calendar')
    const targetCell = calendar.querySelector('div[data-reka-calendar-cell-trigger]:not([data-outside-view])')!

    await user.click(targetCell)
    expect(calendar.querySelector('[data-selected]')).toBeInTheDocument()
    await user.click(targetCell)
    expect(calendar.querySelector('[data-selected]')).not.toBeInTheDocument()
  })

  it('resets stale placeholder time when selecting a date after the model value is cleared', async () => {
    const emittedValues: (DateValue | undefined)[] = []
    const { user, trigger, getByTestId, rerender } = setup({
      datePickerProps: {
        modelValue: calendarDateTime,
        granularity: 'minute',
      },
      emits: {
        'onUpdate:modelValue': value => emittedValues.push(value),
      },
    })

    await rerender({
      datePickerProps: {
        modelValue: undefined,
        granularity: 'minute',
      },
      emits: {
        'onUpdate:modelValue': value => emittedValues.push(value),
      },
    })

    await user.click(trigger)
    await user.click(getByTestId('date-1-1'))

    const selectedValue = emittedValues.at(-1)
    expect(selectedValue).toBeInstanceOf(CalendarDateTime)
    expect((selectedValue as CalendarDateTime).hour).toBe(0)
    expect((selectedValue as CalendarDateTime).minute).toBe(0)
    expect((selectedValue as CalendarDateTime).second).toBe(0)
    expect((selectedValue as CalendarDateTime).millisecond).toBe(0)
  })

  it('resets stale ZonedDateTime placeholder time when selecting a date after the model value is cleared', async () => {
    const emittedValues: (DateValue | undefined)[] = []
    const zonedValue = toZoned(new CalendarDateTime(1980, 1, 20, 12, 30, 45, 123), 'America/New_York')
    const { user, trigger, getByTestId, rerender } = setup({
      datePickerProps: {
        modelValue: zonedValue,
        granularity: 'second',
      },
      emits: {
        'onUpdate:modelValue': value => emittedValues.push(value),
      },
    })

    await rerender({
      datePickerProps: {
        modelValue: undefined,
        granularity: 'second',
      },
      emits: {
        'onUpdate:modelValue': value => emittedValues.push(value),
      },
    })

    await user.click(trigger)
    await user.click(getByTestId('date-1-1'))

    const selectedValue = emittedValues.at(-1)
    expect(selectedValue).toHaveProperty('timeZone', 'America/New_York')
    expect(selectedValue?.hour).toBe(0)
    expect(selectedValue?.minute).toBe(0)
    expect(selectedValue?.second).toBe(0)
    expect(selectedValue?.millisecond).toBe(0)
  })

  it('preserves typed time when typing a date after the model value is cleared', async () => {
    const emittedValues: (DateValue | undefined)[] = []
    let rerender: ReturnType<typeof setup>['rerender']
    const handleUpdateModelValue = (value: DateValue | undefined) => {
      emittedValues.push(value)
      return rerender({
        datePickerProps: {
          modelValue: value,
          granularity: 'minute',
        },
        emits: {
          'onUpdate:modelValue': handleUpdateModelValue,
        },
      })
    }

    const view = setup({
      datePickerProps: {
        modelValue: calendarDateTime,
        granularity: 'minute',
      },
      emits: {
        'onUpdate:modelValue': handleUpdateModelValue,
      },
    })
    rerender = view.rerender

    await rerender({
      datePickerProps: {
        modelValue: undefined,
        granularity: 'minute',
      },
      emits: {
        'onUpdate:modelValue': handleUpdateModelValue,
      },
    })

    await view.user.click(view.month)
    await view.user.keyboard('{2}')
    await view.user.click(view.day)
    await view.user.keyboard('{3}')
    await view.user.click(view.year)
    await view.user.keyboard('{2020}')
    await view.user.click(view.getByTestId('hour'))
    await view.user.keyboard('{9}')
    await view.user.click(view.getByTestId('minute'))
    await view.user.keyboard('{45}')

    expect(view.month).toHaveTextContent('2')
    expect(view.day).toHaveTextContent('3')
    expect(view.year).toHaveTextContent('2020')
    expect(view.getByTestId('hour')).toHaveTextContent('9')
    expect(view.getByTestId('minute')).toHaveTextContent('45')
  })

  it('should close the picker on select when `closeOnSelect` is true', async () => {
    const { user, trigger, getByTestId } = setup({
      datePickerProps: {
        defaultValue: calendarDate,
        closeOnSelect: true,
      },
    })

    await user.click(trigger)

    const popoverContent = await screen.findByTestId('popover-content')
    expect(popoverContent).toBeVisible()

    const day = getByTestId('date-1-1')
    await user.click(day)
    expect(popoverContent).not.toBeVisible()
  })

  it('should not close the picker on select when `closeOnSelect` is true', async () => {
    const { user, trigger, getByTestId } = setup({
      datePickerProps: {
        defaultValue: calendarDate,
        closeOnSelect: false,
      },
    })

    await user.click(trigger)

    const popoverContent = await screen.findByTestId('popover-content')
    expect(popoverContent).toBeVisible()

    const day = getByTestId('date-1-1')
    await user.click(day)
    expect(popoverContent).toBeVisible()
  })

  describe('locale integration with ConfigProvider', () => {
    it('uses locale from ConfigProvider when no locale prop is provided', async () => {
      const user = userEvent.setup()
      const { getByTestId } = render({
        components: { ConfigProvider, DatePicker },
        template: `
          <ConfigProvider locale="de">
            <DatePicker :datePickerProps="{ modelValue: new CalendarDate(2024, 1, 15) }" />
          </ConfigProvider>
        `,
        setup() {
          return { CalendarDate }
        },
      })

      const trigger = getByTestId('trigger')
      await user.click(trigger)

      const heading = await screen.findByTestId('heading')
      // German locale should display month name in German (e.g., "Januar" not "January")
      expect(heading).toHaveTextContent('Januar')
    })

    it('locale prop overrides ConfigProvider locale', async () => {
      const user = userEvent.setup()
      const { getByTestId } = render({
        components: { ConfigProvider, DatePicker },
        template: `
          <ConfigProvider locale="de">
            <DatePicker :datePickerProps="{ modelValue: new CalendarDate(2024, 1, 15), locale: 'en-US' }" />
          </ConfigProvider>
        `,
        setup() {
          return { CalendarDate }
        },
      })

      const trigger = getByTestId('trigger')
      await user.click(trigger)

      const heading = await screen.findByTestId('heading')
      // Even though ConfigProvider sets 'de', explicit prop should use 'en-US'
      expect(heading).toHaveTextContent('January')
    })

    it('uses default locale when no ConfigProvider and no locale prop', async () => {
      const { user, trigger, getByTestId } = setup({
        datePickerProps: { modelValue: calendarDate },
      })

      await user.click(trigger)

      const heading = await screen.findByTestId('heading')
      // Should use browser default locale (typically 'en' in test environment)
      // January 1980 should be displayed
      expect(heading).toHaveTextContent('January')
      expect(heading).toHaveTextContent('1980')
    })

    it('keeps the visible month when modelValue is a new object for the same day', async () => {
      const selected = new CalendarDate(1980, 1, 20)
      const { user, trigger, getByTestId, rerender } = setup({
        datePickerProps: { modelValue: selected, closeOnSelect: true },
      })

      await user.click(trigger)

      const heading = await screen.findByTestId('heading')
      expect(heading).toHaveTextContent('January 1980')
      await user.click(getByTestId('next-button'))
      expect(heading).toHaveTextContent('February 1980')

      await rerender({
        datePickerProps: { modelValue: selected.copy(), closeOnSelect: true },
      })

      expect(heading).toHaveTextContent('February 1980')
      expect(trigger).toHaveAttribute('aria-expanded', 'true')
    })

    it('keeps the popover open when modelValue changes time on the same day', async () => {
      const { user, trigger, getByTestId, rerender } = setup({
        datePickerProps: { modelValue: calendarDateTime, closeOnSelect: true },
      })

      await user.click(trigger)
      expect(trigger).toHaveAttribute('aria-expanded', 'true')

      await rerender({
        datePickerProps: { modelValue: calendarDateTime.set({ hour: 15 }), closeOnSelect: true },
      })

      expect(trigger).toHaveAttribute('aria-expanded', 'true')
    })

    it('moves the visible month when the selected day changes', async () => {
      const { user, trigger, getByTestId, rerender } = setup({
        datePickerProps: { modelValue: new CalendarDate(1980, 1, 20) },
      })

      await user.click(trigger)
      await user.click(await screen.findByTestId('next-button'))
      expect(getByTestId('heading')).toHaveTextContent('February 1980')

      await rerender({
        datePickerProps: { modelValue: new CalendarDate(1980, 9, 23) },
      })

      expect(getByTestId('heading')).toHaveTextContent('September 1980')
    })
  })
})

describe('a typed day the month doesn\'t have', () => {
  it('snaps to the month\'s last day when focus moves from the segments to the trigger', async () => {
    const emitted: (DateValue | undefined)[] = []
    const { user, day, month, trigger, rerender } = setup({
      datePickerProps: { modelValue: new CalendarDate(2026, 11, 30), granularity: 'day', locale: 'en-GB' },
      emits: {
        'onUpdate:modelValue': (data) => {
          emitted.push(data)
          return rerender({ datePickerProps: { modelValue: data, granularity: 'day', locale: 'en-GB' } })
        },
      },
    })

    await user.click(day)
    await user.keyboard('31')
    expect(month).toHaveFocus()
    expect(day).toHaveTextContent('31')
    emitted.length = 0

    trigger.focus()
    await vi.waitFor(() => expect(day).toHaveTextContent('30'))
    expect(emitted.map(String)).toEqual(['2026-11-30'])
  })
})

describe('a typed date the month doesn\'t have, completed on the last segment', () => {
  it('snaps as typing the last digit moves focus on to the trigger', async () => {
    const emitted: (DateValue | undefined)[] = []
    const { user, day, trigger } = setup({
      datePickerProps: { granularity: 'day', locale: 'en-GB', placeholder: new CalendarDate(2026, 1, 1) },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await user.click(day)
    await user.keyboard('31112026')

    expect(trigger).toHaveFocus()
    await vi.waitFor(() => expect(day).toHaveTextContent('30'))
    expect(emitted.map(String)).toEqual(['2026-11-30'])
  })
})

describe('typing 0 over a month or day', () => {
  it('clears the value', async () => {
    const emitted: (DateValue | undefined)[] = []
    const { user, month } = setup({
      datePickerProps: { modelValue: calendarDate, granularity: 'day' },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await user.click(month)
    await user.keyboard('{0}')

    expect(month).toHaveTextContent('mm')
    expect(emitted).toEqual([undefined])
  })
})

describe('clearing the value from the segments', () => {
  const keys = [
    { name: '0 typed over the month', keys: '{0}' },
    { name: 'Backspace over a one-digit month', keys: '{Backspace}' },
  ]

  it.each(keys)('emits `undefined` once for $name when no `modelValue` is bound', async ({ keys }) => {
    const emitted: (DateValue | undefined)[] = []
    const { user, month } = setup({
      datePickerProps: { defaultValue: calendarDate, granularity: 'day' },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await user.click(month)
    await user.keyboard(keys)
    await nextTick()

    expect(month).toHaveTextContent('mm')
    expect(emitted).toEqual([undefined])
  })

  it.each(keys)('emits `undefined` once for $name when `v-model` started empty', async ({ keys }) => {
    const emitted: (DateValue | undefined)[] = []
    let rerender: ReturnType<typeof setup>['rerender']
    const returned = setup({
      datePickerProps: { granularity: 'day' },
      emits: {
        'onUpdate:modelValue': (data) => {
          emitted.push(data)
          return rerender({ datePickerProps: { modelValue: data, granularity: 'day' } })
        },
      },
    })
    rerender = returned.rerender
    await rerender({ datePickerProps: { modelValue: calendarDate, granularity: 'day' } })
    expect(returned.month).toHaveTextContent(String(calendarDate.month))

    await returned.user.click(returned.month)
    await returned.user.keyboard(keys)
    await nextTick()

    expect(returned.month).toHaveTextContent('mm')
    expect(emitted).toEqual([undefined])
  })

  it.each(keys)('emits `undefined` once for $name when the value is controlled', async ({ keys }) => {
    const emitted: (DateValue | undefined)[] = []
    let rerender: ReturnType<typeof setup>['rerender']
    const returned = setup({
      datePickerProps: { modelValue: calendarDate, granularity: 'day' },
      emits: {
        'onUpdate:modelValue': (data) => {
          emitted.push(data)
          return rerender({ datePickerProps: { modelValue: data, granularity: 'day' } })
        },
      },
    })
    rerender = returned.rerender

    await returned.user.click(returned.month)
    await returned.user.keyboard(keys)
    await nextTick()

    expect(returned.month).toHaveTextContent('mm')
    expect(emitted).toEqual([undefined])
  })

  it('doesn\'t emit when the parent clears a `v-model` that started empty', async () => {
    const emitted: (DateValue | undefined)[] = []
    const { rerender, month } = setup({
      datePickerProps: { granularity: 'day' },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await rerender({ datePickerProps: { modelValue: calendarDate, granularity: 'day' } })
    expect(month).toHaveTextContent(String(calendarDate.month))
    await rerender({ datePickerProps: { modelValue: undefined, granularity: 'day' } })
    await nextTick()

    expect(month).toHaveTextContent('mm')
    expect(emitted).toEqual([])
  })

  it('emits `undefined` once when the selected day is clicked again in the calendar with no `modelValue` bound', async () => {
    const emitted: (DateValue | undefined)[] = []
    const { user, trigger, month } = setup({
      datePickerProps: { defaultValue: calendarDate, granularity: 'day' },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await user.click(trigger)
    await user.click(await screen.findByRole('button', { name: /January 20, 1980/ }))
    await nextTick()

    expect(month).toHaveTextContent('mm')
    expect(emitted).toEqual([undefined])
  })
})

describe('given a DatePickerContent with an openAutoFocus listener', () => {
  it('should emit openAutoFocus once per open', async () => {
    const user = userEvent.setup()
    const onOpenAutoFocus = vi.fn()
    const { getByTestId } = render(defineComponent({
      setup: () => () => h(DatePickerRoot, null, () => [
        h(DatePickerTrigger, { 'data-testid': 'trigger' }, () => 'Open'),
        h(DatePickerContent, { onOpenAutoFocus }, () => h('button', 'Inside')),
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

describe('focus when the calendar opens', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2024, 0, 10))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it.each<[string, DatePickerRootProps, string]>([
    ['the first enabled day when today is before `minValue`', { minValue: new CalendarDate(2024, 1, 11) }, 'date-1-11'],
    ['the first enabled day when today is disabled', { isDateDisabled: date => date.day === 10 }, 'date-1-1'],
    ['today when the selected day is disabled', { modelValue: new CalendarDate(2024, 1, 5), isDateDisabled: date => date.day === 5 }, 'date-1-10'],
    ['the next button when every day in view is disabled', { minValue: new CalendarDate(2024, 2, 1) }, 'next-button'],
  ])('focuses %s', async (_, datePickerProps, target) => {
    const { user, trigger } = setup({ datePickerProps })
    await user.click(trigger)
    await vi.waitFor(() => expect(screen.getByTestId(target)).toHaveFocus())
  })
})

describe('autocomplete', () => {
  it('sets `autocomplete` on the hidden native input of the field', () => {
    const { container } = setup({ datePickerProps: { name: 'birthday', autocomplete: 'bday' } })
    const input = container.querySelector('input')!
    expect(input).toHaveAttribute('name', 'birthday')
    expect(input).toHaveAttribute('autocomplete', 'bday')
  })

  it('leaves `autocomplete` off the hidden native input by default', () => {
    const { container } = setup()
    expect(container.querySelector('input')).not.toHaveAttribute('autocomplete')
  })
})
