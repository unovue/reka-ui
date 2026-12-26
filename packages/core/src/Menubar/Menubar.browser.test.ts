import type { VNode } from 'vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it, onTestFinished } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { MenubarContent, MenubarItem, MenubarMenu, MenubarPortal, MenubarRoot, MenubarSub, MenubarSubContent, MenubarSubTrigger, MenubarTrigger } from '.'

// The arrow keys follow the visual order: in RTL the next menu and the submenus are on the left.
describe.each([
  { dir: 'ltr', portal: true },
  { dir: 'rtl', portal: true },
  { dir: 'ltr', portal: false },
  { dir: 'rtl', portal: false },
] as const)('given a Menubar submenu in $dir (portal: $portal), in a real browser', ({ dir, portal }) => {
  const [next, prev] = dir === 'ltr' ? ['ArrowRight', 'ArrowLeft'] : ['ArrowLeft', 'ArrowRight']
  const active = () => (document.activeElement as HTMLElement).dataset.testid

  async function openSubmenu() {
    const value = ref('')
    const inPortal = (content: VNode) => portal ? h(MenubarPortal, () => content) : content
    const wrapper = mount(defineComponent(() => () => h(MenubarRoot, {
      dir,
      'modelValue': value.value,
      'onUpdate:modelValue': (menu: string) => { value.value = menu },
    }, () => ['file', 'edit', 'view'].map(menu => h(MenubarMenu, { value: menu }, () => [
      h(MenubarTrigger, { 'data-testid': `${menu}-trigger` }, () => menu),
      inPortal(h(MenubarContent, () => h(MenubarSub, () => [
        h(MenubarSubTrigger, { 'data-testid': `${menu}-subtrigger` }, () => 'Find'),
        inPortal(h(MenubarSubContent, () => h(MenubarItem, { 'data-testid': `${menu}-subitem` }, () => 'Search'))),
      ]))),
    ])))), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())

    // Vue ignores an event fired in the same millisecond its listener was attached.
    await new Promise(resolve => setTimeout(resolve, 20))
    document.querySelector<HTMLElement>('[data-testid="edit-trigger"]')!.focus()
    await userEvent.keyboard('{Enter}')
    await expect.poll(active).toBe('edit-subtrigger')
    await userEvent.keyboard(`{${next}}`)
    await expect.poll(active).toBe('edit-subitem')
    return value
  }

  it('opens the next menu with the key that points to it', async () => {
    const value = await openSubmenu()
    await userEvent.keyboard(`{${next}}`)
    expect(value.value).toBe('view')
  })

  it('closes only the submenu with the opposite key', async () => {
    const value = await openSubmenu()
    await userEvent.keyboard(`{${prev}}`)
    expect(value.value).toBe('edit')
    await expect.poll(active).toBe('edit-subtrigger')
  })
})
