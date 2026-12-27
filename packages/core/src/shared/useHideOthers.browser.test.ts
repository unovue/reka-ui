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

  it.each([
    { outerInert: true, innerInert: false, closeFirst: 'inner' },
    { outerInert: true, innerInert: false, closeFirst: 'outer' },
    { outerInert: false, innerInert: true, closeFirst: 'inner' },
    { outerInert: false, innerInert: true, closeFirst: 'outer' },
  ] as const)(
    'cleans up mixed-mode layers (outerInert=$outerInert, innerInert=$innerInert, closeFirst=$closeFirst)',
    async ({ outerInert, innerInert, closeFirst }) => {
      const outerOpen = shallowRef(false)
      const innerOpen = shallowRef(false)
      const wrapper = mount(defineComponent({
        setup: () => () => h(ConfigProvider, { modalInert: outerInert }, () => [
          h('div', { 'data-testid': 'bg' }, 'Background'),
          h(DialogRoot, { 'open': outerOpen.value, 'onUpdate:open': (v: boolean) => { outerOpen.value = v } }, () => [
            h(DialogPortal, () => [
              h(DialogContent, { 'aria-describedby': undefined, 'data-testid': 'outer' }, () => h(DialogTitle, () => 'Outer')),
            ]),
          ]),
          h(ConfigProvider, { modalInert: innerInert }, () => [
            h(DialogRoot, { 'open': innerOpen.value, 'onUpdate:open': (v: boolean) => { innerOpen.value = v } }, () => [
              h(DialogPortal, () => [
                h(DialogContent, { 'aria-describedby': undefined, 'data-testid': 'inner' }, () => h(DialogTitle, () => 'Inner')),
              ]),
            ]),
          ]),
        ]),
      }), { attachTo: document.body })
      onTestFinished(() => wrapper.unmount())

      const bg = document.querySelector<HTMLElement>('[data-testid="bg"]')!
      const outerAttr = outerInert ? 'inert' : 'aria-hidden'
      const innerAttr = innerInert ? 'inert' : 'aria-hidden'

      outerOpen.value = true
      await expect.poll(() => !!bg.closest(`[${outerAttr}]`)).toBe(true)

      innerOpen.value = true
      await expect.poll(() => !!bg.closest(`[${innerAttr}]`)).toBe(true)
      expect(bg.closest(`[${outerAttr}]`)).not.toBeNull()

      if (closeFirst === 'inner') {
        innerOpen.value = false
        await nextTick()
        expect(bg.closest(`[${innerAttr}]`)).toBeNull()
        expect(bg.closest(`[${outerAttr}]`)).not.toBeNull()

        outerOpen.value = false
        await nextTick()
      }
      else {
        outerOpen.value = false
        await nextTick()
        expect(bg.closest(`[${outerAttr}]`)).toBeNull()
        expect(bg.closest(`[${innerAttr}]`)).not.toBeNull()

        innerOpen.value = false
        await nextTick()
      }

      expect(bg.closest('[inert]')).toBeNull()
      expect(bg.closest('[aria-hidden="true"]')).toBeNull()
      expect(bg.closest('[data-inert-ed]')).toBeNull()
      expect(bg.closest('[data-aria-hidden]')).toBeNull()
    },
  )

  it('preserves app-owned inert and aria-hidden attributes across mixed-mode layers', async () => {
    const appHidden = document.createElement('div')
    appHidden.setAttribute('aria-hidden', 'true')
    const appInert = document.createElement('div')
    appInert.setAttribute('inert', '')
    document.body.append(appHidden, appInert)
    onTestFinished(() => {
      appHidden.remove()
      appInert.remove()
    })

    const outerOpen = shallowRef(false)
    const innerOpen = shallowRef(false)
    const wrapper = mount(defineComponent({
      setup: () => () => h(ConfigProvider, { modalInert: true }, () => [
        h(DialogRoot, { 'open': outerOpen.value, 'onUpdate:open': (v: boolean) => { outerOpen.value = v } }, () => [
          h(DialogPortal, () => [
            h(DialogContent, { 'aria-describedby': undefined }, () => h(DialogTitle, () => 'Outer')),
          ]),
        ]),
        h(ConfigProvider, { modalInert: false }, () => [
          h(DialogRoot, { 'open': innerOpen.value, 'onUpdate:open': (v: boolean) => { innerOpen.value = v } }, () => [
            h(DialogPortal, () => [
              h(DialogContent, { 'aria-describedby': undefined }, () => h(DialogTitle, () => 'Inner')),
            ]),
          ]),
        ]),
      ]),
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())

    outerOpen.value = true
    await expect.poll(() => appHidden.hasAttribute('data-inert-ed')).toBe(true)
    expect(appInert.hasAttribute('data-inert-ed')).toBe(true)

    innerOpen.value = true
    await expect.poll(() => appInert.hasAttribute('data-aria-hidden')).toBe(true)
    expect(appHidden.hasAttribute('data-aria-hidden')).toBe(true)

    outerOpen.value = false
    await nextTick()
    expect(appHidden.hasAttribute('inert')).toBe(false)
    expect(appInert.hasAttribute('inert')).toBe(true)

    innerOpen.value = false
    await nextTick()
    expect(appHidden.getAttribute('aria-hidden')).toBe('true')
    expect(appHidden.hasAttribute('data-aria-hidden')).toBe(false)
    expect(appInert.hasAttribute('aria-hidden')).toBe(false)
    expect(appInert.hasAttribute('inert')).toBe(true)
    expect(appInert.hasAttribute('data-inert-ed')).toBe(false)
  })

  it('refreshes inert exemptions when a ToastViewport mounts and unmounts while a Dialog is open', async () => {
    const toastClicks = vi.fn()
    const open = shallowRef(false)
    const showToast = shallowRef(false)
    const wrapper = mount(defineComponent({
      setup: () => () => h(ConfigProvider, { modalInert: true }, () => [
        h('div', { 'data-testid': 'toast-host' }, [
          h('div', { 'data-testid': 'sibling' }, 'Sibling'),
          showToast.value
            ? h(ToastProvider, { duration: 60000 }, () => [
                h(ToastRoot, { open: true }, () => [
                  h(ToastAction, { 'altText': 'Undo', 'data-testid': 'toast-btn', 'onClick': toastClicks }, () => 'Undo'),
                ]),
                h(ToastViewport, { style: 'position: fixed; bottom: 16px; right: 16px; z-index: 9999; pointer-events: auto;' }),
              ])
            : null,
        ]),
        h(DialogRoot, { 'open': open.value, 'onUpdate:open': (v: boolean) => { open.value = v } }, () => [
          h(DialogPortal, () => [
            h(DialogOverlay),
            h(DialogContent, { 'aria-describedby': undefined, 'data-testid': 'dialog' }, () => h(DialogTitle, () => 'Modal')),
          ]),
        ]),
      ]),
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())

    const toastHost = document.querySelector<HTMLElement>('[data-testid="toast-host"]')!
    const sibling = document.querySelector<HTMLElement>('[data-testid="sibling"]')!

    open.value = true
    await expect.poll(() => !!toastHost.closest('[inert]')).toBe(true)

    showToast.value = true
    await expect.poll(() => {
      const btn = document.querySelector<HTMLElement>('[data-testid="toast-btn"]')
      return !!btn && btn.closest('[inert]') === null
    }).toBe(true)
    expect(sibling.closest('[inert]')).not.toBeNull()

    const toastBtn = document.querySelector<HTMLElement>('[data-testid="toast-btn"]')!
    await userEvent.click(toastBtn)
    expect(toastClicks).toHaveBeenCalledTimes(1)

    showToast.value = false
    await expect.poll(() => !!toastHost.closest('[inert]')).toBe(true)
    expect(sibling.closest('[inert]')).not.toBeNull()
  })

  it('clears earlier inert suppression when a retained second Dialog opens', async () => {
    const portalHost = document.createElement('div')
    portalHost.setAttribute('data-testid', 'portal-host')
    const portalSibling = document.createElement('div')
    portalSibling.setAttribute('data-testid', 'portal-sibling')
    portalHost.append(portalSibling)
    document.body.append(portalHost)
    onTestFinished(() => portalHost.remove())

    const secondClicks = vi.fn()
    const firstOpen = shallowRef(false)
    const secondOpen = shallowRef(false)
    const wrapper = mount(defineComponent({
      setup: () => () => h(ConfigProvider, { modalInert: true }, () => [
        h('div', { 'data-testid': 'bg' }, 'Background'),
        h(DialogRoot, { 'open': firstOpen.value, 'unmountOnHide': false, 'onUpdate:open': (v: boolean) => { firstOpen.value = v } }, () => [
          h(DialogPortal, () => [
            h(DialogContent, { 'aria-describedby': undefined, 'data-testid': 'first' }, () => h(DialogTitle, () => 'First')),
          ]),
        ]),
        h(DialogRoot, { 'open': secondOpen.value, 'unmountOnHide': false, 'onUpdate:open': (v: boolean) => { secondOpen.value = v } }, () => [
          h(DialogPortal, { to: portalHost }, () => [
            h(DialogContent, { 'aria-describedby': undefined, 'data-testid': 'second' }, () => [
              h(DialogTitle, () => 'Second'),
              h('button', { 'data-testid': 'second-btn', 'onClick': secondClicks }, 'Act'),
            ]),
          ]),
        ]),
      ]),
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())

    const bg = document.querySelector<HTMLElement>('[data-testid="bg"]')!

    firstOpen.value = true
    await expect.poll(() => !!bg.closest('[inert]')).toBe(true)
    expect(portalHost.hasAttribute('inert')).toBe(true)

    secondOpen.value = true
    await expect.poll(() => {
      const second = document.querySelector<HTMLElement>('[data-testid="second"]')
      return !!second && second.closest('[inert]') === null
    }).toBe(true)
    expect(portalHost.hasAttribute('inert')).toBe(false)
    expect(portalSibling.closest('[inert]')).not.toBeNull()
    expect(bg.closest('[inert]')).not.toBeNull()
    expect(document.querySelector<HTMLElement>('[data-testid="first"]')!.closest('[inert]')).not.toBeNull()

    const secondBtn = document.querySelector<HTMLElement>('[data-testid="second-btn"]')!
    await userEvent.click(secondBtn)
    expect(secondClicks).toHaveBeenCalledTimes(1)

    secondOpen.value = false
    await nextTick()
    expect(document.querySelector<HTMLElement>('[data-testid="first"]')!.closest('[inert]')).toBeNull()
    expect(portalHost.hasAttribute('inert')).toBe(true)
    expect(bg.closest('[inert]')).not.toBeNull()

    firstOpen.value = false
    await nextTick()
    expect(bg.closest('[inert]')).toBeNull()
    expect(portalHost.hasAttribute('inert')).toBe(false)
  })

  it('preserves app-owned inert="false" when modalInert releases', async () => {
    const appInertFalse = document.createElement('div')
    appInertFalse.setAttribute('inert', 'false')
    document.body.append(appInertFalse)
    onTestFinished(() => appInertFalse.remove())

    const open = shallowRef(false)
    const wrapper = mount(defineComponent({
      setup: () => () => h(ConfigProvider, { modalInert: true }, () => [
        h(DialogRoot, { 'open': open.value, 'onUpdate:open': (v: boolean) => { open.value = v } }, () => [
          h(DialogPortal, () => [
            h(DialogContent, { 'aria-describedby': undefined }, () => h(DialogTitle, () => 'Modal')),
          ]),
        ]),
      ]),
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())

    open.value = true
    await expect.poll(() => appInertFalse.hasAttribute('data-inert-ed')).toBe(true)

    open.value = false
    await nextTick()
    expect(appInertFalse.getAttribute('inert')).toBe('false')
    expect(appInertFalse.hasAttribute('data-inert-ed')).toBe(false)
  })

  it('refreshes inert exemptions when an aria-live region mounts or toggles while a Dialog is open', async () => {
    const host = document.createElement('div')
    host.setAttribute('data-testid', 'live-host')
    const plain = document.createElement('div')
    plain.setAttribute('data-testid', 'plain')
    host.append(plain)
    document.body.append(host)
    onTestFinished(() => host.remove())

    const open = shallowRef(false)
    const wrapper = mount(defineComponent({
      setup: () => () => h(ConfigProvider, { modalInert: true }, () => [
        h(DialogRoot, { 'open': open.value, 'onUpdate:open': (v: boolean) => { open.value = v } }, () => [
          h(DialogPortal, () => [
            h(DialogContent, { 'aria-describedby': undefined }, () => h(DialogTitle, () => 'Modal')),
          ]),
        ]),
      ]),
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())

    open.value = true
    await expect.poll(() => host.hasAttribute('inert')).toBe(true)

    const inserted = document.createElement('div')
    inserted.setAttribute('aria-live', 'polite')
    host.append(inserted)
    await expect.poll(() => host.hasAttribute('inert')).toBe(false)

    inserted.remove()
    await expect.poll(() => host.hasAttribute('inert')).toBe(true)

    plain.setAttribute('aria-live', 'assertive')
    await expect.poll(() => host.hasAttribute('inert')).toBe(false)

    plain.removeAttribute('aria-live')
    await expect.poll(() => host.hasAttribute('inert')).toBe(true)

    open.value = false
    await nextTick()
    expect(host.hasAttribute('inert')).toBe(false)
  })

  it('autofocuses a reopened retained Dialog inside an inert host', async () => {
    const portalHost = document.createElement('div')
    document.body.append(portalHost)
    onTestFinished(() => portalHost.remove())

    const firstOpen = shallowRef(false)
    const secondOpen = shallowRef(false)
    const wrapper = mount(defineComponent({
      setup: () => () => h(ConfigProvider, { modalInert: true }, () => [
        h(DialogRoot, { 'open': firstOpen.value, 'unmountOnHide': false, 'onUpdate:open': (v: boolean) => { firstOpen.value = v } }, () => [
          h(DialogPortal, () => [
            h(DialogContent, { 'aria-describedby': undefined, 'data-testid': 'first' }, () => h(DialogTitle, () => 'First')),
          ]),
        ]),
        h(DialogRoot, { 'open': secondOpen.value, 'unmountOnHide': false, 'onUpdate:open': (v: boolean) => { secondOpen.value = v } }, () => [
          h(DialogPortal, { to: portalHost }, () => [
            h(DialogContent, { 'aria-describedby': undefined, 'data-testid': 'second' }, () => [
              h(DialogTitle, () => 'Second'),
              h('button', { 'data-testid': 'second-btn' }, 'Focus me'),
            ]),
          ]),
        ]),
      ]),
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())

    firstOpen.value = true
    await expect.poll(() => portalHost.hasAttribute('inert')).toBe(true)

    secondOpen.value = true
    await expect.poll(() => {
      const second = document.querySelector<HTMLElement>('[data-testid="second"]')
      return !!second && second.contains(document.activeElement)
    }).toBe(true)

    secondOpen.value = false
    await nextTick()
    firstOpen.value = false
    await nextTick()
    expect(portalHost.hasAttribute('inert')).toBe(false)
  })

  it('restores ancestor inert if a reopened retained target disconnects before activating', async () => {
    const portalHost = document.createElement('div')
    document.body.append(portalHost)
    onTestFinished(() => portalHost.remove())

    const firstOpen = shallowRef(false)
    const target = shallowRef<HTMLElement>()
    const detached = document.createElement('div')
    portalHost.append(detached)

    const Child = defineComponent({
      setup() {
        useHideOthers(target)
        return () => null
      },
    })
    const wrapper = mount(defineComponent({
      setup: () => () => h(ConfigProvider, { modalInert: true }, () => [
        h(Child),
        h(DialogRoot, { 'open': firstOpen.value, 'unmountOnHide': false, 'onUpdate:open': (v: boolean) => { firstOpen.value = v } }, () => [
          h(DialogPortal, () => [
            h(DialogContent, { 'aria-describedby': undefined }, () => h(DialogTitle, () => 'First')),
          ]),
        ]),
      ]),
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())

    firstOpen.value = true
    await expect.poll(() => portalHost.hasAttribute('inert')).toBe(true)

    // Activate target inside inert host, then disconnect it before the two ticks finish.
    target.value = detached
    expect(portalHost.hasAttribute('inert')).toBe(false)
    detached.remove()
    await nextTick()
    await nextTick()
    expect(portalHost.hasAttribute('inert')).toBe(true)

    firstOpen.value = false
    await nextTick()
    expect(portalHost.hasAttribute('inert')).toBe(false)
  })

  it('refreshes inert exemptions for aria-live regions inserted in an iframe document', async () => {
    const iframe = document.createElement('iframe')
    document.body.append(iframe)
    onTestFinished(() => iframe.remove())

    const iframeDoc = iframe.contentDocument!
    const host = iframeDoc.createElement('div')
    const modalTarget = iframeDoc.createElement('div')
    iframeDoc.body.append(host, modalTarget)

    const target = shallowRef<HTMLElement>()
    const Child = defineComponent({
      setup() {
        useHideOthers(target)
        return () => null
      },
    })
    const wrapper = mount(defineComponent({
      setup: () => () => h(ConfigProvider, { modalInert: true }, () => h(Child)),
    }))
    onTestFinished(() => wrapper.unmount())

    target.value = modalTarget
    await expect.poll(() => host.hasAttribute('inert')).toBe(true)

    const live = iframeDoc.createElement('div')
    live.setAttribute('aria-live', 'polite')
    host.append(live)
    await expect.poll(() => host.hasAttribute('inert')).toBe(false)

    live.remove()
    await expect.poll(() => host.hasAttribute('inert')).toBe(true)

    target.value = undefined
    await nextTick()
    expect(host.hasAttribute('inert')).toBe(false)
  })
})
