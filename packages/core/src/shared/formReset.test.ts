import type { VNode } from 'vue'
import type { UseFormReturn } from '@/Form'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSSRApp, defineComponent, h, nextTick, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { AutocompleteInput, AutocompleteRoot } from '@/Autocomplete'
import { CheckboxGroupRoot, CheckboxRoot } from '@/Checkbox'
import { ColorSwatchPickerRoot } from '@/ColorSwatchPicker'
import { ComboboxInput, ComboboxRoot } from '@/Combobox'
import { EditableArea, EditableInput, EditableRoot } from '@/Editable'
import { FieldRoot } from '@/Field'
import { FormRoot, useForm } from '@/Form'
import { ListboxFilter, ListboxRoot } from '@/Listbox'
import { NumberFieldInput, NumberFieldRoot } from '@/NumberField'
import { PinInputInput, PinInputRoot } from '@/PinInput'
import { RadioGroupItem, RadioGroupRoot } from '@/RadioGroup'
import { RatingRoot } from '@/Rating'
import { SliderAreaRoot } from '@/SliderArea'
import { SwitchRoot } from '@/Switch'
import { TagsInputInput, TagsInputRoot } from '@/TagsInput'
import { ToolbarRoot, ToolbarToggleGroup } from '@/Toolbar'
import { formResetBinder } from './formReset'

// The delegated `reset` listener and the controls bound to it, in jsdom: what a
// reset does to the model (uncontrolled, controlled, cancelled) and to a Field.
// What the browser does around it is in `Form/FormReset.browser.test.ts`.

let wrapper: ReturnType<typeof mount> | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

function mountForm(render: () => VNode | VNode[], attach = true) {
  wrapper = mount({ render }, attach ? { attachTo: document.body } : {})
  const form = wrapper.find('form').element as HTMLFormElement
  const checkbox = (testId = 'checkbox') => form.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!
  return { form, checkbox, checked: (testId?: string) => checkbox(testId).getAttribute('aria-checked') }
}

/** Lets the Field read the value the reset left (one task later). */
async function afterReset() {
  await nextTick()
  await new Promise(resolve => setTimeout(resolve))
  await nextTick()
}

