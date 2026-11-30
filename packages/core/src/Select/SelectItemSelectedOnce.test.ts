import { mount } from '@vue/test-utils'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, reactive, ref } from 'vue'
import { ListboxContent, ListboxItem, ListboxRoot } from '@/Listbox'
import { SelectContent, SelectItem, SelectItemIndicator, SelectItemText, SelectPortal, SelectRoot, SelectTrigger, SelectValue, SelectViewport } from '.'

beforeAll(() => {
  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})

// An object value compared without `by` is keyed by serializing it. Each
// serialization reads every field, so the reads of a counting getter show how
// often an item builds its key while the list mounts.
function createItems() {
  const counter = { reads: 0 }
  const items = Array.from({ length: 20 }, (_, i) => reactive({
    id: i,
    get label() {
      counter.reads++
      return `Item ${i}`
    },
  }))
  return { counter, items }
}

describe('an item with an object value and no `by`', () => {
  let mounted: { unmount: () => void } | undefined

  afterEach(() => {
    mounted?.unmount()
    mounted = undefined
    document.body.innerHTML = ''
  })

  it('builds a Select item\'s selection key once, not once per read', async () => {
    const { counter, items } = createItems()
    const model = ref(items[3])
    counter.reads = 0
    mounted = mount(defineComponent({
      components: { SelectContent, SelectItem, SelectItemIndicator, SelectItemText, SelectPortal, SelectRoot, SelectTrigger, SelectValue, SelectViewport },
      setup: () => ({ model, items }),
      template: `
        <SelectRoot v-model="model" :open="true">
          <SelectTrigger><SelectValue placeholder="Pick" /></SelectTrigger>
          <SelectPortal>
            <SelectContent>
              <SelectViewport>
                <SelectItem v-for="item in items" :key="item.id" :value="item">
                  <SelectItemText>{{ item.id }}</SelectItemText>
                  <SelectItemIndicator>✓</SelectItemIndicator>
                </SelectItem>
              </SelectViewport>
            </SelectContent>
          </SelectPortal>
        </SelectRoot>`,
    }), { attachTo: document.body })
    await nextTick()
    await nextTick()

    expect(document.querySelectorAll('[role="option"][aria-selected="true"]')).toHaveLength(1)
    // before: 13.3 reads per item, one key per `isSelected` read
    expect(counter.reads / items.length).toBeLessThanOrEqual(3.2)
  })

  it('builds a Listbox item\'s selection key once, not once per read', async () => {
    const { counter, items } = createItems()
    const model = ref(items[3])
    counter.reads = 0
    mounted = mount(defineComponent({
      components: { ListboxContent, ListboxItem, ListboxRoot },
      setup: () => ({ model, items }),
      template: `
        <ListboxRoot v-model="model">
          <ListboxContent>
            <ListboxItem v-for="item in items" :key="item.id" :value="item">{{ item.id }}</ListboxItem>
          </ListboxContent>
        </ListboxRoot>`,
    }), { attachTo: document.body })
    await nextTick()
    await nextTick()

    expect(document.querySelectorAll('[role="option"][aria-selected="true"]')).toHaveLength(1)
    // before: 7.15 reads per item, one key per `isSelected` read
    expect(counter.reads / items.length).toBeLessThanOrEqual(3.15)
  })
})
