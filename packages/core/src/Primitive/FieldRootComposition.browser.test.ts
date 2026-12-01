import type { Component } from 'vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { h, nextTick } from 'vue'
import { DateFieldInput, DateFieldRoot } from '@/DateField'
import { DateRangeFieldInput, DateRangeFieldRoot } from '@/DateRangeField'
import { PinInputInput, PinInputRoot } from '@/PinInput'
import { TimeFieldInput, TimeFieldRoot } from '@/TimeField'
import { TimeRangeFieldInput, TimeRangeFieldRoot } from '@/TimeRangeField'

describe.each([
  { name: 'DateField', Root: DateFieldRoot, input: () => h(DateFieldInput, { part: 'day' }) },
  { name: 'DateRangeField', Root: DateRangeFieldRoot, input: () => h(DateRangeFieldInput, { part: 'day', type: 'start' }) },
  { name: 'TimeField', Root: TimeFieldRoot, input: () => h(TimeFieldInput, { part: 'hour' }) },
  { name: 'TimeRangeField', Root: TimeRangeFieldRoot, input: () => h(TimeRangeFieldInput, { part: 'hour', type: 'start' }) },
  { name: 'PinInput', Root: PinInputRoot, input: () => h(PinInputInput, { index: 0 }) },
])('$name root composition', ({ Root, input }) => {
  it.each([false, true])('renders the requested root and forwards native input focus (asChild=%s)', async (asChild) => {
    const wrapper = mount(() => h('form', [
      h(Root as Component, { 'as': 'fieldset', asChild, 'data-field': '', 'name': 'field' }, () =>
        asChild ? h('section', [input()]) : input()),
    ]), { attachTo: document.body })

    await nextTick()
    const root = wrapper.get('[data-field]').element
    expect(root.tagName).toBe(asChild ? 'SECTION' : 'FIELDSET')
    expect(root.parentElement).toBe(wrapper.element)

    const form = wrapper.get('form').element
    expect(new FormData(form).has('field')).toBe(true)
    wrapper.get<HTMLInputElement>('input[name="field"]').element.focus()
    expect(document.activeElement).toBe(root.firstElementChild)
  })
})
