import type { VueWrapper } from '@vue/test-utils'
import type { VNode } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h } from 'vue'
import { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxPortal, ComboboxRoot, ComboboxTrigger } from '@/Combobox'
import { DrawerClose, DrawerContent, DrawerPortal, DrawerRoot, DrawerTitle, DrawerTrigger } from '@/Drawer'
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from '@/DropdownMenu'
import { MenubarContent, MenubarItem, MenubarMenu, MenubarPortal, MenubarRoot, MenubarTrigger } from '@/Menubar'
import { NavigationMenuContent, NavigationMenuItem, NavigationMenuList, NavigationMenuRoot, NavigationMenuTrigger } from '@/NavigationMenu'
import { PopoverClose, PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from '@/Popover'
import { SelectContent, SelectItem, SelectPortal, SelectRoot, SelectTrigger, SelectViewport } from '@/Select'

// A scroll container whose bottom edge sits under a fixed bar (a chat composer, a toolbar)
// reserves it with `scroll-padding-bottom`. A trigger may reach into that strip: giving focus
// back to it on close must not scroll the container, as `FocusScope` and `Dialog` do not.

const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const isFocusWithin = (id: string) => !!get(id)?.contains(document.activeElement)
const focused = () => document.activeElement?.getAttribute('data-testid') ?? document.activeElement?.tagName
async function settle() {
  await new Promise(resolve => setTimeout(resolve, 20))
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
}

const trigger = { 'data-testid': 'trigger', 'style': 'display: block; height: 60px;' }
const content = { 'data-testid': 'content' }

function popover(modal: boolean, unmountOnHide: boolean) {
  return h(PopoverRoot, { modal, unmountOnHide }, () => [
    h(PopoverTrigger, trigger, () => 'trigger'),
    h(PopoverPortal, null, () => h(PopoverContent, content, () => h(PopoverClose, null, () => 'Close'))),
  ])
}

function drawer(modal: boolean, unmountOnHide: boolean) {
  return h(DrawerRoot, { modal }, () => [
    h(DrawerTrigger, trigger, () => 'trigger'),
    h(DrawerPortal, null, () => h(DrawerContent, { ...content, 'aria-describedby': undefined, 'forceMount': !unmountOnHide }, () => [
      h(DrawerTitle, null, () => 'Title'),
      h(DrawerClose, null, () => 'Close'),
    ])),
  ])
}

const COMPONENTS: Record<string, (unmountOnHide: boolean) => VNode> = {
  'Popover': unmountOnHide => popover(false, unmountOnHide),
  'modal Popover': unmountOnHide => popover(true, unmountOnHide),
  'DropdownMenu': unmountOnHide => h(DropdownMenuRoot, { unmountOnHide }, () => [
    h(DropdownMenuTrigger, trigger, () => 'trigger'),
    h(DropdownMenuPortal, null, () => h(DropdownMenuContent, content, () => h(DropdownMenuItem, null, () => 'Item'))),
  ]),
  'Menubar': unmountOnHide => h(MenubarRoot, { unmountOnHide }, () => h(MenubarMenu, { value: 'menu' }, () => [
    h(MenubarTrigger, trigger, () => 'trigger'),
    h(MenubarPortal, null, () => h(MenubarContent, content, () => h(MenubarItem, null, () => 'Item'))),
  ])),
  'Combobox': unmountOnHide => h(ComboboxRoot, { unmountOnHide }, () => [
    h(ComboboxAnchor, null, () => h(ComboboxTrigger, trigger, () => 'trigger')),
    h(ComboboxPortal, null, () => h(ComboboxContent, { ...content, position: 'popper' }, () => [
      h(ComboboxInput),
      h(ComboboxItem, { value: 'item' }, () => 'Item'),
    ])),
  ]),
  'Drawer': unmountOnHide => drawer(true, unmountOnHide),
  'non-modal Drawer': unmountOnHide => drawer(false, unmountOnHide),
  'NavigationMenu': unmountOnHide => h(NavigationMenuRoot, { unmountOnHide }, () => h(NavigationMenuList, null, () => h(NavigationMenuItem, { value: 'item' }, () => [
    h(NavigationMenuTrigger, trigger, () => 'trigger'),
    h(NavigationMenuContent, { ...content, style: 'position: fixed; top: 0;' }, () => h('button', 'Action')),
  ]))),
}

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

describe('given a trigger partly under a scroll container\'s scroll padding', () => {
  function setup(render: () => VNode) {
    wrapper = mount(defineComponent({
      setup: () => () => h('div', { 'data-testid': 'scroller', 'style': 'height: 300px; overflow: auto; scroll-padding-bottom: 100px;' }, [
        h('div', { style: 'height: 1000px;' }),
        render(),
        h('div', { style: 'height: 1000px;' }),
      ]),
    }), { attachTo: document.body })
    // Put the trigger at 170 to 230px of the 300px viewport: its lower part is in the padded strip.
    const scroller = get('scroller')!
    scroller.scrollTop += get('trigger')!.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 170
    get('trigger')!.focus({ preventScroll: true })
    return { scroller, scrollTop: scroller.scrollTop }
  }

  async function openAndClose(name: string) {
    await userEvent.keyboard('{Enter}')
    // A NavigationMenu leaves focus on its trigger when it opens.
    if (name === 'NavigationMenu') {
      await expect.poll(() => !!get('content')).toBe(true)
      get('content')!.querySelector('button')!.focus()
    }
    await expect.poll(() => isFocusWithin('content')).toBe(true)
    await settle()
    await userEvent.keyboard('{Escape}')
    await expect.poll(focused).toBe('trigger')
    await settle()
  }

  it.each(Object.keys(COMPONENTS).flatMap(name => [false, true].map(keepMounted => ({ name, keepMounted }))))('$name (kept mounted: $keepMounted): returns focus without scrolling the container', async ({ name, keepMounted }) => {
    const { scroller, scrollTop } = setup(() => COMPONENTS[name](!keepMounted))
    await openAndClose(name)
    expect(scroller.scrollTop).toBe(scrollTop)
  })

  it('returns focus without scrolling the container for Select, which has no kept-mounted mode', async () => {
    const { scroller, scrollTop } = setup(() => h(SelectRoot, null, () => [
      h(SelectTrigger, trigger, () => 'trigger'),
      h(SelectPortal, null, () => h(SelectContent, { ...content, position: 'popper' }, () => h(SelectViewport, null, () => h(SelectItem, { value: 'item' }, () => 'Item')))),
    ]))
    await openAndClose('Select')
    expect(scroller.scrollTop).toBe(scrollTop)
  })
})
