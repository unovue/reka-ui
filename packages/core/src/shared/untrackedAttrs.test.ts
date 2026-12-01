import type { Component, VNodeChild } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, shallowRef } from 'vue'
import { CheckboxGroupRoot, CheckboxIndicator, CheckboxRoot } from '@/Checkbox'
import { CollapsibleContent, CollapsibleRoot } from '@/Collapsible'
import { FieldLabel, FieldRoot } from '@/Field'
import { RadioGroupIndicator, RadioGroupItem, RadioGroupRoot } from '@/RadioGroup'
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from '@/Slider'
import { SwitchRoot } from '@/Switch'
import { TabsList, TabsRoot, TabsTrigger } from '@/Tabs'
import { Toggle } from '@/Toggle'
import { ToggleGroupItem, ToggleGroupRoot } from '@/ToggleGroup'

// jsdom has no ResizeObserver; the slider thumb measures itself with one.
globalThis.ResizeObserver ??= class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof globalThis.ResizeObserver

// Fallthrough attrs are read in render: a parent passing changed attrs
// re-renders the part, so every change below must reach the DOM.

let wrapper: ReturnType<typeof mount> | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
})

/** Mounts `render(attrs)` with reactive attrs; returns a setter that waits for the re-render. */
function mountWithAttrs(initial: Record<string, unknown>, render: (attrs: Record<string, unknown>) => VNodeChild) {
  const attrs = shallowRef(initial)
  wrapper = mount(defineComponent({ setup: () => () => render(attrs.value) }), { attachTo: document.body })
  return async (next: Record<string, unknown>) => {
    attrs.value = next
    await nextTick()
    await nextTick()
  }
}

const q = (selector: string) => document.querySelector(selector) as HTMLElement | null

describe('fallthrough attrs follow changes', () => {
  const parts: [string, (attrs: Record<string, unknown>) => VNodeChild, string][] = [
    ['TabsList', a => h(TabsRoot, { defaultValue: 'a' }, () => h(TabsList, a, () => h(TabsTrigger, { value: 'a' }, () => 'A'))), '[role=tablist]'],
    ['TabsTrigger', a => h(TabsRoot, { defaultValue: 'a' }, () => h(TabsList, null, () => h(TabsTrigger, { value: 'a', ...a }, () => 'A'))), '[role=tab]'],
    ['SwitchRoot', a => h(SwitchRoot, a), '[role=switch]'],
    ['Toggle', a => h(Toggle, a), 'button'],
    ['RadioGroupRoot', a => h(RadioGroupRoot, a, () => h(RadioGroupItem, { value: 'a' })), '[role=radiogroup]'],
    ['RadioGroupItem', a => h(RadioGroupRoot, null, () => h(RadioGroupItem, { value: 'a', ...a })), '[role=radio]'],
    ['RadioGroupIndicator', a => h(RadioGroupRoot, { defaultValue: 'a' }, () => h(RadioGroupItem, { value: 'a' }, () => h(RadioGroupIndicator, { class: 'ind', ...a }))), '.ind'],
    ['ToggleGroupRoot', a => h(ToggleGroupRoot, { type: 'single', ...a }, () => h(ToggleGroupItem, { value: 'a' })), '[role=group]'],
    ['ToggleGroupItem', a => h(ToggleGroupRoot, { type: 'single' }, () => h(ToggleGroupItem, { value: 'a', ...a })), 'button'],
    ['CheckboxRoot', a => h(CheckboxRoot, a), '[role=checkbox]'],
    ['CheckboxIndicator', a => h(CheckboxRoot, { defaultValue: true }, () => h(CheckboxIndicator, { class: 'ind', ...a })), '.ind'],
    ['CheckboxGroupRoot', a => h(CheckboxGroupRoot, { class: 'group', ...a }, () => h(CheckboxRoot, { value: 'a' })), '.group'],
    ['SliderRoot', a => h(SliderRoot, { defaultValue: [10], class: 'root', ...a }, () => [h(SliderTrack, () => h(SliderRange)), h(SliderThumb)]), '.root'],
    ['SliderThumb', a => h(SliderRoot, { defaultValue: [10] }, () => [h(SliderTrack, () => h(SliderRange)), h(SliderThumb, a)]), '[role=slider]'],
    ['CollapsibleContent', a => h(CollapsibleRoot, { defaultOpen: true }, () => h(CollapsibleContent, { class: 'content', ...a })), '.content'],
  ]

  it.each(parts)('%s: adds, changes and removes a data attribute', async (_, render, selector) => {
    const set = mountWithAttrs({ 'data-test': 'a' }, render)
    await nextTick()
    expect(q(selector)!.getAttribute('data-test')).toBe('a')
    await set({ 'data-test': 'b' })
    expect(q(selector)!.getAttribute('data-test')).toBe('b')
    await set({})
    expect(q(selector)!.hasAttribute('data-test')).toBe(false)
    await set({ 'data-test': 'c' })
    expect(q(selector)!.getAttribute('data-test')).toBe('c')
  })
})

