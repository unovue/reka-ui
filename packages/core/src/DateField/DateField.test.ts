import type { DateFieldRootProps } from './DateFieldRoot.vue'
import type { DateTimeField, DateValue } from '@/date'
import userEvent from '@testing-library/user-event'
import { fireEvent, render } from '@testing-library/vue'
import { describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { nextTick, ref } from 'vue'
import { cycleField, getFieldValue } from '@/date'
import { DialogContent, DialogDescription, DialogRoot, DialogTitle } from '@/Dialog'
import { FieldError, FieldRoot } from '@/Field'
import { useTestKbd } from '@/shared'
import { DateFieldInput, DateFieldRoot } from '.'
import DateField from './story/_DateField.vue'

const calendarDate = new Temporal.PlainDate(1980, 1, 20)
const calendarDateTime = new Temporal.PlainDateTime(1980, 1, 20, 12, 30, 0, 0)
const zonedDateTime = calendarDateTime.toZonedDateTime('America/New_York')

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

function isDaylightSavingsTime(): boolean {
  const now = new Date()
  const january = new Date(now.getFullYear(), 0, 1)
  const july = new Date(now.getFullYear(), 6, 1)
  const timezoneOffset = now.getTimezoneOffset()
  const isDaylightSavingsTime = timezoneOffset < Math.max(january.getTimezoneOffset(), july.getTimezoneOffset())
  return isDaylightSavingsTime
}

function thisTimeZone(date: string): string {
  const timezone = Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(new Date(date)).find(p => p.type === 'timeZoneName')?.value ?? ''
  return timezone
}

/**
 * Build a `ZonedDateTime` whose own clock reads PM while the same instant
 * reads 02:30 AM in the test runner's local zone. The zone is picked at
 * runtime so the mismatch exists wherever the suite runs. The candidates are
 * spaced at most three hours apart around the globe, and the target window is
 * twelve hours wide, so one of them always qualifies.
 */
function zonedDateTimeInForeignZone() {
  const local = new Temporal.PlainDateTime(2024, 1, 20, 2, 30).toZonedDateTime(Temporal.Now.timeZoneId())
  const candidateZones = [
    'Pacific/Honolulu',
    'America/Los_Angeles',
    'America/Chicago',
    'America/Sao_Paulo',
    'UTC',
    'Europe/Berlin',
    'Europe/Moscow',
    'Asia/Dubai',
    'Asia/Kolkata',
    'Asia/Bangkok',
    'Asia/Tokyo',
    'Australia/Sydney',
    'Pacific/Auckland',
  ]
  const foreign = candidateZones.map(zone => local.withTimeZone(zone)).find(date => date.hour >= 12)
  if (!foreign)
    throw new Error('No candidate zone reads PM while the local zone reads AM')
  return foreign
}

function setup(props: { dateFieldProps?: DateFieldRootProps, emits?: { 'onUpdate:modelValue'?: (data: DateValue) => void } } = {}) {
  const user = userEvent.setup()
  const returned = render(DateField, { props })
  const value = returned.getByTestId('value')
  const month = returned.getByTestId('month')
  const day = returned.getByTestId('day')
  const year = returned.getByTestId('year')
  const input = returned.getByTestId('input')
  const label = returned.getByTestId('label')

  return { ...returned, user, month, day, year, input, label, value }
}

it('should pass axe accessibility tests', async () => {
  const { container } = setup()
  expect(await axe(container)).toHaveNoViolations()
})

it('does not prevent Escape key propagation and dismisses an enclosing Dialog (#3518)', async () => {
  const open = ref(true)
  const user = userEvent.setup()
  const { getByTestId, queryByTestId } = render({
    components: { DialogRoot, DialogContent, DialogTitle, DialogDescription, DateField },
    setup() {
      return { open, calendarDate }
    },
    template: `
      <DialogRoot v-model:open="open">
        <DialogContent data-testid="dialog-content">
          <DialogTitle>Pick a date</DialogTitle>
          <DialogDescription>Choose a date</DialogDescription>
          <DateField :date-field-props="{ modelValue: calendarDate }" />
        </DialogContent>
      </DialogRoot>
    `,
  })

  await nextTick()
  const day = getByTestId('day')
  await user.click(day)
  expect(day).toHaveFocus()

  await user.keyboard(kbd.ESCAPE)
  await nextTick()

  expect(open.value).toBe(false)
  expect(queryByTestId('dialog-content')).toBeNull()
})

it('leaves a character typed with Control or Command held to the browser', async () => {
  const { getByTestId } = render(DateField, { props: { dateFieldProps: { modelValue: calendarDate } } })
  const day = getByTestId('day')
  /** Whether the segment prevented the key's default. */
  function prevented(init: KeyboardEventInit) {
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
    day.dispatchEvent(event)
    return event.defaultPrevented
  }
  expect(prevented({ key: 'c', ctrlKey: true })).toBe(false)
  expect(prevented({ key: 'v', metaKey: true })).toBe(false)
  expect(prevented({ key: '1', ctrlKey: true })).toBe(false)
  await nextTick()
  expect(day).toHaveTextContent('20')
  // A plain character, an arrow with the modifier held, and AltGr (Control with Alt) are still the segment's.
  expect(prevented({ key: 'c' })).toBe(true)
  expect(prevented({ key: 'ArrowUp', ctrlKey: true })).toBe(true)
  await nextTick()
  expect(day).toHaveTextContent(/^21$/)
  expect(prevented({ key: '1', ctrlKey: true, altKey: true })).toBe(true)
  await nextTick()
  expect(day).toHaveTextContent(/^1$/)
})

describe('dateField', async () => {
  it('populates segment with value - `CalendarDate`', async () => {
    const { month, day, year } = setup({
      dateFieldProps: { modelValue: calendarDate },
    })

    expect(month).toHaveTextContent(String(calendarDate.month))
    expect(day).toHaveTextContent(String(calendarDate.day))
    expect(year).toHaveTextContent(String(calendarDate.year))
  })

  it('populates segment with value - `CalendarDateTime`', async () => {
    const { month, day, year, getByTestId } = setup({
      dateFieldProps: { modelValue: calendarDateTime },
    })

    expect(month).toHaveTextContent(String(calendarDateTime.month))
    expect(day).toHaveTextContent(String(calendarDateTime.day))
    expect(year).toHaveTextContent(String(calendarDateTime.year))
    expect(getByTestId('hour')).toHaveTextContent(String(calendarDateTime.hour))
    expect(getByTestId('minute')).toHaveTextContent(String(calendarDateTime.minute))
  })

  it('submits a `ZonedDateTime` with its offset and time zone from one named input', async () => {
    const { container } = setup({
      dateFieldProps: { modelValue: zonedDateTime, name: 'date', required: true, minValue: zonedDateTime },
    })

    const named = container.querySelectorAll<HTMLInputElement>('input[name="date"]')
    expect(named).toHaveLength(1)
    expect(named[0].type).toBe('hidden')
    expect(named[0].value).toBe('1980-01-20T12:30:00-05:00[America/New_York]')

    // The native input keeps the constraints, without a name.
    const native = container.querySelector<HTMLInputElement>('input[type="datetime-local"]')!
    expect(native.hasAttribute('name')).toBe(false)
    expect(native.required).toBe(true)
    expect(native.min).toBe('1980-01-20T12:30')
    expect(native.value).toBe('1980-01-20T12:30')
  })

  it('names the native input for a plain value', async () => {
    const { container } = setup({
      dateFieldProps: { modelValue: calendarDateTime, name: 'date' },
    })

    const named = container.querySelectorAll<HTMLInputElement>('input[name="date"]')
    expect(named).toHaveLength(1)
    expect(named[0].type).toBe('datetime-local')
    expect(container.querySelector('input[type="hidden"]')).toBeNull()
  })

  it('populates segment with value - `ZonedDateTime`', async () => {
    const { month, day, year, getByTestId } = setup({
      dateFieldProps: { modelValue: zonedDateTime },
    })

    expect(month).toHaveTextContent(String(zonedDateTime.month))
    expect(day).toHaveTextContent(String(zonedDateTime.day))
    expect(year).toHaveTextContent(String(zonedDateTime.year))
    expect(getByTestId('hour')).toHaveTextContent(String(zonedDateTime.hour))
    expect(getByTestId('minute')).toHaveTextContent(String(zonedDateTime.minute))
    expect(getByTestId('dayPeriod')).toHaveTextContent('PM')
    expect(getByTestId('timeZoneName')).toHaveTextContent('EST')
  })

  it('changes segment positioning based on `locale`', async () => {
    const { input } = setup({
      dateFieldProps: { locale: 'en-UK' },
    })

    const firstSeg = input.children[0]
    // skipping the literal slashes here
    const secondSeg = input.children[2]
    const thirdSeg = input.children[4]

    expect(firstSeg).toHaveTextContent('dd')
    expect(secondSeg).toHaveTextContent('mm')
    expect(thirdSeg).toHaveTextContent('yyyy')
  })

  it('doesnt show the day period for locales that don\'t use them', async () => {
    const { queryByTestId } = setup({
      dateFieldProps: {
        locale: 'en-UK',
        modelValue: calendarDateTime,
      },
    })
    expect(queryByTestId('dayPeriod')).not.toBeInTheDocument()
  })
  it('does show the day period for locales that do use them', async () => {
    const { queryByTestId } = setup({
      dateFieldProps: { modelValue: calendarDateTime },
    })
    expect(queryByTestId('dayPeriod')).toBeInTheDocument()
  })

  it('focuses first segment on label click', async () => {
    const { user, input, label } = setup()
    await user.click(label)
    expect(input.firstElementChild).toHaveFocus()
  })

  it('focuses segments on click', async () => {
    const { user, day, month, year, getByTestId } = setup({
      dateFieldProps: { modelValue: zonedDateTime },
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
      dateFieldProps: {
        modelValue: zonedDateTime,
        granularity: 'second',
      },
    })

    const hour = getByTestId('hour')
    const minute = getByTestId('minute')
    const second = getByTestId('second')

    function cycle(segment: DateTimeField) {
      return String(getFieldValue(cycleField(zonedDateTime, segment, 1), segment))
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
      dateFieldProps: {
        modelValue: zonedDateTime,
        granularity: 'second',
      },
    })

    const hour = getByTestId('hour')
    const minute = getByTestId('minute')
    const second = getByTestId('second')

    function cycle(segment: DateTimeField) {
      return String(getFieldValue(cycleField(zonedDateTime, segment, -1), segment))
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

  it('allow the maximum day to be 31 when no month field', async () => {
    const { user, day } = setup({
      dateFieldProps: {
        /**
         * Explicitly set the placeholder to avoid using current local time as placeholder.
         * And use a month (here is April, 30 days) with less than 31 days to ensure the day can be 31
         * when user input day segment first.
         */
        placeholder: new Temporal.PlainDate(2025, 4, 30),
      },
    })

    await user.click(day)
    await user.keyboard(kbd.ARROW_UP)
    await user.keyboard(kbd.ARROW_UP)
    expect(day).toHaveTextContent('31')
  })

  it('navigates segments using the arrow keys', async () => {
    const { getByTestId, user, day, month, year } = setup({
      dateFieldProps: {
        modelValue: zonedDateTime,
        granularity: 'second',
      },
    })
    const { hour, minute, second, dayPeriod, timeZoneName } = getTimeSegments(getByTestId)

    const segments = [month, day, year, hour, minute, second, dayPeriod, timeZoneName]

    await user.click(month)

    for (const seg of segments) {
      expect(seg).toHaveFocus()
      await user.keyboard(kbd.ARROW_RIGHT)
    }
    expect(timeZoneName).toHaveFocus()

    for (const seg of segments.reverse()) {
      expect(seg).toHaveFocus()
      await user.keyboard(kbd.ARROW_LEFT)
    }
    expect(month).toHaveFocus()
  })

  it('navigates the segments using tab', async () => {
    const { getByTestId, user, day, month, year } = setup({
      dateFieldProps: {
        modelValue: zonedDateTime,
        granularity: 'second',
      },
    })
    const { hour, minute, second, dayPeriod, timeZoneName } = getTimeSegments(getByTestId)

    const segments = [month, day, year, hour, minute, second, dayPeriod]

    await user.click(month)

    for (const seg of segments) {
      expect(seg).toHaveFocus()
      await user.keyboard(kbd.TAB)
    }
    expect(timeZoneName).toHaveFocus()

    for (const seg of segments.reverse()) {
      await user.keyboard(kbd.SHIFT_TAB)
      expect(seg).toHaveFocus()
    }
  })

  it('doesn\'t change focus prematurely with segment value of 0', async () => {
    const { getByTestId, user, day, month, year } = setup({
      dateFieldProps: {
        modelValue: zonedDateTime,
        granularity: 'second',
      },
    })
    const { hour, minute, second } = getTimeSegments(getByTestId)

    const segments = [month, day, year, hour, minute, second]

    for (const segment of segments) {
      await user.click(segment)
      await user.keyboard('{0}')
      await user.keyboard(kbd.TAB)
      expect(segment).not.toHaveFocus()
      await user.click(segment)
      await user.keyboard('{1}')
      expect(segment).toHaveFocus()
    }
  })

  it(`preserve other segment when one segment's value is deleted`, async () => {
    const { user, day, month, year } = setup({
      dateFieldProps: {
        modelValue: zonedDateTime,
      },
    })

    const initialValues = {
      month: month.innerHTML,
      day: day.innerHTML,
      year: year.innerHTML,
    }

    await user.click(month)
    await user.keyboard(kbd.BACKSPACE)

    expect(month).toHaveTextContent('mm')
    expect(day).toHaveTextContent(initialValues.day)
    expect(year).toHaveTextContent(initialValues.year)

    await user.click(day)
    await user.keyboard(kbd.BACKSPACE)
    await user.keyboard(kbd.BACKSPACE)

    expect(month).toHaveTextContent('mm')
    expect(day).toHaveTextContent('dd')
    expect(year).toHaveTextContent(initialValues.year)
  })

  it('should clear all segment when `modelValue` is set to nullish', async () => {
    const { day, month, year, rerender } = setup({
      dateFieldProps: {
        modelValue: zonedDateTime,
      },
    })

    expect(month).not.toHaveTextContent('mm')
    expect(day).not.toHaveTextContent('dd')
    expect(year).not.toHaveTextContent('yyyy')

    await rerender({
      dateFieldProps: {
        modelValue: undefined,
      },
    })

    expect(month).toHaveTextContent('mm')
    expect(day).toHaveTextContent('dd')
    expect(year).toHaveTextContent('yyyy')
  })

  it('syncs a same-day time zone change from `modelValue`', async () => {
    const emitted: DateValue[] = []
    const { getByTestId, user, rerender } = setup({
      dateFieldProps: { modelValue: zonedDateTime },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })
    expect(getByTestId('timeZoneName')).toHaveTextContent('EST')

    await rerender({
      dateFieldProps: { modelValue: calendarDateTime.toZonedDateTime('Asia/Tokyo') },
    })
    expect(getByTestId('timeZoneName')).toHaveTextContent('GMT+9')

    await user.click(getByTestId('minute'))
    await user.keyboard(kbd.ARROW_UP)
    expect(emitted.at(-1)).toMatchObject({ timeZoneId: 'Asia/Tokyo', minute: 31 })
  })

  it('prevents interaction when `disabled`', async () => {
    const { user, getByTestId, day, month, year } = setup({
      dateFieldProps: {
        modelValue: zonedDateTime,
        granularity: 'second',
        disabled: true,
      },
    })

    const { hour, minute, second, dayPeriod, timeZoneName } = getTimeSegments(getByTestId)

    const segments = [month, day, year, hour, minute, second, dayPeriod, timeZoneName]

    for (const seg of segments) {
      await user.click(seg)
      expect(seg).not.toHaveFocus()
      expect(seg).not.toHaveAttribute('tabindex')
    }
  })

  it('prevents modification when `readonly`', async () => {
    const { user, getByTestId, day, month, year } = setup({
      dateFieldProps: {
        modelValue: zonedDateTime,
        granularity: 'second',
        readonly: true,
      },
    })
    const { hour, minute, second } = getTimeSegments(getByTestId)
    const segments = [month, day, year, hour, minute, second]

    for (const segment of segments) {
      await user.click(segment)
      expect(segment).toHaveFocus()
      await user.keyboard(kbd.ARROW_UP)
      expect(segment).toHaveTextContent(
        String(getFieldValue(zonedDateTime, segment.getAttribute('data-reka-date-field-segment') as DateTimeField)),
      )
    }
  })

  it('correctly marks the field as invalid if the value is invalid', async () => {
    const { getByTestId, day, month, year, input, user, rerender } = setup({
      dateFieldProps: {
        granularity: 'second',
        isDateUnavailable: date => date.day === 19,
        modelValue: zonedDateTime,
      },
      emits: {
        'onUpdate:modelValue': async (data: DateValue) => rerender({
          dateFieldProps: {
            modelValue: data,
            granularity: 'second',
            isDateUnavailable: (date: DateValue) => date.day === 19,
          },
        }),
      },
    })

    const { hour, minute, second, dayPeriod, timeZoneName } = getTimeSegments(getByTestId)
    const segments = [month, day, year, hour, minute, second, dayPeriod, timeZoneName]

    await user.click(month)
    await user.keyboard('{2}')
    expect(month).toHaveTextContent('2')
    expect(day).toHaveFocus()
    await user.keyboard('{19}')
    expect(day).toHaveTextContent('19')
    expect(year).toHaveFocus()
    await user.keyboard('{1111}')
    expect(year).toHaveTextContent('1111')

    expect(input).toHaveAttribute('data-invalid')

    for (const seg of segments) {
      expect(seg).toHaveAttribute('aria-invalid', 'true')
      expect(seg).toHaveAttribute('data-invalid')
    }
  })

  it('advances focus through segments in DOM order when typing in RTL', async () => {
    const { user, month, day, year } = setup({
      dateFieldProps: {
        dir: 'rtl',
      },
    })

    await user.click(month)
    expect(month).toHaveFocus()
    await user.keyboard('{2}')
    expect(day).toHaveFocus()
    await user.keyboard('{19}')
    expect(year).toHaveFocus()
    await user.keyboard('{1980}')
    expect(year).toHaveTextContent('1980')
  })

  it('adjusts the hour cycle with the `hourCycle` prop', async () => {
    const { getByTestId, queryByTestId, user } = setup({
      dateFieldProps: {
        modelValue: zonedDateTime,
        hourCycle: 24,
      },
    })

    expect(queryByTestId('dayPeriod')).toBeNull()
    const hour = getByTestId('hour')
    expect(hour).toHaveTextContent('12')
    await user.click(hour)
    expect(hour).toHaveFocus()
    await user.keyboard(kbd.ARROW_UP)
    expect(hour).toHaveTextContent('13')
  })

  it('overrides the default displayed segments with the `granularity` prop - `day`', async () => {
    const { queryByTestId, month, day, year } = setup({
      dateFieldProps: {
        modelValue: calendarDateTime,
        granularity: 'day',
      },
    })

    const nonDisplayedSegments = ['hour', 'minute', 'second', 'dayPeriod']
    const displayedSegments = [month, day, year]
    for (const seg of nonDisplayedSegments)
      expect(queryByTestId(seg)).toBeNull()

    for (const seg of displayedSegments)
      expect(seg).toBeVisible()
  })

  it('overrides the default displayed segments with the `granularity` prop - `minute`', async () => {
    const { queryByTestId, getByTestId, month, day, year } = setup({
      dateFieldProps: {
        modelValue: calendarDateTime,
        granularity: 'minute',
      },
    })

    const displayedSegments = [
      month,
      day,
      year,
      getByTestId('hour'),
      getByTestId('minute'),
      getByTestId('dayPeriod'),
    ]

    expect(queryByTestId('second')).toBeNull()

    for (const seg of displayedSegments)
      expect(seg).toBeVisible()
  })

  it('takes you all the way through the segment with spamming 3', async () => {
    const { getByTestId, user, month, day, year } = setup({
      dateFieldProps: {
        modelValue: zonedDateTime,
        granularity: 'second',
      },
    })

    const { hour, minute, second, dayPeriod } = getTimeSegments(getByTestId)

    await user.click(month)
    await user.keyboard('{3}')
    expect(day).toHaveFocus()
    await user.keyboard('{3}')
    await user.keyboard('{3}')
    expect(year).toHaveFocus()
    await user.keyboard('{3}')
    await user.keyboard('{3}')
    await user.keyboard('{3}')
    await user.keyboard('{3}')
    expect(hour).toHaveFocus()
    await user.keyboard('{3}')
    expect(minute).toHaveFocus()
    await user.keyboard('{3}')
    await user.keyboard('{3}')
    expect(second).toHaveFocus()
    await user.keyboard('{3}')
    await user.keyboard('{3}')
    expect(dayPeriod).toHaveFocus()
  })

  it('updates the hour on the modelValue if the dayPeriod is updated', async () => {
    const { getByTestId, user, value, rerender } = setup({
      dateFieldProps: {
        modelValue: calendarDateTime,
        granularity: 'second',
      },
      emits: {
        'onUpdate:modelValue': (data: DateValue) => {
          return rerender({
            dateFieldProps: {
              modelValue: data,
              granularity: 'second',
            },
          })
        },
      },
    })

    const dayPeriod = getByTestId('dayPeriod')
    expect(value.textContent).toBe(calendarDateTime.toString())
    await user.click(dayPeriod)
    await user.keyboard('{a}')
    expect(getByTestId('value').textContent).toBe(calendarDateTime.subtract({ hours: 12 }).toString())
    await user.keyboard('{p}')
    expect(getByTestId('value').textContent).toBe(calendarDateTime.toString())
    await user.keyboard('{A}')
    expect(getByTestId('value').textContent).toBe(calendarDateTime.subtract({ hours: 12 }).toString())
    await user.keyboard('{P}')
    expect(getByTestId('value').textContent).toBe(calendarDateTime.toString())
  })

  it('keeps the day period of a `ZonedDateTime` in a zone other than the local one while editing the hour', async () => {
    const foreign = zonedDateTimeInForeignZone()
    const { getByTestId, user, rerender } = setup({
      dateFieldProps: { modelValue: foreign },
      emits: {
        'onUpdate:modelValue': (data: DateValue) => {
          return rerender({ dateFieldProps: { modelValue: data } })
        },
      },
    })

    const hour = getByTestId('hour')
    const dayPeriod = getByTestId('dayPeriod')

    // The value's own clock is in the afternoon, so the segments must say so
    // even though the same instant is 02:30 AM in the local zone.
    expect(hour).toHaveTextContent(String(foreign.hour > 12 ? foreign.hour - 12 : foreign.hour))
    expect(dayPeriod).toHaveTextContent('PM')

    // Typing an hour must be interpreted with the displayed period, not the
    // period of the local zone, so 3 becomes 15:30 rather than 03:30.
    await user.click(hour)
    await user.keyboard('{3}')

    expect(getByTestId('value').textContent).toBe(foreign.with({ hour: 15 }).toString())
    expect(dayPeriod).toHaveTextContent('PM')
  })

  it('fully overwrites on first click and type - `month`', async () => {
    const { user, month } = setup({
      dateFieldProps: {
        modelValue: zonedDateTime,
        granularity: 'second',
      },
    })

    await user.click(month)
    expect(month).toHaveFocus()
    expect(month).toHaveTextContent(String(zonedDateTime.month))
    await user.keyboard('{3}')
    expect(month).toHaveTextContent('3')
  })

  it('fully overwrites on first click and type - `day`', async () => {
    const { user, day } = setup({
      dateFieldProps: {
        modelValue: zonedDateTime,
        granularity: 'second',
      },
    })

    await user.click(day)
    expect(day).toHaveFocus()
    expect(day).toHaveTextContent(String(zonedDateTime.day))
    await user.keyboard('{1}')
    expect(day).toHaveTextContent('1')
  })

  it('fully overwrites on first click and type - `year`', async () => {
    const { user, year } = setup({
      dateFieldProps: {
        modelValue: zonedDateTime,
        granularity: 'second',
      },
    })

    await user.click(year)
    expect(year).toHaveFocus()
    expect(year).toHaveTextContent(String(zonedDateTime.year))
    await user.keyboard('{1}')
    expect(year).toHaveTextContent('1')
  })

  it('fully overwrites on first click and type - `hour`', async () => {
    const { user, getByTestId } = setup({
      dateFieldProps: {
        modelValue: zonedDateTime,
        granularity: 'second',
      },
    })
    const hour = getByTestId('hour')

    await user.click(hour)
    expect(hour).toHaveFocus()
    expect(hour).toHaveTextContent(String(zonedDateTime.hour))
    await user.keyboard('{1}')
    expect(hour).toHaveTextContent('1')
  })

  it('fully overwrites on first click and type - `minute`', async () => {
    const { user, getByTestId } = setup({
      dateFieldProps: {
        modelValue: zonedDateTime,
        granularity: 'second',
      },
    })
    const minute = getByTestId('minute')

    await user.click(minute)
    expect(minute).toHaveFocus()
    expect(minute).toHaveTextContent(String(zonedDateTime.minute))
    await user.keyboard('{1}')
    expect(minute).toHaveTextContent('1')
  })

  it('fully overwrites on first click and type - `second`', async () => {
    const { user, getByTestId } = setup({
      dateFieldProps: {
        modelValue: zonedDateTime,
        granularity: 'second',
      },
    })
    const second = getByTestId('second')

    await user.click(second)
    expect(second).toHaveFocus()
    expect(second).toHaveTextContent(String(zonedDateTime.second))
    await user.keyboard('{1}')
    expect(second).toHaveTextContent('1')
  })

  it('displays correct timezone with ZonedDateTime value - `now`', async () => {
    const { getByTestId } = setup({
      dateFieldProps: { modelValue: Temporal.Now.zonedDateTimeISO('America/Los_Angeles') },
    })

    const timeZone = getByTestId('timeZoneName')
    if (isDaylightSavingsTime())
      expect(timeZone).toHaveTextContent('PDT')
    else
      expect(timeZone).toHaveTextContent('PST')
  })

  it('displays correct timezone with ZonedDateTime value - absolute -> local', async () => {
    const { getByTestId } = setup({
      dateFieldProps: { modelValue: Temporal.Instant.from('2023-10-12T12:30:00Z').toZonedDateTimeISO(Temporal.Now.timeZoneId()) },
    })

    const timeZone = getByTestId('timeZoneName')
    expect(timeZone).toHaveTextContent(thisTimeZone('2023-10-12T12:30:00Z'))
  })

  describe('stepSnapping', () => {
    function setupStepSnappingTest({
      step,
      stepSnapping,
      modelValue = new Temporal.PlainDateTime(1980, 1, 20, 12, 0, 0, 0),
      hourCycle,
    }: {
      step: DateFieldRootProps['step']
      stepSnapping: boolean
      modelValue?: DateValue
      hourCycle?: DateFieldRootProps['hourCycle']
    }) {
      let rerender: ReturnType<typeof setup>['rerender']
      const returned = setup({
        dateFieldProps: {
          modelValue,
          granularity: 'second',
          hourCycle,
          step,
          stepSnapping,
        },
        emits: {
          'onUpdate:modelValue': (data: DateValue) => {
            return rerender({
              dateFieldProps: {
                modelValue: data,
                granularity: 'second',
                hourCycle,
                step,
                stepSnapping,
              },
            })
          },
        },
      })
      rerender = returned.rerender
      return returned
    }

    it('snaps typed minute value to nearest step', async () => {
      const { user, getByTestId } = setupStepSnappingTest({
        step: { minute: 15 },
        stepSnapping: true,
      })

      const minute = getByTestId('minute')
      await user.click(minute)
      await user.keyboard('{2}{3}')
      await user.click(getByTestId('second'))

      expect(minute).toHaveTextContent('30')
    })

    it('does not change typed minute value already on the step boundary', async () => {
      const { user, getByTestId } = setupStepSnappingTest({
        step: { minute: 15 },
        stepSnapping: true,
      })

      const minute = getByTestId('minute')
      await user.click(minute)
      await user.keyboard('{1}{5}')
      await user.click(getByTestId('second'))

      expect(minute).toHaveTextContent('15')
    })

    it('snaps typed minute value using custom step', async () => {
      const { user, getByTestId } = setupStepSnappingTest({
        step: { minute: 10 },
        stepSnapping: true,
      })

      const minute = getByTestId('minute')
      await user.click(minute)
      await user.keyboard('{2}{6}')
      await user.click(getByTestId('second'))

      expect(minute).toHaveTextContent('30')
    })

    it('snaps typed minute value down to the nearest step', async () => {
      const { user, getByTestId, rerender } = setup({
        dateFieldProps: {
          modelValue: new Temporal.PlainDateTime(1980, 1, 20, 12, 0, 0, 0),
          granularity: 'second',
          step: { minute: 15 },
          stepSnapping: true,
        },
        emits: {
          'onUpdate:modelValue': (data: DateValue) => {
            return rerender({
              dateFieldProps: {
                modelValue: data,
                granularity: 'second',
                step: { minute: 15 },
                stepSnapping: true,
              },
            })
          },
        },
      })

      const minute = getByTestId('minute')
      await user.click(minute)
      await user.keyboard('{0}{7}')
      await user.click(getByTestId('second'))

      expect(minute).toHaveTextContent('0')
    })

    it('does not snap typed minute value when step is 1', async () => {
      const { user, getByTestId } = setupStepSnappingTest({
        step: { minute: 1 },
        stepSnapping: true,
      })

      const minute = getByTestId('minute')
      await user.click(minute)
      await user.keyboard('{2}{3}')
      await user.click(getByTestId('second'))

      expect(minute).toHaveTextContent('23')
    })

    it('snaps typed minute value to nearest non-divisor step', async () => {
      const { user, getByTestId } = setupStepSnappingTest({
        step: { minute: 7 },
        stepSnapping: true,
      })

      const minute = getByTestId('minute')
      await user.click(minute)
      await user.keyboard('{2}{3}')
      await user.click(getByTestId('second'))

      expect(minute).toHaveTextContent('21')
    })

    it('snaps typed hour value to nearest step', async () => {
      const { user, getByTestId } = setupStepSnappingTest({
        modelValue: new Temporal.PlainDateTime(1980, 1, 20, 0, 0, 0, 0),
        hourCycle: 24,
        step: { hour: 4 },
        stepSnapping: true,
      })

      const hour = getByTestId('hour')
      await user.click(hour)
      await user.keyboard('{1}{0}')
      await user.click(getByTestId('minute'))

      expect(hour).toHaveTextContent('12')
    })

    it('snaps typed second value to nearest step', async () => {
      const { user, getByTestId } = setupStepSnappingTest({
        step: { second: 7 },
        stepSnapping: true,
      })

      const second = getByTestId('second')
      await user.click(second)
      await user.keyboard('{1}{0}')
      await user.click(getByTestId('minute'))

      expect(second).toHaveTextContent('7')
    })

    it('does not snap typed values when stepSnapping is false', async () => {
      const { user, getByTestId } = setupStepSnappingTest({
        step: { minute: 15 },
        stepSnapping: false,
      })

      const minute = getByTestId('minute')
      await user.click(minute)
      await user.keyboard('{2}{3}')
      await user.click(getByTestId('second'))

      expect(minute).toHaveTextContent('23')
    })
  })
})

describe('handle IME composition', () => {
  it('should block direct text insertion into the segment (Safari fires beforeinput before keydown with an IME active)', async () => {
    const { day, user } = setup()

    await user.click(day)

    // Safari inserts the raw character at `input` (before `keydown`) while an IME
    // is active; blocking `beforeinput` is the only way to stop it leaking in.
    const event = new InputEvent('beforeinput', { data: '1', inputType: 'insertText', cancelable: true })
    Object.defineProperty(event, 'isComposing', { value: false })
    day.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(true)
  })

  it('should let composition input through beforeinput', async () => {
    const { day, user } = setup()

    await user.click(day)

    const event = new InputEvent('beforeinput', { data: 'n', inputType: 'insertCompositionText', cancelable: true })
    Object.defineProperty(event, 'isComposing', { value: true })
    day.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(false)
  })

  it('should still apply a directly-typed digit when a CJK IME is active (keyCode 229, not composing)', async () => {
    const { day, user, getByTestId } = setup()

    await user.click(day)
    expect(day).toHaveFocus()

    // Pinyin active but NOT composing: Safari flags the keydown with keyCode 229
    // while passing the real digit through (key === '1', isComposing false).
    await fireEvent.keyDown(day, { key: '1', keyCode: 229 })
    await nextTick()

    expect(getByTestId('day')).toHaveTextContent('1')
  })

  it('should not update segment during IME keydown (keyCode 229)', async () => {
    const { day, user } = setup()

    await user.click(day)
    expect(day).toHaveFocus()

    await fireEvent.keyDown(day, { key: 'Process', keyCode: 229, isComposing: true })

    expect(day).toHaveTextContent('dd')
  })

  it('should process committed digit after compositionend', async () => {
    const { day, user, getByTestId } = setup()

    await user.click(day)

    await fireEvent.keyDown(day, { key: 'Process', keyCode: 229, isComposing: true })
    expect(day).toHaveTextContent('dd')

    await fireEvent(day, new CompositionEvent('compositionend', { data: '5' }))
    await nextTick()

    expect(getByTestId('day')).toHaveTextContent('5')
  })

  it('should ignore non-digit characters from compositionend', async () => {
    const { day, user, getByTestId } = setup()

    await user.click(day)

    await fireEvent(day, new CompositionEvent('compositionend', { data: 'あ' }))
    await nextTick()

    expect(getByTestId('day')).toHaveTextContent('dd')
  })

  it('should restore the placeholder after composing non-numeric text into the segment', async () => {
    const { day, user, getByTestId } = setup()

    await user.click(day)

    // The IME mutates the contenteditable directly: capture Vue's nodes on
    // compositionstart, then simulate the IME prepending text to the value node.
    await fireEvent(day, new CompositionEvent('compositionstart', { data: '' }))
    const valueNode = [...day.childNodes].find(n => n.nodeType === 3 && n.nodeValue) as Text
    valueNode.nodeValue = `你${valueNode.nodeValue}`
    expect(getByTestId('day')).toHaveTextContent('你dd')

    // On commit, the IME text must be reverted and Vue's node restored so it stays
    // patchable (Vue won't reconcile it since the segment value never changed).
    await fireEvent(day, new CompositionEvent('compositionend', { data: '你' }))
    await nextTick()

    expect(getByTestId('day')).toHaveTextContent('dd')
  })

  it('should still apply a digit typed right after a non-numeric composition', async () => {
    const { day, user, getByTestId } = setup()

    await user.click(day)

    // Compose a non-numeric character and commit it.
    await fireEvent(day, new CompositionEvent('compositionstart', { data: '' }))
    const valueNode = [...day.childNodes].find(n => n.nodeType === 3 && n.nodeValue) as Text
    valueNode.nodeValue = `你${valueNode.nodeValue}`
    await fireEvent(day, new CompositionEvent('compositionend', { data: '你' }))
    await nextTick()
    expect(getByTestId('day')).toHaveTextContent('dd')

    // Typing a digit afterwards must still update the segment (regression: Vue's
    // text node was being detached, freezing the display).
    await fireEvent.keyDown(day, { key: '5' })
    await nextTick()
    expect(getByTestId('day')).toHaveTextContent('5')
  })

  it('should not advance to next segment during composition', async () => {
    const { month, day, user } = setup()

    await user.click(month)
    expect(month).toHaveFocus()

    await fireEvent.keyDown(month, { key: 'Process', keyCode: 229, isComposing: true })

    expect(month).toHaveFocus()
    expect(day).not.toHaveFocus()
  })

  it('should route multi-digit commit to following segments after focus advances', async () => {
    const { month, day, user, getByTestId } = setup()

    await user.click(month)

    // Committing "45": 4 fills month and auto-advances, 5 lands in the next segment
    await fireEvent(month, new CompositionEvent('compositionend', { data: '45' }))
    await nextTick()

    expect(getByTestId('month')).toHaveTextContent('4')
    expect(getByTestId('day')).toHaveTextContent('5')
  })

  it('keeps the rest of a commit out of another field that takes the focus', async () => {
    const first = render(DateField)
    const second = render(DateField)
    const [month, otherMonth] = [first, second].map(field => field.container.querySelector<HTMLElement>('[data-testid="month"]')!)
    const [day, otherDay] = [first, second].map(field => field.container.querySelector<HTMLElement>('[data-testid="day"]')!)
    // As an update handler that moves the focus on would.
    day.addEventListener('focus', () => otherDay.focus())
    month.focus()

    await fireEvent(month, new CompositionEvent('compositionend', { data: '45' }))
    await nextTick()

    expect(month).toHaveTextContent('4')
    expect(otherDay).toHaveTextContent('dd')
    expect(otherMonth).toHaveTextContent('mm')
  })

  it('keeps a delete out of another field that takes the focus', async () => {
    const first = render(DateField)
    const second = render(DateField)
    const [month, otherMonth] = [first, second].map(field => field.container.querySelector<HTMLElement>('[data-testid="month"]')!)
    otherMonth.focus()
    await fireEvent.keyDown(otherMonth, { key: '1' })
    month.focus()
    // As a capture listener of the app would.
    month.addEventListener('beforeinput', () => otherMonth.focus(), { capture: true })

    await fireEvent(month, new InputEvent('beforeinput', { inputType: 'deleteContentBackward', cancelable: true }))
    await nextTick()

    expect(otherMonth).toHaveTextContent('1')
  })

  it('should not navigate between segments during composition (arrow keys are IME candidate navigation)', async () => {
    const { month, day, user } = setup()

    await user.click(month)
    expect(month).toHaveFocus()

    // Arrow keys mid-composition are used to navigate IME candidates, not segments
    await fireEvent.keyDown(month, { key: 'ArrowRight', isComposing: true })
    expect(month).toHaveFocus()
    expect(day).not.toHaveFocus()

    // Once composition ends, arrow keys navigate segments again
    await fireEvent.keyDown(month, { key: 'ArrowRight' })
    expect(day).toHaveFocus()
  })
})

// Baseline coverage (2026-06-12): lines 89.18%, branches 87.26%, functions 97.43%
describe('useDateField – characterization tests (coverage gaps)', () => {
  describe('deleteValue – null prevValue path (line 317)', () => {
    it('pressing Backspace on an already-empty segment is a no-op (placeholder stays)', async () => {
      // Branch 40:0 — deleteValue(null) early-return path
      const { user, month } = setup()
      // month is empty (no modelValue), backspace should be a no-op
      await user.click(month)
      expect(month).toHaveTextContent('mm')
      await user.keyboard(kbd.BACKSPACE)
      // NOTE: current behavior — backspace on null segment leaves it null (placeholder text stays)
      expect(month).toHaveTextContent('mm')
    })

    it('pressing Backspace on a two-digit year value truncates to one digit', async () => {
      // Covers the `str.length > 1` path of deleteValue returning Number.parseInt(str.slice(0,-1))
      const { user, year, rerender } = setup({
        dateFieldProps: { modelValue: calendarDate },
        emits: {
          'onUpdate:modelValue': (data: DateValue) => {
            return rerender({ dateFieldProps: { modelValue: data } })
          },
        },
      })
      // Year is 1980 (4 digits). First backspace removes the last digit → 198
      await user.click(year)
      await user.keyboard(kbd.BACKSPACE)
      expect(year).toHaveTextContent('198')
    })
  })

  describe('updateYear – str.length > 4 path (line 618)', () => {
    it('typing a 5th digit in the year segment resets the year to that digit', async () => {
      // Branch 77:0 — updateYear when accumulated str would exceed 4 digits
      // Also covers branch 78:1 — num !== 0, so returns num directly
      const { user, year, rerender } = setup({
        dateFieldProps: { modelValue: calendarDate },
        emits: {
          'onUpdate:modelValue': (data: DateValue) => {
            return rerender({ dateFieldProps: { modelValue: data } })
          },
        },
      })
      // Type 4 digits to fill the year segment (auto-advances after 4th digit)
      await user.click(year)
      await user.keyboard('{2}{0}{2}{4}')
      expect(year).toHaveTextContent('2024')
      // Click back on year and type more to get to a 5-digit accumulated string
      await user.click(year)
      await user.keyboard('{2}{0}{2}{4}{5}')
      // NOTE: current behavior — 5th digit resets: returns { value: 5, moveToNext: false }
      expect(year).toHaveTextContent('5')
    })

    it('typing 0 as the 5th digit in the year segment resets to 1 (prevents year=0)', async () => {
      // Branch 78:0 — num === 0 in updateYear overflow path, returns 1 instead of 0
      const { user, year, rerender } = setup({
        dateFieldProps: { modelValue: calendarDate },
        emits: {
          'onUpdate:modelValue': (data: DateValue) => {
            return rerender({ dateFieldProps: { modelValue: data } })
          },
        },
      })
      await user.click(year)
      await user.keyboard('{2}{0}{2}{4}')
      await user.click(year)
      await user.keyboard('{2}{0}{2}{4}{0}')
      // NOTE: current behavior — 5th digit of 0 returns 1 (year 0 is invalid)
      expect(year).toHaveTextContent('1')
    })
  })

  describe('compositionend – no data early return (line 988)', () => {
    it('compositionend with empty string data does not crash or modify the segment', async () => {
      // Branch 171:0 — handleSegmentCompositionEnd early return when data is falsy
      const { day, user, getByTestId } = setup()
      await user.click(day)
      // Fire compositionend with empty string data
      await fireEvent(day, new CompositionEvent('compositionend', { data: '' }))
      await nextTick()
      // NOTE: current behavior — no change, segment stays at placeholder
      expect(getByTestId('day')).toHaveTextContent('dd')
    })

    it('compositionend with no data (undefined) does not crash or modify the segment', async () => {
      // Branch 171:0 — handleSegmentCompositionEnd early return when data is null/undefined
      const { day, user, getByTestId } = setup()
      await user.click(day)
      await fireEvent(day, new CompositionEvent('compositionend'))
      await nextTick()
      expect(getByTestId('day')).toHaveTextContent('dd')
    })
  })

  describe('hourSegmentAttrs hourCycle=12 aria-value bounds (lines 129-130)', () => {
    it('hour segment has aria-valuemin=1 and aria-valuemax=12 when hourCycle is 12', async () => {
      // Covers the true branch of (hourCycle === 12 ? 1 : 0) and (hourCycle === 12 ? 12 : 23)
      const { getByTestId } = setup({
        dateFieldProps: {
          modelValue: calendarDateTime,
          hourCycle: 12,
        },
      })
      const hour = getByTestId('hour')
      expect(hour).toHaveAttribute('aria-valuemin', '1')
      expect(hour).toHaveAttribute('aria-valuemax', '12')
    })

    it('hour segment has aria-valuemin=0 and aria-valuemax=23 when hourCycle is 24', async () => {
      const { getByTestId } = setup({
        dateFieldProps: {
          modelValue: calendarDateTime,
          hourCycle: 24,
        },
      })
      const hour = getByTestId('hour')
      expect(hour).toHaveAttribute('aria-valuemin', '0')
      expect(hour).toHaveAttribute('aria-valuemax', '23')
    })
  })
})

/**
 * Locales whose formatted day period is not `AM`/`PM` used to fall through to
 * the `AM` token, so an afternoon value rendered as AM and editing the hour
 * converted it to the morning.
 *
 * @see https://github.com/unovue/reka-ui/issues/2956
 */
describe('dayPeriod across locales', () => {
  const afternoon = new Temporal.PlainDateTime(2024, 1, 20, 15, 30)
  const morning = new Temporal.PlainDateTime(2024, 1, 20, 9, 30)
  const locales = ['en-US', 'nl-NL', 'es-ES', 'ja-JP', 'zh-CN', 'ko-KR', 'ar-EG', 'hi-IN']

  describe.each(locales)('%s', (locale) => {
    it('shows PM for an afternoon value', async () => {
      const { getByTestId } = setup({ dateFieldProps: { modelValue: afternoon, locale, hourCycle: 12 } })
      expect(getByTestId('dayPeriod')).toHaveTextContent('PM')
    })

    it('shows AM for a morning value', async () => {
      const { getByTestId } = setup({ dateFieldProps: { modelValue: morning, locale, hourCycle: 12 } })
      expect(getByTestId('dayPeriod')).toHaveTextContent('AM')
    })

    it('keeps an afternoon value in the afternoon when the hour is retyped', async () => {
      const { getByTestId, user, rerender } = setup({
        dateFieldProps: { modelValue: afternoon, locale, hourCycle: 12 },
        emits: {
          'onUpdate:modelValue': (data: DateValue) => {
            return rerender({ dateFieldProps: { modelValue: data, locale, hourCycle: 12 } })
          },
        },
      })

      await user.click(getByTestId('hour'))
      await user.keyboard('{3}')

      expect(getByTestId('value').textContent).toBe(afternoon.with({ hour: 15 }).toString())
      expect(getByTestId('dayPeriod')).toHaveTextContent('PM')
    })
  })
})

describe('temporal calendar systems', () => {
  it('shows and edits the year of the era', async () => {
    const onUpdate = vi.fn()
    const reiwa6 = Temporal.PlainDate.from({ calendar: 'japanese', era: 'reiwa', eraYear: 6, month: 5, day: 1 })
    const { user, year, getByTestId } = setup({
      dateFieldProps: { modelValue: reiwa6, locale: 'en-US' },
      emits: { 'onUpdate:modelValue': onUpdate },
    })
    expect(year).toHaveTextContent('6')
    // en-US abbreviates Reiwa to its narrow form.
    expect(getByTestId('era')).toHaveTextContent('R')

    await user.click(year)
    await user.keyboard(kbd.ARROW_DOWN)
    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalled())
    const decremented = onUpdate.mock.lastCall![0] as Temporal.PlainDate
    expect([decremented.era, decremented.eraYear]).toEqual(['reiwa', 5])
    expect(decremented.toString({ calendarName: 'never' })).toBe('2023-05-01')
  })
})

describe('temporal regressions (#3088 review)', () => {
  it('steps the hour of a ZonedDateTime over a spring-forward gap', async () => {
    const onUpdate = vi.fn()
    // New York springs forward at 02:00 on 2024-03-10: 02:30 does not exist.
    const { user, getByTestId } = setup({
      dateFieldProps: { modelValue: Temporal.ZonedDateTime.from('2024-03-10T03:30-04:00[America/New_York]'), granularity: 'minute' },
      emits: { 'onUpdate:modelValue': onUpdate },
    })
    await user.click(getByTestId('hour'))
    await user.keyboard(kbd.ARROW_DOWN)
    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1))
    expect(onUpdate.mock.lastCall![0].toString()).toBe('2024-03-10T01:30:00-05:00[America/New_York]')

    await user.keyboard(kbd.ARROW_DOWN)
    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(2))
    expect(onUpdate.mock.lastCall![0].toString()).toBe('2024-03-10T00:30:00-05:00[America/New_York]')
  })

  it('steps the hour of a ZonedDateTime forward over a spring-forward gap', async () => {
    const onUpdate = vi.fn()
    const { user, getByTestId } = setup({
      dateFieldProps: { modelValue: Temporal.ZonedDateTime.from('2024-03-10T01:30-05:00[America/New_York]'), granularity: 'minute' },
      emits: { 'onUpdate:modelValue': onUpdate },
    })
    await user.click(getByTestId('hour'))
    await user.keyboard(kbd.ARROW_UP)
    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1))
    expect(onUpdate.mock.lastCall![0].toString()).toBe('2024-03-10T03:30:00-04:00[America/New_York]')
  })

  it('keeps the Japanese era read-only and allows keyboard navigation through it', async () => {
    const date = Temporal.PlainDate.from('2024-11-15').withCalendar('japanese')
    const updates: (DateValue | undefined)[] = []
    const errorHandler = vi.fn()
    const user = userEvent.setup()
    const { getByTestId } = render(DateField, {
      props: { dateFieldProps: { modelValue: date, locale: 'ja-JP-u-ca-japanese' }, emits: { 'onUpdate:modelValue': value => updates.push(value) } },
      global: { config: { errorHandler } },
    })
    const era = getByTestId('era')
    const year = getByTestId('year')
    expect(era).toHaveAttribute('role', 'textbox')

    era.focus()
    await user.keyboard('2{ArrowUp}{ArrowRight}')
    expect(year).toHaveFocus()
    await user.keyboard('{ArrowLeft}')
    expect(era).toHaveFocus()
    await user.tab()
    expect(year).toHaveFocus()
    expect(era).toHaveAttribute('contenteditable', 'false')
    expect(era).toHaveAttribute('aria-readonly', 'true')
    expect(era).not.toHaveAttribute('aria-valuenow')
    expect(updates).toEqual([])
    expect(errorHandler).not.toHaveBeenCalled()
  })

  it('wraps the year within a Japanese era', async () => {
    const onUpdate = vi.fn()
    const heisei1 = Temporal.PlainDate.from('1989-04-30').withCalendar('japanese')
    const { user, year } = setup({
      dateFieldProps: { modelValue: heisei1, locale: 'ja-JP-u-ca-japanese' },
      emits: { 'onUpdate:modelValue': onUpdate },
    })
    await user.click(year)
    await user.keyboard(kbd.ARROW_DOWN)
    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalled())
    // Heisei 31 is the era's last year: it ends on 30 April 2019.
    const wrapped = onUpdate.mock.lastCall![0] as Temporal.PlainDate
    expect([wrapped.era, wrapped.eraYear]).toEqual(['heisei', 31])
    expect(wrapped.toString({ calendarName: 'never' })).toBe('2019-04-30')
  })

  it('keeps the years of the current era within the ISO years 1 to 9999', async () => {
    const onUpdate = vi.fn()
    const { user, year } = setup({
      dateFieldProps: { modelValue: Temporal.PlainDate.from('2019-05-01').withCalendar('japanese'), locale: 'ja-JP-u-ca-japanese' },
      emits: { 'onUpdate:modelValue': onUpdate },
    })
    await user.click(year)
    await user.keyboard(kbd.ARROW_DOWN)
    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalled())
    const wrapped = onUpdate.mock.lastCall![0] as Temporal.PlainDate
    expect(wrapped.era).toBe('reiwa')
    expect(wrapped.withCalendar('iso8601').year).toBe(9999)
  })

  it('shows the era segment\'s label, not its Temporal code', () => {
    const reiwa6 = Temporal.PlainDate.from({ calendar: 'japanese', era: 'reiwa', eraYear: 6, month: 5, day: 1 })
    const { getByTestId } = setup({ dateFieldProps: { modelValue: reiwa6, locale: 'en-US' } })
    // A read-only textbox: its value is the text it shows.
    expect(getByTestId('era').textContent?.trim()).toBe('R')
    expect(getByTestId('era')).not.toHaveAttribute('aria-valuetext')
  })

  it('ignores keys on the era segment', async () => {
    const reiwa6 = Temporal.PlainDate.from({ calendar: 'japanese', era: 'reiwa', eraYear: 6, month: 5, day: 1 })
    const { getByTestId } = setup({ dateFieldProps: { modelValue: reiwa6, locale: 'en-US' } })
    const era = getByTestId('era')
    // Vue reports a throwing event handler instead of rethrowing it.
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      await fireEvent.keyDown(era, { key: kbd.ARROW_UP })
      expect([...error.mock.calls, ...warn.mock.calls]).toEqual([])
      expect(era).toHaveTextContent('R')
    }
    finally {
      error.mockRestore()
      warn.mockRestore()
    }
  })

  it('shows an ISO value in the Gregorian calendar, whatever the locale\'s default calendar', () => {
    const { year, queryByTestId } = setup({ dateFieldProps: { modelValue: Temporal.PlainDate.from('2024-05-01'), locale: 'ja-JP-u-ca-japanese' } })
    expect(year).toHaveTextContent('2024')
    expect(queryByTestId('era')).toBeNull()
  })
})

