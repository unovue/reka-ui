// An object value mutated in place keeps its reference and its text, but its
// registry key changes (its serialized form without `by`, `value[by]` with a
// key `by`). The item skips unchanged re-registrations, so the skip has to
// compare (and track) the key, or `labels.get(value)` would miss.
import type { VueWrapper } from '@vue/test-utils'
import type { VNode } from 'vue'
import type { AcceptableValue } from '@/shared/types'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { createTextVNode, defineComponent, h, nextTick, reactive } from 'vue'
import { ListboxContent, ListboxFilter, ListboxItem, ListboxRoot } from '.'
import { injectListboxRootContext } from './ListboxRoot.vue'

describe('label registry after an in-place value mutation', () => {
  it('still resolves the label of the mutated value', async () => {
    const items = reactive([{ id: 1, name: 'Apple', stock: 1 }, { id: 2, name: 'Banana', stock: 1 }])
    let ctx: ReturnType<typeof injectListboxRootContext> | undefined
    const Probe = defineComponent({
      setup() {
        ctx = injectListboxRootContext()
        return () => null
      },
    })
    mount(defineComponent({
      setup: () => () => h(ListboxRoot, null, {
        default: () => [
          h(Probe),
          h(ListboxContent, null, {
            default: () => items.map((item, index) => h(ListboxItem, { key: index, value: item }, { default: () => item.name })),
          }),
        ],
      }),
    }), { attachTo: document.body })
    await nextTick()
    await nextTick()
    expect(ctx!.labels.get(items[0])).toBe('Apple')

    items[0].stock = 2 // in place: same reference, same text
    await nextTick()
    await nextTick()
    expect(ctx!.labels.get(items[0])).toBe('Apple')
  })

  it('by id: resolves the label after the key changes in place', async () => {
    const items = reactive([{ id: 1, name: 'Apple', stock: 1 }, { id: 2, name: 'Banana', stock: 1 }])
    let ctx: ReturnType<typeof injectListboxRootContext> | undefined
    const Probe = defineComponent({
      setup() {
        ctx = injectListboxRootContext()
        return () => null
      },
    })
    mount(defineComponent({
      setup: () => () => h(ListboxRoot, { by: 'id' }, {
        default: () => [
          h(Probe),
          h(ListboxContent, null, {
            default: () => items.map((item, index) => h(ListboxItem, { key: index, value: item }, { default: () => item.name })),
          }),
        ],
      }),
    }), { attachTo: document.body })
    await nextTick()
    await nextTick()
    expect(ctx!.labels.get(items[0])).toBe('Apple')

    items[0].id = 3 // in place: same reference, same text, new `by` key
    await nextTick()
    await nextTick()
    expect(ctx!.labels.get(items[0])).toBe('Apple')
  })
})