describe('given an uncontrolled control in a form', () => {
  it('goes back to `defaultValue` when the form is reset', async () => {
    const onUpdate = vi.fn()
    const { form, checkbox, checked } = mountForm(() => h('form', h(CheckboxRoot, { 'data-testid': 'checkbox', 'defaultValue': true, 'onUpdate:modelValue': onUpdate })))
    checkbox().click()
    await nextTick()
    expect(checked()).toBe('false')
    onUpdate.mockClear()

    form.reset()
    await nextTick()

    expect(checked()).toBe('true')
    expect(onUpdate).toHaveBeenCalledTimes(1)
    const [value, details] = onUpdate.mock.calls[0]
    expect(value).toBe(true)
    expect(details.reason).toBe('none')
    expect(details.event.type).toBe('reset')
  })

  it('goes back to its empty value without a `defaultValue`', async () => {
    const { form, checkbox, checked } = mountForm(() => h('form', h(CheckboxRoot, { 'data-testid': 'checkbox' })))
    checkbox().click()
    await nextTick()
    expect(checked()).toBe('true')

    form.reset()
    await nextTick()

    expect(checked()).toBe('false')
  })

  it('emits nothing when it already holds its default', async () => {
    const onUpdate = vi.fn()
    const { form } = mountForm(() => h('form', h(CheckboxRoot, { 'defaultValue': true, 'onUpdate:modelValue': onUpdate })))
    form.reset()
    await nextTick()
    expect(onUpdate).not.toHaveBeenCalled()
  })

  it('keeps its value when `beforeUpdate:modelValue` cancels the reset', async () => {
    const onUpdate = vi.fn()
    const { form, checkbox, checked } = mountForm(() => h('form', h(CheckboxRoot, {
      'data-testid': 'checkbox',
      'defaultValue': true,
      'onBeforeUpdate:modelValue': (_: unknown, details: { event?: Event, cancel: () => void }) => {
        if (details.event?.type === 'reset')
          details.cancel()
      },
      'onUpdate:modelValue': onUpdate,
    })))
    checkbox().click()
    await nextTick()
    onUpdate.mockClear()

    form.reset()
    await nextTick()

    expect(checked()).toBe('false')
    expect(onUpdate).not.toHaveBeenCalled()
  })

  it('keeps its value when the `reset` event is prevented', async () => {
    const { form, checkbox, checked } = mountForm(() => h('form', { onReset: (event: Event) => event.preventDefault() }, h(CheckboxRoot, { 'data-testid': 'checkbox', 'defaultValue': true })))
    checkbox().click()
    await nextTick()

    form.reset()
    await nextTick()

    expect(checked()).toBe('false')
  })

  it('resets while disabled, as a native control does', async () => {
    const disabled = ref(false)
    const { form, checkbox, checked } = mountForm(() => h('form', h(CheckboxRoot, { 'data-testid': 'checkbox', 'defaultValue': true, 'disabled': disabled.value })))
    checkbox().click()
    disabled.value = true
    await nextTick()
    expect(checked()).toBe('false')

    form.reset()
    await nextTick()

    expect(checked()).toBe('true')
  })

  it('resets in a tree that is not in the document', async () => {
    const { form, checkbox, checked } = mountForm(() => h('form', h(CheckboxRoot, { 'data-testid': 'checkbox', 'defaultValue': true })), false)
    checkbox().click()
    await nextTick()
    expect(checked()).toBe('false')

    form.reset()
    await nextTick()

    expect(checked()).toBe('true')
  })

  it('is left alone outside the form, and by another form\'s reset', async () => {
    mountForm(() => h('div', [
      h('form', { id: 'first' }, h(CheckboxRoot, { 'data-testid': 'first', 'defaultValue': true })),
      h('form', { id: 'second' }, h(CheckboxRoot, { 'data-testid': 'second', 'defaultValue': true })),
      h(CheckboxRoot, { 'data-testid': 'outside', 'defaultValue': true }),
    ]))
    const root = wrapper!.element as HTMLElement
    for (const testId of ['first', 'second', 'outside'])
      root.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!.click()
    await nextTick()

    root.querySelector<HTMLFormElement>('#first')!.reset()
    await nextTick()

    const read = (testId: string) => root.querySelector(`[data-testid="${testId}"]`)!.getAttribute('aria-checked')
    expect(read('first')).toBe('true')
    expect(read('second')).toBe('false')
    expect(read('outside')).toBe('false')
  })
})

describe('given a controlled control in a form', () => {
  it('emits its `defaultValue` and lets the parent decide', async () => {
    const model = ref(false)
    const apply = ref(false)
    const onUpdate = vi.fn((value: unknown) => {
      if (apply.value)
        model.value = value as boolean
    })
    const { form, checked } = mountForm(() => h('form', h(SwitchRoot, { 'data-testid': 'checkbox', 'defaultValue': true, 'modelValue': model.value, 'onUpdate:modelValue': onUpdate })))
    expect(checked()).toBe('false')

    form.reset()
    await nextTick()
    expect(onUpdate).toHaveBeenLastCalledWith(true, expect.objectContaining({ reason: 'none' }))
    // The parent did not apply it.
    expect(checked()).toBe('false')

    apply.value = true
    form.reset()
    await nextTick()
    expect(checked()).toBe('true')
  })

  it('emits the empty value without a `defaultValue`', async () => {
    const model = ref(true)
    const { form, checked } = mountForm(() => h('form', h(SwitchRoot, { 'data-testid': 'checkbox', 'modelValue': model.value, 'onUpdate:modelValue': (value: unknown) => { model.value = value as boolean } })))
    expect(checked()).toBe('true')

    form.reset()
    await nextTick()

    expect(model.value).toBe(false)
    expect(checked()).toBe('false')
  })
})

