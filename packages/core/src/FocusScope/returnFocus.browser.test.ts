import type { VNode } from 'vue'
import { mount } from '@vue/test-utils'
import { expect, it, onTestFinished } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h } from 'vue'
import { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxPortal, ComboboxRoot, ComboboxTrigger } from '@/Combobox'
import { DrawerPopup, DrawerPortal, DrawerRoot, DrawerTitle, DrawerTrigger } from '@/Drawer'
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from '@/DropdownMenu'
import { MenubarContent, MenubarItem, MenubarMenu, MenubarPortal, MenubarRoot, MenubarTrigger } from '@/Menubar'
import { NavigationMenuContent, NavigationMenuItem, NavigationMenuList, NavigationMenuRoot, NavigationMenuTrigger } from '@/NavigationMenu'
import { PopoverClose, PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from '@/Popover'

// The bottom of the container is reserved with `scroll-padding-bottom` (a fixed bar), and the
// trigger reaches into it: focusing the trigger without `preventScroll` scrolls the container.
const trigger = { 'data-testid': 'trigger', 'style': 'display: block; height: 60px;' }
const content = { 'data-testid': 'content' }

function popover(modal: boolean) {
  return () => h(PopoverRoot, { modal }, () => [
    h(PopoverTrigger, trigger, () => 'trigger'),
    h(PopoverPortal, () => h(PopoverContent, content, () => h(PopoverClose, () => 'Close'))),
  ])
}
function drawer(modal: boolean) {
  return () => h(DrawerRoot, { modal }, () => [
    h(DrawerTrigger, trigger, () => 'trigger'),
    h(DrawerPortal, () => h(DrawerPopup, { ...content, 'aria-describedby': undefined }, () => [h(DrawerTitle, () => 'Title'), h('button', 'Button')])),
  ])
}

const cases: Record<string, () => VNode> = {
  'Popover': popover(false),
  'modal Popover': popover(true),
  'Drawer': drawer(true),
  'non-modal Drawer': drawer(false),
  'DropdownMenu': () => h(DropdownMenuRoot, () => [
    h(DropdownMenuTrigger, trigger, () => 'trigger'),
    h(DropdownMenuPortal, () => h(DropdownMenuContent, content, () => h(DropdownMenuItem, () => 'Item'))),
  ]),
  'Menubar': () => h(MenubarRoot, () => h(MenubarMenu, { value: 'a' }, () => [
    h(MenubarTrigger, trigger, () => 'trigger'),
    h(MenubarPortal, () => h(MenubarContent, content, () => h(MenubarItem, () => 'Item'))),
  ])),
  'NavigationMenu': () => h(NavigationMenuRoot, () => h(NavigationMenuList, () => h(NavigationMenuItem, { value: 'a' }, () => [
    h(NavigationMenuTrigger, trigger, () => 'trigger'),
    h(NavigationMenuContent, content, () => h('button', 'Link')),
  ]))),
  'Combobox': () => h(ComboboxRoot, () => [
    h(ComboboxAnchor, () => h(ComboboxTrigger, { ...trigger, tabindex: 0 }, () => 'trigger')),
    h(ComboboxPortal, () => h(ComboboxContent, content, () => h(ComboboxInput))),
  ]),
}

it.each(Object.keys(cases))('%s returns focus to its trigger without scrolling', async (name) => {
  const wrapper = mount({
    render: () => h('div', { 'data-testid': 'scroller', 'style': 'height: 300px; overflow: auto; scroll-padding-bottom: 100px;' }, [
      h('div', { style: 'height: 170px' }),
      cases[name](),
      h('div', { style: 'height: 1000px' }),
    ]),
  }, { attachTo: document.body })
  onTestFinished(() => wrapper.unmount())
  const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)

  get('trigger')!.focus({ preventScroll: true })
  await userEvent.keyboard('{Enter}')
  await expect.poll(() => get('content')).not.toBeNull()
  if (name === 'NavigationMenu')
    get('content')!.querySelector('button')!.focus({ preventScroll: true })
  await expect.poll(() => get('content')?.contains(document.activeElement)).toBe(true)
  get('scroller')!.scrollTop = 0

  await userEvent.keyboard('{Escape}')
  await expect.poll(() => document.activeElement).toBe(get('trigger'))
  expect(get('scroller')!.scrollTop).toBe(0)
})
