import type { Component } from 'vue'
import type { SegmentPart } from '@/shared/date'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, onMounted, ref } from 'vue'
import { DateFieldInput, DateFieldRoot } from '@/DateField'
import { DateRangeFieldInput, DateRangeFieldRoot } from '@/DateRangeField'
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
