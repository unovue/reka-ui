import type { Component } from 'vue'
import { CalendarDate, Time } from '@internationalized/date'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, nextTick, ref } from 'vue'
import DatePicker from '@/DatePicker/story/_DatePicker.vue'
import DateRangeField from '@/DateRangeField/story/_DateRangeField.vue'
import DateRangePicker from '@/DateRangePicker/story/_DateRangePicker.vue'
import { DialogContent, DialogDescription, DialogPortal, DialogRoot, DialogTitle } from '@/Dialog'
import TimeField from '@/TimeField/story/_TimeField.vue'
import TimeRangeField from '@/TimeRangeField/story/_TimeRangeField.vue'
import DateField from './story/_DateField.vue'

const date = new CalendarDate(2026, 12, 15)
const range = { start: date, end: date.add({ days: 2 }) }
const timeRange = { start: new Time(9, 30), end: new Time(17, 0) }

// Every family whose segments share the keydown handler, with the segment to focus.
const fields: { name: string, field: Component, props: Record<string, unknown>, segment: string, text: string }[] = [
  { name: 'DateField', field: DateField, props: { dateFieldProps: { modelValue: date, locale: 'en' } }, segment: 'month', text: '12' },
  { name: 'TimeField', field: TimeField, props: { timeFieldProps: { modelValue: new Time(9, 30), locale: 'en' } }, segment: 'minute', text: '30' },
  { name: 'DateRangeField', field: DateRangeField, props: { dateFieldProps: { modelValue: range, locale: 'en' } }, segment: 'end-month', text: '12' },
  { name: 'TimeRangeField', field: TimeRangeField, props: { timeRangeFieldProps: { modelValue: timeRange, locale: 'en' } }, segment: 'end-minute', text: '00' },
  { name: 'DatePicker', field: DatePicker, props: { datePickerProps: { modelValue: date, granularity: 'day', locale: 'en' } }, segment: 'month', text: '12' },
  { name: 'DateRangePicker', field: DateRangePicker, props: { dateFieldProps: { modelValue: range, locale: 'en' } }, segment: 'start-month', text: '12' },
]

const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)

describe('escape on a date segment inside a Dialog, in a real browser', () => {
  it.each(fields)('closes the dialog from a $name segment and leaves the segment as it was', async ({ field, props, segment, text }) => {
    const open = ref(true)
    mount({
      render: () => h(DialogRoot, { 'open': open.value, 'onUpdate:open': (value: boolean) => open.value = value }, () =>
        h(DialogPortal, () => h(DialogContent, { 'data-testid': 'dialog' }, () => [
          h(DialogTitle, () => 'Pick a date'),
          h(DialogDescription, () => 'Choose a date'),
          h(field, props),
        ]))),
    }, { attachTo: document.body })
    await nextTick()

    const element = get(segment)!
    element.focus()
    expect(document.activeElement).toBe(element)
    expect(element.textContent?.trim()).toBe(text)

    await userEvent.keyboard('{Escape}')
    await nextTick()

    expect(open.value).toBe(false)
    expect(get('dialog')).toBeNull()
  })

  it('still handles the keys the segments use', async () => {
    const open = ref(true)
    mount({
      render: () => h(DialogRoot, { 'open': open.value, 'onUpdate:open': (value: boolean) => open.value = value }, () =>
        h(DialogPortal, () => h(DialogContent, { 'data-testid': 'dialog' }, () => [
          h(DialogTitle, () => 'Pick a date'),
          h(DialogDescription, () => 'Choose a date'),
          h(DateField, { dateFieldProps: { defaultValue: date, locale: 'en' } }),
        ]))),
    }, { attachTo: document.body })
    await nextTick()

    const month = get('month')!
    month.focus()
    await userEvent.keyboard('{ArrowDown}')
    await expect.poll(() => month.textContent?.trim()).toBe('11')
    await userEvent.keyboard('5')
    await expect.poll(() => month.textContent?.trim()).toBe('5')
    expect(open.value).toBe(true)
  })
})
