import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { cdp, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, shallowRef } from 'vue'
import { ConfigProvider } from '@/ConfigProvider'
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle, DialogTrigger } from '@/Dialog'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from '@/Popover'
import { SelectContent, SelectItem, SelectItemText, SelectPortal, SelectRoot, SelectTrigger, SelectValue } from '@/Select'
import { ToastAction, ToastProvider, ToastRoot, ToastViewport } from '@/Toast'
import { useHideOthers } from './useHideOthers'

const backgrounds: WeakRef<HTMLElement>[] = []

function createBackground() {
  const element = document.createElement('div')
  document.body.append(element)
  const background = new WeakRef(element)
  backgrounds.push(background)
  return background
}

function mountTarget() {
  const target = shallowRef<HTMLElement>()
  const wrapper = mount(defineComponent({
    setup() {
      useHideOthers(target)
      return () => h('div')
    },
  }), { attachTo: document.body })

  if (!(wrapper.element instanceof HTMLElement))
    throw new TypeError('Expected an HTML target')
  target.value = wrapper.element
  return { target, wrapper }
}

describe('useHideOthers cleanup', () => {
  beforeEach(() => {
    // Exercise the real aria-hidden behavior, normally disabled in test mode.
    vi.stubEnv('MODE', 'development')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    backgrounds.splice(0).forEach(background => background.deref()?.remove())
  })

  it.each(['target cleared', 'unmounted'] as const)('releases background elements after %s', async (cleanup) => {
    const background = createBackground()
    const { target, wrapper } = mountTarget()
    await nextTick()
    await expect.poll(() => background.deref()?.getAttribute('aria-hidden')).toBe('true')

    if (cleanup === 'target cleared')
      target.value = undefined
    else
      wrapper.unmount()
    await nextTick()
    expect(background.deref()?.hasAttribute('aria-hidden')).toBe(false)

    background.deref()?.remove()
    // Cross a task boundary before collecting: deref() keeps its result alive
    // until the end of the current job. Keep the component wrapper alive, as
    // a persistent dialog context can retain a closed content instance.
    await new Promise(resolve => setTimeout(resolve, 0))
    await cdp().send('HeapProfiler.collectGarbage')
    expect(background.deref() === undefined).toBe(true)
    wrapper.unmount()
  })

  it('hides the background again when the target reopens', async () => {
    const background = createBackground()
    const { target, wrapper } = mountTarget()
    const element = target.value
    await nextTick()
    await expect.poll(() => background.deref()?.getAttribute('aria-hidden')).toBe('true')

    target.value = undefined
    await nextTick()
    expect(background.deref()?.hasAttribute('aria-hidden')).toBe(false)

    target.value = element
    await nextTick()
    await expect.poll(() => background.deref()?.getAttribute('aria-hidden')).toBe('true')

    wrapper.unmount()
    expect(background.deref()?.hasAttribute('aria-hidden')).toBe(false)
  })

  it('releases the previous hide when the target switches directly', async () => {
    const background = createBackground()
    const { target, wrapper } = mountTarget()
    const nextTarget = document.createElement('div')
    document.body.append(nextTarget)
    onTestFinished(() => nextTarget.remove())
    await nextTick()
    await expect.poll(() => background.deref()?.getAttribute('aria-hidden')).toBe('true')

    target.value = nextTarget
    await nextTick()
    await expect.poll(() => background.deref()?.getAttribute('aria-hidden')).toBe('true')
    expect(nextTarget.hasAttribute('aria-hidden')).toBe(false)

    wrapper.unmount()
    expect(background.deref()?.hasAttribute('aria-hidden')).toBe(false)
  })

  it('does not undo another active target when a closed owner unmounts', async () => {
    const background = createBackground()
    const first = mountTarget()
    await nextTick()
    const second = mountTarget()
    await nextTick()
    await expect.poll(() => background.deref()?.getAttribute('aria-hidden')).toBe('true')

    first.target.value = undefined
    await nextTick()
    expect(background.deref()?.getAttribute('aria-hidden')).toBe('true')

    first.wrapper.unmount()
    expect(background.deref()?.getAttribute('aria-hidden')).toBe('true')

    second.wrapper.unmount()
    expect(background.deref()?.hasAttribute('aria-hidden')).toBe(false)
  })

  it.each(['target cleared', 'unmounted'] as const)('cancels pending hiding after %s', async (cleanup) => {
    const background = createBackground()
    const { target, wrapper } = mountTarget()
    // Close after rendering but before the deferred hide can run.
    await nextTick()
    if (cleanup === 'target cleared')
      target.value = undefined
    else
      wrapper.unmount()
    await nextTick()
    await nextTick()
    expect(background.deref()?.hasAttribute('aria-hidden')).toBe(false)
  })
})

