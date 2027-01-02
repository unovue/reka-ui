import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxPortal, ComboboxRoot, ComboboxTrigger, ComboboxViewport } from '@/Combobox'
import { ContextMenuContent, ContextMenuItem, ContextMenuPortal, ContextMenuRoot, ContextMenuTrigger } from '@/ContextMenu'
import { DialogClose, DialogContent, DialogPortal, DialogRoot, DialogTitle, DialogTrigger } from '@/Dialog'
import { DrawerClose, DrawerPopup, DrawerPortal, DrawerRoot, DrawerTitle, DrawerTrigger } from '@/Drawer'
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from '@/DropdownMenu'
import { MenubarContent, MenubarItem, MenubarMenu, MenubarPortal, MenubarRoot, MenubarTrigger } from '@/Menubar'
import { SelectContent, SelectItem, SelectItemText, SelectPortal, SelectRoot, SelectTrigger, SelectViewport } from '@/Select'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from '.'

type ClosingLayer = 'menu' | 'contextMenu' | 'select' | 'dialog' | 'drawer' | 'combobox' | 'menubar'

interface FixtureOptions {
  /** Keep the menu or context menu mounted while closed. */
  keepMenuMounted?: boolean
  /** The menu's own `closeAutoFocus` handler moves focus to the button outside. */
  menuFocusesOutside?: boolean
}

let cleanup: (() => void) | undefined