describe('aria-label follows changes', () => {
  it('switchRoot', async () => {
    const set = mountWithAttrs({ 'aria-label': 'One' }, a => h(SwitchRoot, a))
    expect(q('[role=switch]')!.getAttribute('aria-label')).toBe('One')
    await set({ 'aria-label': 'Two' })
    expect(q('[role=switch]')!.getAttribute('aria-label')).toBe('Two')
    await set({})
    expect(q('[role=switch]')!.hasAttribute('aria-label')).toBe(false)
  })

  it('checkboxRoot', async () => {
    const set = mountWithAttrs({ 'aria-label': 'One' }, a => h(CheckboxRoot, a))
    expect(q('[role=checkbox]')!.getAttribute('aria-label')).toBe('One')
    await set({ 'aria-label': 'Two' })
    expect(q('[role=checkbox]')!.getAttribute('aria-label')).toBe('Two')
  })

  it('checkboxRoot with a `<label for>` falls back to the label text once `aria-label` is removed', async () => {
    const set = mountWithAttrs({ 'aria-label': 'Explicit' }, ({ text, ...a }) => [
      h('label', { for: 'cb' }, (text as string | undefined) ?? 'From label'),
      h(CheckboxRoot, { id: 'cb', ...a }),
    ])
    // jsdom has no layout, so `innerText` is not implemented: read `textContent`.
    const innerText = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'innerText')
    Object.defineProperty(HTMLElement.prototype, 'innerText', { configurable: true, get(this: HTMLElement) { return this.textContent } })
    try {
      // A fallback resolved before an explicit label is not reused after it goes.
      await set({ text: 'First' })
      expect(q('[role=checkbox]')!.getAttribute('aria-label')).toBe('First')
      await set({ 'aria-label': 'Explicit', 'text': 'Second' })
      await set({ text: 'Second' })
      expect(q('[role=checkbox]')!.getAttribute('aria-label')).toBe('Second')

      await set({ 'aria-label': 'Explicit' })
      expect(q('[role=checkbox]')!.getAttribute('aria-label')).toBe('Explicit')
      await set({})
      expect(q('[role=checkbox]')!.getAttribute('aria-label')).toBe('From label')
      await set({ 'aria-label': 'Again' })
      expect(q('[role=checkbox]')!.getAttribute('aria-label')).toBe('Again')
    }
    finally {
      if (innerText)
        Object.defineProperty(HTMLElement.prototype, 'innerText', innerText)
      else
        delete (HTMLElement.prototype as { innerText?: string }).innerText
    }
  })
})

describe('an `id` attr on a Field control follows changes', () => {
  const controls: [string, (attrs: Record<string, unknown>) => VNodeChild, string][] = [
    ['Toggle', a => h(Toggle, a), 'button'],
    ['ToggleGroupRoot', a => h(ToggleGroupRoot, { type: 'single', ...a }, () => h(ToggleGroupItem, { value: 'a' })), '[role=group]'],
    ['RadioGroupRoot', a => h(RadioGroupRoot, a, () => h(RadioGroupItem, { value: 'a' })), '[role=radiogroup]'],
    ['CheckboxGroupRoot', a => h(CheckboxGroupRoot, { class: 'group', ...a }, () => h(CheckboxRoot, { value: 'a' })), '.group'],
  ]

  it.each(controls)('%s: its element id and the label\'s `for`', async (_, render, selector) => {
    const set = mountWithAttrs({ id: 'one' }, a => h(FieldRoot, null, () => [h(FieldLabel, () => 'Label'), render(a)]))
    await nextTick()
    await nextTick()
    expect(q(selector)!.id).toBe('one')
    expect(q('label')!.getAttribute('for')).toBe('one')
    await set({ id: 'two' })
    expect(q(selector)!.id).toBe('two')
    expect(q('label')!.getAttribute('for')).toBe('two')
  })

  it.each(controls)('%s: without a Field', async (_, render, selector) => {
    const set = mountWithAttrs({ id: 'one' }, render)
    expect(q(selector)!.id).toBe('one')
    await set({ id: 'two' })
    expect(q(selector)!.id).toBe('two')
  })
})

describe('sliderThumb `index` attr', () => {
  it('names the value the thumb reports, and stays off the element', async () => {
    const set = mountWithAttrs({ index: 0 }, a => h(SliderRoot, { defaultValue: [10, 70] }, () => [
      h(SliderTrack, () => h(SliderRange)),
      h(SliderThumb as Component, { class: 'probe', ...a }),
      h(SliderThumb),
    ]))
    await nextTick()
    expect(q('.probe')!.getAttribute('aria-valuenow')).toBe('10')
    expect(q('.probe')!.hasAttribute('index')).toBe(false)
    await set({ index: 1 })
    expect(q('.probe')!.getAttribute('aria-valuenow')).toBe('70')
    await set({ index: 0 })
    expect(q('.probe')!.getAttribute('aria-valuenow')).toBe('10')
  })
})

describe('listener attrs follow changes', () => {
  it('tabsTrigger calls only the current `onClick`', async () => {
    const fnA = vi.fn()
    const fnB = vi.fn()
    const set = mountWithAttrs({ onClick: fnA }, a => h(TabsRoot, { defaultValue: 'a' }, () => h(TabsList, null, () => h(TabsTrigger, { value: 'a', ...a }, () => 'A'))))
    await set({ onClick: fnB })
    q('[role=tab]')!.click()
    expect(fnA).not.toHaveBeenCalled()
    expect(fnB).toHaveBeenCalledTimes(1)
  })
})
