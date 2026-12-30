import type { VueWrapper } from '@vue/test-utils'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { RadioGroupItem, RadioGroupRoot } from '@/RadioGroup'
import { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxRoot, ComboboxViewport } from '.'

let wrapper: VueWrapper | undefined

function mountCombobox(options: { openOnFocus?: boolean, focusOnOpen?: boolean } = {}) {
  document.body.innerHTML = ''
  const selected = ref<string>()
  const open = ref(false)
  const Fixture = defineComponent({
    setup: () => () => h(ComboboxRoot, {
      'modelValue': selected.value,
      'onUpdate:modelValue': (value: any) => selected.value = value,
      'open': open.value,
      'onUpdate:open': (value: boolean) => open.value = value,
      'openOnClick': true,
      'openOnFocus': options.openOnFocus,
    }, () => [
      h(ComboboxAnchor, null, () => h(ComboboxInput, { 'data-testid': 'input', 'focusOnOpen': options.focusOnOpen ?? true })),
      h(ComboboxContent, null, () => [
        h(ComboboxViewport, null, () => ['Apple', 'Banana', 'Cherry'].map(value =>
          h(ComboboxItem, { 'value': value, 'data-testid': value }, () => value))),
        h(RadioGroupRoot, null, () => h(RadioGroupItem, { 'value': 'radio', 'data-testid': 'radio' }, () => 'Radio')),
      ]),
    ]),
  })
  wrapper = mount(Fixture, { attachTo: document.body })
  return { selected, open }
}

const byTestId = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!

describe('given a single-select Combobox with its input outside content', () => {
  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
  })

  it.each([false, true])('keeps focus in the input after a mouse pick (openOnFocus: %s)', async (openOnFocus) => {
    const { selected, open } = mountCombobox({ openOnFocus })
    await userEvent.click(byTestId('input'))
    await expect.poll(() => open.value).toBe(true)

    await userEvent.click(byTestId('Banana'))
    await expect.poll(() => selected.value).toBe('Banana')
    await expect.poll(() => open.value).toBe(false)
    expect(document.activeElement).toBe(byTestId('input'))
    await new Promise(resolve => setTimeout(resolve, 50))
    expect(open.value).toBe(false)
  })

  it('lets another widget in the content take the focus', async () => {
    const { open } = mountCombobox()
    await userEvent.click(byTestId('input'))
    await expect.poll(() => open.value).toBe(true)

    await userEvent.click(byTestId('radio'))
    await expect.poll(() => document.activeElement).toBe(byTestId('radio'))
  })

  it('leaves the focus on the element that opened the content', async () => {
    const { selected, open } = mountCombobox({ focusOnOpen: false })
    const opener = document.body.appendChild(document.createElement('button'))
    opener.focus()
    open.value = true
    await expect.poll(() => byTestId('Banana')).toBeTruthy()

    await userEvent.click(byTestId('Banana'))
    await expect.poll(() => selected.value).toBe('Banana')
    await expect.poll(() => open.value).toBe(false)
    expect(document.activeElement).toBe(opener)
  })
})