describe('given a group in a form', () => {
  it('resets once, through the group', async () => {
    const onGroupUpdate = vi.fn()
    const onItemUpdate = vi.fn()
    const { form, checkbox, checked } = mountForm(() => h('form', h(CheckboxGroupRoot, { 'defaultValue': ['a'], 'onUpdate:modelValue': onGroupUpdate }, () => [
      h(CheckboxRoot, { 'data-testid': 'a', 'value': 'a', 'onUpdate:modelValue': onItemUpdate }),
      h(CheckboxRoot, { 'data-testid': 'b', 'value': 'b', 'onUpdate:modelValue': onItemUpdate }),
    ])))
    checkbox('b').click()
    await nextTick()
    expect(checked('b')).toBe('true')
    onGroupUpdate.mockClear()

    form.reset()
    await nextTick()

    expect(checked('a')).toBe('true')
    expect(checked('b')).toBe('false')
    expect(onGroupUpdate).toHaveBeenCalledTimes(1)
    expect(onGroupUpdate).toHaveBeenLastCalledWith(['a'], expect.objectContaining({ reason: 'none' }))
    expect(onItemUpdate).not.toHaveBeenCalled()
  })
})

describe('given a control in a `FieldRoot`', () => {
  const fieldState = (form: HTMLElement) => ['dirty', 'touched', 'filled'].filter(name => form.querySelector('[data-testid="field"]')!.hasAttribute(`data-${name}`))

  it.each([
    ['a plain form', (children: () => VNode) => h('form', children())],
    ['a `FormRoot`', (children: () => VNode) => h(FormRoot, children)],
  ])('leaves the field pristine, with `filled` for the default, in %s', async (_, renderForm) => {
    const { form, checkbox, checked } = mountForm(() => renderForm(() => h(FieldRoot, { 'data-testid': 'field' }, () => h(CheckboxRoot, { 'data-testid': 'checkbox', 'defaultValue': true }))))
    await nextTick()
    expect(fieldState(form)).toEqual(['filled'])
    checkbox().focus()
    checkbox().click()
    checkbox().blur()
    await nextTick()
    expect(fieldState(form)).toEqual(['dirty', 'touched'])

    form.reset()
    await afterReset()

    expect(checked()).toBe('true')
    expect(fieldState(form)).toEqual(['filled'])
  })

  it('keeps the field state when the `reset` event is prevented', async () => {
    const { form, checkbox } = mountForm(() => h(FormRoot, { onReset: (event: Event) => event.preventDefault() }, () => h(FieldRoot, { 'data-testid': 'field' }, () => h(CheckboxRoot, { 'data-testid': 'checkbox', 'defaultValue': true }))))
    await nextTick()
    checkbox().click()
    await nextTick()

    form.reset()
    await afterReset()

    expect(fieldState(form)).toEqual(['dirty'])
  })
})

describe('given `useForm().reset()`', () => {
  function mountWithForm(rootProps: Record<string, unknown>, onUpdate: (value: unknown) => void) {
    let form!: UseFormReturn
    const Probe = defineComponent(() => {
      form = useForm()
      return () => null
    })
    wrapper = mount({
      render: () => h(FormRoot, rootProps, () => [
        h(FieldRoot, { 'data-testid': 'field' }, () => h(CheckboxRoot, { 'data-testid': 'checkbox', 'defaultValue': true, 'onUpdate:modelValue': onUpdate })),
        h(Probe),
      ]),
    }, { attachTo: document.body })
    const root = wrapper.element as HTMLElement
    const checkbox = root.querySelector<HTMLElement>('[data-testid="checkbox"]')!
    const state = () => ['dirty', 'touched', 'filled'].filter(name => root.querySelector('[data-testid="field"]')!.hasAttribute(`data-${name}`))
    return { form, checkbox, state }
  }

  it('resets the values once, through the native reset, and leaves the fields pristine', async () => {
    const onUpdate = vi.fn()
    const { form, checkbox, state } = mountWithForm({}, onUpdate)
    await nextTick()
    checkbox.click()
    await nextTick()
    expect(state()).toEqual(['dirty'])
    onUpdate.mockClear()

    form.reset()
    await afterReset()

    expect(checkbox.getAttribute('aria-checked')).toBe('true')
    expect(onUpdate).toHaveBeenCalledTimes(1)
    expect(onUpdate).toHaveBeenLastCalledWith(true, expect.objectContaining({ reason: 'none' }))
    expect(state()).toEqual(['filled'])
  })

  it('keeps the values and the field state when the `reset` event is prevented', async () => {
    const onUpdate = vi.fn()
    const { form, checkbox, state } = mountWithForm({ onReset: (event: Event) => event.preventDefault() }, onUpdate)
    await nextTick()
    checkbox.click()
    await nextTick()
    onUpdate.mockClear()

    form.reset()
    await afterReset()

    expect(checkbox.getAttribute('aria-checked')).toBe('false')
    expect(onUpdate).not.toHaveBeenCalled()
    expect(state()).toEqual(['dirty'])
  })

  it('only clears the field state when the `FormRoot` is not a form', async () => {
    const onUpdate = vi.fn()
    const { form, checkbox, state } = mountWithForm({ as: 'div' }, onUpdate)
    await nextTick()
    checkbox.click()
    await nextTick()
    expect(state()).toEqual(['dirty'])
    onUpdate.mockClear()

    form.reset()
    await afterReset()

    expect(checkbox.getAttribute('aria-checked')).toBe('false')
    expect(onUpdate).not.toHaveBeenCalled()
    expect(state()).toEqual([])
  })
})

