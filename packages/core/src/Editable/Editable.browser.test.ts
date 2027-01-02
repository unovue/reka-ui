import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from '@/DropdownMenu'
import { EditableArea, EditableInput, EditablePreview, EditableRoot } from '.'

let cleanup: (() => void) | undefined

describe('given an Editable being edited, in a real browser', () => {
  afterEach(() => {
    cleanup?.()
    cleanup = undefined
  })

  it('submits on blur when a closing menu gives focus back outside of it', async () => {
    const menuOpen = ref(false)
    const onSubmit = vi.fn()
    const Fixture = defineComponent({
      setup: () => () => h('div', { style: 'padding: 100px;' }, [
        h(EditableRoot, { submitMode: 'blur', startWithEditMode: true, defaultValue: 'Name', onSubmit }, () =>
          h(EditableArea, null, () => [h(EditablePreview), h(EditableInput, { 'data-testid': 'input' })])),
        // Controlled, so that it opens without a press outside the Editable.
        h(DropdownMenuRoot, {
          'open': menuOpen.value,
          'onUpdate:open': (value: boolean) => {
            menuOpen.value = value
          },
        }, () => [
          h(DropdownMenuTrigger, { 'data-testid': 'trigger' }, () => 'Menu'),
          h(DropdownMenuPortal, null, () => h(DropdownMenuContent, { 'data-testid': 'menu' }, () =>
            h(DropdownMenuItem, null, () => 'Item'))),
        ]),
      ]),
    })
    const wrapper = mount(Fixture, { attachTo: document.body })
    cleanup = () => wrapper.unmount()
    const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
    await expect.poll(() => document.activeElement).toBe(get('input'))

    menuOpen.value = true
    await expect.poll(() => get('menu')?.contains(document.activeElement)).toBe(true)
    expect(onSubmit).not.toHaveBeenCalled()

    await userEvent.keyboard('{Escape}')

    await expect.poll(() => document.activeElement).toBe(get('trigger'))
    await expect.poll(() => onSubmit).toHaveBeenCalledTimes(1)
  })
})
