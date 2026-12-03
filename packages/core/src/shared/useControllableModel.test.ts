import type { VueWrapper } from '@vue/test-utils'
import type { Component } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref, shallowRef } from 'vue'
import { CheckboxRoot } from '@/Checkbox'
import { RadioGroupItem, RadioGroupRoot } from '@/RadioGroup'
import { SwitchRoot } from '@/Switch'
import { TabsList, TabsRoot, TabsTrigger } from '@/Tabs'
import { Toggle } from '@/Toggle'

interface Family {
  root: Component
  children?: () => unknown
  /** The value the first and the second request ask for. */
  values: [unknown, unknown]
  /** The element that makes the nth request, and the event that makes it. */
  target: (wrapper: VueWrapper, n: 0 | 1) => Element
  event: 'click' | 'mousedown'
  /** What the user sees. */
  state: (wrapper: VueWrapper) => unknown
  /** `state` with nothing set, after the first request and after the second. */
  states: [unknown, unknown, unknown]
}

function single(selector: string, attr: string): Pick<Family, 'target' | 'state'> {
  return {
    target: wrapper => wrapper.find(selector).element,
    state: wrapper => wrapper.find(selector).attributes(attr),
  }
}
function items(selector: string, attr: string): Pick<Family, 'target' | 'state'> {
  return {
    target: (wrapper, n) => wrapper.findAll(selector)[n].element,
    state: wrapper => wrapper.findAll(selector).map(item => item.attributes(attr)),
  }
}

const families: Record<string, Family> = {
  // `data-state`: a Toggle has no `aria-pressed` while its model is `undefined`.
  Toggle: { root: Toggle, values: [true, false], event: 'click', ...single('button', 'data-state'), states: ['off', 'on', 'off'] },
  Switch: { root: SwitchRoot, values: [true, false], event: 'click', ...single('[role="switch"]', 'aria-checked'), states: ['false', 'true', 'false'] },
  Checkbox: { root: CheckboxRoot, values: [true, false], event: 'click', ...single('[role="checkbox"]', 'aria-checked'), states: ['false', 'true', 'false'] },
  RadioGroup: {
    root: RadioGroupRoot,
    children: () => ['a', 'b'].map(value => h(RadioGroupItem, { key: value, value }, () => value)),
    values: ['a', 'b'],
    event: 'click',
    ...items('[role="radio"]', 'aria-checked'),
    states: [['false', 'false'], ['true', 'false'], ['false', 'true']],
  },
  Tabs: {
    root: TabsRoot,
    children: () => h(TabsList, () => ['a', 'b'].map(value => h(TabsTrigger, { key: value, value }, () => value))),
    values: ['a', 'b'],
    event: 'mousedown',
    ...items('[role="tab"]', 'data-state'),
    states: [['inactive', 'inactive'], ['active', 'inactive'], ['inactive', 'active']],
  },
}

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

