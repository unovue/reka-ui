// `ComboboxItemIndicator`: the check mark inside a Combobox option. It renders
// only in the selected option (or in every option with `forceMount`).
import type { Ref } from 'vue'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxItemIndicator, ComboboxRoot, ComboboxViewport } from '.'

beforeAll(() => {
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as any
})
enableAutoUnmount(afterEach)
beforeEach(() => {
  document.body.innerHTML = ''
})

const values = ['a', 'b', 'c']
const option = (value: string) => document.querySelector(`[data-testid=option-${value}]`) as HTMLElement
const indicator = (value: string) => option(value).querySelector('[aria-hidden="true"]') as HTMLElement | null

function make(indicatorProps: Record<string, unknown> = {}, indicatorRef?: Ref<any>) {
  const model = ref<string>('b')
  mount(defineComponent({
    setup: () => () => h(ComboboxRoot, {
      'open': true,
      'modelValue': model.value,
      'onUpdate:modelValue': (value: any) => { model.value = value },
    }, () => [
      h(ComboboxAnchor, () => h(ComboboxInput, { 'aria-label': 'Letter' })),
      h(ComboboxContent, { 'aria-label': 'Letters' }, () => h(ComboboxViewport, () =>
        values.map(value => h(ComboboxItem, { 'key': value, value, 'data-testid': `option-${value}` }, () => [
          value,
          h(ComboboxItemIndicator, { ...indicatorProps, ...(indicatorRef && value === 'b' ? { ref: indicatorRef } : {}) }, () => '✓'),
        ])))),
    ]),
  }), { attachTo: document.body })
  return { model }
}

describe('given a ComboboxItemIndicator in each option', () => {
  it('renders only in the selected option, hidden and checked', async () => {
    make()
    await flushPromises()
    const shown = indicator('b')!
    expect(shown).not.toBeNull()
    expect(shown.getAttribute('data-state')).toBe('checked')
    expect(shown.textContent).toBe('✓')
    expect(indicator('c')).toBeNull()
  })

  it('renders no element in an unselected option', async () => {
    make()
    await flushPromises()
    expect(option('a').querySelector('span')).toBeNull()
    expect(indicator('a')).toBeNull()
  })

  it('renders in every option with forceMount, unchecked where not selected', async () => {
    make({ forceMount: true })
    await flushPromises()
    for (const value of values)
      expect(indicator(value)).not.toBeNull()
    expect(indicator('a')!.getAttribute('data-state')).toBe('unchecked')
    expect(indicator('b')!.getAttribute('data-state')).toBe('checked')
  })

  it('renders the element named by `as`', async () => {
    make({ as: 'div' })
    await flushPromises()
    expect(indicator('b')!.tagName).toBe('DIV')
  })

  it('exposes the rendered element as `$el` on a template ref', async () => {
    const indicatorRef = ref<any>()
    make({}, indicatorRef)
    await flushPromises()
    expect(indicatorRef.value.$el).toBe(indicator('b'))
  })

  it('moves to the option picked by a click', async () => {
    const { model } = make()
    await flushPromises()
    option('c').click()
    await nextTick()
    await nextTick()
    expect(model.value).toBe('c')
    expect(indicator('c')?.getAttribute('data-state')).toBe('checked')
    // The previous indicator may linger for its exit, but is no longer checked.
    expect(indicator('b')?.getAttribute('data-state') ?? 'unchecked').toBe('unchecked')
  })
})