describe('useHideOthers opt-in modalInert', () => {
  beforeEach(() => {
    vi.stubEnv('MODE', 'development')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    backgrounds.splice(0).forEach(background => background.deref()?.remove())
  })

  it('defaults to aria-hidden when modalInert is not enabled', async () => {
    const background = createBackground()
    const { wrapper } = mountTarget()
    await nextTick()
    await expect.poll(() => background.deref()?.getAttribute('aria-hidden')).toBe('true')
    expect(background.deref()?.hasAttribute('data-aria-hidden')).toBe(true)
    expect(background.deref()?.hasAttribute('inert')).toBe(false)
    wrapper.unmount()
  })

  it('keeps Reka Toast and [aria-live] regions interactive under an open Dialog', async () => {
    const toastClicks = vi.fn()
    const open = shallowRef(false)
    const toastOpen = shallowRef(true)
    const wrapper = mount(defineComponent({
      setup: () => () => h(ConfigProvider, { modalInert: true }, () => [
        h('div', { 'data-testid': 'bg' }, 'Background'),
        h('div', { 'aria-live': 'polite', 'data-testid': 'live' }, 'Status'),
        h(ToastProvider, { duration: 60000 }, () => [
          h(ToastRoot, { 'open': toastOpen.value, 'onUpdate:open': (v: boolean) => { toastOpen.value = v } }, () => [
            h(ToastAction, { 'altText': 'Undo', 'data-testid': 'toast-btn', 'onClick': toastClicks }, () => 'Undo'),
          ]),
          h(ToastViewport, { style: 'position: fixed; bottom: 16px; right: 16px; z-index: 9999; pointer-events: auto;' }),
        ]),
        h(DialogRoot, { 'open': open.value, 'onUpdate:open': (v: boolean) => { open.value = v } }, () => [
          h(DialogTrigger, { 'data-testid': 'trigger' }, () => 'Open'),
          h(DialogPortal, () => [
            h(DialogOverlay),
            h(DialogContent, { 'aria-describedby': undefined, 'data-testid': 'dialog' }, () => h(DialogTitle, () => 'Modal')),
          ]),
        ]),
      ]),
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())

    open.value = true
    const bg = document.querySelector<HTMLElement>('[data-testid="bg"]')!
    const live = document.querySelector<HTMLElement>('[data-testid="live"]')!
    await expect.poll(() => !!bg.closest('[inert]')).toBe(true)
    const toastBtn = document.querySelector<HTMLElement>('[data-testid="toast-btn"]')!
    expect(bg.closest('[aria-hidden="true"]')).toBeNull()
    expect(live.closest('[inert]')).toBeNull()
    expect(toastBtn.closest('[inert]')).toBeNull()

    await userEvent.click(toastBtn)
    expect(toastClicks).toHaveBeenCalledTimes(1)
    expect(open.value).toBe(true)
  })

  it.each(['Dialog', 'Popover', 'Select'] as const)('releases inert and returns focus to %s trigger on Escape', async (kind) => {
    const open = shallowRef(false)
    const layer = () => {
      if (kind === 'Dialog') {
        return h(DialogRoot, { 'open': open.value, 'onUpdate:open': (v: boolean) => { open.value = v } }, () => [
          h(DialogTrigger, { 'data-testid': 'trigger' }, () => 'Open'),
          h(DialogPortal, () => [
            h(DialogOverlay),
            h(DialogContent, { 'aria-describedby': undefined, 'data-testid': 'content' }, () => h(DialogTitle, () => 'Title')),
          ]),
        ])
      }
      if (kind === 'Popover') {
        return h(PopoverRoot, { 'modal': true, 'open': open.value, 'onUpdate:open': (v: boolean) => { open.value = v } }, () => [
          h(PopoverTrigger, { 'data-testid': 'trigger' }, () => 'Open'),
          h(PopoverPortal, () => h(PopoverContent, { 'data-testid': 'content' }, () => h('button', () => 'Inside'))),
        ])
      }
      return h(SelectRoot, { 'open': open.value, 'onUpdate:open': (v: boolean) => { open.value = v } }, () => [
        h(SelectTrigger, { 'data-testid': 'trigger' }, () => h(SelectValue, { placeholder: 'Pick' })),
        h(SelectPortal, () => h(SelectContent, { 'data-testid': 'content' }, () => h(SelectItem, { value: 'a' }, () => h(SelectItemText, () => 'A')))),
      ])
    }
    const wrapper = mount(defineComponent({
      setup: () => () => h(ConfigProvider, { modalInert: true }, () => [h('div', { 'data-testid': 'bg' }, 'Background'), layer()]),
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())

    const trigger = document.querySelector<HTMLElement>('[data-testid="trigger"]')!
    const bg = document.querySelector<HTMLElement>('[data-testid="bg"]')!
    trigger.focus()
    open.value = true
    await expect.poll(() => !!bg.closest('[inert]')).toBe(true)
    expect(trigger.closest('[inert]')).not.toBeNull()

    await userEvent.keyboard('{Escape}')
    await expect.poll(() => document.activeElement).toBe(trigger)
    expect(bg.closest('[inert]')).toBeNull()
  })
})
