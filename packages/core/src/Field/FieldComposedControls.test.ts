import { flushPromises, mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { CheckboxRoot } from '@/Checkbox'
import { ColorFieldInput, ColorFieldRoot } from '@/ColorField'
import { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxPortal, ComboboxRoot, ComboboxTrigger, ComboboxViewport } from '@/Combobox'
import { DateFieldInput, DateFieldRoot } from '@/DateField'
import { DatePickerContent, DatePickerField, DatePickerInput, DatePickerRoot } from '@/DatePicker'
import { FormRoot } from '@/Form'
import { ListboxContent, ListboxItem, ListboxRoot } from '@/Listbox'
import { NumberFieldInput, NumberFieldRoot } from '@/NumberField'
import { SelectContent, SelectItem, SelectPortal, SelectRoot, SelectTrigger, SelectViewport } from '@/Select'
import { TagGroupItem, TagGroupRoot } from '@/TagGroup'
import { FieldControl, FieldDescription, FieldLabel, FieldRoot, useFieldControl } from '.'

// Older controls (Checkbox, Select, DateField, TagGroup) composed inside
// another control of the same field: the outer control owns the field, and
// the inner ones neither register nor take the field's id.

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
  window.HTMLElement.prototype.releasePointerCapture ??= vi.fn()
  window.HTMLElement.prototype.hasPointerCapture ??= vi.fn()
  window.HTMLElement.prototype.scrollIntoView ??= vi.fn()
})

const fruits = ['a', 'b', 'c']

function mountInField(control: () => ReturnType<typeof h>) {
  const onFormSubmit = vi.fn()
  const wrapper = mount(defineComponent(() => () =>
    h(FormRoot, { onFormSubmit }, () => [
      h(FieldRoot, { 'name': 'fruits', 'data-testid': 'field' }, () => [h(FieldLabel, () => 'Fruits'), control()]),
      h('button', { type: 'submit' }, 'Submit'),
    ])), { attachTo: document.body })
  const fieldIdCount = () => {
    const id = document.querySelector('label')!.getAttribute('for')
    return document.querySelectorAll(`[id="${id}"]`).length
  }
  return { wrapper, onFormSubmit, fieldIdCount }
}

describe('a Checkbox inside each item of a Field-wrapped control', () => {
  it('leaves a multiple Combobox the field\'s control, after its items mount and unmount', async () => {
    const { wrapper, onFormSubmit, fieldIdCount } = mountInField(() =>
      h(ComboboxRoot, { multiple: true, defaultValue: ['a'] }, () => [
        h(ComboboxAnchor, () => [h(ComboboxInput), h(ComboboxTrigger, { 'data-testid': 'trigger' }, () => 'Open')]),
        h(ComboboxPortal, () => h(ComboboxContent, () => h(ComboboxViewport, () =>
          fruits.map(fruit => h(ComboboxItem, { value: fruit }, () => [h(CheckboxRoot, { 'data-testid': `checkbox-${fruit}` }), fruit]))))),
      ]))
    await flushPromises()
    await wrapper.find('[data-testid="trigger"]').trigger('click')
    await flushPromises()
    expect(document.querySelectorAll('[role="checkbox"]').length).toBe(3)
    expect(fieldIdCount()).toBe(1)
    expect(Array.from(document.querySelectorAll('[role="checkbox"]')).every(checkbox => !checkbox.hasAttribute('aria-labelledby'))).toBe(true)

    await wrapper.find('[data-testid="trigger"]').trigger('click')
    await flushPromises()
    await wrapper.find('button[type="submit"]').trigger('submit')
    expect(onFormSubmit).toHaveBeenCalledTimes(1)
    expect(onFormSubmit.mock.calls[0][0]).toEqual({ fruits: ['a'] })
    wrapper.unmount()
  })

  it('leaves a Listbox the field\'s control', async () => {
    const { wrapper, onFormSubmit, fieldIdCount } = mountInField(() =>
      h(ListboxRoot, { multiple: true, defaultValue: ['b'] }, () => h(ListboxContent, () =>
        fruits.map(fruit => h(ListboxItem, { value: fruit }, () => [h(CheckboxRoot), fruit])))))
    await flushPromises()
    expect(fieldIdCount()).toBe(1)
    expect(document.querySelector(`#${document.querySelector('label')!.getAttribute('for')}`)!.getAttribute('role')).toBe('listbox')
    await wrapper.find('button[type="submit"]').trigger('submit')
    expect(onFormSubmit.mock.calls[0][0]).toEqual({ fruits: ['b'] })
    wrapper.unmount()
  })

  it('leaves a Select the field\'s control', async () => {
    const { wrapper, onFormSubmit, fieldIdCount } = mountInField(() =>
      h(SelectRoot, { defaultValue: 'c', defaultOpen: true }, () => [
        h(SelectTrigger, () => 'Fruit'),
        h(SelectPortal, () => h(SelectContent, () => h(SelectViewport, () =>
          fruits.map(fruit => h(SelectItem, { value: fruit }, () => [h(CheckboxRoot), fruit]))))),
      ]))
    await flushPromises()
    expect(fieldIdCount()).toBe(1)
    expect(document.querySelector(`#${document.querySelector('label')!.getAttribute('for')}`)!.getAttribute('role')).toBe('combobox')
    await wrapper.find('button[type="submit"]').trigger('submit')
    expect(onFormSubmit.mock.calls[0][0]).toEqual({ fruits: 'c' })
    wrapper.unmount()
  })
})