function mountPopoverOpenedBy(layer: ClosingLayer, options: FixtureOptions = {}) {
  const open = ref(false)
  const show = () => {
    open.value = true
  }

  // The closing layer is still on screen, and only returns focus, some time after the popover has mounted.
  const style = document.createElement('style')
  style.textContent = `
    @keyframes layer-out { from { opacity: 1 } to { opacity: 0 } }
    [data-testid="menu"][data-state="closed"],
    [data-testid="drawer"][data-state="closed"] { animation: layer-out 300ms linear; }
    /* Long enough to reach another item while the content is still closing, also on a slow machine. */
    [data-testid="listbox"][data-state="closed"] { animation: layer-out 1000ms linear; }
  `
  document.head.appendChild(style)

  const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)

  const layers = {
    menu: () => h(DropdownMenuRoot, { unmountOnHide: !options.keepMenuMounted }, () => [
      h(DropdownMenuTrigger, { 'data-testid': 'trigger' }, () => 'Menu'),
      h(DropdownMenuPortal, null, () => h(DropdownMenuContent, {
        'data-testid': 'menu',
        'onCloseAutoFocus': (event: Event) => {
          if (!options.menuFocusesOutside)
            return
          event.preventDefault()
          get('outside')!.focus()
        },
      }, () => h(DropdownMenuItem, { 'data-testid': 'item', 'onSelect': show }, () => 'Details'))),
    ]),
    contextMenu: () => h(ContextMenuRoot, { unmountOnHide: !options.keepMenuMounted }, () => [
      h(ContextMenuTrigger, { 'as': 'button', 'data-testid': 'trigger' }, () => 'Context menu'),
      h(ContextMenuPortal, null, () => h(ContextMenuContent, { 'data-testid': 'menu' }, () =>
        h(ContextMenuItem, { 'data-testid': 'item', 'onSelect': show }, () => 'Details'))),
    ]),
    menubar: () => h(MenubarRoot, null, () => h(MenubarMenu, { unmountOnHide: !options.keepMenuMounted }, () => [
      h(MenubarTrigger, { 'data-testid': 'trigger' }, () => 'Menubar'),
      h(MenubarPortal, null, () => h(MenubarContent, { 'data-testid': 'menu' }, () =>
        h(MenubarItem, { 'data-testid': 'item', 'onSelect': show }, () => 'Details'))),
    ])),
    select: () => h(SelectRoot, { 'onUpdate:modelValue': show }, () => [
      h(SelectTrigger, { 'data-testid': 'trigger' }, () => 'Select'),
      h(SelectPortal, null, () => h(SelectContent, { 'position': 'popper', 'data-testid': 'listbox' }, () =>
        h(SelectViewport, null, () => [
          h(SelectItem, { 'value': 'a', 'data-testid': 'item' }, () => h(SelectItemText, null, () => 'A')),
          h(SelectItem, { 'value': 'b', 'data-testid': 'other-item' }, () => h(SelectItemText, null, () => 'B')),
        ]))),
    ]),
    combobox: () => h(ComboboxRoot, { 'onUpdate:modelValue': show }, () => [
      h(ComboboxAnchor, null, () => h(ComboboxTrigger, { 'data-testid': 'trigger' }, () => 'Combobox')),
      h(ComboboxPortal, null, () => h(ComboboxContent, { 'position': 'popper', 'data-testid': 'listbox' }, () => [
        h(ComboboxInput),
        h(ComboboxViewport, null, () => h(ComboboxItem, { 'value': 'a', 'data-testid': 'item' }, () => 'A')),
      ])),
    ]),
    dialog: () => h(DialogRoot, null, () => [
      h(DialogTrigger, { 'data-testid': 'trigger' }, () => 'Dialog'),
      h(DialogPortal, null, () => h(DialogContent, { 'aria-describedby': undefined }, () => [
        h(DialogTitle, null, () => 'Title'),
        h(DialogClose, { 'data-testid': 'item', 'onClick': show }, () => 'Done'),
      ])),
    ]),
    drawer: () => h(DrawerRoot, null, () => [
      h(DrawerTrigger, { 'data-testid': 'trigger' }, () => 'Drawer'),
      h(DrawerPortal, null, () => h(DrawerPopup, { 'data-testid': 'drawer', 'aria-describedby': undefined }, () => [
        h(DrawerTitle, null, () => 'Title'),
        h(DrawerClose, { 'data-testid': 'item', 'onClick': show }, () => 'Done'),
      ])),
    ]),
  }

  const Fixture = defineComponent({
    setup: () => () => h('div', { style: 'padding: 100px;' }, [
      layers[layer](),
      h('button', { 'data-testid': 'outside' }, 'Outside'),
      h(PopoverRoot, {
        'open': open.value,
        'onUpdate:open': (value: boolean) => {
          open.value = value
        },
      }, () => [
        h(PopoverTrigger, null, () => 'Popover'),
        // Nothing focusable inside, so focus stays outside the popover.
        h(PopoverPortal, null, () => h(PopoverContent, { 'data-testid': 'popover', 'side': 'right' }, () => 'Text only')),
      ]),
    ]),
  })
  const wrapper = mount(Fixture, { attachTo: document.body })
  cleanup = () => {
    wrapper.unmount()
    style.remove()
  }

  // A layer kept mounted while closed stays in the document, hidden.
  const isItemShown = () => get('item')?.checkVisibility() ?? false

  async function pickItem() {
    if (layer === 'contextMenu') {
      // The focus to return to. The event alone, as from the menu key: a right press would
      // take focus off the button again in WebKit.
      get('trigger')!.focus()
      get('trigger')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 150, clientY: 120 }))
    }
    else {
      await userEvent.click(get('trigger')!)
    }
    await expect.poll(isItemShown).toBe(true)
    await userEvent.click(get('item')!)
  }

  /** Waits until the layer is gone and focus has arrived on one of `targets`. */
  async function layerClosed(...targets: string[]) {
    // Longer than the default: the exit animation alone takes up to a second.
    await expect.poll(isItemShown, { timeout: 5000 }).toBe(false)
    await expect.poll(() => targets.some(id => get(id) === document.activeElement)).toBe(true)
    // A layer handles a `focusin` two ticks after it arrives.
    await new Promise(resolve => setTimeout(resolve))
  }

  async function openFromLayer() {
    await pickItem()
    // The popover keeps the focus it took on open, unless the layer gives it back later.
    await layerClosed('trigger', 'popover')
  }

  return { get, open, pickItem, layerClosed, openFromLayer }
}

