import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, nextTick, ref } from 'vue'
import { ConfigProvider } from '@/ConfigProvider'
import { PinInputInput, PinInputRoot } from '.'

it('requires every PIN input by default and accepts a partial required PIN with `requireComplete: false`', async () => {
  const required = ref(true)
  const requireComplete = ref<boolean>()
  const onSubmit = vi.fn((event: Event) => event.preventDefault())
  const wrapper = mount(() => h('form', { onSubmit }, [
    h(PinInputRoot, { name: 'pin', required: required.value, requireComplete: requireComplete.value, type: 'number' }, () =>
      Array.from({ length: 4 }, (_, index) => h(PinInputInput, { index }))),
  ]), { attachTo: document.body })
  const form = wrapper.element as HTMLFormElement
  const inputs = wrapper.findAll('input:not([aria-hidden])')
  const formInput = form.elements.namedItem('pin') as HTMLInputElement
  expect(formInput.validity.valueMissing).toBe(true)

  await userEvent.click(inputs[0].element)
  await userEvent.keyboard('0')
  expect(new FormData(form).get('pin')).toBe('0')
  expect(form.checkValidity()).toBe(false)
  expect(formInput.validationMessage).toBe('Please fill in every PIN field.')
  form.requestSubmit()
  expect(onSubmit).not.toHaveBeenCalled()

  requireComplete.value = false
  await nextTick()
  expect(form.checkValidity()).toBe(true)
  requireComplete.value = undefined
  await nextTick()
  expect(form.checkValidity()).toBe(false)

  await userEvent.click(inputs[1].element)
  await userEvent.keyboard('123')
  expect(formInput.validationMessage).toBe('')
  form.requestSubmit()
  expect(onSubmit).toHaveBeenCalledOnce()
  expect(new FormData(form).get('pin')).toBe('0123')

  await userEvent.click(inputs[1].element)
  await userEvent.keyboard('{Delete}')
  expect(form.checkValidity()).toBe(false)
  requireComplete.value = false
  await nextTick()
  expect(form.checkValidity()).toBe(true)
  requireComplete.value = true
  required.value = false
  await nextTick()
  expect(form.checkValidity()).toBe(true)
  expect(new FormData(form).get('pin')).toBe('023')
  wrapper.unmount()
})

it('reads the incomplete PIN message from the `ConfigProvider` translations', async () => {
  const wrapper = mount(() => h(ConfigProvider, { translations: { pinInputIncomplete: 'Bitte alle Felder ausfüllen.' } }, () => h('form', [
    h(PinInputRoot, { name: 'pin', required: true, defaultValue: ['1', ''] }, () =>
      Array.from({ length: 2 }, (_, index) => h(PinInputInput, { index }))),
  ])), { attachTo: document.body })
  await nextTick()
  const formInput = document.querySelector('form')!.elements.namedItem('pin') as HTMLInputElement
  expect(formInput.validationMessage).toBe('Bitte alle Felder ausfüllen.')
  wrapper.unmount()
})

it('keeps the English incomplete PIN message for an empty translation', async () => {
  const wrapper = mount(() => h(ConfigProvider, { translations: { pinInputIncomplete: '' } }, () => h('form', [
    h(PinInputRoot, { name: 'pin', required: true, defaultValue: ['1', ''] }, () =>
      Array.from({ length: 2 }, (_, index) => h(PinInputInput, { index }))),
  ])), { attachTo: document.body })
  await nextTick()
  const form = document.querySelector('form')!
  const formInput = form.elements.namedItem('pin') as HTMLInputElement
  expect(formInput.validationMessage).toBe('Please fill in every PIN field.')
  expect(form.checkValidity()).toBe(false)
  wrapper.unmount()
})

it.each([false, true])('submits the full PIN synchronously from the complete handler (requireComplete: %s)', async (requireComplete) => {
  const form = ref<HTMLFormElement>()
  const onSubmit = vi.fn((event: SubmitEvent) => {
    event.preventDefault()
    return new FormData(event.currentTarget as HTMLFormElement).get('pin')
  })
  const wrapper = mount(() => h('form', { ref: form, onSubmit }, [
    h(PinInputRoot, {
      name: 'pin',
      required: true,
      requireComplete,
      defaultValue: ['0', '1', '2'],
      onComplete: () => form.value!.requestSubmit(),
    }, () => Array.from({ length: 4 }, (_, index) => h(PinInputInput, { index }))),
  ]), { attachTo: document.body })

  await userEvent.click(wrapper.findAll('input:not([aria-hidden])')[3].element)
  await userEvent.keyboard('3')
  expect(onSubmit).toHaveBeenCalledOnce()
  expect(onSubmit).toHaveReturnedWith('0123')
  wrapper.unmount()
})

it('rechecks completeness when an empty slot unmounts and remounts', async () => {
  const showMiddle = ref(true)
  const wrapper = mount(() => h('form', [
    h(PinInputRoot, { name: 'pin', required: true, requireComplete: true, defaultValue: ['1', '', '3'] }, () =>
      (showMiddle.value ? [0, 1, 2] : [0, 2]).map(index => h(PinInputInput, { key: index, index }))),
  ]), { attachTo: document.body })
  const form = wrapper.element as HTMLFormElement
  await nextTick()
  expect(form.checkValidity()).toBe(false)
  showMiddle.value = false
  await nextTick()
  expect(form.checkValidity()).toBe(true)
  expect(new FormData(form).get('pin')).toBe('13')
  showMiddle.value = true
  await nextTick()
  expect(form.checkValidity()).toBe(false)
  wrapper.unmount()
})

it('submits a numeric PIN typed with Arabic digits as a number', async () => {
  const wrapper = mount(() => h('form', [
    h(PinInputRoot, { name: 'pin', type: 'number' }, () =>
      Array.from({ length: 4 }, (_, index) => h(PinInputInput, { index }))),
  ]), { attachTo: document.body })
  const inputs = wrapper.findAll<HTMLInputElement>('input:not([aria-hidden])')

  await userEvent.click(inputs[0].element)
  await userEvent.keyboard('٠٣۵٧')

  expect(inputs.map(input => input.element.value)).toEqual(['0', '3', '5', '7'])
  expect(document.activeElement).toBe(inputs[3].element)
  expect(new FormData(wrapper.element as HTMLFormElement).get('pin')).toBe('0357')
  wrapper.unmount()
})