describe('a Checkbox in a Field-wrapped DatePicker\'s calendar', () => {
  it('leaves the date field the field\'s control', async () => {
    const { wrapper, fieldIdCount } = mountInField(() =>
      h(DatePickerRoot, { defaultOpen: true, granularity: 'day' }, () => [
        h(DatePickerField, null, { default: ({ segments }: any) => segments.map((s: any) => h(DatePickerInput, { key: s.part, part: s.part }, () => s.value)) }),
        h(DatePickerContent, () => h(CheckboxRoot, { 'data-testid': 'in-calendar' })),
      ]))
    await flushPromises()
    expect(document.querySelector('[data-testid="in-calendar"]')).not.toBeNull()
    expect(fieldIdCount()).toBe(1)
    expect(document.querySelector('[data-testid="in-calendar"]')!.hasAttribute('aria-labelledby')).toBe(false)
    wrapper.unmount()
  })
})

describe('older controls composed inside a Field-wrapped Listbox', () => {
  it('a DateField or TagGroup in an item does not take over the field', async () => {
    const { wrapper, onFormSubmit, fieldIdCount } = mountInField(() =>
      h(ListboxRoot, { defaultValue: 'a' }, () => h(ListboxContent, () => [
        h(ListboxItem, { value: 'a' }, () => h(DateFieldRoot as any, { granularity: 'day' }, {
          default: ({ segments }: any) => segments.map((s: any) => h(DateFieldInput, { key: s.part, part: s.part }, () => s.value)),
        })),
        h(ListboxItem, { value: 'b' }, () => h(TagGroupRoot, { 'aria-label': 'Tags' }, () => h(TagGroupItem, { value: 'x' }, () => 'x'))),
      ])))
    await flushPromises()
    expect(fieldIdCount()).toBe(1)
    expect(document.querySelector('[role="group"]')!.hasAttribute('aria-labelledby')).toBe(false)
    expect(document.querySelectorAll('[name="fruits"]').length).toBe(1)
    await wrapper.find('button[type="submit"]').trigger('submit')
    expect(onFormSubmit.mock.calls[0][0]).toEqual({ fruits: 'a' })
    wrapper.unmount()
  })
})

