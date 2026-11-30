import type { Ref } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref } from 'vue'
import { SelectContent, SelectItem, SelectItemText, SelectPortal, SelectRoot, SelectTrigger, SelectValue, SelectViewport } from '.'

const fruits = ['Apple', 'Banana', 'Cherry', 'Grape']

let unmount: (() => void) | undefined
afterEach(() => {
  unmount?.()
  unmount = undefined
  document.body.innerHTML = ''
})

// Cherry's text is indented, so aligning on it instead of Banana's text
// shifts the content horizontally. The trigger's text is left-aligned so a
// longer value doesn't move the value element itself.
function mountSelect(model: Ref<string | string[]>, multiple: boolean) {
  // Bumping it remounts Banana's text with a new indent.
  const bananaText = ref(0)
  const triggerHeight = ref(32)
  const wrapper = mount(defineComponent({
    setup: () => () => h(SelectRoot, {
      'multiple': multiple,
      'modelValue': model.value,
      'onUpdate:modelValue': (value: any) => { model.value = value },
    }, () => [
      h(SelectTrigger, { 'data-testid': 'trigger', 'style': `width: 160px; height: ${triggerHeight.value}px; margin: 200px 300px; text-align: left` }, () => h(SelectValue, { placeholder: 'Pick' })),
      h(SelectPortal, () => h(SelectContent, { style: 'background: white' }, () => [
        h(SelectViewport, () => fruits.map(value => h(SelectItem, { value, style: 'height: 24px' }, () =>
          value === 'Banana'
            ? h(SelectItemText, { key: bananaText.value, style: `margin-left: ${bananaText.value * 30}px` }, () => value)
            : h(SelectItemText, { style: value === 'Cherry' ? 'margin-left: 60px' : '' }, () => value)))),
      ])),
    ]),
  }), { attachTo: document.body })
  unmount = () => wrapper.unmount()
  return { bananaText, triggerHeight }
}

const listbox = () => document.querySelector<HTMLElement>('[role=listbox]')

// Where Banana's text sits relative to the trigger's value text, horizontally.
function bananaOffset() {
  const text = [...document.querySelectorAll<HTMLElement>('[role=option] > span')].find(el => el.textContent === 'Banana')!
  const value = document.querySelector<HTMLElement>('[data-testid=trigger] > span')!
  return text.getBoundingClientRect().left - value.getBoundingClientRect().left
}

async function openAndReadLeft() {
  await userEvent.click(document.querySelector<HTMLElement>('[data-testid=trigger]')!)
  await expect.poll(() => listbox()?.parentElement?.style.left ?? '').not.toBe('')
  const left = listbox()!.getBoundingClientRect().left
  await userEvent.keyboard('{Escape}')
  await expect.poll(listbox).toBeNull()
  return left
}

describe('given an item-aligned Select', () => {
  it('aligns a multiple select on its first selected item\'s text', async () => {
    const model = ref<string | string[]>(['Banana'])
    mountSelect(model, true)
    const first = await openAndReadLeft()

    model.value = ['Banana', 'Cherry']
    const second = await openAndReadLeft()

    // Both open with Banana as the first selected item.
    expect(second).toBeCloseTo(first, 0)
  })

  it('aligns on the first selected item\'s text again after it remounts while open', async () => {
    const model = ref<string | string[]>(['Banana', 'Cherry'])
    const { bananaText, triggerHeight } = mountSelect(model, true)
    await userEvent.click(document.querySelector<HTMLElement>('[data-testid=trigger]')!)
    await expect.poll(() => listbox()?.parentElement?.style.left ?? '').not.toBe('')
    const aligned = bananaOffset()

    bananaText.value = 1
    await nextTick()
    // A trigger resize positions the content again.
    triggerHeight.value = 34
    await expect.poll(() => bananaOffset()).toBeCloseTo(aligned, 0)
  })

  it('aligns a single select on its selected item\'s text every time', async () => {
    const model = ref<string | string[]>('Cherry')
    mountSelect(model, false)
    const first = await openAndReadLeft()
    const second = await openAndReadLeft()
    expect(second).toBeCloseTo(first, 0)
  })
})
