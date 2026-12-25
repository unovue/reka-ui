import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref } from 'vue'
import { TooltipContent, TooltipPortal, TooltipProvider, TooltipRoot, TooltipTrigger } from '.'

function mountInForm(triggerProps: Record<string, unknown> = {}) {
  const onSubmit = vi.fn((event: Event) => event.preventDefault())
  const wrapper = mount(defineComponent({
    setup: () => () => h('form', { onSubmit }, [
      h('input', { 'aria-label': 'name', 'data-testid': 'field' }),
      h(TooltipProvider, null, () => h(TooltipRoot, null, () => [
        h(TooltipTrigger, { 'data-testid': 'trigger', ...triggerProps }, () => 'info'),
      ])),
    ]),
  }), { attachTo: document.body })
  const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!
  return { wrapper, onSubmit, get }
}

describe('given a TooltipTrigger inside a form, in a real browser', () => {
  let unmount: (() => void) | undefined
  afterEach(() => {
    unmount?.()
    unmount = undefined
  })

  it('does not submit the form when the trigger is clicked', async () => {
    const { wrapper, onSubmit, get } = mountInForm()
    unmount = () => wrapper.unmount()

    await userEvent.click(get('trigger'))

    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('does not become the default button for Enter in a field', async () => {
    const { wrapper, onSubmit, get } = mountInForm()
    unmount = () => wrapper.unmount()

    await userEvent.click(get('field'))
    await userEvent.keyboard('{Enter}')

    // A lone text field still submits implicitly, but not through the trigger.
    await expect.poll(() => onSubmit.mock.calls.length).toBe(1)
    expect((onSubmit.mock.calls[0][0] as SubmitEvent).submitter).toBeNull()
  })

  it('still submits when the trigger has an explicit type="submit"', async () => {
    const { wrapper, onSubmit, get } = mountInForm({ type: 'submit' })
    unmount = () => wrapper.unmount()

    await userEvent.click(get('trigger'))

    expect(onSubmit).toHaveBeenCalledTimes(1)
  })
})

describe('given a Tooltip with an exit animation, in a real browser', () => {
  let cleanup: (() => void) | undefined
  afterEach(() => {
    cleanup?.()
    cleanup = undefined
  })

  it('stays open when it is reopened while the exit animation is still running', async () => {
    const style = document.createElement('style')
    style.textContent = `
      @keyframes tooltip-exit { from { opacity: 1 } to { opacity: 0 } }
      [data-testid="content"][data-state="closed"] { animation: tooltip-exit 400ms linear; }
    `
    document.head.appendChild(style)

    const open = ref(false)
    const onUpdateOpen = vi.fn((value: boolean) => {
      open.value = value
    })
    const wrapper = mount(defineComponent({
      setup: () => () => h(TooltipProvider, null, () => h(TooltipRoot, { 'open': open.value, 'onUpdate:open': onUpdateOpen }, () => [
        h(TooltipTrigger, null, () => 'info'),
        h(TooltipPortal, null, () => h(TooltipContent, { 'data-testid': 'content' }, () => 'Details')),
      ])),
    }), { attachTo: document.body })
    cleanup = () => {
      wrapper.unmount()
      style.remove()
    }
    const content = () => document.querySelector<HTMLElement>('[data-testid="content"]')

    open.value = true
    await expect.poll(() => content()?.dataset.state).toBe('open')
    // Popper suppresses animations until the content is positioned; close only after that.
    await expect.poll(() => content()?.parentElement?.style.transform).not.toContain('-200%')

    open.value = false
    await expect.poll(() => content()?.dataset.state).toBe('closed')
    // Still mounted: the exit animation has not finished.
    expect(content()!.getAnimations()).toHaveLength(1)

    open.value = true
    await nextTick()
    await nextTick()

    expect(onUpdateOpen).not.toHaveBeenCalled()
    expect(content()?.dataset.state).toBe('open')
  })
})
