import type { VNode } from 'vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it, onTestFinished } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { MenubarContent, MenubarItem, MenubarMenu, MenubarPortal, MenubarRoot, MenubarSub, MenubarSubContent, MenubarSubTrigger, MenubarTrigger } from '.'

// The arrow keys follow the visual order: in RTL the next menu and the submenus are on the left.
describe.each([
  { dir: 'ltr', portal: true, next: 'ArrowRight', prev: 'ArrowLeft' },
  { dir: 'rtl', portal: true, next: 'ArrowLeft', prev: 'ArrowRight' },
  { dir: 'ltr', portal: false, next: 'ArrowRight', prev: 'ArrowLeft' },
  { dir: 'rtl', portal: false, next: 'ArrowLeft', prev: 'ArrowRight' },
] as const)('given a Menubar submenu in $dir (portal: $portal), in a real browser', ({ dir, portal, next, prev }) => {
  const active = () => (document.activeElement as HTMLElement).dataset.testid

  /** Opens the submenu of the middle menu with the keyboard. */
  async function openSubmenu() {
    const value = ref('')
    const inPortal = (content: VNode) => portal ? h(MenubarPortal, () => content) : content
    const wrapper = mount(defineComponent({
      setup: () => () => h(MenubarRoot, {
        dir,
        'modelValue': value.value,
        'onUpdate:modelValue': (next: string) => { value.value = next },
      }, () => ['file', 'edit', 'view'].map(menu => h(MenubarMenu, { value: menu }, () => [
        h(MenubarTrigger, { 'data-testid': `${menu}-trigger` }, () => menu),
        inPortal(h(MenubarContent, () => h(MenubarSub, () => [
          h(MenubarSubTrigger, { 'data-testid': `${menu}-subtrigger` }, () => 'Find'),
          inPortal(h(MenubarSubContent, () => [
            h(MenubarItem, { 'data-testid': `${menu}-subitem` }, () => 'Search the web'),
            h(MenubarSub, () => h(MenubarSubTrigger, { 'data-testid': `${menu}-nested-subtrigger` }, () => 'More')),
          ])),
        ]))),
      ]))),
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())

    document.querySelector<HTMLElement>('[data-testid="edit-trigger"]')!.focus()
    await userEvent.keyboard('{Enter}')
    await expect.poll(active).toBe('edit-subtrigger')
    await userEvent.keyboard(`{${next}}`)
    await expect.poll(active).toBe('edit-subitem')
    return value
  }

  it(`opens the next menu with ${next}`, async () => {
    const value = await openSubmenu()
    await userEvent.keyboard(`{${next}}`)
    expect(value.value).toBe('view')
  })

  it.each(['subitem', 'nested-subtrigger'])(`closes only the submenu with ${prev} on the %s`, async (item) => {
    const value = await openSubmenu()
    if (item === 'nested-subtrigger')
      await userEvent.keyboard('{ArrowDown}')
    await expect.poll(active).toBe(`edit-${item}`)

    await userEvent.keyboard(`{${prev}}`)
    expect(value.value).toBe('edit')
    expect(active()).toBe('edit-subtrigger')
    await expect.poll(() => document.querySelector('[data-testid="edit-subitem"]')).toBeNull()
  })

  it(`stays in the menu with ${next} on a nested submenu trigger`, async () => {
    const value = await openSubmenu()
    await userEvent.keyboard(`{ArrowDown}{${next}}`)
    expect(value.value).toBe('edit')
  })
})