describe('given the `form` prop', () => {
  const press = async (testId: string) => {
    document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!.click()
    await nextTick()
  }
  const checked = (testId: string) => document.querySelector(`[data-testid="${testId}"]`)!.getAttribute('aria-checked')
  const checkbox = (testId: string, props: Record<string, unknown> = {}) => h(CheckboxRoot, { 'data-testid': testId, 'defaultValue': true, ...props })

  it('follows the prop when it changes', async () => {
    const owner = ref<string | undefined>('a')
    wrapper = mount({ render: () => [h('form', { id: 'a' }), h('form', { id: 'b' }), checkbox('box', { form: owner.value, name: 'box' })] }, { attachTo: document.body })
    const [a, b] = Array.from(document.querySelectorAll('form'))
    const names = (form: HTMLFormElement) => Array.from(new FormData(form).keys())
    expect(names(a)).toEqual(['box'])

    owner.value = 'b'
    await nextTick()
    expect(names(a)).toEqual([])
    expect(names(b)).toEqual(['box'])
    await press('box')
    a.reset()
    await nextTick()
    expect(checked('box')).toBe('false')
    b.reset()
    await nextTick()
    expect(checked('box')).toBe('true')

    owner.value = undefined
    await nextTick()
    expect(document.querySelector('input[name="box"]')).toBeNull()
  })

  it('leaves a control in the form it is inside when empty', async () => {
    const { form } = mountForm(() => h('form', checkbox('box', { form: '', name: 'box' })))
    expect(Array.from(new FormData(form).keys())).toEqual(['box'])
    await press('box')
    form.reset()
    await nextTick()
    expect(checked('box')).toBe('true')
  })

  it('resets the `FieldRoot` of a control outside the form, and leaves one of another form', async () => {
    const field = (testId: string, form?: string) => h(FieldRoot, { 'data-testid': `${testId}-field` }, () => checkbox(testId, { form }))
    const { form } = mountForm(() => h('div', [h('form', { id: 'a' }), field('associated', 'a'), field('unrelated')]))
    const dirty = (testId: string) => document.querySelector(`[data-testid="${testId}-field"]`)!.hasAttribute('data-dirty')
    await press('associated')
    await press('unrelated')
    expect([dirty('associated'), dirty('unrelated')]).toEqual([true, true])

    form.reset()
    await afterReset()
    expect([checked('associated'), checked('unrelated')]).toEqual(['true', 'false'])
    expect([dirty('associated'), dirty('unrelated')]).toEqual([false, true])
  })

  it('leaves the `FieldRoot` of a control that names another form', async () => {
    mountForm(() => h('div', [
      h('form', { id: 'a' }),
      h('form', { id: 'b' }, h(FieldRoot, { 'data-testid': 'field' }, () => checkbox('box', { form: 'a' }))),
    ]))
    const [a, b] = Array.from(document.querySelectorAll('form'))
    const dirty = () => document.querySelector('[data-testid="field"]')!.hasAttribute('data-dirty')
    await press('box')

    b.reset()
    await afterReset()
    expect([checked('box'), dirty()]).toEqual(['false', true])

    a.reset()
    await afterReset()
    expect([checked('box'), dirty()]).toEqual(['true', false])
  })

  it('resets a control inside another one that is not in the form', async () => {
    const { form } = mountForm(() => h('div', [
      h('form', { id: 'a' }),
      h(ListboxRoot, () => checkbox('box', { form: 'a' })),
    ]))
    await press('box')
    expect(checked('box')).toBe('false')

    form.reset()
    await nextTick()
    expect(checked('box')).toBe('true')
  })

  it('renders the hidden input on the server with it', async () => {
    const html = await renderToString(createSSRApp({ render: () => checkbox('box', { form: 'a', name: 'box' }) }))
    expect(html).toMatch(/<input[^>]* form="a"/)
  })
})