describe.each(Object.entries(families))('%s', (_name, family) => {
  const [first, second] = family.values
  const [none, afterFirst, afterSecond] = family.states

  function mountFamily(props: () => Record<string, unknown>) {
    wrapper = mount(defineComponent({
      setup: () => () => h(family.root, props(), family.children),
    }), { attachTo: document.body })
    return wrapper
  }
  /** Makes the nth request, without waiting for anything. */
  function request(n: 0 | 1) {
    family.target(wrapper!, n).dispatchEvent(new MouseEvent(family.event, { bubbles: true, cancelable: true, button: 0 }))
  }

  describe('given a parent that starts undefined and refuses an update', () => {
    function mountRefusing() {
      const value = ref<unknown>(undefined)
      const onUpdate = vi.fn((v: unknown) => {
        if (v === first)
          value.value = v
      })
      mountFamily(() => ({ 'modelValue': value.value, 'onUpdate:modelValue': onUpdate }))
      return { value, onUpdate }
    }

    it('keeps showing the value the parent holds', async () => {
      const { value, onUpdate } = mountRefusing()
      expect(family.state(wrapper!)).toEqual(none)
      request(0)
      await nextTick()
      expect(value.value).toBe(first)
      expect(family.state(wrapper!)).toEqual(afterFirst)

      request(1)
      await nextTick()
      expect(onUpdate).toHaveBeenCalledTimes(2)
      expect(onUpdate).toHaveBeenLastCalledWith(second)
      expect(value.value).toBe(first)
      expect(family.state(wrapper!)).toEqual(afterFirst)
    })

    it('asks again on the next request, once', async () => {
      const { onUpdate } = mountRefusing()
      request(0)
      await nextTick()
      request(1)
      await nextTick()
      request(1)
      await nextTick()
      expect(onUpdate).toHaveBeenCalledTimes(3)
      expect(onUpdate).toHaveBeenLastCalledWith(second)
      expect(family.state(wrapper!)).toEqual(afterFirst)
    })

    it('follows the parent once it accepts', async () => {
      const value = ref<unknown>(undefined)
      let accept = false
      const onUpdate = vi.fn((v: unknown) => {
        if (accept || v === first)
          value.value = v
      })
      mountFamily(() => ({ 'modelValue': value.value, 'onUpdate:modelValue': onUpdate }))
      request(0)
      await nextTick()
      request(1)
      await nextTick()
      expect(family.state(wrapper!)).toEqual(afterFirst)
      accept = true
      request(1)
      await nextTick()
      expect(onUpdate).toHaveBeenCalledTimes(3)
      expect(value.value).toBe(second)
      expect(family.state(wrapper!)).toEqual(afterSecond)
    })
  })

  describe('given no modelValue', () => {
    it('keeps its own state and emits once per request, after the request', async () => {
      const onUpdate = vi.fn()
      mountFamily(() => ({ 'onUpdate:modelValue': onUpdate }))
      request(0)
      // Not during the event: the emit of an uncontrolled root comes with the next flush.
      expect(onUpdate).toHaveBeenCalledTimes(0)
      await nextTick()
      expect(onUpdate.mock.calls).toEqual([[first]])
      expect(family.state(wrapper!)).toEqual(afterFirst)
      request(1)
      expect(onUpdate).toHaveBeenCalledTimes(1)
      await nextTick()
      expect(onUpdate.mock.calls).toEqual([[first], [second]])
      expect(family.state(wrapper!)).toEqual(afterSecond)
    })

    it('starts from defaultValue', async () => {
      const onUpdate = vi.fn()
      mountFamily(() => ({ 'defaultValue': first, 'onUpdate:modelValue': onUpdate }))
      expect(family.state(wrapper!)).toEqual(afterFirst)
      request(1)
      await nextTick()
      expect(onUpdate.mock.calls).toEqual([[second]])
      expect(family.state(wrapper!)).toEqual(afterSecond)
    })
  })

  describe('given a v-model', () => {
    it('emits once per request when the model starts undefined', async () => {
      const value = ref<unknown>(undefined)
      const onUpdate = vi.fn((v: unknown) => value.value = v)
      mountFamily(() => ({ 'modelValue': value.value, 'onUpdate:modelValue': onUpdate }))
      request(0)
      expect(onUpdate).toHaveBeenCalledTimes(0)
      await nextTick()
      expect(onUpdate.mock.calls).toEqual([[first]])
      expect(family.state(wrapper!)).toEqual(afterFirst)
      request(1)
      expect(onUpdate).toHaveBeenCalledTimes(1)
      await nextTick()
      expect(onUpdate.mock.calls).toEqual([[first], [second]])
      expect(family.state(wrapper!)).toEqual(afterSecond)
    })

    it('emits once per request, during it, when the model starts with a value', async () => {
      const value = ref<unknown>(first)
      const onUpdate = vi.fn((v: unknown) => value.value = v)
      mountFamily(() => ({ 'modelValue': value.value, 'onUpdate:modelValue': onUpdate }))
      expect(family.state(wrapper!)).toEqual(afterFirst)
      request(1)
      expect(onUpdate.mock.calls).toEqual([[second]])
      await nextTick()
      expect(onUpdate).toHaveBeenCalledTimes(1)
      expect(family.state(wrapper!)).toEqual(afterSecond)
    })

    it('follows a model the parent changes, and one it sets back to undefined', async () => {
      const value = ref<unknown>(undefined)
      const onUpdate = vi.fn()
      mountFamily(() => ({ 'modelValue': value.value, 'onUpdate:modelValue': onUpdate }))
      value.value = first
      await nextTick()
      expect(family.state(wrapper!)).toEqual(afterFirst)
      value.value = undefined
      await nextTick()
      expect(family.state(wrapper!)).toEqual(none)
      expect(onUpdate).toHaveBeenCalledTimes(0)
    })
  })

  describe('given a parent that starts with a value, resets it to undefined and refuses the next update', () => {
    it('stays controlled', async () => {
      const value = ref<unknown>(first)
      const onUpdate = vi.fn()
      mountFamily(() => ({ 'modelValue': value.value, 'onUpdate:modelValue': onUpdate }))
      value.value = undefined
      await nextTick()
      expect(family.state(wrapper!)).toEqual(none)
      request(0)
      await nextTick()
      expect(onUpdate.mock.calls).toEqual([[first]])
      expect(family.state(wrapper!)).toEqual(none)
    })
  })
})

describe('given object values and a parent that starts undefined and refuses an update', () => {
  it('emits each request once, and nothing when the refused value is taken back', async () => {
    const a = { id: 'a' }
    const b = { id: 'b' }
    const value = shallowRef<{ id: string }>()
    // By id: an uncontrolled root emits its own reactive copy of the value. The parent keeps its own.
    const onUpdate = vi.fn((v: { id: string }) => {
      if (v.id === 'a')
        value.value = a
    })
    wrapper = mount(defineComponent({
      setup: () => () => h(RadioGroupRoot, { 'modelValue': value.value, 'onUpdate:modelValue': onUpdate }, () =>
        [a, b].map(item => h(RadioGroupItem, { key: item.id, value: item }, () => item.id))),
    }), { attachTo: document.body })
    const radios = wrapper.findAll('[role="radio"]')
    await radios[0].trigger('click')
    await radios[1].trigger('click')
    await nextTick()
    expect(onUpdate.mock.calls).toEqual([[a], [b]])
    expect(radios.map(radio => radio.attributes('aria-checked'))).toEqual(['true', 'false'])
    await radios[1].trigger('click')
    await nextTick()
    expect(onUpdate.mock.calls).toEqual([[a], [b], [b]])
  })
})
