import { mount } from '@vue/test-utils'
import { expect, it, onTestFinished } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, nextTick, ref } from 'vue'
import { PinInputInput, PinInputRoot } from '.'

function mountPin(defaultValue: (number | undefined)[], otp = false, disabledIndex?: number) {
  const indices = ref([0, 1, 2, 3])
  const form = document.body.appendChild(document.createElement('form'))
  const wrapper = mount(PinInputRoot, {
    attachTo: form,
    props: { type: 'number', name: 'pin', defaultValue, otp },
    slots: { default: () => indices.value.map(index => h(PinInputInput, { key: index, index, disabled: disabledIndex === index })) },
  })
  onTestFinished(() => {
    wrapper.unmount()
    form.remove()
  })
  return { wrapper, form, indices, inputs: () => wrapper.findAll<HTMLInputElement>('input:not([aria-hidden])') }
}

it('submits the visible digits and restores a retained digit when its slot returns', async () => {
  const { indices, form, inputs, wrapper } = mountPin([0, 5, 3, 6])
  indices.value = [0, 1, 3]
  await nextTick()
  expect(new FormData(form).get('pin')).toBe('056')
  await userEvent.fill(inputs()[2].element, '7')
  expect(wrapper.emitted('complete')?.at(-1)).toEqual([[0, 5, 7]])
  expect(new FormData(form).get('pin')).toBe('057')

  indices.value = [0, 1, 2, 3]
  await nextTick()
  expect(inputs()[2].element.value).toBe('3')
  expect(new FormData(form).get('pin')).toBe('0537')
})

it('writes full and partial pastes to the model indices of visible slots', async () => {
  const { form, indices, inputs, wrapper } = mountPin([0, 1, 8, 3])
  indices.value = [0, 2, 3]
  await nextTick()
  const source = form.appendChild(document.createElement('input'))
  const paste = async (position: number, text: string) => {
    await userEvent.fill(source, text)
    source.select()
    await userEvent.copy()
    await userEvent.click(inputs()[position].element)
    await userEvent.paste()
  }

  await paste(1, '456')
  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([[4, 1, 5, 6]])
  await paste(1, '07')
  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([[4, 1, 0, 7]])
  expect(wrapper.emitted('complete')?.at(-1)).toEqual([[4, 0, 7]])
})

it.each(['paste', 'autofill'])('preserves disabled digits during %s', async (action) => {
  const { form, indices, inputs, wrapper } = mountPin([undefined, 9, 8, undefined], false, 1)
  indices.value = [0, 1, 3]
  await nextTick()
  const first = inputs()[0].element
  if (action === 'paste') {
    const source = form.appendChild(document.createElement('input'))
    await userEvent.fill(source, '123')
    source.select()
    await userEvent.copy()
    await userEvent.click(first)
    await userEvent.paste()
  }
  else {
    await userEvent.fill(first, '123')
  }

  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([[1, 9, 8, 3]])
  expect(wrapper.emitted('complete')?.at(-1)).toEqual([[1, 9, 3]])
  expect(new FormData(form).get('pin')).toBe('193')
})

it('keeps a disabled digit when backspacing from the following empty slot', async () => {
  const { form, inputs, wrapper } = mountPin([1, 9], false, 1)
  await userEvent.click(inputs()[2].element)
  await userEvent.keyboard('{Backspace}')
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  expect(new FormData(form).get('pin')).toBe('19')
})

it('keeps a read-only digit when deleting it directly or from the next slot', async () => {
  const { form, inputs, wrapper } = mountPin([1, 9])
  const [, second, third] = inputs()
  second.element.readOnly = true
  await userEvent.click(second.element)
  await userEvent.keyboard('{Backspace}{Delete}')
  await userEvent.click(third.element)
  await userEvent.keyboard('{Backspace}')
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  expect(new FormData(form).get('pin')).toBe('19')
})

it('ignores a paste into a read-only slot and preserves it when pasting across it', async () => {
  const { form, inputs, wrapper } = mountPin([1, 9])
  const [first, second] = inputs()
  second.element.readOnly = true
  const source = form.appendChild(document.createElement('input'))
  await userEvent.fill(source, '4567')
  source.select()
  await userEvent.copy()
  await userEvent.click(second.element)
  await userEvent.paste()
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()

  await userEvent.click(first.element)
  await userEvent.paste()
  expect(new FormData(form).get('pin')).toBe('4967')
})

it('moves focus and clears the previous visible digit across a gap', async () => {
  const { indices, inputs, wrapper } = mountPin([9, undefined, undefined, undefined], true)
  indices.value = [1, 2, 3]
  await nextTick()
  const [first, second, third] = inputs()
  await userEvent.click(third.element)
  expect(document.activeElement).toBe(first.element)
  await userEvent.keyboard('0')
  expect(document.activeElement).toBe(second.element)
  await userEvent.keyboard('{Backspace}')
  expect(document.activeElement).toBe(first.element)
  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([[9, undefined, undefined, undefined]])
})

it('announces ordinals in mounted order when a middle slot is removed', async () => {
  const { indices, inputs } = mountPin([])
  indices.value = [0, 1, 3]
  await nextTick()
  expect(inputs().map(input => input.attributes('aria-label'))).toEqual([
    'pin input 1 of 3',
    'pin input 2 of 3',
    'pin input 3 of 3',
  ])
})
