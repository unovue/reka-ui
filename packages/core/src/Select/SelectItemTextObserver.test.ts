import { mount } from '@vue/test-utils'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { SelectContent, SelectItem, SelectItemText, SelectPortal, SelectRoot, SelectTrigger, SelectValue, SelectViewport } from '.'

beforeAll(() => {
  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})

// Text that changes without re-rendering the `SelectItemText` around it.
const labels: Record<string, ReturnType<typeof ref<string>>> = {}
const Label = defineComponent({
  props: { value: { type: String, required: true } },
  setup(props) {
    labels[props.value] = ref(`Label ${props.value}`)
    return () => labels[props.value]!.value
  },
})

async function flush() {
  await nextTick()
  await new Promise(resolve => setTimeout(resolve))
  await nextTick()
}

describe('given an open Select whose item texts change on their own', () => {
  const model = ref<string>()
  const open = ref(true)
  const options = ref(['a', 'b', 'c'])
  let mounted: { unmount: () => void } | undefined

  function mountSelect() {
    model.value = undefined
    open.value = true
    options.value = ['a', 'b', 'c']
    const wrapper = mount(defineComponent({
      components: { Label, SelectContent, SelectItem, SelectItemText, SelectPortal, SelectRoot, SelectTrigger, SelectValue, SelectViewport },
      setup: () => ({ model, open, options }),
      template: `
        <SelectRoot v-model="model" v-model:open="open">
          <SelectTrigger><SelectValue class="value" placeholder="Pick" /></SelectTrigger>
          <SelectPortal>
            <SelectContent>
              <SelectViewport>
                <SelectItem v-for="option in options" :key="option" :value="option">
                  <SelectItemText :data-text="option"><Label :value="option" /></SelectItemText>
                </SelectItem>
              </SelectViewport>
            </SelectContent>
          </SelectPortal>
        </SelectRoot>`,
    }), { attachTo: document.body })
    mounted = wrapper
    return wrapper
  }

  const valueText = () => document.querySelector('.value')!.textContent

  afterEach(() => {
    mounted?.unmount()
    mounted = undefined
    document.body.innerHTML = ''
  })

  it('shows the changed text of an item selected afterwards', async () => {
    mountSelect()
    await flush()
    labels.b!.value = 'Renamed b'
    await flush()
    expect(document.querySelector('[data-text="b"]')!.textContent).toBe('Renamed b')

    model.value = 'b'
    await flush()
    expect(valueText()).toBe('Renamed b')
  })

  it('keeps the last text of an item removed while open', async () => {
    mountSelect()
    await flush()
    const removed = document.querySelector('[data-text="b"]')!
    options.value = ['a', 'c']
    await flush()
    expect(document.querySelector('[data-text="b"]')).toBeNull()

    expect(() => {
      removed.textContent = 'Detached b'
    }).not.toThrow()
    await flush()

    labels.c!.value = 'Renamed c'
    await flush()
    model.value = 'b'
    await flush()
    expect(valueText()).toBe('Label b')
    model.value = 'c'
    await flush()
    expect(valueText()).toBe('Renamed c')
  })

  it('picks up text changes after closing and reopening', async () => {
    mountSelect()
    await flush()
    open.value = false
    await flush()
    open.value = true
    await flush()
    expect(document.querySelector('[data-text="a"]')).not.toBeNull()

    labels.a!.value = 'Renamed a'
    await flush()
    model.value = 'a'
    await flush()
    expect(valueText()).toBe('Renamed a')
  })
})
