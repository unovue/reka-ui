import type { Ref } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { defineComponent, markRaw, nextTick, reactive, ref, shallowRef } from 'vue'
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
    // before: 13.3 reads per item, one key per `isSelected` read.
    // after: one key (3 reads) and one check that Vue tracks the value (1 read).
    expect(counter.reads / items.length).toBeLessThanOrEqual(4.2)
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
    // before: 7.15 reads per item, one key per `isSelected` read.
    // after: one key (3 reads) and one check that Vue tracks the value (1 read).
    expect(counter.reads / items.length).toBeLessThanOrEqual(4.15)
  })
})

// The cached answer must match a direct comparison on every render. An object
// Vue does not track can change in place unseen, so its item compares on each
// render, as before; `tick` re-renders the item for an unrelated reason.
describe('an item\'s selection stays exact', () => {
  let mounted: { unmount: () => void } | undefined

  afterEach(() => {
    mounted?.unmount()
    mounted = undefined
    document.body.innerHTML = ''
  })

  function mountListbox(model: Ref<unknown>, item: object) {
    const tick = ref(0)
    mounted = mount(defineComponent({
      components: { ListboxContent, ListboxItem, ListboxRoot },
      setup: () => ({ model, item, tick }),
      template: `
        <ListboxRoot v-model="model">
          <ListboxContent>
            <ListboxItem :value="item" :data-tick="tick">Item</ListboxItem>
          </ListboxContent>
        </ListboxRoot>`,
    }), { attachTo: document.body })
    return tick
  }

  function mountSelect(model: Ref<unknown>, item: object) {
    const tick = ref(0)
    mounted = mount(defineComponent({
      components: { SelectContent, SelectItem, SelectItemText, SelectPortal, SelectRoot, SelectTrigger, SelectViewport },
      setup: () => ({ model, item, tick }),
      template: `
        <SelectRoot v-model="model" :open="true">
          <SelectTrigger>Pick</SelectTrigger>
          <SelectPortal>
            <SelectContent>
              <SelectViewport>
                <SelectItem :value="item" :data-tick="tick"><SelectItemText>Item</SelectItemText></SelectItem>
              </SelectViewport>
            </SelectContent>
          </SelectPortal>
        </SelectRoot>`,
    }), { attachTo: document.body })
    return tick
  }

  const selected = () => document.querySelector('[role="option"]')!.getAttribute('aria-selected')

  it.each([['Listbox', mountListbox], ['Select', mountSelect]])('%s: a raw item changed in place', async (_, mountList) => {
    const item = { id: 1 }
    const tick = mountList(ref(reactive({ id: 1 })), item)
    await nextTick()
    await nextTick()
    expect(selected()).toBe('true')

    item.id = 2
    tick.value++
    await nextTick()
    expect(selected()).toBe('false')
  })

  it.each([['Listbox', mountListbox], ['Select', mountSelect]])('%s: a raw model in a shallowRef changed in place', async (_, mountList) => {
    const model = shallowRef({ id: 1 })
    const tick = mountList(model, reactive({ id: 1 }))
    await nextTick()
    await nextTick()
    expect(selected()).toBe('true')

    model.value.id = 2
    tick.value++
    await nextTick()
    expect(selected()).toBe('false')
  })

  it.each([['Listbox', mountListbox], ['Select', mountSelect]])('%s: a raw object nested in a reactive item changed in place', async (_, mountList) => {
    const nested = markRaw({ id: 1 })
    const tick = mountList(ref(reactive({ nested: { id: 1 } })), reactive({ nested }))
    await nextTick()
    await nextTick()
    expect(selected()).toBe('true')

    nested.id = 2
    tick.value++
    await nextTick()
    expect(selected()).toBe('false')
  })

  it.each([['Listbox', mountListbox], ['Select', mountSelect]])('%s: a reactive item changed in place', async (_, mountList) => {
    const item = reactive({ id: 1 })
    mountList(ref(reactive({ id: 1 })), item)
    await nextTick()
    await nextTick()
    expect(selected()).toBe('true')

    item.id = 2
    await nextTick()
    expect(selected()).toBe('false')

    item.id = 1
    await nextTick()
    expect(selected()).toBe('true')
  })
})