describe('typing 0 over the month or day', () => {
  it('clears `modelValue` when 0 is typed over the month or day', async () => {
    const emitted: (DateValue | undefined)[] = []
    const { user, month } = setup({
      dateFieldProps: { modelValue: calendarDate },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await user.click(month)
    await user.keyboard('{0}')

    expect(month).toHaveTextContent('mm')
    expect(emitted).toEqual([undefined])
  })

  it('reports the clear with the reason `segment-clear`, as Backspace does', async () => {
    const reasons: string[] = []
    const { user, day } = setup({
      dateFieldProps: { 'defaultValue': calendarDate, 'onUpdate:modelValue': (_value: unknown, details: { reason: string }) => reasons.push(details.reason) } as DateFieldRootProps,
    })

    await user.click(day)
    await user.keyboard('{0}')

    expect(day).toHaveTextContent('dd')
    expect(reasons).toEqual(['segment-clear'])
  })

  it.each(['month', 'day'] as const)('empties the %s when 0 restarts a segment that was stepped with the arrows', async (part) => {
    const emitted: (DateValue | undefined)[] = []
    const returned = setup({
      dateFieldProps: { defaultValue: calendarDate },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })
    const segment = returned[part]

    // 1 then a few steps up leaves a one-digit value that 0 cannot extend (30 is no month, 40 no
    // day), so the keystroke starts the segment over.
    await returned.user.click(segment)
    await returned.user.keyboard(part === 'month' ? '{1}{ArrowUp}{ArrowUp}{0}' : '{1}{ArrowUp}{ArrowUp}{ArrowUp}{0}')

    expect(segment).toHaveTextContent(part === 'month' ? 'mm' : 'dd')
    expect(emitted.at(-1)).toBeUndefined()
  })

  it('forgets a leading 0 that Backspace took back', async () => {
    const { user, month } = setup({ dateFieldProps: { defaultValue: calendarDate } })

    await user.click(month)
    await user.keyboard('{0}{Backspace}{1}')
    // Still in the month: a 1 after a leading 0 would have been January and moved on.
    expect(month).toHaveFocus()
    await user.keyboard('{0}')

    expect(month).toHaveTextContent('10')
  })

  it('emits `undefined` once when 0 is typed over the month of a controlled field', async () => {
    const emitted: (DateValue | undefined)[] = []
    let rerender: ReturnType<typeof setup>['rerender']
    const returned = setup({
      dateFieldProps: { modelValue: calendarDate },
      emits: {
        'onUpdate:modelValue': (data) => {
          emitted.push(data)
          return rerender({ dateFieldProps: { modelValue: data ?? null } })
        },
      },
    })
    rerender = returned.rerender

    await returned.user.click(returned.month)
    await returned.user.keyboard('{0}')
    await nextTick()

    expect(returned.month).toHaveTextContent('mm')
    expect(emitted).toEqual([undefined])
  })

  it('emits `undefined` when 0 is typed over the month of an uncontrolled field', async () => {
    const emitted: (DateValue | undefined)[] = []
    const { user, month } = setup({
      dateFieldProps: { defaultValue: calendarDate },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await user.click(month)
    await user.keyboard('{0}')

    expect(month).toHaveTextContent('mm')
    expect(emitted).toEqual([undefined])
  })

  it.each([
    { name: '0 typed over the month', keys: '{0}' },
    { name: 'Backspace over a one-digit month', keys: '{Backspace}' },
  ])('emits `undefined` once for $name when `v-model` started empty', async ({ keys }) => {
    const emitted: (DateValue | undefined)[] = []
    let rerender: ReturnType<typeof setup>['rerender']
    const returned = setup({
      emits: {
        'onUpdate:modelValue': (data) => {
          emitted.push(data)
          return rerender({ dateFieldProps: { modelValue: data ?? null } })
        },
      },
    })
    rerender = returned.rerender
    await rerender({ dateFieldProps: { modelValue: calendarDate } })
    expect(returned.month).toHaveTextContent(String(calendarDate.month))

    await returned.user.click(returned.month)
    await returned.user.keyboard(keys)
    await nextTick()

    expect(returned.month).toHaveTextContent('mm')
    expect(emitted).toEqual([undefined])
  })

  it('doesn\'t emit when the parent clears a `v-model` that started empty', async () => {
    const emitted: (DateValue | undefined)[] = []
    const { rerender, month } = setup({
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await rerender({ dateFieldProps: { modelValue: calendarDate } })
    expect(month).toHaveTextContent(String(calendarDate.month))
    // `null` is the controlled empty value.
    await rerender({ dateFieldProps: { modelValue: null } })
    await nextTick()

    expect(month).toHaveTextContent('mm')
    expect(emitted).toEqual([])
  })

  it('doesn\'t emit again when 0 is typed into a field that holds no value', async () => {
    const emitted: (DateValue | undefined)[] = []
    let rerender: ReturnType<typeof setup>['rerender']
    const returned = setup({
      dateFieldProps: { modelValue: calendarDate },
      emits: {
        'onUpdate:modelValue': (data) => {
          emitted.push(data)
          return rerender({ dateFieldProps: { modelValue: data ?? null } })
        },
      },
    })
    rerender = returned.rerender

    await returned.user.click(returned.month)
    await returned.user.keyboard('{0}')
    await returned.user.click(returned.day)
    await returned.user.keyboard('{0}')
    await returned.user.click(returned.month)
    await returned.user.keyboard('{0}')
    await nextTick()

    expect(returned.month).toHaveTextContent('mm')
    expect(returned.day).toHaveTextContent('dd')
    expect(emitted).toEqual([undefined])
  })

  it('commits the new date when a month is typed with a leading 0', async () => {
    const emitted: (DateValue | undefined)[] = []
    const { user, month, day } = setup({
      dateFieldProps: { modelValue: calendarDate },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await user.click(month)
    await user.keyboard('{0}{5}')

    expect(day).toHaveFocus()
    expect(emitted.map(value => value?.toString())).toEqual([undefined, '1980-05-20'])
  })
})

describe('typing a day', () => {
  it('allows typing 31 into the day when the shown month is shorter', async () => {
    const { user, day, month, value, rerender } = setup({
      dateFieldProps: { modelValue: new Temporal.PlainDate(2026, 11, 30), locale: 'en-GB' },
      emits: {
        'onUpdate:modelValue': (data: DateValue) => rerender({ dateFieldProps: { modelValue: data ?? null, locale: 'en-GB' } }),
      },
    })

    await user.click(day)
    await user.keyboard('31')
    expect(day).toHaveTextContent('31')
    expect(month).toHaveFocus()
    await user.keyboard('12')
    expect(value).toHaveTextContent('2026-12-31')
  })

  it('doesn\'t clamp a day that the typed year makes valid', async () => {
    const { user, day, value, rerender } = setup({
      dateFieldProps: { modelValue: new Temporal.PlainDate(2026, 11, 30), locale: 'en-GB' },
      emits: {
        'onUpdate:modelValue': (data: DateValue) => rerender({ dateFieldProps: { modelValue: data ?? null, locale: 'en-GB' } }),
      },
    })

    await user.click(day)
    await user.keyboard('29022028')
    expect(day).toHaveTextContent('29')
    expect(value).toHaveTextContent('2028-02-29')
  })

  it('doesn\'t commit a day that doesn\'t exist in the typed month', async () => {
    const { user, day, month, year, value } = setup({
      dateFieldProps: { locale: 'en-GB', placeholder: new Temporal.PlainDate(2026, 1, 1) },
    })

    await user.click(day)
    await user.keyboard('31112026')
    expect(day).toHaveTextContent('31')
    expect(month).toHaveTextContent('11')
    expect(year).toHaveTextContent('2026')
    expect(value).toBeEmptyDOMElement()
  })

  it.each([
    { name: 'the month', date: new Temporal.PlainDate(2026, 10, 31), segment: 'month', key: '{ArrowUp}', expected: '2026-11-30' },
    { name: 'the month', date: new Temporal.PlainDate(2026, 3, 31), segment: 'month', key: '{ArrowDown}', expected: '2026-02-28' },
    { name: 'the year', date: new Temporal.PlainDate(2028, 2, 29), segment: 'year', key: '{ArrowUp}', expected: '2029-02-28' },
  ])('snaps the day to the month\'s length when $name is stepped with $key', async ({ date, segment, key, expected }) => {
    const emitted: (DateValue | undefined)[] = []
    const { user, getByTestId, day, value, rerender } = setup({
      dateFieldProps: { modelValue: date, locale: 'en-GB' },
      emits: {
        'onUpdate:modelValue': (data: DateValue) => {
          emitted.push(data)
          return rerender({ dateFieldProps: { modelValue: data ?? null, locale: 'en-GB' } })
        },
      },
    })

    await user.click(getByTestId(segment))
    await user.keyboard(key)

    expect(value).toHaveTextContent(expected)
    expect(day).toHaveTextContent(expected.slice(-2))
    expect(emitted.map(String)).toEqual([expected])
  })

  it('limits a typed day to the longest month of the calendar', async () => {
    const { user, day, month } = setup({
      dateFieldProps: {
        defaultValue: Temporal.PlainDate.from({ calendar: 'islamic-civil', year: 1448, month: 2, day: 10 }),
        locale: 'en-GB-u-ca-islamic-civil',
      },
    })

    await user.click(day)
    await user.keyboard('30')
    expect(day).toHaveTextContent('30')
    expect(day).toHaveAttribute('aria-valuenow', '30')

    // No month of this calendar has 31 days, so the 1 starts the day over.
    await user.click(day)
    await user.keyboard('31')
    expect(day).toHaveTextContent('01')
    expect(day).toHaveAttribute('aria-valuenow', '1')
    expect(month).toHaveFocus()
  })
})

describe('a typed day the month doesn\'t have', () => {
  const placeholder = new Temporal.PlainDate(2026, 1, 1)

  it('snaps to the month\'s last day, in one update, when focus leaves the field', async () => {
    const emitted: (DateValue | undefined)[] = []
    const { user, day, month, year, value } = setup({
      dateFieldProps: { locale: 'en-GB', placeholder },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await user.click(day)
    await user.keyboard('31112026')
    expect(year).toHaveFocus()
    expect(day).toHaveTextContent('31')
    expect(value).toBeEmptyDOMElement()
    expect(emitted).toEqual([])

    await user.tab()
    await nextTick()

    expect(year).not.toHaveFocus()
    expect(day).toHaveTextContent('30')
    expect(month).toHaveTextContent('11')
    expect(year).toHaveTextContent('2026')
    expect(value).toHaveTextContent('2026-11-30')
    expect(emitted.map(String)).toEqual(['2026-11-30'])
  })

  it('snaps in a month-first locale too', async () => {
    const { user, day, month, value } = setup({
      dateFieldProps: { locale: 'en-US', placeholder },
    })

    await user.click(month)
    await user.keyboard('02302026')
    expect(day).toHaveTextContent('30')
    expect(value).toBeEmptyDOMElement()

    await user.tab()
    await nextTick()

    expect(day).toHaveTextContent('28')
    expect(value).toHaveTextContent('2026-02-28')
  })

  it('is kept while focus moves between the segments, so the month can still be typed', async () => {
    const { user, day, month, value, rerender } = setup({
      dateFieldProps: { modelValue: new Temporal.PlainDate(2026, 11, 30), locale: 'en-GB' },
      emits: {
        'onUpdate:modelValue': (data: DateValue) => rerender({ dateFieldProps: { modelValue: data ?? null, locale: 'en-GB' } }),
      },
    })

    await user.click(day)
    await user.keyboard('31')
    expect(month).toHaveFocus()
    await user.keyboard('{ArrowLeft}')
    expect(day).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    await nextTick()

    expect(day).toHaveTextContent('31')
    expect(value).toBeEmptyDOMElement()

    await user.keyboard('12')
    expect(value).toHaveTextContent('2026-12-31')
  })

  it('snaps to the last day of the month in a non-Gregorian calendar', async () => {
    const emitted: (DateValue | undefined)[] = []
    const { user, day, month } = setup({
      dateFieldProps: {
        // The second month of this year has 29 days.
        defaultValue: Temporal.PlainDate.from({ calendar: 'islamic-civil', year: 1448, month: 2, day: 10 }),
        locale: 'en-GB-u-ca-islamic-civil',
      },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await user.click(day)
    await user.keyboard('30')
    expect(month).toHaveFocus()
    expect(day).toHaveTextContent('30')

    await fireEvent.focusOut(month)
    await nextTick()

    expect(day).toHaveTextContent('29')
    expect(emitted.at(-1)?.toString()).toBe(Temporal.PlainDate.from({ calendar: 'islamic-civil', year: 1448, month: 2, day: 29 }).toString())
  })

  it.each(['readonly', 'disabled'] as const)('is left alone when the field has become %s', async (prop) => {
    const emitted: (DateValue | undefined)[] = []
    const { user, day, value, rerender } = setup({
      dateFieldProps: { locale: 'en-GB', placeholder },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await user.click(day)
    await user.keyboard('31112026')
    await rerender({ dateFieldProps: { locale: 'en-GB', placeholder, [prop]: true } })
    await fireEvent.focusOut(day)
    await nextTick()

    expect(day).toHaveTextContent('31')
    expect(value).toBeEmptyDOMElement()
    expect(emitted).toEqual([])
  })

  it.each([
    { segment: 'hour', key: '{ArrowUp}' },
    { segment: 'hour', key: '{ArrowDown}' },
    { segment: 'minute', key: '{ArrowUp}' },
    { segment: 'second', key: '{ArrowDown}' },
    { segment: 'dayPeriod', key: '{ArrowUp}' },
  ])('is kept, and the value held back, when the $segment is stepped with $key', async ({ segment, key }) => {
    const emitted: (DateValue | undefined)[] = []
    const { user, getByTestId, day, value, rerender } = setup({
      dateFieldProps: { modelValue: new Temporal.PlainDateTime(2026, 11, 30, 10, 30, 15), granularity: 'second', locale: 'en-GB', hourCycle: 12 },
      emits: {
        'onUpdate:modelValue': (data: DateValue) => {
          emitted.push(data)
          return rerender({ dateFieldProps: { modelValue: data ?? null, granularity: 'second', locale: 'en-GB', hourCycle: 12 } })
        },
      },
    })

    await user.click(day)
    await user.keyboard('31')
    await nextTick()
    expect(day).toHaveTextContent('31')
    expect(value).toBeEmptyDOMElement()
    emitted.length = 0

    const before = getByTestId(segment).textContent
    await user.click(getByTestId(segment))
    await user.keyboard(key)
    await nextTick()

    expect(getByTestId(segment).textContent).not.toBe(before)
    expect(day).toHaveTextContent('31')
    expect(value).toBeEmptyDOMElement()
    expect(emitted.filter(Boolean)).toEqual([])

    // The stepped time is kept, and committed with the snapped day once focus leaves.
    const stepped = getByTestId(segment).textContent
    await fireEvent.focusOut(getByTestId(segment))
    await nextTick()

    expect(day).toHaveTextContent('30')
    expect(getByTestId(segment).textContent).toBe(stepped)
    expect(value.textContent).toMatch(/^2026-11-30T/)
  })

  it('emits nothing when focus leaves a field whose date exists', async () => {
    const emitted: (DateValue | undefined)[] = []
    const { user, day, year, value } = setup({
      dateFieldProps: { modelValue: new Temporal.PlainDate(2026, 11, 30), locale: 'en-GB' },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await user.click(day)
    await user.click(year)
    await user.tab()
    await nextTick()

    expect(value).toHaveTextContent('2026-11-30')
    expect(emitted).toEqual([])
  })

  it('is kept when focus passes through the native input, which hands it back to a segment', async () => {
    const emitted: (DateValue | undefined)[] = []
    const { user, day, year, value, container } = setup({
      dateFieldProps: { locale: 'en-GB', placeholder },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await user.click(day)
    await user.keyboard('31112026')
    expect(year).toHaveFocus()
    container.querySelector('input')!.focus()
    await nextTick()

    expect(day).toHaveFocus()
    expect(day).toHaveTextContent('31')
    expect(value).toBeEmptyDOMElement()
    expect(emitted).toEqual([])
  })

  it('emits nothing when focus leaves a field that is only partly filled', async () => {
    const emitted: (DateValue | undefined)[] = []
    const { user, day, month, value } = setup({
      dateFieldProps: { locale: 'en-GB', placeholder },
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await user.click(day)
    await user.keyboard('3111')
    await user.tab()
    await user.tab()
    await nextTick()

    expect(day).toHaveTextContent('31')
    expect(month).toHaveTextContent('11')
    expect(value).toBeEmptyDOMElement()
    expect(emitted).toEqual([])
  })

  it('is snapped before a Field validates on blur', async () => {
    const user = userEvent.setup()
    const { getByTestId, queryByTestId, container } = render({
      components: { FieldRoot, FieldError, DateFieldRoot, DateFieldInput },
      setup: () => ({ placeholder }),
      template: `
        <FieldRoot name="date" required validation-mode="onBlur" data-testid="field">
          <DateFieldRoot v-slot="{ segments }" locale="en-GB" :placeholder="placeholder">
            <DateFieldInput v-for="item in segments" :key="item.part" :part="item.part" :data-testid="item.part">
              {{ item.value }}
            </DateFieldInput>
          </DateFieldRoot>
          <FieldError data-testid="error" />
        </FieldRoot>
        <button data-testid="next">next</button>
      `,
    })
    const input = container.querySelector('input')!

    // A date first, so the field is dirty and an empty value on blur would be reported.
    await user.click(getByTestId('day'))
    await user.keyboard('30112026')
    expect(input.value).toBe('2026-11-30')
    await user.click(getByTestId('day'))
    await user.keyboard('31')
    await nextTick()
    expect(getByTestId('day')).toHaveTextContent('31')
    expect(input.value).toBe('')
    expect(input.validity.valueMissing).toBe(true)

    await user.click(getByTestId('next'))
    await nextTick()
    await nextTick()

    expect(getByTestId('next')).toHaveFocus()
    expect(input.value).toBe('2026-11-30')
    expect(getByTestId('day')).toHaveTextContent('30')
    expect(queryByTestId('error')).toBeNull()
    expect(getByTestId('field')).not.toHaveAttribute('data-invalid')
    expect(getByTestId('field')).toHaveAttribute('data-valid')
    expect(getByTestId('field')).toHaveAttribute('data-touched')
    expect(getByTestId('field')).not.toHaveAttribute('data-focused')
  })

  it('is validated on blur as the snapped date, against the field\'s limits', async () => {
    const user = userEvent.setup()
    const { getByTestId, container } = render({
      components: { FieldRoot, FieldError, DateFieldRoot, DateFieldInput },
      setup: () => ({ placeholder, minValue: new Temporal.PlainDate(2026, 12, 1) }),
      template: `
        <FieldRoot name="date" validation-mode="onBlur" data-testid="field">
          <DateFieldRoot v-slot="{ segments }" locale="en-GB" :placeholder="placeholder" :min-value="minValue">
            <DateFieldInput v-for="item in segments" :key="item.part" :part="item.part" :data-testid="item.part">
              {{ item.value }}
            </DateFieldInput>
          </DateFieldRoot>
          <FieldError data-testid="error" />
        </FieldRoot>
        <button data-testid="next">next</button>
      `,
    })
    const input = container.querySelector('input')!

    await user.click(getByTestId('day'))
    await user.keyboard('31112026')
    expect(input.value).toBe('')
    await user.click(getByTestId('next'))
    await nextTick()
    await nextTick()

    // 30 November is before the minimum: the blur validates the date the field ends up with.
    expect(input.value).toBe('2026-11-30')
    expect(input.validity.rangeUnderflow).toBe(true)
    expect(getByTestId('field')).toHaveAttribute('data-invalid')
    expect(getByTestId('field')).toHaveAttribute('data-touched')
    expect(getByTestId('field')).not.toHaveAttribute('data-focused')
    expect(getByTestId('error')).toBeInTheDocument()
  })

  it('still reports a missing value on blur when the date was emptied', async () => {
    const user = userEvent.setup()
    const { getByTestId } = render({
      components: { FieldRoot, FieldError, DateFieldRoot, DateFieldInput },
      template: `
        <FieldRoot name="date" required validation-mode="onBlur" data-testid="field">
          <DateFieldRoot v-slot="{ segments }" locale="en-GB">
            <DateFieldInput v-for="item in segments" :key="item.part" :part="item.part" :data-testid="item.part">
              {{ item.value }}
            </DateFieldInput>
          </DateFieldRoot>
          <FieldError data-testid="error" />
        </FieldRoot>
        <button data-testid="next">next</button>
      `,
    })

    await user.click(getByTestId('day'))
    await user.keyboard('30112026')
    await user.click(getByTestId('day'))
    await user.keyboard('{Backspace}{Backspace}')
    await user.click(getByTestId('next'))
    await nextTick()

    expect(getByTestId('day')).toHaveTextContent('dd')
    expect(getByTestId('field')).toHaveAttribute('data-invalid')
    expect(getByTestId('error')).toBeInTheDocument()
  })
})

describe('a root that renders a new element', () => {
  it.each([false, true])('moves focus from the native input to the segments rendered with it (asChild=%s)', async (asChild) => {
    const tag = ref('div')
    const { container } = render({
      components: { DateFieldRoot, DateFieldInput },
      setup: () => ({ tag, asChild }),
      template: `
        <DateFieldRoot v-slot="{ segments }" name="date" locale="en-GB" :as="asChild ? undefined : tag" :as-child="asChild">
          <component :is="asChild ? tag : 'span'">
            <DateFieldInput v-for="item in segments" :key="item.part" :part="item.part" :data-testid="item.part">
              {{ item.value }}
            </DateFieldInput>
          </component>
        </DateFieldRoot>
      `,
    })
    await nextTick()
    const before = container.querySelector<HTMLElement>('[data-testid="day"]')!

    tag.value = 'section'
    await nextTick()
    // Vue drops an event that is not newer than the listener it reaches (vuejs/core#6566), and the
    // new root got its listeners this very millisecond: a key pressed right away would be ignored.
    await new Promise(resolve => setTimeout(resolve, 5))

    const day = container.querySelector<HTMLElement>('[data-testid="day"]')!
    expect(day).not.toBe(before)
    container.querySelector<HTMLInputElement>('input[name="date"]')!.focus()
    expect(day).toHaveFocus()
    await fireEvent.keyDown(day, { key: 'ArrowRight' })
    expect(container.querySelector('[data-testid="month"]')).toHaveFocus()
  })
})

describe('autocomplete', () => {
  it('sets `autocomplete` on the hidden native input', () => {
    const { container } = render({
      components: { DateFieldRoot, DateFieldInput },
      template: `
        <DateFieldRoot v-slot="{ segments }" name="birthday" autocomplete="bday">
          <DateFieldInput v-for="item in segments" :key="item.part" :part="item.part">
            {{ item.value }}
          </DateFieldInput>
        </DateFieldRoot>
      `,
    })
    const input = container.querySelector('input')!
    expect(input).toHaveAttribute('name', 'birthday')
    expect(input).toHaveAttribute('type', 'date')
    expect(input).toHaveAttribute('autocomplete', 'bday')
  })

  it('leaves `autocomplete` off the hidden native input by default', () => {
    const { container } = render(DateField)
    expect(container.querySelector('input')).not.toHaveAttribute('autocomplete')
  })
})

describe('day width', () => {
  it.each([
    ['pl-PL', '01', '05'],
    ['lv', '01', '05'],
    ['pl-PL-u-nu-arab', '٠١', '٠٥'],
    ['en-US', '1', '5'],
    ['de-DE', '1', '5'],
    ['en-GB', '01', '05'],
  ])('pads the day in %s only where the month is padded', (locale, day, month) => {
    for (const modelValue of [Temporal.PlainDate.from('2016-05-01'), Temporal.PlainDateTime.from('2016-05-01T12:30')]) {
      const field = setup({ dateFieldProps: { modelValue, locale } })
      expect(field.day.textContent).toBe(day)
      expect(field.month.textContent).toBe(month)
      field.unmount()
    }
  })

  it('keeps typing a padded day', async () => {
    const { user, day } = setup({ dateFieldProps: { locale: 'pl-PL' } })
    await user.click(day)
    await user.keyboard('1')
    expect(day).toHaveTextContent('01')
    await user.keyboard('7')
    expect(day).toHaveTextContent('17')
  })
})

it.each([['00:30', 'AM', '01:30'], ['12:30', 'PM', '13:30']])('shows %s as 12 %s in a 12-hour field, and Backspace removes its last digit', async (time, period, left) => {
  const emitted: string[] = []
  const { user, getByTestId } = setup({
    dateFieldProps: { defaultValue: Temporal.PlainDateTime.from(`2024-01-20T${time}`), hourCycle: 12, locale: 'en' },
    emits: { 'onUpdate:modelValue': data => emitted.push(String(data)) },
  })
  expect(getByTestId('hour')).toHaveTextContent('12')
  await user.click(getByTestId('hour'))
  await user.keyboard('{Backspace}')
  expect(getByTestId('hour').textContent).toBe('1')
  expect(getByTestId('dayPeriod')).toHaveTextContent(period)
  expect(emitted).toEqual([`2024-01-20T${left}:00`])
})

describe('mobile virtual keyboard input (#3622)', () => {
  function dispatchBeforeInput(target: HTMLElement, init: InputEventInit, isComposing = false) {
    const event = new InputEvent('beforeinput', { cancelable: true, bubbles: true, ...init })
    Object.defineProperty(event, 'isComposing', { value: isComposing })
    target.dispatchEvent(event)
    return event
  }

  function dispatchMobileKey(target: HTMLElement, init: InputEventInit) {
    const keydown = new KeyboardEvent('keydown', { key: 'Unidentified', keyCode: 229, bubbles: true, cancelable: true })
    target.dispatchEvent(keydown)
    const beforeInput = dispatchBeforeInput(target, init)
    return { keydown, beforeInput }
  }

  it('accepts digits from a mobile virtual keyboard (Unidentified keydown + insertText beforeinput) and advances segments', async () => {
    const emitted: (DateValue | undefined)[] = []
    const { user, month, day, year } = setup({
      emits: { 'onUpdate:modelValue': data => emitted.push(data) },
    })

    await user.click(month)
    expect(month).toHaveFocus()

    // Month: "5" auto-advances focus to day.
    const monthEvent = dispatchMobileKey(month, { inputType: 'insertText', data: '5' })
    expect(monthEvent.keydown.defaultPrevented).toBe(false)
    expect(monthEvent.beforeInput.defaultPrevented).toBe(true)
    await nextTick()
    expect(month.textContent?.trim()).toBe('5')
    expect(day).toHaveFocus()

    // Day: "15" auto-advances focus to year.
    dispatchMobileKey(day, { inputType: 'insertText', data: '1' })
    await nextTick()
    expect(day.textContent?.trim()).toBe('1')
    expect(day).toHaveFocus()

    dispatchMobileKey(day, { inputType: 'insertText', data: '5' })
    await nextTick()
    expect(day.textContent?.trim()).toBe('15')
    expect(year).toHaveFocus()

    // Year: "2026" commits the completed date.
    for (const digit of '2026') {
      dispatchMobileKey(year, { inputType: 'insertText', data: digit })
      await nextTick()
    }

    expect(year.textContent?.trim()).toBe('2026')
    expect(emitted.at(-1)?.toString()).toBe('2026-05-15')
  })

  it('handles Backspace from a mobile virtual keyboard (deleteContentBackward / deleteWordBackward)', async () => {
    const { user, year, day } = setup({
      dateFieldProps: { defaultValue: calendarDate },
    })

    await user.click(year)
    expect(year.textContent?.trim()).toBe('1980')

    const delEvent = dispatchMobileKey(year, { inputType: 'deleteContentBackward' })
    expect(delEvent.keydown.defaultPrevented).toBe(false)
    expect(delEvent.beforeInput.defaultPrevented).toBe(true)
    await nextTick()
    expect(year.textContent?.trim()).toBe('198')

    await user.click(day)
    expect(day.textContent?.trim()).toBe('20')
    dispatchMobileKey(day, { inputType: 'deleteWordBackward' })
    await nextTick()
    expect(day.textContent?.trim()).toBe('2')
  })

  it('handles insertReplacementText and multi-digit beforeinput, ignoring non-digits', async () => {
    const { user, month, day } = setup()

    await user.click(month)
    dispatchBeforeInput(month, { inputType: 'insertReplacementText', data: '45' })
    await nextTick()
    expect(month.textContent?.trim()).toBe('4')
    expect(day.textContent?.trim()).toBe('5')

    dispatchBeforeInput(day, { inputType: 'insertText', data: 'x' })
    await nextTick()
    expect(day.textContent?.trim()).toBe('5')
  })

  it('does not double-apply a digit when Safari CJK IME fires beforeinput before keydown (keyCode 229)', async () => {
    const { user, month, day } = setup()

    await user.click(day)
    const beforeInput = dispatchBeforeInput(day, { inputType: 'insertText', data: '1' })
    expect(beforeInput.defaultPrevented).toBe(true)

    const followUpKeydown = new KeyboardEvent('keydown', { key: '1', keyCode: 229, bubbles: true, cancelable: true })
    day.dispatchEvent(followUpKeydown)
    expect(followUpKeydown.defaultPrevented).toBe(true)
    await nextTick()
    expect(day.textContent?.trim()).toBe('1')

    // Also verify when the digit auto-advances focus from month -> day before the follow-up keydown arrives.
    await user.click(month)
    dispatchBeforeInput(month, { inputType: 'insertText', data: '5' })
    expect(day).toHaveFocus()
    day.dispatchEvent(new KeyboardEvent('keydown', { key: '5', keyCode: 229, bubbles: true, cancelable: true }))
    await nextTick()
    expect(month.textContent?.trim()).toBe('5')
    expect(day.textContent?.trim()).toBe('1')
  })

  it('does not double-apply when keydown (keyCode 229) with a concrete key precedes beforeinput', async () => {
    const { user, month, day } = setup()

    await user.click(day)
    const firstKeydown = new KeyboardEvent('keydown', { key: '1', keyCode: 229, bubbles: true, cancelable: true })
    day.dispatchEvent(firstKeydown)
    const firstBeforeInput = dispatchBeforeInput(day, { inputType: 'insertText', data: '1' })
    day.dispatchEvent(new KeyboardEvent('keyup', { key: '1', keyCode: 229, bubbles: true }))
    expect(firstKeydown.defaultPrevented).toBe(true)
    expect(firstBeforeInput.defaultPrevented).toBe(true)
    await nextTick()
    expect(day.textContent?.trim()).toBe('1')

    // A second identical digit in the same sequence still applies once -> "11".
    day.dispatchEvent(new KeyboardEvent('keydown', { key: '1', keyCode: 229, bubbles: true, cancelable: true }))
    dispatchBeforeInput(day, { inputType: 'insertText', data: '1' })
    day.dispatchEvent(new KeyboardEvent('keyup', { key: '1', keyCode: 229, bubbles: true }))
    await nextTick()
    expect(day.textContent?.trim()).toBe('11')

    // Backspace in keydown(229) -> deleteContentBackward order deletes once ("11" -> "1").
    await user.click(day)
    day.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', keyCode: 229, bubbles: true, cancelable: true }))
    const deleteBeforeInput = dispatchBeforeInput(day, { inputType: 'deleteContentBackward' })
    day.dispatchEvent(new KeyboardEvent('keyup', { key: 'Backspace', keyCode: 229, bubbles: true }))
    expect(deleteBeforeInput.defaultPrevented).toBe(true)
    await nextTick()
    expect(day.textContent?.trim()).toBe('1')

    // Digit that auto-advances focus from month -> day before insertText fires does not leak into day.
    await user.click(month)
    month.dispatchEvent(new KeyboardEvent('keydown', { key: '5', keyCode: 229, bubbles: true, cancelable: true }))
    expect(day).toHaveFocus()
    dispatchBeforeInput(day, { inputType: 'insertText', data: '5' })
    day.dispatchEvent(new KeyboardEvent('keyup', { key: '5', keyCode: 229, bubbles: true }))
    await nextTick()
    expect(month.textContent?.trim()).toBe('5')
    expect(day.textContent?.trim()).toBe('1')
  })

  it('ignores paste and cut in beforeinput', async () => {
    const { user, day } = setup({
      dateFieldProps: { defaultValue: calendarDate },
    })

    await user.click(day)
    expect(day.textContent?.trim()).toBe('20')

    const paste = dispatchBeforeInput(day, { inputType: 'insertFromPaste', data: '15' })
    expect(paste.defaultPrevented).toBe(true)
    const cut = dispatchBeforeInput(day, { inputType: 'deleteByCut' })
    expect(cut.defaultPrevented).toBe(true)
    await nextTick()
    expect(day.textContent?.trim()).toBe('20')
  })

  it('ignores mobile beforeinput when segment is readonly', async () => {
    const { day, user } = setup({
      dateFieldProps: { defaultValue: calendarDate, readonly: true },
    })
    await user.click(day)
    dispatchMobileKey(day, { inputType: 'insertText', data: '5' })
    await nextTick()
    expect(day.textContent?.trim()).toBe('20')
  })

  it('isolates pending IME deduplication state per field instance', async () => {
    const user = userEvent.setup()
    const { getAllByTestId } = render({
      components: { DateField },
      template: '<div><DateField /><DateField /></div>',
    })
    const [firstDay, secondDay] = getAllByTestId('day')

    await user.click(firstDay)
    firstDay.dispatchEvent(new KeyboardEvent('keydown', { key: '1', keyCode: 229, bubbles: true, cancelable: true }))
    await nextTick()
    expect(firstDay.textContent?.trim()).toBe('1')

    // A pending keydown(229) on the first field must not suppress beforeinput on a separate field.
    await user.click(secondDay)
    dispatchBeforeInput(secondDay, { inputType: 'insertText', data: '1' })
    await nextTick()
    expect(secondDay.textContent?.trim()).toBe('1')
  })

  it('removes a pending document keyup listener when the field unmounts without keyup', async () => {
    const addSpy = vi.spyOn(document, 'addEventListener')
    const removeSpy = vi.spyOn(document, 'removeEventListener')
    try {
      const { user, day, unmount } = setup()
      await user.click(day)
      dispatchBeforeInput(day, { inputType: 'insertText', data: '1' })

      const keyupCall = addSpy.mock.calls.find(([type]) => type === 'keyup')
      expect(keyupCall).toBeDefined()

      unmount()
      expect(removeSpy).toHaveBeenCalledWith('keyup', keyupCall![1], true)
    }
    finally {
      addSpy.mockRestore()
      removeSpy.mockRestore()
    }
  })

  it('keeps pending IME deduplication intact when an unrelated segment unmounts', async () => {
    const addSpy = vi.spyOn(document, 'addEventListener')
    const removeSpy = vi.spyOn(document, 'removeEventListener')
    try {
      const { user, getByTestId, queryByTestId, rerender, unmount } = setup({
        dateFieldProps: { placeholder: zonedDateTime, hideTimeZone: false },
      })
      const minute = getByTestId('minute')
      expect(queryByTestId('timeZoneName')).not.toBeNull()

      await user.click(minute)
      minute.dispatchEvent(new KeyboardEvent('keydown', { key: '1', keyCode: 229, bubbles: true, cancelable: true }))
      await nextTick()
      expect(minute.textContent?.trim()).toBe('01')

      // Unmounting an unrelated segment (e.g. hiding the timezone) must not wipe the
      // shared root's pending key before the paired beforeinput arrives.
      await rerender({ dateFieldProps: { placeholder: zonedDateTime, hideTimeZone: true } })
      await nextTick()
      expect(queryByTestId('timeZoneName')).toBeNull()

      dispatchBeforeInput(minute, { inputType: 'insertText', data: '1' })
      await nextTick()
      expect(minute.textContent?.trim()).toBe('01')

      // Full field unmount must still clean up any pending keyup listener after earlier segment removals.
      addSpy.mockClear()
      removeSpy.mockClear()
      minute.dispatchEvent(new KeyboardEvent('keydown', { key: '2', keyCode: 229, bubbles: true, cancelable: true }))
      const keyupCall = addSpy.mock.calls.find(([type]) => type === 'keyup')
      expect(keyupCall).toBeDefined()

      unmount()
      expect(removeSpy).toHaveBeenCalledWith('keyup', keyupCall![1], true)
    }
    finally {
      addSpy.mockRestore()
      removeSpy.mockRestore()
    }
  })
})

describe('digits of other numbering systems', () => {
  function setup(props: Partial<DateFieldRootProps> = {}) {
    const user = userEvent.setup()
    const onUpdate = vi.fn()
    const rendered = render(DateField, {
      props: { dateFieldProps: { placeholder: new Temporal.PlainDate(2024, 1, 1), ...props }, emits: { 'onUpdate:modelValue': onUpdate } },
    })
    return { user, onUpdate, ...rendered }
  }

  it.each([
    ['Arabic-Indic', '٠١٢٣٤٥٦٧٨٩'],
    ['Extended Arabic-Indic', '۰۱۲۳۴۵۶۷۸۹'],
    ['Devanagari', '०१२३४५६७८९'],
    ['fullwidth', '０１２３４５６７８９'],
  ])('types a date with %s digits', async (_, digits) => {
    const { user, onUpdate, getByTestId } = setup({ locale: 'en-GB' })

    await user.click(getByTestId('day'))
    await user.keyboard(Array.from('25122026', digit => digits[Number(digit)]).join(''))

    expect(onUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ year: 2026, month: 12, day: 25 }), expect.anything())
  })

  it('types a date in a locale that displays its own digits', async () => {
    const { user, onUpdate, getByTestId } = setup({ locale: 'ar-EG' })

    await user.click(getByTestId('day'))
    await user.keyboard('٢٥')

    expect(getByTestId('day')).toHaveTextContent('٢٥')
    expect(getByTestId('month')).toHaveFocus()

    await user.keyboard('١٢٢٠٢٦')
    expect(onUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ year: 2026, month: 12, day: 25 }), expect.anything())
  })

  it('takes them from a composition and from beforeinput', async () => {
    const { user, getByTestId } = setup({ locale: 'en-GB' })
    const day = getByTestId('day')
    await user.click(day)

    await fireEvent(day, new CompositionEvent('compositionend', { data: '٢' }))
    expect(day).toHaveTextContent('2')

    await fireEvent(day, new InputEvent('beforeinput', { data: '٥', inputType: 'insertText', cancelable: true, bubbles: true }))
    expect(day).toHaveTextContent('25')
    expect(getByTestId('month')).toHaveFocus()
  })

  it.each(['٢', '𞥒'])('leaves %s typed with Control to the browser', async (digit) => {
    const { user, getByTestId } = setup({ locale: 'en-GB' })
    const day = getByTestId('day')
    await user.click(day)
    const before = day.textContent

    await fireEvent(day, new KeyboardEvent('keydown', { key: digit, ctrlKey: true, bubbles: true, cancelable: true }))

    expect(day.textContent).toBe(before)
    expect(day).toHaveFocus()
  })

  // An Adlam digit has a `length` of 2.
  it.each(['٢', '𞥒'])('applies %s once when keydown (keyCode 229) and beforeinput both report it', async (digit) => {
    const { user, getByTestId } = setup({ locale: 'en-GB' })
    const day = getByTestId('day')
    await user.click(day)

    await fireEvent(day, new KeyboardEvent('keydown', { key: digit, keyCode: 229, bubbles: true, cancelable: true }))
    await fireEvent(day, new InputEvent('beforeinput', { data: digit, inputType: 'insertText', cancelable: true, bubbles: true }))

    // `en-GB` pads the day. A digit applied twice would read 22.
    expect(day).toHaveTextContent('02')
    expect(day).toHaveFocus()
  })
})