// The controls `Form/FormReset.browser.test.ts` has no case for.
describe.each<[string, (props: Record<string, unknown>) => VNode, unknown, [string, string][]]>([
  ['ColorSwatchPicker', props => h(ColorSwatchPickerRoot, props), '#ff0000', [['field', '#ff0000']]],
  ['Rating', props => h(RatingRoot, props), 3, [['field', '3']]],
  ['SliderArea', props => h(SliderAreaRoot, props), [[10, 20]], [['field', '[[10,20]]']]],
  ['ToolbarToggleGroup', props => h(ToolbarRoot, () => h(ToolbarToggleGroup, { type: 'single', ...props })), 'bold', [['field', 'bold']]],
  ['RadioGroupItem', ({ defaultValue, form, name }) => h(RadioGroupRoot, { defaultValue: defaultValue as string, form: form as string }, () => h(RadioGroupItem, { value: 'on', name: name as string })), 'on', [['field', 'on']]],
])('given a %s outside the form its `form` prop names', (_, render, defaultValue, data) => {
  it('submits with that form', () => {
    const { form } = mountForm(() => h('div', [h('form', { id: 'owner' }), render({ name: 'field', form: 'owner', defaultValue })]))
    expect(Array.from(new FormData(form).entries())).toEqual(data)
  })
})

// Enter in a text input submits the form the input itself belongs to.
describe.each<[string, (props: Record<string, unknown>, input: Record<string, unknown>) => VNode]>([
  ['Autocomplete', (props, input) => h(AutocompleteRoot, props, () => h(AutocompleteInput, input))],
  ['Combobox', (props, input) => h(ComboboxRoot, props, () => h(ComboboxInput, input))],
  ['Editable', (props, input) => h(EditableRoot, props, () => h(EditableArea, () => h(EditableInput, input)))],
  ['Listbox', (props, input) => h(ListboxRoot, props, () => h(ListboxFilter, input))],
  ['NumberField', (props, input) => h(NumberFieldRoot, props, () => h(NumberFieldInput, input))],
  ['PinInput', (props, input) => h(PinInputRoot, props, () => h(PinInputInput, { index: 0, ...input }))],
  ['TagsInput', (props, input) => h(TagsInputRoot, props, () => h(TagsInputInput, input))],
])('given the visible input of a %s', (_, render) => {
  const visibleForm = (props: Record<string, unknown>, input: Record<string, unknown> = {}, inField = false) => {
    const control = () => render(props, { 'data-testid': 'visible', ...input })
    mountForm(() => h('div', [h('form', { id: 'owner' }), h('form', { id: 'around' }, inField ? h(FieldRoot, control) : control())]))
    return document.querySelector<HTMLInputElement>('input[data-testid="visible"]')!.form!.id
  }

  it('belongs to the form the `form` prop names', () => {
    expect(visibleForm({ form: 'owner' })).toBe('owner')
  })

  it('belongs to that form in a `FieldRoot`', () => {
    expect(visibleForm({ form: 'owner' }, {}, true)).toBe('owner')
  })

  it('belongs to the form it is inside without one', () => {
    expect(visibleForm({})).toBe('around')
    wrapper!.unmount()
    expect(visibleForm({ form: '' })).toBe('around')
  })

  it('keeps a `form` of its own', () => {
    expect(visibleForm({ form: 'owner' }, { form: 'around' })).toBe('around')
  })
})

