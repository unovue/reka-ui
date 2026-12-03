import type { Component } from 'vue'
import { CalendarDate, Time } from '@internationalized/date'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, nextTick } from 'vue'
import DatePicker from '@/DatePicker/story/_DatePicker.vue'
import DateRangeField from '@/DateRangeField/story/_DateRangeField.vue'
import DateRangePicker from '@/DateRangePicker/story/_DateRangePicker.vue'
import TimeField from '@/TimeField/story/_TimeField.vue'
import TimeRangeField from '@/TimeRangeField/story/_TimeRangeField.vue'
import DateField from './story/_DateField.vue'

const date = new CalendarDate(2026, 12, 15)
const range = { start: date, end: date.add({ days: 2 }) }
const timeRange = { start: new Time(9, 30), end: new Time(17, 0) }

// Every family whose segments share the keydown handler, with the segment to focus: one that
// takes two digits, so a typed or pasted `1` would show.
const fields: { name: string, field: Component, prop: string, props: Record<string, unknown>, segment: string, text: string, typed: string, stepped: string }[] = [
  { name: 'DateField', field: DateField, prop: 'dateFieldProps', props: { modelValue: date, locale: 'en' }, segment: 'day', text: '15', typed: '1', stepped: '16' },
  { name: 'TimeField', field: TimeField, prop: 'timeFieldProps', props: { modelValue: new Time(9, 30), locale: 'en' }, segment: 'minute', text: '30', typed: '01', stepped: '31' },
  { name: 'DateRangeField', field: DateRangeField, prop: 'dateFieldProps', props: { modelValue: range, locale: 'en' }, segment: 'end-day', text: '17', typed: '1', stepped: '18' },
  { name: 'TimeRangeField', field: TimeRangeField, prop: 'timeRangeFieldProps', props: { modelValue: timeRange, locale: 'en' }, segment: 'end-minute', text: '00', typed: '01', stepped: '01' },
  { name: 'DatePicker', field: DatePicker, prop: 'datePickerProps', props: { modelValue: date, granularity: 'day', locale: 'en' }, segment: 'day', text: '15', typed: '1', stepped: '16' },
  { name: 'DateRangePicker', field: DateRangePicker, prop: 'dateFieldProps', props: { modelValue: range, locale: 'en' }, segment: 'start-day', text: '15', typed: '1', stepped: '16' },
]

const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!
const text = (id: string) => get(id).textContent?.trim()

let unmount: (() => void) | undefined
afterEach(() => {
  unmount?.()
  unmount = undefined
  document.body.innerHTML = ''
})

async function mountField({ field, prop, props, segment }: typeof fields[number]) {
  const onUpdate = vi.fn()
  const wrapper = mount({
    render: () => [
      h('textarea', { 'data-testid': 'source', 'value': '1' }),
      h(field, { [prop]: { ...props, 'onUpdate:modelValue': onUpdate } }),
    ],
  }, { attachTo: document.body })
  unmount = () => wrapper.unmount()
  await nextTick()
  const element = get(segment)
  /** Every keydown as the page sees it once the segment has handled it. */
  const keydowns: { key: string, prevented: boolean }[] = []
  const onKeydown = (event: KeyboardEvent) => keydowns.push({ key: event.key, prevented: event.defaultPrevented })
  document.addEventListener('keydown', onKeydown)
  const stop = unmount
  unmount = () => {
    document.removeEventListener('keydown', onKeydown)
    stop()
  }
  return { element, onUpdate, keydowns }
}

/** Puts `1` on the clipboard with a real copy from a textarea. */
async function copyDigit() {
  const source = get('source') as HTMLTextAreaElement
  source.focus()
  source.select()
  await userEvent.copy()
}

describe('shortcuts on a date or time segment, in a real browser', () => {
  describe.each(fields)('given a $name segment', (fixture) => {
    it.each(['Control', 'Meta'])('leaves %s with a letter or a digit to the browser', async (modifier) => {
      const { element, onUpdate, keydowns } = await mountField(fixture)
      element.focus()
      // Not `r`, `l` or `w`, which would reload the page, leave the page or close it.
      for (const key of ['c', 'a', 'x', 'f', '1', 'p'])
        element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ctrlKey: modifier === 'Control', metaKey: modifier === 'Meta' }))
      expect(keydowns.filter(event => event.key !== modifier)).toEqual(['c', 'a', 'x', 'f', '1', 'p'].map(key => ({ key, prevented: false })))
      await nextTick()
      expect(text(fixture.segment)).toBe(fixture.text)
      expect(onUpdate).not.toHaveBeenCalled()
    })

    it('lets a paste reach the page, and changes nothing with it', async () => {
      const { element, onUpdate, keydowns } = await mountField(fixture)
      await copyDigit()
      const pasted: string[] = []
      element.addEventListener('paste', event => pasted.push(event.clipboardData!.getData('text/plain')))

      element.focus()
      keydowns.length = 0
      await userEvent.paste()
      await nextTick()

      expect(keydowns.find(event => event.key.toLowerCase() === 'v')).toEqual({ key: 'v', prevented: false })
      expect(pasted).toEqual(['1'])
      expect(text(fixture.segment)).toBe(fixture.text)
      expect(document.activeElement).toBe(element)
      expect(onUpdate).not.toHaveBeenCalled()
    })

    it('lets a copy reach the page', async () => {
      const { element, onUpdate } = await mountField(fixture)
      const copied: string[] = []
      element.addEventListener('copy', (event) => {
        copied.push(String(document.getSelection()))
        event.clipboardData!.setData('text/plain', 'from the consumer')
        event.preventDefault()
      })

      element.focus()
      // Select the segment's text, as the user would before copying it.
      document.getSelection()!.selectAllChildren(element)
      await userEvent.copy()

      expect(copied.map(value => value.trim())).toEqual([fixture.text])
      expect(text(fixture.segment)).toBe(fixture.text)
      expect(onUpdate).not.toHaveBeenCalled()
    })

    it('still handles plain keys, arrows and typing', async () => {
      const { element, keydowns } = await mountField(fixture)
      element.focus()

      await userEvent.keyboard('x')
      expect(keydowns.at(-1)).toEqual({ key: 'x', prevented: true })
      expect(text(fixture.segment)).toBe(fixture.text)

      await userEvent.keyboard('{ArrowUp}')
      await nextTick()
      expect(keydowns.at(-1)).toEqual({ key: 'ArrowUp', prevented: true })
      expect(text(fixture.segment)).toBe(fixture.stepped)

      await userEvent.keyboard('1')
      await nextTick()
      expect(keydowns.at(-1)).toEqual({ key: '1', prevented: true })
      expect(text(fixture.segment)).toBe(fixture.typed)
    })

    it('still steps with an arrow while Control or Meta is held, as before', async () => {
      const { element, keydowns } = await mountField(fixture)
      element.focus()
      element.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true, ctrlKey: true }))
      await nextTick()
      expect(keydowns.at(-1)).toEqual({ key: 'ArrowUp', prevented: true })
      expect(text(fixture.segment)).toBe(fixture.stepped)
    })

    it('still types a digit that the layout makes with AltGr', async () => {
      const { element, keydowns } = await mountField(fixture)
      element.focus()
      // AltGr reports Control and Alt together on Windows.
      element.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true, cancelable: true, ctrlKey: true, altKey: true }))
      await nextTick()
      expect(keydowns.at(-1)).toEqual({ key: '1', prevented: true })
      expect(text(fixture.segment)).toBe(fixture.typed)
    })
  })
})
