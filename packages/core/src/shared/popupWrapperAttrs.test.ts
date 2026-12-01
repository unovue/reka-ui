import type { Component, Ref } from 'vue'
import type { UseDismissableLayerOptions } from '@/DismissableLayer/useDismissableLayer'
import type { UseFocusScopeOptions } from '@/FocusScope/useFocusScope'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref, toValue } from 'vue'
import { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxRoot } from '@/Combobox'
import { DialogContent, DialogRoot, DialogTitle } from '@/Dialog'
import { DISMISSABLE_LAYER_WRAPPER } from '@/DismissableLayer/useDismissableLayer'
import { DrawerPopup, DrawerRoot, DrawerTitle } from '@/Drawer'
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuRoot, DropdownMenuTrigger } from '@/DropdownMenu'
import { FOCUS_SCOPE_WRAPPER } from '@/FocusScope/useFocusScope'
import { PopoverContent, PopoverRoot, PopoverTrigger } from '@/Popover'
import { SelectContent, SelectItem, SelectItemText, SelectRoot, SelectTrigger, SelectValue, SelectViewport } from '@/Select'

// The popup content parts replaced their `<FocusScope as-child>` and
// `<DismissableLayer as-child>` wrappers with composables, and rebuild what
// each wrapper received from the content's attrs. These tests pin which side
// wins for each wrapper prop (the consumer's attr or the content's own
// value), the order wrapper listeners run in, what reaches the element, and
// that open-state values reach the composables, and count how often the
// attrs are split again on a close.

// Module-level state read by the mocks (not `vi.hoisted`, which breaks under
// the coverage run).
let focusScopes: UseFocusScopeOptions[] = []
let layers: UseDismissableLayerOptions[] = []
let splitCalls = 0
let splitSpecs: unknown[] = []

vi.mock('@/FocusScope/useFocusScope', async (importOriginal) => {
  const mod = await importOriginal<typeof import('@/FocusScope/useFocusScope')>()
  return {
    ...mod,
    useFocusScope: (options: UseFocusScopeOptions) => {
      focusScopes.push(options)
      return mod.useFocusScope(options)
    },
  }
})
vi.mock('@/DismissableLayer/useDismissableLayer', async (importOriginal) => {
  const mod = await importOriginal<typeof import('@/DismissableLayer/useDismissableLayer')>()
  return {
    ...mod,
    useDismissableLayer: (options: UseDismissableLayerOptions) => {
      layers.push(options)
      return mod.useDismissableLayer(options)
    },
  }
})
vi.mock('@/shared/splitWrapperAttrs', async (importOriginal) => {
  const mod = await importOriginal<typeof import('@/shared/splitWrapperAttrs')>()
  return {
    ...mod,
    splitWrapperAttrs: (...args: Parameters<typeof mod.splitWrapperAttrs>) => {
      splitCalls++
      splitSpecs.push(args[1])
      return mod.splitWrapperAttrs(...args)
    },
  }
})

beforeAll(() => {
  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})

type Render = (open: Ref<boolean>, attrs: Record<string, unknown>) => Component

function controlled(open: Ref<boolean>) {
  return { 'open': open.value, 'onUpdate:open': (value: boolean) => open.value = value }
}

// Each family kept mounted while closed, so the composables' getters can be
// read after a close.
const families: Record<string, Render> = {
  Popover: (open, attrs) => defineComponent(() => () => h(PopoverRoot, { ...controlled(open), modal: true, unmountOnHide: false }, () => [
    h(PopoverTrigger, null, () => 'Trigger'),
    h(PopoverContent, attrs, () => [h('button', 'first'), h('button', 'last')]),
  ])),
  DropdownMenu: (open, attrs) => defineComponent(() => () => h(DropdownMenuRoot, { ...controlled(open), unmountOnHide: false }, () => [
    h(DropdownMenuTrigger, null, () => 'Trigger'),
    h(DropdownMenuContent, attrs, () => [h(DropdownMenuItem, null, () => 'a'), h(DropdownMenuItem, null, () => 'b')]),
  ])),
  Select: (open, attrs) => defineComponent(() => () => h(SelectRoot, controlled(open), () => [
    h(SelectTrigger, null, () => h(SelectValue)),
    h(SelectContent, { position: 'popper', bodyLock: false, forceMount: true, ...attrs }, () =>
      h(SelectViewport, null, () => ['a', 'b'].map(value => h(SelectItem, { value }, () => h(SelectItemText, null, () => value))))),
  ])),
  SelectItemAligned: (open, attrs) => defineComponent(() => () => h(SelectRoot, controlled(open), () => [
    h(SelectTrigger, null, () => h(SelectValue)),
    h(SelectContent, { bodyLock: false, forceMount: true, ...attrs }, () =>
      h(SelectViewport, null, () => ['a', 'b'].map(value => h(SelectItem, { value }, () => h(SelectItemText, null, () => value))))),
  ])),
  Dialog: (open, attrs) => defineComponent(() => () => h(DialogRoot, { ...controlled(open), unmountOnHide: false }, () => [
    h(DialogContent, { 'aria-describedby': undefined, ...attrs }, () => [h(DialogTitle, null, () => 'Title'), h('button', 'first'), h('button', 'last')]),
  ])),
  Drawer: (open, attrs) => defineComponent(() => () => h(DrawerRoot, controlled(open), () => [
    h(DrawerPopup, { 'aria-describedby': undefined, 'forceMount': true, ...attrs }, () => [h(DrawerTitle, null, () => 'Title'), h('button', 'first')]),
  ])),
  Combobox: (open, attrs) => defineComponent(() => () => h(ComboboxRoot, { ...controlled(open), unmountOnHide: false }, () => [
    h(ComboboxAnchor, null, () => h(ComboboxInput)),
    h(ComboboxContent, attrs, () => ['a', 'b'].map(value => h(ComboboxItem, { value }, () => value))),
  ])),
}

