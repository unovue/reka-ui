import type { Component } from 'vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, nextTick, ref } from 'vue'
import { DateFieldInput, DateFieldRoot } from '@/DateField'
import { DateRangeFieldInput, DateRangeFieldRoot } from '@/DateRangeField'
import { FieldRoot } from '@/Field'
import { PinInputInput, PinInputRoot } from '@/PinInput'
import { TimeFieldInput, TimeFieldRoot } from '@/TimeField'
import { TimeRangeFieldInput, TimeRangeFieldRoot } from '@/TimeRangeField'

describe.each([
  {
    name: 'DateField',
    Root: DateFieldRoot,
    input: () => h(DateFieldInput, { part: 'day' }),
    next: () => h(DateFieldInput, { part: 'month' }),
  },
  {
    name: 'DateRangeField',
    Root: DateRangeFieldRoot,
    input: () => h(DateRangeFieldInput, { part: 'day', type: 'start' }),
    next: () => h(DateRangeFieldInput, { part: 'day', type: 'end' }),
  },
  {
    name: 'TimeField',
    Root: TimeFieldRoot,
    input: () => h(TimeFieldInput, { part: 'hour' }),
    next: () => h(TimeFieldInput, { part: 'minute' }),
  },
  {
    name: 'TimeRangeField',
    Root: TimeRangeFieldRoot,
    input: () => h(TimeRangeFieldInput, { part: 'hour', type: 'start' }),
    next: () => h(TimeRangeFieldInput, { part: 'hour', type: 'end' }),
  },
  {
    name: 'PinInput',
    Root: PinInputRoot,
    input: () => h(PinInputInput, { index: 0 }),
    next: () => h(PinInputInput, { index: 1 }),
  },
])('$name root composition', ({ Root, input, next }) => {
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

  it.each([false, true])('navigates to the replacement controls (asChild=%s)', async (asChild) => {
    const tag = ref('div')
    const wrapper = mount(() => h(Root as Component, { as: asChild ? undefined : tag.value, asChild, name: 'field' }, () =>
      asChild ? h(tag.value, [input(), next()]) : [input(), next()]), { attachTo: document.body })
    await nextTick()
    tag.value = 'section'
    await nextTick()

    const root = wrapper.get('section')
    wrapper.get<HTMLInputElement>('input[name="field"]').element.focus()
    expect(document.activeElement).toBe(root.element.children[0])
    await root.get(':first-child').trigger('keydown', { key: 'ArrowRight' })
    expect(document.activeElement).toBe(root.element.children[1])
  })
})

it('clears Field focus when a replacement removes the focused segment without a focusout', async () => {
  const tag = ref('div')
  const wrapper = mount(() => h(FieldRoot, {}, () => h(DateFieldRoot, { as: tag.value }, () =>
    h(DateFieldInput, { part: 'day' }))), { attachTo: document.body })
  await nextTick()
  const segment = wrapper.get<HTMLElement>('[role="spinbutton"]').element
  await userEvent.click(segment)
  await nextTick()
  expect(document.activeElement).toBe(segment)
  expect(wrapper.getComponent(FieldRoot).attributes('data-focused')).toBe('')

  // Some engines never deliver focusout to the root when the focused element is removed.
  segment.addEventListener('focusout', event => event.stopPropagation(), { once: true })
  tag.value = 'section'
  await nextTick()
  expect(wrapper.getComponent(FieldRoot).attributes('data-focused')).toBeUndefined()
  expect(wrapper.getComponent(FieldRoot).attributes('data-touched')).toBeUndefined()
})