describe('a FieldControl around the input of a Field-wrapped control', () => {
  it.each([
    {
      name: 'NumberField',
      value: 1234,
      render: () => h(NumberFieldRoot, { defaultValue: 1234 }, () =>
        h(FieldControl, { asChild: true }, () => h(NumberFieldInput, { 'data-testid': 'input' }))),
    },
    {
      name: 'Combobox',
      value: 'a',
      render: () => h(ComboboxRoot, { defaultValue: 'a' }, () => h(ComboboxAnchor, () =>
        h(FieldControl, { asChild: true }, () => h(ComboboxInput, { 'data-testid': 'input' })))),
    },
  ])('leaves the field to the $name', async ({ value, render }) => {
    const { wrapper, onFormSubmit, fieldIdCount } = mountInField(() =>
      h('div', [render(), h(FieldDescription, { id: 'help' }, () => 'Help')]))
    await flushPromises()

    const input = wrapper.get<HTMLInputElement>('[data-testid="input"]')
    expect([...new FormData(wrapper.get('form').element).entries()]).toEqual([['fruits', String(value)]])
    expect(input.attributes('aria-describedby')).toBe('help')
    expect(input.attributes('aria-labelledby')?.split(' ')).toHaveLength(1)
    expect(fieldIdCount()).toBe(1)
    expect(wrapper.get('label').element.control).toBe(input.element)

    input.element.focus()
    await flushPromises()
    expect(wrapper.get('[data-testid="field"]').attributes('data-focused')).toBe('')

    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(onFormSubmit.mock.calls[0][0]).toEqual({ fruits: value })
    wrapper.unmount()
  })

  it('keeps the input of a disabled field disabled', async () => {
    const wrapper = mount(() => h(FieldRoot, { name: 'amount', disabled: true }, () =>
      h(NumberFieldRoot, { defaultValue: 1 }, () =>
        h(FieldControl, { asChild: true, disabled: false }, () => h(NumberFieldInput)))))
    await flushPromises()
    expect(wrapper.get<HTMLInputElement>('input[role="spinbutton"]').element.disabled).toBe(true)
    wrapper.unmount()
  })

  it('does not submit the displayed text under a name of its own', async () => {
    const { wrapper } = mountInField(() => h(NumberFieldRoot, { defaultValue: 1234 }, () =>
      h(FieldControl, { asChild: true, name: 'other' }, () => h(NumberFieldInput))))
    await flushPromises()
    expect([...new FormData(wrapper.get('form').element).entries()]).toEqual([['fruits', '1234']])
    wrapper.unmount()
  })

  it.each([
    { owner: 'amount', entries: [['amount', '1234']] },
    { owner: undefined, entries: [['other', '1,234']] },
  ])('submits one value in a field without a name when the control is named $owner', async ({ owner, entries }) => {
    const wrapper = mount(() => h('form', h(FieldRoot, () => h(NumberFieldRoot, { name: owner, defaultValue: 1234 }, () =>
      h(FieldControl, { asChild: true, name: 'other' }, () => h(NumberFieldInput))))), { attachTo: document.body })
    await flushPromises()
    expect([...new FormData(wrapper.get('form').element).entries()]).toEqual(entries)
    wrapper.unmount()
  })

  it('does not submit a second value through two wrappers', async () => {
    const wrapper = mount(() => h('form', h(FieldRoot, () => h(NumberFieldRoot, { name: 'amount', defaultValue: 1234 }, () =>
      h(FieldControl, { asChild: true }, () => h(FieldControl, { asChild: true, name: 'other' }, () => h(NumberFieldInput)))))))
    await flushPromises()
    expect([...new FormData(wrapper.get('form').element).entries()]).toEqual([['amount', '1234']])
    wrapper.unmount()
  })

  it.each([
    { field: 'email', own: undefined },
    { field: undefined, own: 'email' },
  ])('keeps the name on a FieldControl inside another one (field: $field, own: $own)', async ({ field, own }) => {
    const wrapper = mount(() => h('form', h(FieldRoot, { name: field }, () =>
      h(FieldControl, { asChild: true, name: own }, () => h(FieldControl, { defaultValue: 'a@b.c' })))))
    await flushPromises()
    expect([...new FormData(wrapper.get('form').element).entries()]).toEqual([['email', 'a@b.c']])
    wrapper.unmount()
  })

  it('does not submit a second value in a control that names itself with `useFieldControl`', async () => {
    const Custom = defineComponent((_, { slots }) => {
      const { name } = useFieldControl({ value: 'raw', element: null, name: () => 'derived' })
      return () => h('div', [h('input', { type: 'hidden', name: name.value, value: 'raw' }), slots.default?.()])
    })
    const wrapper = mount(() => h('form', h(FieldRoot, () => h(Custom, () =>
      h(FieldControl, { name: 'other', defaultValue: 'shown' })))))
    await flushPromises()
    expect([...new FormData(wrapper.get('form').element).entries()]).toEqual([['derived', 'raw']])
    wrapper.unmount()
  })
})