async function settle() {
  await flushPromises()
  await nextTick()
  await nextTick()
}

async function mountFamily(name: string, attrs: Record<string, unknown> = {}) {
  focusScopes = []
  layers = []
  const open = ref(true)
  const wrapper = mount(families[name](open, { 'data-test': 'x', ...attrs }), { attachTo: document.body })
  await settle()
  const element = document.querySelector('[data-test="x"]') as HTMLElement
  expect(element, `${name} content`).toBeTruthy()
  const focusScope = focusScopes.find(o => o.element.value === element)
  const layer = layers.find(o => toValue(o.element) === element)
  expect(focusScope, `${name} focus scope`).toBeTruthy()
  expect(layer, `${name} layer`).toBeTruthy()
  return { wrapper, open, element, focusScope: focusScope!, layer: layer! }
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('consumer attrs named after a wrapper prop', () => {
  // FocusScope props: the consumer's attr wins over the content's own value.
  it.each(['Popover', 'DropdownMenu', 'Dialog', 'Drawer'])('%s: a consumer `trapped` / `loop` attr configures the focus scope', async (name) => {
    const { wrapper, focusScope } = await mountFamily(name, { trapped: false, loop: false })
    expect(focusScope.trapped!()).toBe(false)
    // A menu content takes `loop` as its own prop, for its items.
    expect(focusScope.loop!()).toBe(name === 'DropdownMenu' ? undefined : false)
    wrapper.unmount()
  })

  it.each(['Popover', 'DropdownMenu', 'Dialog', 'Drawer'])('%s: an empty `trapped` attr (Boolean cast) and a consumer `present` win', async (name) => {
    const { wrapper, focusScope } = await mountFamily(name, { trapped: '', present: false })
    expect(focusScope.trapped!()).toBe(true)
    expect(focusScope.present!()).toBe(false)
    wrapper.unmount()
  })

  it.each(['Popover', 'DropdownMenu', 'Dialog', 'Drawer'])('%s: without consumer attrs, the focus scope follows the content', async (name) => {
    const { wrapper, focusScope } = await mountFamily(name)
    expect(focusScope.trapped!()).toBe(true)
    expect(focusScope.present!()).toBe(true)
    wrapper.unmount()
  })

  // Select's FocusScope bindings come after the content's attrs: its own `present` wins.
  it.each(['Select', 'SelectItemAligned'])('%s: the focus scope keeps its own `present` over a consumer attr', async (name) => {
    const { wrapper, focusScope } = await mountFamily(name, { present: false, trapped: true })
    expect(focusScope.present!()).toBe(true)
    expect(focusScope.trapped!()).toBe(true)
    wrapper.unmount()
  })

  it.each(['Popover', 'DropdownMenu', 'Select', 'Combobox'])('%s: a consumer `exiting` attr reaches the layer, camel or kebab', async (name) => {
    for (const exiting of [{ exiting: true }, { exiting: '' }]) {
      const { wrapper, layer, element } = await mountFamily(name, exiting)
      expect(layer.exiting!()).toBe(true)
      expect(element.hasAttribute('exiting')).toBe(false)
      wrapper.unmount()
      document.body.innerHTML = ''
    }
  })
})

describe('wrapper listener order', () => {
  // The content's own handler runs first where its bindings came first in the merge.
  it.each(['Popover', 'DropdownMenu', 'Dialog', 'Drawer'])('%s: own mount auto-focus handler, then the consumer\'s', async (name) => {
    const calls: string[] = []
    const { wrapper } = await mountFamily(name, {
      onOpenAutoFocus: () => calls.push('own'),
      onMountAutoFocus: () => calls.push('consumer'),
    })
    expect(calls).toEqual(['own', 'consumer'])
    wrapper.unmount()
  })

  // Select's bindings came after the content's attrs: the consumer's handler runs
  // before its own, which prevents the mount auto-focus.
  it.each(['Select', 'SelectItemAligned'])('%s: the consumer\'s mount auto-focus handler, then its own', async (name) => {
    const calls: boolean[] = []
    const { wrapper } = await mountFamily(name, {
      onMountAutoFocus: (event: Event) => calls.push(event.defaultPrevented),
    })
    expect(calls).toEqual([false])
    wrapper.unmount()
  })
})

describe('attrs that are not the wrappers\' reach the element', () => {
  it.each(Object.keys(families))('%s', async (name) => {
    const { wrapper, element } = await mountFamily(name, { class: 'c', style: 'color: red', trapped: false, loop: false })
    expect(element.classList.contains('c')).toBe(true)
    expect(element.style.color).toBe('red')
    for (const attr of ['trapped', 'loop'])
      expect(element.hasAttribute(attr), attr).toBe(false)
    wrapper.unmount()
  })
})

describe('wrapper-only attrs configure their wrapper once and never render', () => {
  it.each(['Dialog', 'Drawer', 'Combobox'])('%s', async (name) => {
    const { wrapper, element, focusScope, layer } = await mountFamily(name, { 'trapped': false, 'loop': false, 'exiting': '', 'aria-label': 'Content' })
    expect(focusScope.trapped!()).toBe(false)
    expect(focusScope.loop!()).toBe(false)
    expect(layer.exiting!()).toBe(true)
    for (const attr of ['trapped', 'loop', 'exiting'])
      expect(element.hasAttribute(attr), attr).toBe(false)
    expect(element.getAttribute('aria-label')).toBe('Content')
    wrapper.unmount()
  })
})

describe('open-state values reach the composables', () => {
  it.each(Object.keys(families))('%s', async (name) => {
    const { wrapper, open, focusScope, layer } = await mountFamily(name)
    expect(layer.present!()).toBe(true)
    open.value = false
    await settle()
    expect(layer.present!() && !layer.exiting?.()).toBe(false)
    if (name === 'Popover' || name === 'DropdownMenu' || name === 'Dialog')
      expect(focusScope.trapped!()).toBe(false)
    open.value = true
    await settle()
    expect(layer.present!()).toBe(true)
    expect(focusScope.present!()).toBe(true)
    wrapper.unmount()
  })
})

describe('a close does not split the attrs again', () => {
  // Values that follow the open state are read live, not merged into the split.
  it.each(['Popover', 'Select', 'SelectItemAligned'])('%s', async (name) => {
    const { wrapper, open } = await mountFamily(name)
    splitCalls = 0
    open.value = false
    await settle()
    expect(splitCalls).toBe(0)
    wrapper.unmount()
  })

  // The layer still merges values that change on a close (the surface's attrs
  // reach the element through its `rest`): only the focus scope is not split again.
  it.each(['Dialog', 'Drawer'])('%s: the focus scope', async (name) => {
    const { wrapper, open } = await mountFamily(name)
    splitSpecs = []
    open.value = false
    await settle()
    expect(splitSpecs.filter(s => s === FOCUS_SCOPE_WRAPPER)).toEqual([])
    wrapper.unmount()
  })

  // The focus scope's split carries the listbox surface's attrs, which a close
  // changes: the layer is split again only for that, not for its own values.
  it('combobox: the layer', async () => {
    const { wrapper, open } = await mountFamily('Combobox')
    splitSpecs = []
    open.value = false
    await settle()
    const count = (spec: unknown) => splitSpecs.filter(s => s === spec).length
    expect(count(DISMISSABLE_LAYER_WRAPPER)).toBe(count(FOCUS_SCOPE_WRAPPER))
    wrapper.unmount()
  })
})

describe('item-aligned select', () => {
  it('calls a consumer `placed` listener and renders the rest of its attrs', async () => {
    const onPlaced = vi.fn()
    const { wrapper, element } = await mountFamily('SelectItemAligned', { onPlaced, class: 'c' })
    await vi.waitFor(() => expect(onPlaced).toHaveBeenCalled())
    expect(element.classList.contains('c')).toBe(true)
    expect(element.getAttribute('data-state')).toBe('open')
    expect(element.getAttribute('role')).toBe('listbox')
    wrapper.unmount()
  })
})