describe('given a Popover opened by a layer that closes, in a real browser', () => {
  afterEach(() => {
    cleanup?.()
    cleanup = undefined
  })

  it.each<[string, ClosingLayer, FixtureOptions?]>([
    ['a DropdownMenu item', 'menu'],
    ['an item of a DropdownMenu kept mounted', 'menu', { keepMenuMounted: true }],
    ['a Select value change', 'select'],
    ['a Combobox with its input in the content', 'combobox'],
    ['a DialogClose click', 'dialog'],
    ['an item of a ContextMenu kept mounted', 'contextMenu', { keepMenuMounted: true }],
    ['a DrawerClose click', 'drawer'],
    ['a Menubar item', 'menubar'],
    ['an item of a Menubar kept mounted', 'menubar', { keepMenuMounted: true }],
  ])('stays open when opened by %s', async (_, layer, options) => {
    const { get, open, openFromLayer } = mountPopoverOpenedBy(layer, options)

    await openFromLayer()

    expect(open.value).toBe(true)
    expect(get('popover')).not.toBeNull()
  })

  it('stays open when the pointer moves to another item of the closing Select', async () => {
    const { get, open, pickItem, layerClosed } = mountPopoverOpenedBy('select')

    await pickItem()
    await userEvent.hover(get('other-item')!)
    await layerClosed('trigger', 'popover')

    expect(open.value).toBe(true)
    expect(get('popover')).not.toBeNull()
  })

  it('still closes when a `closeAutoFocus` handler moves the focus outside', async () => {
    const { open, pickItem, layerClosed } = mountPopoverOpenedBy('menu', { menuFocusesOutside: true })

    await pickItem()
    await layerClosed('outside')

    await expect.poll(() => open.value).toBe(false)
  })

  it('still closes when the focus moves into a closed Combobox content that stays visible', async () => {
    const open = ref(true)
    const Fixture = defineComponent({
      setup: () => () => h('div', { style: 'padding: 100px;' }, [
        // Shown all the time, as a command palette is.
        h(ComboboxRoot, { open: false }, () => h(ComboboxContent, { forceMount: true }, () => [
          h(ComboboxInput, { 'data-testid': 'palette-input' }),
          h(ComboboxViewport, null, () => h(ComboboxItem, { value: 'a' }, () => 'A')),
        ])),
        h(PopoverRoot, {
          'open': open.value,
          'onUpdate:open': (value: boolean) => {
            open.value = value
          },
        }, () => [
          h(PopoverTrigger, null, () => 'Popover'),
          h(PopoverPortal, null, () => h(PopoverContent, { 'data-testid': 'popover', 'side': 'right' }, () => 'Text only')),
        ]),
      ]),
    })
    const wrapper = mount(Fixture, { attachTo: document.body })
    cleanup = () => wrapper.unmount()
    const input = () => document.querySelector<HTMLInputElement>('[data-testid="palette-input"]')
    await expect.poll(() => document.querySelector('[data-testid="popover"]')).not.toBeNull()
    // The popover takes focus and starts listening a tick after it mounts.
    await new Promise(resolve => setTimeout(resolve, 100))
    expect(input()!.checkVisibility()).toBe(true)
    // The force-mounted content focused its input on mount, so move into the popover first.
    const popover = document.querySelector<HTMLElement>('[data-testid="popover"]')!
    popover.focus()
    expect(document.activeElement).toBe(popover)
    expect(open.value).toBe(true)

    input()!.focus()

    expect(document.activeElement).toBe(input())
    await expect.poll(() => open.value).toBe(false)
  })

  it('still closes when the focus then moves to an element outside', async () => {
    const { get, open, openFromLayer } = mountPopoverOpenedBy('menu')
    await openFromLayer()
    // Changes nothing while the popover is open: this case is only about closing it.
    open.value = true
    await expect.poll(() => get('popover')).not.toBeNull()

    get('outside')!.focus()

    await expect.poll(() => open.value).toBe(false)
  })
})
