import { mount } from '@vue/test-utils'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref } from 'vue'
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from '@/DropdownMenu'
import { isMacWebKit } from '@/test/browser'
import { EditableArea, EditableCancelTrigger, EditableEditTrigger, EditableInput, EditablePreview, EditableRoot, EditableSubmitTrigger } from '.'

describe('given an Editable with submitMode "blur", in a real browser', () => {
  // The click focuses the outside button, which macOS WebKit doesn't do: see `isMacWebKit`.
  it.skipIf(isMacWebKit)('a cancelled outside click runs beforeUpdate:modelValue once and keeps edit mode', async () => {
    const onBeforeUpdate = vi.fn((_value: string, details: { cancel: () => void }) => details.cancel())
    const wrapper = mount(defineComponent({
      setup: () => () => [
        h(EditableRoot, { 'submitMode': 'blur', 'startWithEditMode': true, 'onBeforeUpdate:modelValue': onBeforeUpdate }, () =>
          h(EditableArea, () => [h(EditablePreview), h(EditableInput)])),
        h('button', { type: 'button' }, 'Outside'),
      ],
    }), { attachTo: document.body })
    const input = wrapper.get('input').element as HTMLInputElement
    const outside = wrapper.get('button').element

    await userEvent.type(input, 'b')
    await userEvent.click(outside)

    // Both the press and the focus move have been dispatched by now.
    await expect.poll(() => document.activeElement).toBe(outside)
    await new Promise(resolve => setTimeout(resolve, 50))
    expect(onBeforeUpdate).toHaveBeenCalledTimes(1)
    expect(input.hidden).toBe(false)
    wrapper.unmount()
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
    onTestFinished(() => wrapper.unmount())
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

describe('focus once an edit ends, in a real browser', () => {
  function setup(props: Record<string, unknown> = {}, withEditTrigger = true) {
    const wrapper = mount(defineComponent({
      setup: () => () => [
        h(EditableRoot, { defaultValue: 'Hello', submitMode: 'both', ...props }, () => [
          h(EditableArea, () => [h(EditablePreview, { 'data-testid': 'preview' }), h(EditableInput)]),
          withEditTrigger && h(EditableEditTrigger, { 'data-testid': 'edit' }),
          h(EditableSubmitTrigger, { 'data-testid': 'submit' }),
          h(EditableCancelTrigger, { 'data-testid': 'cancel' }),
        ]),
        h('button', { 'data-testid': 'outside' }, 'Outside'),
        h('p', { 'data-testid': 'text' }, 'Some text'),
      ],
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())
    const get = (id: string) => wrapper.get<HTMLElement>(`[data-testid="${id}"]`).element
    return { get, input: wrapper.get('input').element, focused: () => document.activeElement }
  }

  it.each(['{Escape}', '{Enter}', 'submit', 'cancel'])('returns to the edit trigger after %s', async (end) => {
    const { get, input, focused } = setup({ activationMode: 'none' })
    get('edit').focus()
    await userEvent.keyboard('{Enter}')
    await expect.poll(focused).toBe(input)
    await (end.startsWith('{') ? userEvent.keyboard(end) : userEvent.click(get(end)))
    await expect.poll(focused).toBe(get('edit'))
    expect(input.hidden).toBe(true)
  })

  it.each(['input', 'submit', 'cancel'])('does not start a new edit while Enter is held on the %s', async (id) => {
    const { get, input, focused } = setup({ activationMode: 'none' })
    get('edit').focus()
    await userEvent.keyboard('{Enter}')
    await expect.poll(focused).toBe(input)
    if (id !== 'input')
      get(id).focus()
    await userEvent.keyboard('{Enter>4}')
    expect(focused()).toBe(get('edit'))
    expect(input.hidden).toBe(true)
    await userEvent.keyboard('{/Enter}')
    expect(input.hidden).toBe(true)

    // A new press does.
    await userEvent.keyboard('{Enter}')
    await expect.poll(focused).toBe(input)
  })

  it('returns to a preview that is only rendered between edits', async () => {
    const wrapper = mount(defineComponent({
      setup: () => () => h(EditableRoot, { defaultValue: 'Hello' }, {
        default: ({ isEditing }: { isEditing: boolean }) => h(EditableArea, () => [
          isEditing ? null : h(EditablePreview, { 'data-testid': 'preview' }),
          h(EditableInput),
        ]),
      }),
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())
    wrapper.get<HTMLElement>('[data-testid="preview"]').element.focus()
    await expect.poll(() => document.activeElement).toBe(wrapper.get('input').element)
    await userEvent.keyboard('{Escape}')
    await expect.poll(() => (document.activeElement as HTMLElement).dataset.testid).toBe('preview')
  })

  it('returns to the preview without an edit trigger, and does not start a new edit', async () => {
    const { get, input, focused } = setup({}, false)
    get('preview').focus()
    await expect.poll(focused).toBe(input)
    await userEvent.keyboard('{Escape}')
    await expect.poll(focused).toBe(get('preview'))
    expect(input.hidden).toBe(true)

    // The preview is focused already, so pressing it fires no `focusin`.
    await userEvent.click(get('preview'))
    await expect.poll(focused).toBe(input)
  })

  it('stays where a submit listener moved it', async () => {
    const { get, input, focused } = setup({ activationMode: 'none', onSubmit: () => get('outside').focus() })
    get('edit').focus()
    await userEvent.keyboard('{Enter}')
    await expect.poll(focused).toBe(input)
    await userEvent.keyboard('{Enter}')
    await expect.poll(() => input.hidden).toBe(true)
    await nextTick()
    expect(focused()).toBe(get('outside'))
  })

  it('is not taken back after a press outside', async () => {
    const { get, input, focused } = setup({ activationMode: 'none' })
    get('edit').focus()
    await userEvent.keyboard('{Enter}')
    await expect.poll(focused).toBe(input)
    await userEvent.click(get('text'))
    await expect.poll(() => input.hidden).toBe(true)
    await nextTick()
    expect(focused()).not.toBe(get('edit'))
  })
})
