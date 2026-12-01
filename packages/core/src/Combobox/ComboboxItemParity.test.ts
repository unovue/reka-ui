// `ComboboxItem`'s public surface: its DOM, attrs, slot props, exposed ref,
// `select` protocol, disabled state, `as`/`asChild`, item context and
// filtering. Pinned so the item's implementation can change underneath it.
import type { Ref } from 'vue'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxRoot, ComboboxViewport, injectComboboxItemContext } from '.'

beforeAll(() => {
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as any
})
enableAutoUnmount(afterEach)
beforeEach(() => {
  document.body.innerHTML = ''
})

const values = ['a', 'b', 'c']

interface MakeOptions {
  rootProps?: Record<string, unknown>
  itemProps?: (value: string) => Record<string, unknown>
  itemSlot?: (value: string) => (slotProps: any) => any
  model?: Ref<any>
}

function make({ rootProps = {}, itemProps = () => ({}), itemSlot, model = ref<any>(null) }: MakeOptions = {}) {
  const wrapper = mount(defineComponent({
    setup: () => () => h(ComboboxRoot, {
      'open': true,
      'modelValue': model.value,
      'onUpdate:modelValue': (value: any) => { model.value = value },
      ...rootProps,
    }, () => [
      h(ComboboxAnchor, () => h(ComboboxInput, { 'aria-label': 'Letter' })),
      h(ComboboxContent, { 'aria-label': 'Letters' }, () => h(ComboboxViewport, { 'data-testid': 'viewport' }, () =>
        values.map(value => h(ComboboxItem, { key: value, value, ...itemProps(value) }, itemSlot ? itemSlot(value) : undefined)))),
    ]),
  }), { attachTo: document.body })
  return { wrapper, model }
}

const options = () => Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))
const option = (value: string) => options().find(el => el.textContent?.includes(value))!
const input = () => document.querySelector('input') as HTMLInputElement

describe('comboboxItem public surface', () => {
  it('renders the same DOM', async () => {
    make()
    await flushPromises()
    const viewport = document.querySelector('[data-testid=viewport]')!
    // One generated id per option, from the Combobox item's own prefix.
    expect(options().map(el => el.id.replace(/-v-.*$/, ''))).toEqual(['reka-combobox-item', 'reka-combobox-item', 'reka-combobox-item'])
    expect(viewport.innerHTML.replace(/reka-combobox-item-[\w-]+/g, 'ID')).toMatchInlineSnapshot(`"<div id="ID" data-state="unchecked" role="option" tabindex="-1" aria-selected="false" data-reka-collection-item="" data-highlighted="">a</div><div id="ID" data-state="unchecked" role="option" tabindex="-1" aria-selected="false" data-reka-collection-item="">b</div><div id="ID" data-state="unchecked" role="option" tabindex="-1" aria-selected="false" data-reka-collection-item="">c</div>"`)
  })

  it('passes attrs to the element, and a consumer id wins', async () => {
    const onClick = vi.fn()
    make({ itemProps: value => value === 'a' ? { 'class': 'item', 'data-test': 'x', onClick, 'id': 'custom' } : {} })
    await flushPromises()
    const el = option('a')
    expect(el.classList.contains('item')).toBe(true)
    expect(el.getAttribute('data-test')).toBe('x')
    expect(el.id).toBe('custom')
    el.click()
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('gives the default slot only `selected`', async () => {
    const seen: Record<string, any> = {}
    make({
      model: ref('b'),
      itemSlot: value => (slotProps: any) => {
        seen[value] = slotProps
        return value
      },
    })
    await flushPromises()
    expect(Object.keys(seen.a)).toEqual(['selected'])
    expect(seen.a.selected).toBe(false)
    expect(seen.b.selected).toBe(true)
  })

  it('exposes the option element as `$el`', async () => {
    const itemRef = ref<any>()
    make({ itemProps: value => value === 'b' ? { ref: itemRef } : {} })
    await flushPromises()
    expect(itemRef.value.$el).toBe(option('b'))
  })

  it('runs a `select` listener before the model updates', async () => {
    const order: string[] = []
    const model = ref<any>(null)
    make({
      model,
      itemProps: () => ({ onSelect: () => order.push(`select:${model.value}`) }),
    })
    await flushPromises()
    option('b').click()
    await nextTick()
    expect(order).toEqual(['select:null'])
    expect(model.value).toBe('b')
  })

  it('does not select when a `select` listener prevents it in single mode', async () => {
    const { model } = make({ itemProps: () => ({ onSelect: (event: Event) => event.preventDefault() }) })
    await flushPromises()
    option('b').click()
    await nextTick()
    expect(model.value).toBe(null)
  })

  it('returns the focus to the input after a select in multiple mode', async () => {
    const { model } = make({ rootProps: { multiple: true }, model: ref<any>([]) })
    await flushPromises()
    option('b').focus()
    option('b').click()
    await nextTick()
    expect(model.value).toEqual(['b'])
    expect(document.activeElement).toBe(input())
  })

  it('disables every item when the root is disabled', async () => {
    make({ rootProps: { disabled: true } })
    await flushPromises()
    for (const el of options()) {
      expect(el.getAttribute('aria-disabled')).toBe('true')
      expect(el.hasAttribute('data-disabled')).toBe(true)
    }
  })

  it('renders the element named by `as`, or the child with `asChild`', async () => {
    make({
      itemProps: value => value === 'a' ? { as: 'li' } : value === 'b' ? { asChild: true } : {},
      itemSlot: value => () => value === 'b' ? h('button', { type: 'button' }, value) : value,
    })
    await flushPromises()
    expect(option('a').tagName).toBe('LI')
    const button = option('b')
    expect(button.tagName).toBe('BUTTON')
    expect(button.getAttribute('role')).toBe('option')
    expect(button.getAttribute('aria-selected')).toBe('false')
  })

  it('provides the item context to its children', async () => {
    const seen: Record<string, boolean> = {}
    const Reader = defineComponent({
      props: { value: String },
      setup(props) {
        const context = injectComboboxItemContext()
        return () => {
          seen[props.value!] = context.isSelected.value
          return null
        }
      },
    })
    make({ model: ref('c'), itemSlot: value => () => [value, h(Reader, { value })] })
    await flushPromises()
    expect(seen).toEqual({ a: false, b: false, c: true })
  })

  it('filters the items as the input changes', async () => {
    make()
    await flushPromises()
    input().value = 'b'
    input().dispatchEvent(new Event('input'))
    await flushPromises()
    expect(options().map(el => el.textContent)).toEqual(['b'])
    input().value = ''
    input().dispatchEvent(new Event('input'))
    await flushPromises()
    expect(options().map(el => el.textContent)).toEqual(['a', 'b', 'c'])
  })
})