// Every input the item's label sync reads, changed one at a time. The registry
// must follow each change, the same as it did when a post effect tracked them.
describe('label registry follows each label input', () => {
  type Item = { value: AcceptableValue, text: string, textValue?: string, disabled?: boolean }
  let wrapper: VueWrapper | undefined
  afterEach(() => wrapper?.unmount())

  function setup(rootProps: () => Record<string, unknown>, items: () => Item[], search?: () => string) {
    let ctx: ReturnType<typeof injectListboxRootContext> | undefined
    const Probe = defineComponent({
      setup() {
        ctx = injectListboxRootContext()
        return () => null
      },
    })
    wrapper = mount(defineComponent({
      setup: () => () => h(ListboxRoot, { filter: (text: string, term: string) => text.toLowerCase().includes(term.toLowerCase()), ...rootProps() }, {
        default: () => [
          h(Probe),
          h(ListboxFilter, { 'aria-label': 'Search', 'modelValue': search?.() ?? '' }),
          h(ListboxContent, null, {
            default: () => items().map((item, index) => h(ListboxItem, { key: index, value: item.value, textValue: item.textValue, disabled: item.disabled }, { default: () => item.text })),
          }),
        ],
      }),
    }), { attachTo: document.body })
    return () => ctx!
  }

  async function settle() {
    await nextTick()
    await nextTick()
    await nextTick()
  }

  it('re-registers when `textValue` changes', async () => {
    const state = reactive({ textValue: 'A' })
    const ctx = setup(() => ({}), () => [{ value: 'a', text: 'shown', textValue: state.textValue }])
    await settle()
    expect(ctx().labels.get('a')).toBe('A')
    state.textValue = 'Alpha'
    await settle()
    expect(ctx().labels.get('a')).toBe('Alpha')
  })

  it('re-registers when the slot text changes', async () => {
    const state = reactive({ text: 'Apple' })
    const ctx = setup(() => ({}), () => [{ value: 'a', text: state.text }])
    await settle()
    expect(ctx().labels.get('a')).toBe('Apple')
    state.text = 'Apricot'
    await settle()
    expect(ctx().labels.get('a')).toBe('Apricot')
  })

  it('re-registers when the item `disabled` toggles', async () => {
    const state = reactive({ disabled: false })
    const ctx = setup(() => ({}), () => [{ value: 'a', text: 'Apple', disabled: state.disabled }])
    await settle()
    expect(ctx().labels.entry('a')?.disabled).toBe(false)
    state.disabled = true
    await settle()
    expect(ctx().labels.entry('a')?.disabled).toBe(true)
    state.disabled = false
    await settle()
    expect(ctx().labels.entry('a')?.disabled).toBe(false)
  })

  it('re-registers when the root `disabled` toggles', async () => {
    const state = reactive({ disabled: false })
    const ctx = setup(() => ({ disabled: state.disabled }), () => [{ value: 'a', text: 'Apple' }])
    await settle()
    expect(ctx().labels.entry('a')?.disabled).toBe(false)
    state.disabled = true
    await settle()
    expect(ctx().labels.entry('a')?.disabled).toBe(true)
    state.disabled = false
    await settle()
    expect(ctx().labels.entry('a')?.disabled).toBe(false)
  })

  it('re-registers a filtered-out item when the root `disabled` toggles', async () => {
    const state = reactive({ disabled: false, search: '' })
    const ctx = setup(() => ({ disabled: state.disabled }), () => [{ value: 'a', text: 'Apple' }, { value: 'b', text: 'Banana' }], () => state.search)
    await settle()
    state.search = 'ban'
    await settle()
    expect(wrapper!.text()).not.toContain('Apple')
    state.disabled = true
    await settle()
    expect(ctx().labels.entry('a')).toMatchObject({ label: 'Apple', disabled: true })
  })

  it('does not give a reused, filtered-out item\'s old text to its new value', async () => {
    const state = reactive({ first: { value: { id: 1 } as AcceptableValue, text: 'One' }, search: '' })
    const ctx = setup(() => ({}), () => [state.first, { value: { id: 9 }, text: 'Nine' }], () => state.search)
    await settle()
    expect(ctx().labels.get({ id: 1 })).toBe('One')
    state.search = 'nine'
    await settle()
    expect(wrapper!.text()).not.toContain('One')
    state.first = { value: { id: 2 }, text: 'Two' } // index 0 now holds another value, still filtered out
    await settle()
    expect(ctx().labels.get({ id: 2 })).toBe('Two')
    expect(ctx().labels.get({ id: 1 })).toBe('One')
  })

  it('by id: does not give a reused, filtered-out item\'s old text to its new value', async () => {
    const state = reactive({ first: { value: { id: 1 } as AcceptableValue, text: 'One' }, search: '' })
    const ctx = setup(() => ({ by: 'id' }), () => [state.first, { value: { id: 9 }, text: 'Nine' }], () => state.search)
    await settle()
    expect(ctx().labels.get({ id: 1 })).toBe('One')
    state.search = 'nine'
    await settle()
    expect(wrapper!.text()).not.toContain('One')
    state.first = { value: { id: 2 }, text: 'Two' }
    await settle()
    expect(ctx().labels.get({ id: 2 })).toBe('Two')
    expect(ctx().labels.get({ id: 1 })).toBe('One')
  })
})

