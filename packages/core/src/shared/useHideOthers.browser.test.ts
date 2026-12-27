import type { ShallowRef, VNodeChild } from 'vue'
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

  function createEl(attrs: Record<string, string> = {}, doc = document) {
    const el = doc.createElement('div')
    for (const [k, v] of Object.entries(attrs))
      el.setAttribute(k, v)
    doc.body.append(el)
    if (doc === document)
      onTestFinished(() => el.remove())
    return el
  }

  function mountInert(render: () => VNodeChild, modalInert = true) {
    const wrapper = mount(defineComponent({
      setup: () => () => h(ConfigProvider, { modalInert }, render),
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())
    return wrapper
  }

  function renderDialog(
    open: ShallowRef<boolean>,
    opts: { to?: HTMLElement, unmountOnHide?: boolean, testId?: string, title?: string, overlay?: boolean, trigger?: boolean, children?: VNodeChild } = {},
  ) {
    return h(DialogRoot, { 'open': open.value, 'unmountOnHide': opts.unmountOnHide, 'onUpdate:open': (v: boolean) => { open.value = v } }, () => [
      opts.trigger ? h(DialogTrigger, { 'data-testid': 'trigger' }, () => 'Open') : null,
      h(DialogPortal, { to: opts.to }, () => [
        opts.overlay ? h(DialogOverlay) : null,
        h(DialogContent, { 'aria-describedby': undefined, 'data-testid': opts.testId }, () => opts.children ?? h(DialogTitle, () => opts.title ?? 'Modal')),
      ]),
    ])
  }

  function renderHookTarget(target: ShallowRef<HTMLElement | undefined>) {
    return h(defineComponent({
      setup() {
        useHideOthers(target)
        return () => null
      },
    }))
  }

  const byTestId = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!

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
    mountInert(() => [
      h('div', { 'data-testid': 'bg' }, 'Background'),
      h('div', { 'aria-live': 'polite', 'data-testid': 'live' }, 'Status'),
      h(ToastProvider, { duration: 60000 }, () => [
        h(ToastRoot, { 'open': toastOpen.value, 'onUpdate:open': (v: boolean) => { toastOpen.value = v } }, () => [
          h(ToastAction, { 'altText': 'Undo', 'data-testid': 'toast-btn', 'onClick': toastClicks }, () => 'Undo'),
        ]),
        h(ToastViewport, { style: 'position: fixed; bottom: 16px; right: 16px; z-index: 9999; pointer-events: auto;' }),
      ]),
      renderDialog(open, { overlay: true, trigger: true, testId: 'dialog' }),
    ])

    open.value = true
    const bg = byTestId('bg')
    await expect.poll(() => !!bg.closest('[inert]')).toBe(true)
    const toastBtn = byTestId('toast-btn')
    expect(bg.closest('[aria-hidden="true"]')).toBeNull()
    expect(byTestId('live').closest('[inert]')).toBeNull()
    expect(toastBtn.closest('[inert]')).toBeNull()

    await userEvent.click(toastBtn)
    expect(toastClicks).toHaveBeenCalledTimes(1)
    expect(open.value).toBe(true)
  })

  it.each(['Dialog', 'Popover', 'Select'] as const)('releases inert and returns focus to %s trigger on Escape', async (kind) => {
    const open = shallowRef(false)
    const layer = () => {
      if (kind === 'Dialog')
        return renderDialog(open, { overlay: true, trigger: true, testId: 'content', title: 'Title' })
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
    mountInert(() => [h('div', { 'data-testid': 'bg' }, 'Background'), layer()])

    const trigger = byTestId('trigger')
    const bg = byTestId('bg')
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
      mountInert(() => [
        h('div', { 'data-testid': 'bg' }, 'Background'),
        renderDialog(outerOpen, { testId: 'outer', title: 'Outer' }),
        h(ConfigProvider, { modalInert: innerInert }, () => [renderDialog(innerOpen, { testId: 'inner', title: 'Inner' })]),
      ], outerInert)

      const bg = byTestId('bg')
      const outerAttr = outerInert ? 'inert' : 'aria-hidden'
      const innerAttr = innerInert ? 'inert' : 'aria-hidden'

      outerOpen.value = true
      await expect.poll(() => !!bg.closest(`[${outerAttr}]`)).toBe(true)
      innerOpen.value = true
      await expect.poll(() => !!bg.closest(`[${innerAttr}]`)).toBe(true)
      expect(bg.closest(`[${outerAttr}]`)).not.toBeNull()

      const [first, second, firstAttr, secondAttr] = closeFirst === 'inner'
        ? [innerOpen, outerOpen, innerAttr, outerAttr]
        : [outerOpen, innerOpen, outerAttr, innerAttr]
      first.value = false
      await nextTick()
      expect(bg.closest(`[${firstAttr}]`)).toBeNull()
      expect(bg.closest(`[${secondAttr}]`)).not.toBeNull()
      second.value = false
      await nextTick()

      expect(bg.closest('[inert]')).toBeNull()
      expect(bg.closest('[aria-hidden="true"]')).toBeNull()
      expect(bg.closest('[data-inert-ed]')).toBeNull()
      expect(bg.closest('[data-aria-hidden]')).toBeNull()
    },
  )

  it('preserves app-owned inert and aria-hidden attributes across mixed-mode layers', async () => {
    const appHidden = createEl({ 'aria-hidden': 'true' })
    const appInert = createEl({ inert: '' })
    const outerOpen = shallowRef(false)
    const innerOpen = shallowRef(false)
    mountInert(() => [
      renderDialog(outerOpen, { title: 'Outer' }),
      h(ConfigProvider, { modalInert: false }, () => [renderDialog(innerOpen, { title: 'Inner' })]),
    ])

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
    mountInert(() => [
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
      renderDialog(open, { overlay: true, testId: 'dialog' }),
    ])

    const toastHost = byTestId('toast-host')
    const sibling = byTestId('sibling')
    open.value = true
    await expect.poll(() => !!toastHost.closest('[inert]')).toBe(true)

    showToast.value = true
    await expect.poll(() => {
      const btn = document.querySelector<HTMLElement>('[data-testid="toast-btn"]')
      return !!btn && btn.closest('[inert]') === null
    }).toBe(true)
    expect(sibling.closest('[inert]')).not.toBeNull()

    await userEvent.click(byTestId('toast-btn'))
    expect(toastClicks).toHaveBeenCalledTimes(1)

    showToast.value = false
    await expect.poll(() => !!toastHost.closest('[inert]')).toBe(true)
    expect(sibling.closest('[inert]')).not.toBeNull()
  })

  it('clears earlier inert suppression when a retained second Dialog opens', async () => {
    const portalHost = createEl({ 'data-testid': 'portal-host' })
    const portalSibling = document.createElement('div')
    portalSibling.setAttribute('data-testid', 'portal-sibling')
    portalHost.append(portalSibling)

    const secondClicks = vi.fn()
    const firstOpen = shallowRef(false)
    const secondOpen = shallowRef(false)
    mountInert(() => [
      h('div', { 'data-testid': 'bg' }, 'Background'),
      renderDialog(firstOpen, { unmountOnHide: false, testId: 'first', title: 'First' }),
      renderDialog(secondOpen, {
        to: portalHost,
        unmountOnHide: false,
        testId: 'second',
        children: [h(DialogTitle, () => 'Second'), h('button', { 'data-testid': 'second-btn', 'onClick': secondClicks }, 'Act')],
      }),
    ])

    const bg = byTestId('bg')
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
    expect(byTestId('first').closest('[inert]')).not.toBeNull()

    await userEvent.click(byTestId('second-btn'))
    expect(secondClicks).toHaveBeenCalledTimes(1)

    secondOpen.value = false
    await nextTick()
    expect(byTestId('first').closest('[inert]')).toBeNull()
    expect(portalHost.hasAttribute('inert')).toBe(true)
    expect(bg.closest('[inert]')).not.toBeNull()

    firstOpen.value = false
    await nextTick()
    expect(bg.closest('[inert]')).toBeNull()
    expect(portalHost.hasAttribute('inert')).toBe(false)
  })

  it('preserves app-owned inert="false" when modalInert releases', async () => {
    const appInertFalse = createEl({ inert: 'false' })
    const open = shallowRef(false)
    mountInert(() => [renderDialog(open)])

    open.value = true
    await expect.poll(() => appInertFalse.hasAttribute('data-inert-ed')).toBe(true)
    open.value = false
    await nextTick()
    expect(appInertFalse.getAttribute('inert')).toBe('false')
    expect(appInertFalse.hasAttribute('data-inert-ed')).toBe(false)
  })

  it('refreshes inert exemptions when an aria-live region mounts or toggles while a Dialog is open', async () => {
    const host = createEl({ 'data-testid': 'live-host' })
    const plain = document.createElement('div')
    plain.setAttribute('data-testid', 'plain')
    host.append(plain)
    const open = shallowRef(false)
    mountInert(() => [renderDialog(open)])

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
    const portalHost = createEl()
    const firstOpen = shallowRef(false)
    const secondOpen = shallowRef(false)
    mountInert(() => [
      renderDialog(firstOpen, { unmountOnHide: false, testId: 'first', title: 'First' }),
      renderDialog(secondOpen, {
        to: portalHost,
        unmountOnHide: false,
        testId: 'second',
        children: [h(DialogTitle, () => 'Second'), h('button', { 'data-testid': 'second-btn' }, 'Focus me')],
      }),
    ])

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
    const portalHost = createEl()
    const detached = document.createElement('div')
    portalHost.append(detached)
    const firstOpen = shallowRef(false)
    const target = shallowRef<HTMLElement>()
    mountInert(() => [renderHookTarget(target), renderDialog(firstOpen, { unmountOnHide: false, title: 'First' })])

    firstOpen.value = true
    await expect.poll(() => portalHost.hasAttribute('inert')).toBe(true)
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

  it('does not let a cancelled watcher re-inert a switched target ancestor before it activates', async () => {
    const portalHost = createEl()
    const el1 = document.createElement('div')
    const el2 = document.createElement('div')
    portalHost.append(el1, el2)
    const firstOpen = shallowRef(false)
    const target = shallowRef<HTMLElement>()
    mountInert(() => [renderHookTarget(target), renderDialog(firstOpen, { unmountOnHide: false, title: 'First' })])

    firstOpen.value = true
    await expect.poll(() => portalHost.hasAttribute('inert')).toBe(true)
    target.value = el1
    expect(portalHost.hasAttribute('inert')).toBe(false)
    await nextTick()
    // Switch target on tick 1; cancelled el1 watcher must not re-inert el2's ancestor on tick 2.
    target.value = el2
    expect(portalHost.hasAttribute('inert')).toBe(false)
    await nextTick()
    expect(portalHost.hasAttribute('inert')).toBe(false)
    await nextTick()
    expect(portalHost.hasAttribute('inert')).toBe(false)

    target.value = undefined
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
    const host = createEl({}, iframeDoc)
    const modalTarget = createEl({}, iframeDoc)
    const target = shallowRef<HTMLElement>()
    mountInert(() => [renderHookTarget(target)])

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
