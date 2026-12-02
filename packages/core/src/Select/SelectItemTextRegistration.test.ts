import { mount } from '@vue/test-utils'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { SelectContent, SelectItem, SelectItemIndicator, SelectItemText, SelectPortal, SelectRoot, SelectTrigger, SelectValue, SelectViewport } from '.'

beforeAll(() => {
  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
  globalThis.ResizeObserver ??= class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})

async function flush() {
  for (let i = 0; i < 3; i++) {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve))
  }
}

// An open item's text registers its label again when the item's `value` or
// `disabled` changes: `SelectValue` and the native `<select>` (in a form) read that label.
describe('given an open Select whose item changes its value or disabled', () => {
  const model = ref('z')
  const itemValue = ref('y')
  const itemDisabled = ref(false)
  const showText = ref(true)
  const showIndicator = ref(true)
  let mounted: { unmount: () => void } | undefined

  function mountSelect() {
    model.value = 'z'
    itemValue.value = 'y'
    itemDisabled.value = false
    showText.value = true
    showIndicator.value = true
    mounted = mount(defineComponent({
      components: { SelectContent, SelectItem, SelectItemIndicator, SelectItemText, SelectPortal, SelectRoot, SelectTrigger, SelectValue, SelectViewport },
      setup: () => ({ model, itemValue, itemDisabled, showText, showIndicator }),
      template: `<form>
        <SelectRoot v-model="model" name="pick" :default-open="true">
          <SelectTrigger><SelectValue class="value" placeholder="Pick" /></SelectTrigger>
          <SelectPortal>
            <SelectContent>
              <SelectViewport>
                <SelectItem value="a"><SelectItemText>Alpha</SelectItemText></SelectItem>
                <SelectItem :value="itemValue" :disabled="itemDisabled">
                  <SelectItemText v-if="showText">Zed</SelectItemText>
                  <SelectItemIndicator v-if="showIndicator" class="indicator">✓</SelectItemIndicator>
                </SelectItem>
              </SelectViewport>
            </SelectContent>
          </SelectPortal>
        </SelectRoot></form>`,
    }), { attachTo: document.body })
  }

  const valueText = () => document.querySelector('.value')!.textContent
  const nativeOption = (value: string) => document.querySelector<HTMLOptionElement>(`select option[value="${value}"]`)

  afterEach(() => {
    mounted?.unmount()
    mounted = undefined
    document.body.innerHTML = ''
  })

  it('registers the text under the new value', async () => {
    mountSelect()
    await flush()
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(2)
    expect(valueText()).not.toBe('Zed')
    expect(nativeOption('y')?.textContent?.trim()).toBe('Zed')

    itemValue.value = 'z'
    await flush()
    expect(valueText()).toBe('Zed')
    expect(nativeOption('z')?.textContent?.trim()).toBe('Zed')
    // The indicator follows the selection of the new value.
    expect(document.querySelector('.indicator')).not.toBeNull()
  })

  it('registers the text again when the item is disabled and enabled', async () => {
    mountSelect()
    await flush()
    expect(nativeOption('y')?.disabled).toBe(false)

    itemDisabled.value = true
    await flush()
    expect(nativeOption('y')?.disabled).toBe(true)

    itemDisabled.value = false
    await flush()
    expect(nativeOption('y')?.disabled).toBe(false)
  })

  it('registers a text that mounted again after its item', async () => {
    mountSelect()
    await flush()
    showText.value = false
    await flush()
    showText.value = true
    await flush()

    itemValue.value = 'z'
    await flush()
    expect(valueText()).toBe('Zed')

    itemDisabled.value = true
    await flush()
    expect(nativeOption('z')?.disabled).toBe(true)
  })

  it('does not register a text that unmounted', async () => {
    mountSelect()
    await flush()
    showText.value = false
    await flush()

    itemValue.value = 'z'
    await flush()
    // The registry is sticky: the old value keeps its label, the new one gets none.
    expect(valueText()).not.toBe('Zed')
    expect(nativeOption('y')?.textContent?.trim()).toBe('Zed')
  })
})