// With compiled (stable) slots a parent re-render does not force the items to
// update, so only what an item itself reads re-renders it. These inputs must
// still reach the registry.
describe('label registry with stable slots', () => {
  let wrapper: VueWrapper | undefined
  afterEach(() => wrapper?.unmount())

  function setup(rootProps: () => Record<string, unknown>, value: AcceptableValue, search: () => string, second: AcceptableValue = 'b') {
    let ctx: ReturnType<typeof injectListboxRootContext> | undefined
    const Probe = defineComponent({
      setup() {
        ctx = injectListboxRootContext()
        return () => null
      },
    })
    // `$stable` (what a compiled template's slots carry) stops a parent
    // re-render from forcing the child to update.
    const stable = (fn: () => VNode[]) => ({ default: fn, $stable: true }) as unknown as Record<string, () => VNode[]>
    const Items = defineComponent({
      setup: () => () => h(ListboxContent, null, stable(() => [
        h(ListboxItem, { value }, stable(() => [createTextVNode('Apple')])),
        h(ListboxItem, { value: second }, stable(() => [createTextVNode('Banana')])),
      ])),
    })
    wrapper = mount(defineComponent({
      setup: () => () => h(ListboxRoot, { filter: (text: string, term: string) => text.toLowerCase().includes(term), ...rootProps() }, stable(() => [
        h(Probe),
        h(ListboxFilter, { 'aria-label': 'Search', 'modelValue': search() }),
        h(Items),
      ])),
    }), { attachTo: document.body })
    return () => ctx!
  }

  async function settle() {
    for (let i = 0; i < 4; i++)
      await nextTick()
  }

  it('re-registers a filtered-out item when the root `disabled` toggles', async () => {
    const state = reactive({ disabled: false, search: '' })
    const ctx = setup(() => ({ disabled: state.disabled }), 'a', () => state.search)
    await settle()
    state.search = 'ban'
    await settle()
    expect(wrapper!.text()).not.toContain('Apple')
    state.disabled = true
    await settle()
    expect(ctx().labels.entry('a')).toMatchObject({ label: 'Apple', disabled: true })
  })

  it('no `by`: re-registers an object value whose fields change in place', async () => {
    const value = reactive({ id: 1 })
    const ctx = setup(() => ({ modelValue: undefined }), value, () => '')
    await settle()
    expect(ctx().labels.get({ id: 1 })).toBe('Apple')
    value.id = 2 // same reference, same text, new serialized key
    await settle()
    expect(ctx().labels.get({ id: 2 })).toBe('Apple')
  })

  it('function `by`: re-registers an object value whose compared field changes in place', async () => {
    const first = reactive({ id: 1 })
    const second = reactive({ id: 2 })
    const by = (a: { id: number }, b: { id: number }) => a.id === b.id
    const ctx = setup(() => ({ modelValue: undefined, by }), first, () => '', second)
    await settle()
    expect(ctx().labels.get(second)).toBe('Banana')
    second.id = 1 // now compares equal to `first`; the last registration wins
    await settle()
    expect(ctx().labels.get(second)).toBe('Banana')
  })

  it('by id: a filtered-out value whose key never equals itself (`NaN`) stays hidden', async () => {
    const state = reactive({ search: '' })
    const ctx = setup(() => ({ by: 'id' }), { id: Number.NaN }, () => state.search, { id: 2 })
    await settle()
    state.search = 'ban'
    await settle()
    expect(wrapper!.text()).not.toContain('Apple')
    await settle()
    expect(wrapper!.text()).not.toContain('Apple')
    expect(ctx().labels.get({ id: Number.NaN })).toBe('Apple')
  })

  it('re-registers a filtered-out `NaN` value when the root `disabled` toggles', async () => {
    const state = reactive({ disabled: false, search: '' })
    const ctx = setup(() => ({ disabled: state.disabled }), Number.NaN, () => state.search)
    await settle()
    state.search = 'ban'
    await settle()
    expect(wrapper!.text()).not.toContain('Apple')
    state.disabled = true
    await settle()
    expect(ctx().labels.entry(Number.NaN)).toMatchObject({ label: 'Apple', disabled: true })
  })

  it('by id: re-registers when an object-valued key is replaced in place', async () => {
    const first = reactive({ id: { n: 1 } as { n: number } })
    const second = reactive({ id: { n: 2 } as { n: number } })
    const ctx = setup(() => ({ modelValue: undefined, by: 'id' }), first, () => '', second)
    await settle()
    expect(ctx().labels.get(second)).toBe('Banana')
    second.id = first.id // same key object as `first` now
    await settle()
    expect(ctx().labels.get(second)).toBe('Banana')
  })
})
