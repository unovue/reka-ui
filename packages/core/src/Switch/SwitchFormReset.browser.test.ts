import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, ref } from 'vue'
import SwitchRoot from './SwitchRoot.vue'

describe('native form reset', () => {
  it.each([false, true])('restores the initial switch state and form value (initially checked: %s)', async (initial) => {
    const wrapper = mount(() => h('form', [
      h(SwitchRoot, { name: 'tos', defaultValue: initial }),
    ]), { attachTo: document.body })
    const form = wrapper.element as HTMLFormElement
    const button = wrapper.get('[role="switch"]').element

    await userEvent.click(button)
    expect(button.getAttribute('aria-checked')).toBe(String(!initial))
    form.reset()
    expect(new FormData(form).get('tos')).toBe(initial ? 'on' : null)
    await expect.poll(() => button.getAttribute('aria-checked')).toBe(String(initial))
    expect(new FormData(form).get('tos')).toBe(initial ? 'on' : null)
  })

  it('honors a reset canceled after the switch listener', async () => {
    const wrapper = mount(() => h('form', [
      h(SwitchRoot, { name: 'tos' }),
      h('button', { type: 'reset' }, 'Reset'),
    ]), { attachTo: document.body })
    const form = wrapper.element as HTMLFormElement
    await userEvent.click(wrapper.get('[role="switch"]').element)
    form.addEventListener('reset', event => event.preventDefault(), { once: true })
    await userEvent.click(wrapper.get('[type="reset"]').element)
    expect(wrapper.get('[role="switch"]').attributes('aria-checked')).toBe('true')
    expect(new FormData(form).get('tos')).toBe('on')
  })

  it('keeps the current parent selection on a controlled switch', async () => {
    const selected = ref(false)
    const wrapper = mount(() => h('form', [
      h(SwitchRoot, {
        'name': 'tos',
        'modelValue': selected.value,
        'onUpdate:modelValue': (value: boolean) => { selected.value = value },
      }),
    ]), { attachTo: document.body })
    const button = wrapper.get('[role="switch"]').element
    await userEvent.click(button)
    const form = wrapper.element as HTMLFormElement
    form.reset()
    expect(new FormData(form).get('tos')).toBe('on')
    expect(selected.value).toBe(true)
    expect(button.getAttribute('aria-checked')).toBe('true')
  })
})
