import type { VNode } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, onMounted, ref } from 'vue'
import { DropdownMenuContent, DropdownMenuFilter, DropdownMenuItem, DropdownMenuRoot, DropdownMenuTrigger } from '@/DropdownMenu'
import { PopoverContent, PopoverRoot, PopoverTrigger } from '@/Popover'
import { ToastProvider, ToastRoot, ToastTitle, ToastViewport } from '@/Toast'
import { TooltipContent, TooltipProvider, TooltipRoot, TooltipTrigger } from '@/Tooltip'

// Needs a real browser: a modal `<dialog>` closes as the default action of a
// trusted Escape `keydown`, which jsdom does not implement.
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.querySelector<T>(`[data-testid="${id}"]`)

function mountInNativeDialog(content: () => VNode) {
  return mount(defineComponent({
    setup() {
      const dialog = ref<HTMLDialogElement>()
      onMounted(() => dialog.value!.showModal())
      return () => h('dialog', { 'ref': dialog, 'data-testid': 'dialog' }, [content()])
    },
  }), { attachTo: document.body })
}

const isDialogOpen = () => get<HTMLDialogElement>('dialog')!.open

describe('escape on a layer inside a native modal dialog, in a real browser', () => {
  let wrapper: ReturnType<typeof mount> | undefined

  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
  })

  it('closes the popover on the first Escape and the dialog on the second', async () => {
    wrapper = mountInNativeDialog(() => h(PopoverRoot, { defaultOpen: true }, () => [
      h(PopoverTrigger, () => 'Open popover'),
      h(PopoverContent, { 'data-testid': 'popover' }, () => h('button', 'Inside')),
    ]))
    await expect.poll(() => get('popover')).not.toBeNull()

    await userEvent.keyboard('{Escape}')
    await expect.poll(() => get('popover')).toBeNull()
    expect(isDialogOpen()).toBe(true)

    await userEvent.keyboard('{Escape}')
    await expect.poll(isDialogOpen).toBe(false)
  })

  it('closes the tooltip on the first Escape and the dialog on the second', async () => {
    wrapper = mountInNativeDialog(() => h(TooltipProvider, () => h(TooltipRoot, { defaultOpen: true }, () => [
      h(TooltipTrigger, () => 'Trigger'),
      h(TooltipContent, { 'data-testid': 'tooltip' }, () => 'Tip'),
    ])))
    await expect.poll(() => get('tooltip')).not.toBeNull()

    await userEvent.keyboard('{Escape}')
    await expect.poll(() => get('tooltip')).toBeNull()
    expect(isDialogOpen()).toBe(true)

    await userEvent.keyboard('{Escape}')
    await expect.poll(isDialogOpen).toBe(false)
  })

  it('clears the menu filter, then closes the menu, then the dialog', async () => {
    const filter = ref('')
    wrapper = mountInNativeDialog(() => h(DropdownMenuRoot, { defaultOpen: true }, () => [
      h(DropdownMenuTrigger, () => 'Open menu'),
      h(DropdownMenuContent, { 'data-testid': 'menu' }, () => [
        h(DropdownMenuFilter, { 'data-testid': 'filter', 'modelValue': filter.value, 'onUpdate:modelValue': (value: string) => filter.value = value }),
        h(DropdownMenuItem, () => 'Apple'),
      ]),
    ]))
    await expect.poll(() => get('filter')).not.toBeNull()
    get('filter')!.focus()
    await userEvent.keyboard('app')
    expect(filter.value).toBe('app')

    await userEvent.keyboard('{Escape}')
    await nextTick()
    expect(filter.value).toBe('')
    expect(get('menu')).not.toBeNull()
    expect(isDialogOpen()).toBe(true)

    await userEvent.keyboard('{Escape}')
    await expect.poll(() => get('menu')).toBeNull()
    expect(isDialogOpen()).toBe(true)

    await userEvent.keyboard('{Escape}')
    await expect.poll(isDialogOpen).toBe(false)
  })

  it('closes the focused toast on the first Escape and the dialog on the second', async () => {
    const open = ref(true)
    wrapper = mountInNativeDialog(() => h(ToastProvider, { duration: 100000 }, () => [
      h(ToastRoot, { 'data-testid': 'toast', 'open': open.value, 'onUpdate:open': (value: boolean) => open.value = value }, () => h(ToastTitle, () => 'Saved')),
      h(ToastViewport),
    ]))
    await expect.poll(() => get('toast')).not.toBeNull()
    get('toast')!.focus()

    await userEvent.keyboard('{Escape}')
    await expect.poll(() => open.value).toBe(false)
    expect(isDialogOpen()).toBe(true)

    await userEvent.keyboard('{Escape}')
    await expect.poll(isDialogOpen).toBe(false)
  })

  it('leaves the Escape to the dialog while the focused toast is closed and kept mounted', async () => {
    wrapper = mountInNativeDialog(() => h(ToastProvider, { duration: 100000 }, () => [
      h(ToastRoot, { 'data-testid': 'toast', 'open': false, 'forceMount': true }, () => h(ToastTitle, () => 'Saved')),
      h(ToastViewport),
    ]))
    await expect.poll(() => get('toast')).not.toBeNull()
    get('toast')!.focus()
    expect(document.activeElement).toBe(get('toast'))

    await userEvent.keyboard('{Escape}')
    await expect.poll(isDialogOpen).toBe(false)
  })

  it.each([
    { name: 'closed', props: {} },
    { name: 'closed and kept mounted', props: { unmountOnHide: false } },
  ])('leaves the Escape to the dialog while the popover is $name', async ({ props }) => {
    wrapper = mountInNativeDialog(() => h(PopoverRoot, props, () => [
      h(PopoverTrigger, { 'data-testid': 'trigger' }, () => 'Open popover'),
      h(PopoverContent, { 'data-testid': 'popover' }, () => 'Content'),
    ]))
    await nextTick()
    get('trigger')!.focus()

    await userEvent.keyboard('{Escape}')
    await expect.poll(isDialogOpen).toBe(false)
  })
})
