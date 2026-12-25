import type { SegmentPart } from '@/shared/date'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { h, nextTick, ref, shallowRef } from 'vue'
import { DateFieldInput, DateFieldRoot } from '@/DateField'
import { DateRangeFieldInput, DateRangeFieldRoot } from '@/DateRangeField'
import { TimeFieldInput, TimeFieldRoot } from '@/TimeField'

it('navigates into newly rendered time segments after granularity changes', async () => {
  const granularity = ref<'day' | 'minute'>('day')
  const defaultValue = new Temporal.PlainDateTime(2025, 1, 10, 13, 0)
  const wrapper = mount(() => h(DateFieldRoot, { granularity: granularity.value, locale: 'en-GB', defaultValue }, {
    default: ({ segments }: { segments: { part: SegmentPart, value: string }[] }) =>
      segments.filter(item => item.part !== 'literal').map(item => h(DateFieldInput, { key: item.part, part: item.part }, () => item.value)),
  }), { attachTo: document.body })

  granularity.value = 'minute'
  await nextTick()
  const year = wrapper.get<HTMLElement>('[data-reka-date-field-segment="year"]').element
  year.focus()
  year.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))

  expect(document.activeElement).toBe(wrapper.get('[data-reka-date-field-segment="hour"]').element)
  wrapper.unmount()
})

describe('given a DateField whose rendered segments change', () => {
  const dateTime = new Temporal.PlainDateTime(2025, 1, 10, 13, 0)
  const zoned = dateTime.toZonedDateTime('America/New_York')

  it.each([
    { name: 'the time zone is shown', before: { hideTimeZone: true, defaultValue: zoned }, after: { hideTimeZone: false, defaultValue: zoned }, from: 'minute', to: 'timeZoneName' },
    { name: 'the hour cycle becomes 12', before: { hourCycle: 24, defaultValue: dateTime }, after: { hourCycle: 12, defaultValue: dateTime }, from: 'minute', to: 'dayPeriod' },
    { name: 'the value gains a time zone', before: { modelValue: dateTime }, after: { modelValue: zoned }, from: 'minute', to: 'timeZoneName' },
    { name: 'the value gains a time', before: { modelValue: new Temporal.PlainDate(2025, 1, 10) }, after: { modelValue: dateTime }, from: 'year', to: 'hour' },
  ] as const)('navigates into the new segment when $name', async ({ before, after, from, to }) => {
    const props = shallowRef<Record<string, unknown>>(before)
    const wrapper = mount(() => h(DateFieldRoot, { locale: 'en-GB', ...props.value }, {
      default: ({ segments }: { segments: { part: SegmentPart, value: string }[] }) =>
        segments.filter(item => item.part !== 'literal').map(item => h(DateFieldInput, { key: item.part, part: item.part }, () => item.value)),
    }), { attachTo: document.body })

    props.value = after
    await nextTick()
    await nextTick()
    const segment = wrapper.get<HTMLElement>(`[data-reka-date-field-segment="${from}"]`).element
    segment.focus()
    segment.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))

    expect(document.activeElement).toBe(wrapper.get(`[data-reka-date-field-segment="${to}"]`).element)
    wrapper.unmount()
  })

  it('stops at the last segment once the time segments are gone', async () => {
    const granularity = ref<'day' | 'minute'>('minute')
    const wrapper = mount(() => h(DateFieldRoot, { granularity: granularity.value, locale: 'en-GB', defaultValue: dateTime }, {
      default: ({ segments }: { segments: { part: SegmentPart, value: string }[] }) =>
        segments.filter(item => item.part !== 'literal').map(item => h(DateFieldInput, { key: item.part, part: item.part }, () => item.value)),
    }), { attachTo: document.body })

    granularity.value = 'day'
    await nextTick()
    const year = wrapper.get<HTMLElement>('[data-reka-date-field-segment="year"]').element
    year.focus()
    year.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))

    expect(document.activeElement).toBe(year)
    wrapper.unmount()
  })
})

it('navigates into the day period of a TimeField after the hour cycle becomes 12', async () => {
  const hourCycle = ref<12 | 24>(24)
  const wrapper = mount(() => h(TimeFieldRoot, { hourCycle: hourCycle.value, locale: 'en-GB', defaultValue: new Temporal.PlainTime(13, 0) }, {
    default: ({ segments }: { segments: { part: SegmentPart, value: string }[] }) =>
      segments.filter(item => item.part !== 'literal').map(item => h(TimeFieldInput, { key: item.part, part: item.part }, () => item.value)),
  }), { attachTo: document.body })

  hourCycle.value = 12
  await nextTick()
  const minute = wrapper.get<HTMLElement>('[data-reka-time-field-segment="minute"]').element
  minute.focus()
  minute.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))

  expect(document.activeElement).toBe(wrapper.get('[data-reka-time-field-segment="dayPeriod"]').element)
  wrapper.unmount()
})

it('navigates into the new time segments of a DateRangeField after granularity changes', async () => {
  const granularity = ref<'day' | 'minute'>('day')
  const defaultValue = { start: new Temporal.PlainDateTime(2025, 1, 10, 13, 0), end: new Temporal.PlainDateTime(2025, 1, 12, 13, 0) }
  const wrapper = mount(() => h(DateRangeFieldRoot, { granularity: granularity.value, locale: 'en-GB', defaultValue }, {
    default: ({ segments }: { segments: Record<'start' | 'end', { part: SegmentPart, value: string }[]> }) =>
      (['start', 'end'] as const).flatMap(type => segments[type].filter(item => item.part !== 'literal').map(item =>
        h(DateRangeFieldInput, { 'key': `${type}-${item.part}`, 'part': item.part, type, 'data-testid': `${type}-${item.part}` }, () => item.value))),
  }), { attachTo: document.body })

  granularity.value = 'minute'
  await nextTick()
  const year = wrapper.get<HTMLElement>('[data-testid="start-year"]').element
  year.focus()
  year.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))

  expect(document.activeElement).toBe(wrapper.get('[data-testid="start-hour"]').element)
  wrapper.unmount()
})

it.each([
  { keys: ['1', '3'], hourText: '1', period: 'PM' },
  { keys: ['1', '3', 'Backspace'], hourText: '1', period: 'AM' },
])('shows the hour left by $keys in 24-hour mode as $hourText $period once the hour cycle becomes 12', async ({ keys, hourText, period }) => {
  const hourCycle = ref<12 | 24>(24)
  const wrapper = mount(() => h(TimeFieldRoot, { hourCycle: hourCycle.value, locale: 'en-GB' }, {
    default: ({ segments }: { segments: { part: SegmentPart, value: string }[] }) =>
      segments.filter(item => item.part !== 'literal').map(item => h(TimeFieldInput, { key: item.part, part: item.part }, () => item.value)),
  }), { attachTo: document.body })

  // The minute stays empty, so no value is committed that would set the day period.
  const hour = wrapper.get<HTMLElement>('[data-reka-time-field-segment="hour"]')
  for (const key of keys)
    await hour.trigger('keydown', { key })
  hourCycle.value = 12
  await nextTick()

  expect(wrapper.get('[data-reka-time-field-segment="hour"]').text()).toBe(hourText)
  expect(wrapper.get('[data-reka-time-field-segment="dayPeriod"]').text()).toBe(period)
  wrapper.unmount()
})