describe('given a `ComboboxInput` rendered as a `TagsInputInput`', () => {
  it.each([
    ['combobox', { form: 'owner' }, {}],
    ['tags input', {}, { form: 'owner' }],
  ])('belongs to the form the %s names', (_, combobox, tags) => {
    mountForm(() => h('div', [
      h('form', { id: 'owner' }),
      h('form', { id: 'around' }, h(ComboboxRoot, combobox, () => h(TagsInputRoot, tags, () => h(ComboboxInput, { asChild: true }, () => h(TagsInputInput, { 'data-testid': 'visible' }))))),
    ]))
    expect(document.querySelector<HTMLInputElement>('input[data-testid="visible"]')!.form!.id).toBe('owner')
  })
})

// Renders the input itself, so that a change of it updates nothing around it.
const Nested = defineComponent({ props: ['input'], setup: props => () => props.input() })

describe.each([
  ['as a `div`', { as: 'div' }, (input: () => VNode) => input()],
  ['as a `div` around a component', { as: 'div' }, (input: () => VNode) => h(Nested, { input })],
  ['as-child on a `div`', { asChild: true }, (input: () => VNode) => h('div', [input()])],
  ['as-child on a `div` around a component', { asChild: true }, (input: () => VNode) => h('div', [h(Nested, { input })])],
])('given a `TagsInputInput` rendered %s around the input', (_, props, wrap) => {
  const visible = () => document.querySelector<HTMLInputElement>('input[data-testid="visible"]')!
  /** Lets a render, and then the observer of the wrapper, run. */
  const settle = () => new Promise(resolve => setTimeout(resolve))

  async function mountWrapped(rootForm?: string, ownForm?: string, inField = false) {
    const form = ref(rootForm)
    const own = ref(ownForm)
    const inputKey = ref('a')
    // Stable slots, as a template compiles them: a change inside one does not update its component.
    const slot = (render: () => VNode) => ({ default: render, $stable: true })
    const input = () => h('input', { 'key': inputKey.value, 'data-testid': 'visible', 'form': own.value })
    const control = () => h(TagsInputRoot, { form: form.value }, slot(() =>
      h(TagsInputInput, { 'data-testid': 'wrapper', ...props }, slot(() => wrap(input)))))
    mountForm(() => h('div', [
      h('form', { id: 'owner' }),
      h('form', { id: 'other' }),
      h('form', { id: 'around' }, inField ? h(FieldRoot, control) : control()),
    ]))
    await settle()
    return { form, own, inputKey }
  }

  it.each([false, true])('associates that input, not the wrapper (in a field: %s)', async (inField) => {
    await mountWrapped('owner', undefined, inField)
    expect(visible().form!.id).toBe('owner')
    expect(document.querySelector('[data-testid="wrapper"]')!.hasAttribute('form')).toBe(false)
  })

  it('follows the `form` prop', async () => {
    const { form } = await mountWrapped()
    expect(visible().form!.id).toBe('around')
    for (const [value, expected] of [['owner', 'owner'], ['other', 'other'], [undefined, 'around']]) {
      form.value = value
      await settle()
      expect(visible().form!.id).toBe(expected)
    }
  })

  it('associates an input that replaces it', async () => {
    const { inputKey } = await mountWrapped('owner')
    const first = visible()
    inputKey.value = 'b'
    await settle()
    expect(visible()).not.toBe(first)
    expect(visible().form!.id).toBe('owner')
  })

  it('keeps a `form` of its own, for as long as it has one', async () => {
    const { own } = await mountWrapped('owner', 'other')
    expect(visible().form!.id).toBe('other')
    own.value = undefined
    await settle()
    expect(visible().form!.id).toBe('owner')
  })
})

describe.each([
  ['as a `textarea`', { 'as': 'textarea', 'data-testid': 'visible' }, undefined],
  ['as-child on a `textarea`', { asChild: true }, 'textarea'],
  ['as-child on an `input`', { asChild: true }, 'input'],
  ['as a `template` on an `input`', { as: 'template' }, 'input'],
])('given a `TagsInputInput` rendered %s', (_, props, child) => {
  it('belongs to the form the root names', async () => {
    mountForm(() => h('div', [
      h('form', { id: 'owner' }),
      h('form', { id: 'around' }, h(TagsInputRoot, { form: 'owner' }, () => h(TagsInputInput, props, child && (() => h(child, { 'data-testid': 'visible' }))))),
    ]))
    await nextTick()
    expect(document.querySelector<HTMLInputElement>('[data-testid="visible"]')!.form!.id).toBe('owner')
  })
})