describe('focus that comes back right after a blur', () => {
  it.each([
    { name: 'NumberField', render: () => h(NumberFieldRoot, () => h(NumberFieldInput, { 'data-testid': 'input' })) },
    { name: 'ColorField', render: () => h(ColorFieldRoot, () => h(ColorFieldInput, { 'data-testid': 'input' })) },
  ])('keeps the field of a $name focused', async ({ render }) => {
    const { wrapper } = mountInField(render)
    const field = wrapper.get('[data-testid="field"]')
    const input = wrapper.get<HTMLInputElement>('[data-testid="input"]').element
    input.focus()
    input.addEventListener('blur', () => input.focus(), { once: true })
    input.blur()
    await flushPromises()
    expect(document.activeElement).toBe(input)
    expect(field.attributes('data-focused')).toBe('')
    expect(field.attributes('data-touched')).toBeUndefined()

    input.blur()
    await flushPromises()
    expect(field.attributes('data-focused')).toBeUndefined()
    expect(field.attributes('data-touched')).toBe('')
    wrapper.unmount()
  })

  it.each([
    { name: 'NumberField', render: (onBlur: any) => h(NumberFieldRoot, () => h(NumberFieldInput, { 'data-testid': 'input', onBlur })) },
    { name: 'ColorField', render: (onBlur: any) => h(ColorFieldRoot, () => h(ColorFieldInput, { 'data-testid': 'input', onBlur })) },
  ])('keeps the field of a $name focused when its own blur handler moves focus back', async ({ render }) => {
    let isRefocused = false
    const { wrapper } = mountInField(() => render((event: FocusEvent) => {
      if (isRefocused)
        return
      isRefocused = true
      ;(event.target as HTMLElement).focus()
    }))
    const field = wrapper.get('[data-testid="field"]')
    const input = wrapper.get<HTMLInputElement>('[data-testid="input"]').element
    input.focus()
    input.blur()
    await flushPromises()
    expect(document.activeElement).toBe(input)
    expect(field.attributes('data-focused')).toBe('')
    expect(field.attributes('data-touched')).toBeUndefined()

    input.blur()
    await flushPromises()
    expect(field.attributes('data-focused')).toBeUndefined()
    expect(field.attributes('data-touched')).toBe('')
    wrapper.unmount()
  })

  it.each([
    { name: 'NumberField', root: (slot: any) => h(NumberFieldRoot, { defaultValue: 1 }, slot), input: NumberFieldInput },
    { name: 'ColorField', root: (slot: any) => h(ColorFieldRoot, { defaultValue: '#ff0000' }, slot), input: ColorFieldInput },
  ])('reports the blur of a $name input that is removed while the control stays', async ({ root, input }) => {
    const validate = vi.fn(() => null)
    const isEditing = ref(true)
    const wrapper = mount(() => h(FieldRoot, { 'data-testid': 'field', validate, 'validationMode': 'onBlur' }, () =>
      root(() => isEditing.value ? h(input, { 'data-testid': 'input', 'onBlur': () => { isEditing.value = false } }) : null)), { attachTo: document.body })
    const element = wrapper.get<HTMLInputElement>('[data-testid="input"]').element
    element.focus()
    element.blur()
    await flushPromises()
    expect(element.isConnected).toBe(false)
    expect(wrapper.get('[data-testid="field"]').attributes('data-touched')).toBe('')
    expect(wrapper.get('[data-testid="field"]').attributes('data-focused')).toBeUndefined()
    expect(validate).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('does not touch or validate a control that replaces the blurred one', async () => {
    const validate = vi.fn(() => null)
    const key = ref(0)
    const wrapper = mount(() => h(FieldRoot, { 'data-testid': 'field', validate, 'validationMode': 'onBlur' }, () =>
      h(NumberFieldRoot, { key: key.value, defaultValue: 1 }, () =>
        h(NumberFieldInput, { onBlur: () => { key.value++ } }))), { attachTo: document.body })
    const input = wrapper.get<HTMLInputElement>('input[role="spinbutton"]').element
    input.focus()
    input.blur()
    await flushPromises()
    expect(input.isConnected).toBe(false)
    expect(wrapper.get('[data-testid="field"]').attributes('data-touched')).toBeUndefined()
    expect(validate).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('validates the last committed value when the input is edited and blurred again', async () => {
    const validate = vi.fn(() => null)
    const value = ref(1)
    let edited = false
    const wrapper = mount(() => h(FieldRoot, { validate, validationMode: 'onBlur' }, () =>
      h(NumberFieldRoot, { 'modelValue': value.value, 'onUpdate:modelValue': (next: any) => { value.value = next } }, () =>
        h(NumberFieldInput, {
          onBlur: (event: FocusEvent) => {
            if (edited)
              return
            edited = true
            const input = event.target as HTMLInputElement
            nextTick(() => {
              input.focus()
              input.value = '5'
              input.dispatchEvent(new InputEvent('input', { bubbles: true }))
              input.blur()
            })
          },
        }))), { attachTo: document.body })
    const input = wrapper.get<HTMLInputElement>('input[role="spinbutton"]').element
    input.focus()
    input.blur()
    await flushPromises()
    expect(value.value).toBe(5)
    expect(validate.mock.calls.map(([validated]: any[]) => validated)).toEqual([5])
    wrapper.unmount()
  })
})
