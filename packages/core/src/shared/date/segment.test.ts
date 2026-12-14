import type { Component } from 'vue'
import type { SegmentPart } from '@/shared/date'
import { CalendarDate, CalendarDateTime, Time, toZoned } from '@internationalized/date'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, onMounted, ref, shallowRef } from 'vue'
import { DateFieldInput, DateFieldRoot } from '@/DateField'
import { DateRangeFieldInput, DateRangeFieldRoot } from '@/DateRangeField'
import { FieldRoot } from '@/Field'
import { TimeFieldInput, TimeFieldRoot } from '@/TimeField'
import { TimeRangeFieldInput, TimeRangeFieldRoot } from '@/TimeRangeField'

it('follows the new segment order after the locale changes', async () => {
  const locale = ref('en-US')
  const wrapper = mount(() => h(DateFieldRoot, { locale: locale.value }, {
    default: ({ segments }: { segments: { part: SegmentPart, value: string }[] }) =>
      segments.map(item => h(DateFieldInput, { key: item.part, part: item.part }, () => item.value)),
  }), { attachTo: document.body })
  const parts = () => wrapper.findAll<HTMLElement>('[role="spinbutton"]').map(item => item.element)
  expect(parts()[0]!.dataset.rekaDateFieldSegment).toBe('month')

  locale.value = 'en-GB'
  await nextTick()
  const [day, month] = parts()
  expect(day!.dataset.rekaDateFieldSegment).toBe('day')
  day!.focus()
  day!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))

  expect(document.activeElement).toBe(month)
  wrapper.unmount()
})

it('navigates into newly rendered time segments after granularity changes', async () => {
  const granularity = ref<'day' | 'minute'>('day')
  const defaultValue = new CalendarDateTime(2025, 1, 10, 13, 0)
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
  const dateTime = new CalendarDateTime(2025, 1, 10, 13, 0)
  const zoned = toZoned(dateTime, 'America/New_York')

  it.each([
    { name: 'the time zone is shown', before: { hideTimeZone: true, defaultValue: zoned }, after: { hideTimeZone: false, defaultValue: zoned }, from: 'minute', to: 'timeZoneName' },
    { name: 'the hour cycle becomes 12', before: { hourCycle: 24, defaultValue: dateTime }, after: { hourCycle: 12, defaultValue: dateTime }, from: 'minute', to: 'dayPeriod' },
    { name: 'the value gains a time zone', before: { modelValue: dateTime }, after: { modelValue: zoned }, from: 'minute', to: 'timeZoneName' },
    { name: 'the value gains a time', before: { modelValue: new CalendarDate(2025, 1, 10) }, after: { modelValue: dateTime }, from: 'year', to: 'hour' },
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
  const wrapper = mount(() => h(TimeFieldRoot, { hourCycle: hourCycle.value, locale: 'en-GB', defaultValue: new Time(13, 0) }, {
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

describe.each([
  {
    name: 'DateField',
    Root: DateFieldRoot,
    inputs: () => [h(DateFieldInput, { part: 'day' }), h(DateFieldInput, { part: 'month' })],
  },
  {
    name: 'DateRangeField',
    Root: DateRangeFieldRoot,
    inputs: () => [h(DateRangeFieldInput, { part: 'day', type: 'start' }), h(DateRangeFieldInput, { part: 'day', type: 'end' })],
  },
  {
    name: 'TimeField',
    Root: TimeFieldRoot,
    inputs: () => [h(TimeFieldInput, { part: 'hour' }), h(TimeFieldInput, { part: 'minute' })],
  },
  {
    name: 'TimeRangeField',
    Root: TimeRangeFieldRoot,
    inputs: () => [h(TimeRangeFieldInput, { part: 'hour', type: 'start' }), h(TimeRangeFieldInput, { part: 'hour', type: 'end' })],
  },
])('$name segments on mount', ({ Root, inputs }) => {
  it.each([false, true])('are ready for a parent that focuses the field in onMounted (asChild=%s)', (asChild) => {
    let focused: Element | null = null
    const Parent = defineComponent({
      setup() {
        onMounted(() => {
          document.querySelector<HTMLInputElement>('input[name="field"]')!.focus()
          focused = document.activeElement
        })
        return () => h(Root as Component, { name: 'field', asChild }, () => asChild ? h('section', inputs()) : inputs())
      },
    })
    const wrapper = mount(Parent, { attachTo: document.body })

    expect(focused).toBe(wrapper.findAll('[role="spinbutton"]')[0]!.element)
    wrapper.unmount()
  })

  it('navigate with the arrow keys right after mount', () => {
    const wrapper = mount(() => h(Root as Component, {}, inputs), { attachTo: document.body })
    const segments = wrapper.findAll<HTMLElement>('[role="spinbutton"]')
    segments[0]!.element.focus()

    segments[0]!.element.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))

    expect(document.activeElement).toBe(segments[1]!.element)
    wrapper.unmount()
  })
})

describe('given a DateField in a Field validating on blur', () => {
  it.each([false, true])('keeps a focus move through the native input inside the field (asChild=%s)', async (asChild) => {
    const validate = vi.fn(() => null)
    const wrapper = mount(() => h('div', [
      h(FieldRoot, { name: 'field', validate, validationMode: 'onBlur' }, () =>
        h(DateFieldRoot, { asChild }, () => {
          const inputs = [h(DateFieldInput, { part: 'day' }), h(DateFieldInput, { part: 'month' })]
          return asChild ? h('section', inputs) : inputs
        })),
      h('button', 'outside'),
    ]), { attachTo: document.body })
    const field = wrapper.getComponent(FieldRoot)
    const [day, month] = wrapper.findAll<HTMLElement>('[role="spinbutton"]').map(item => item.element)

    month!.focus()
    wrapper.get<HTMLInputElement>('input[name="field"]').element.focus()
    await nextTick()

    expect(document.activeElement).toBe(day)
    expect(field.attributes('data-touched')).toBeUndefined()
    expect(validate).not.toHaveBeenCalled()

    wrapper.get('button').element.focus()
    await nextTick()

    expect(field.attributes('data-touched')).toBe('')
    expect(validate).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })
})