describe('given a `TagsInputInput` with a custom element as `as`', () => {
  it('passes the `form` of the root on to it', async () => {
    mountForm(() => h('form', { id: 'owner' }, h(TagsInputRoot, { form: 'owner' }, () => h(TagsInputInput, { 'as': 'my-input', 'data-testid': 'visible' }))))
    await nextTick()
    expect(document.querySelector('[data-testid="visible"]')!.getAttribute('form')).toBe('owner')
  })
})

describe('given a plain `TagsInputInput`', () => {
  it.each([undefined, 'owner'])('renders once with the root\'s `form` set to %s', async (form) => {
    const onVnodeUpdated = vi.fn()
    mountForm(() => h('form', { id: 'owner' }, h(TagsInputRoot, { form }, () => h(TagsInputInput, { onVnodeUpdated }))))
    await nextTick()
    await nextTick()
    expect(onVnodeUpdated).not.toHaveBeenCalled()
  })
})

describe('given radios with a `name` in a group with a `form`', () => {
  it('submit with that form, and are reset with it', async () => {
    const { form } = mountForm(() => h('div', [
      h('form', { id: 'owner' }),
      h(RadioGroupRoot, { form: 'owner', defaultValue: 'a' }, () => ['a', 'b'].map(value => h(RadioGroupItem, { 'key': value, value, 'name': 'field', 'data-testid': value }))),
    ]))
    const data = () => Array.from(new FormData(form).entries())
    expect(data()).toEqual([['field', 'a']])

    document.querySelector<HTMLElement>('[data-testid="b"]')!.click()
    await nextTick()
    expect(data()).toEqual([['field', 'b']])

    form.reset()
    await nextTick()
    expect(data()).toEqual([['field', 'a']])
  })
})

describe('given a control around the form', () => {
  it('resets the controls inside the form, not the one around it', async () => {
    const reset = { around: vi.fn(), inside: vi.fn() }
    const { form } = mountForm(() => h('div', { onVnodeMounted: formResetBinder(reset.around) }, h('form', h('div', { onVnodeMounted: formResetBinder(reset.inside) }))))
    form.reset()
    expect(reset.around).not.toHaveBeenCalled()
    expect(reset.inside).toHaveBeenCalledTimes(1)
  })
})

describe('formResetBinder', () => {
  it('binds the element it is mounted on, and nothing for a falsy handler', () => {
    const handler = vi.fn()
    expect(formResetBinder(undefined)).toBeUndefined()
    const { form } = mountForm(() => h('form', h('div', { onVnodeMounted: formResetBinder(handler) })))

    form.reset()

    expect(handler).toHaveBeenCalledTimes(1)
    expect(handler.mock.calls[0][0].type).toBe('reset')
  })

  it('binds the element that replaces it', async () => {
    const handler = vi.fn()
    const tag = ref('div')
    const bind = formResetBinder(handler)
    const { form } = mountForm(() => h('form', h(tag.value, { key: tag.value, onVnodeMounted: bind })))
    tag.value = 'span'
    await nextTick()

    form.reset()

    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('leaves what is inside a control to that control, but looks inside a field', () => {
    const calls: string[] = []
    const bind = (name: string, field?: boolean) => ({ onVnodeMounted: formResetBinder(() => calls.push(name), field) })
    const { form } = mountForm(() => h('form', h('div', bind('field', true), h('div', bind('control'), h('span', bind('nested'))))))

    form.reset()

    expect(calls).toEqual(['field', 'control'])
  })

  it('renders on the server without touching the document', async () => {
    const app = createSSRApp({ render: () => h('form', h(FieldRoot, () => h(CheckboxRoot, { name: 'field', defaultValue: true }))) })
    await expect(renderToString(app)).resolves.toContain('role="checkbox"')
  })
})
