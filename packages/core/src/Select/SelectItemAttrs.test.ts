import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { SelectContent, SelectItem, SelectItemText, SelectPortal, SelectRoot, SelectTrigger, SelectValue, SelectViewport } from '.'

beforeAll(() => {
  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
})

describe('selectItem and SelectItemText attributes', () => {
  it('render consumer attributes added, changed and removed after mount', async () => {
    const itemAttrs = ref<Record<string, string>>({})
    const textAttrs = ref<Record<string, string>>({})
    const wrapper = mount(defineComponent({
      components: { SelectContent, SelectItem, SelectItemText, SelectPortal, SelectRoot, SelectTrigger, SelectValue, SelectViewport },
      setup: () => ({ itemAttrs, textAttrs }),
      template: `<SelectRoot :default-open="true">
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectPortal><SelectContent><SelectViewport>
          <SelectItem value="a" v-bind="itemAttrs"><SelectItemText v-bind="textAttrs">A</SelectItemText></SelectItem>
        </SelectViewport></SelectContent></SelectPortal>
      </SelectRoot>`,
    }), { attachTo: document.body })
    await nextTick()
    const item = () => document.querySelector('[role="option"]')!
    const text = () => item().querySelector('span')!
    expect(item().getAttribute('data-reka-collection-item')).toBe('')
    expect(item().hasAttribute('title')).toBe(false)

    itemAttrs.value = { 'title': 'first', 'class': 'consumer', 'role': 'button', 'data-reka-collection-item': 'x' }
    textAttrs.value = { id: 'consumer-text', title: 'text' }
    await nextTick()
    expect(item().getAttribute('title')).toBe('first')
    expect(item().getAttribute('class')).toBe('consumer')
    // The item's own bindings win over the consumer's.
    expect(item().getAttribute('role')).toBe('option')
    expect(item().getAttribute('data-reka-collection-item')).toBe('x')
    // The text's attributes win over its own `id`.
    expect(text().id).toBe('consumer-text')
    expect(text().title).toBe('text')

    itemAttrs.value = { title: 'second' }
    await nextTick()
    expect(item().getAttribute('title')).toBe('second')
    expect(item().hasAttribute('class')).toBe(false)

    itemAttrs.value = {}
    textAttrs.value = {}
    await nextTick()
    expect(item().hasAttribute('title')).toBe(false)
    expect(item().getAttribute('data-reka-collection-item')).toBe('')
    expect(text().id).toMatch(/^reka-select-item-text/)
    wrapper.unmount()
  })

  it('runs a consumer listener as well as its own', async () => {
    const calls: string[] = []
    const value = ref<string>()
    const wrapper = mount(defineComponent({
      components: { SelectContent, SelectItem, SelectItemText, SelectPortal, SelectRoot, SelectTrigger, SelectValue, SelectViewport },
      setup: () => ({ value, onClick: () => calls.push('consumer') }),
      template: `<SelectRoot v-model="value" :default-open="true">
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectPortal><SelectContent><SelectViewport>
          <SelectItem value="a" @click="onClick"><SelectItemText>A</SelectItemText></SelectItem>
        </SelectViewport></SelectContent></SelectPortal>
      </SelectRoot>`,
    }), { attachTo: document.body })
    await nextTick()
    // A click no pointer produced (`detail` 0), as from assistive technology, selects.
    document.querySelector<HTMLElement>('[role="option"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    for (let i = 0; i < 3; i++)
      await nextTick()
    expect(calls).toEqual(['consumer'])
    expect(value.value).toBe('a')
    wrapper.unmount()
  })
})
