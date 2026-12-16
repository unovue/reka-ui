import type { DateValue } from '@internationalized/date'
import { CalendarDate, CalendarDateTime } from '@internationalized/date'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import RangeCalendar from '@/RangeCalendar/story/_RangeCalendar.vue'
import Calendar from './story/_Calendar.vue'

function activeTestId() {
  return document.activeElement?.getAttribute('data-testid')
}

describe('given a Calendar, in a real browser', () => {
  it('keeps keyboard focus on the activated day when selecting a week across two months', async () => {
    const wrapper = mount(Calendar<'week'>, {
      attachTo: document.body,
      props: {
        calendarProps: {
          selectionMode: 'week',
          defaultPlaceholder: new CalendarDate(2025, 1, 31),
          weekStartsOn: 1,
          numberOfMonths: 2,
          disableDaysOutsideCurrentView: true,
        },
      },
    })
    try {
      const januaryDay = wrapper.get<HTMLElement>('[data-value="2025-01-31"]:not([data-outside-view])')
      const februaryDay = wrapper.get<HTMLElement>('[data-value="2025-02-01"]:not([data-outside-view])')
      januaryDay.element.focus()

      await userEvent.keyboard('{ArrowRight}{Enter}')

      expect(document.activeElement).toBe(februaryDay.element)
      expect(januaryDay.attributes('data-selected')).toBe('true')
      expect(februaryDay.attributes('data-selected')).toBe('true')
      expect(wrapper.findAll('[data-selected]:not([data-outside-view])')).toHaveLength(7)
    }
    finally {
      wrapper.unmount()
    }
  })

  it('restores week selection focus when the arrow search reaches its retry limit after paging', async () => {
    const january12 = new CalendarDate(2025, 1, 12)
    const firstDisabled = january12.add({ days: 1 })
    const lastDisabled = new CalendarDate(2025, 2, 9)
    const wrapper = mount(Calendar<'week'>, {
      attachTo: document.body,
      props: {
        calendarProps: {
          selectionMode: 'week',
          defaultPlaceholder: january12,
          weekStartsOn: 1,
          disableDaysOutsideCurrentView: true,
          isDateDisabled: date => date.compare(firstDisabled) >= 0 && date.compare(lastDisabled) <= 0,
        },
      },
    })
    try {
      wrapper.get<HTMLElement>('[data-value="2025-01-12"]:not([data-outside-view])').element.focus()

      await userEvent.keyboard('{ArrowRight}')

      expect(wrapper.get('[data-testid="heading"]').text()).toBe('February 2025')
      const fallback = wrapper.get<HTMLElement>('[data-value="2025-02-10"]:not([data-outside-view])')
      expect(document.activeElement).toBe(fallback.element)
      expect(fallback.attributes('tabindex')).toBe('0')
    }
    finally {
      wrapper.unmount()
    }
  })

  it('moves focus by a month with PageUp / PageDown and by a week with arrow keys', async () => {
    mount(Calendar, {
      attachTo: document.body,
      props: { calendarProps: { placeholder: new CalendarDate(2024, 3, 20) } },
    })
    document.querySelector<HTMLElement>('[data-testid="date-3-20"]')!.focus()

    await userEvent.keyboard('{PageUp}')
    await expect.poll(activeTestId).toBe('date-2-20')

    await userEvent.keyboard('{PageDown}{ArrowDown}')
    await expect.poll(activeTestId).toBe('date-3-27')
  })

  it('keeps focus on the min day when PageUp is clamped and minValue has no time', async () => {
    mount(Calendar, {
      attachTo: document.body,
      props: {
        calendarProps: {
          placeholder: new CalendarDateTime(2024, 3, 20, 10, 30),
          minValue: new CalendarDate(2024, 2, 25),
        },
      },
    })
    document.querySelector<HTMLElement>('[data-testid="date-3-20"]')!.focus()

    await userEvent.keyboard('{PageUp}')

    await expect.poll(activeTestId).toBe('date-2-25')
    expect(document.activeElement?.getAttribute('data-value')).toBe('2024-02-25T10:30:00')
  })
})

it.each([
  { name: 'Calendar', component: Calendar },
  { name: 'RangeCalendar', component: RangeCalendar },
])('tabs into $name when the minimum falls after the placeholder in the same month', async ({ component }) => {
  const wrapper = mount(component, {
    attachTo: document.body,
    props: {
      calendarProps: {
        placeholder: new CalendarDate(2024, 1, 1),
        minValue: new CalendarDate(2024, 1, 15),
        isDateUnavailable: (day: DateValue) => day.day === 15,
      },
    },
  })
  wrapper.get<HTMLElement>('[data-testid="next-year-button"]').element.focus()
  await userEvent.keyboard('{Tab}')
  expect(activeTestId()).toBe('date-1-16')
})
