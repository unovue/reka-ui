import { mount } from '@vue/test-utils'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { cdp, userEvent } from 'vitest/browser'
import { defineComponent, h } from 'vue'
import { ConfigProvider } from '@/ConfigProvider'
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from '@/DropdownMenu'
import { SelectContent, SelectItem, SelectItemText, SelectPortal, SelectRoot, SelectTrigger, SelectValue, SelectViewport } from '@/Select'
import { acquireBodyPointerEvents, releaseBodyPointerEvents } from '@/shared/bodyPointerEvents'

// `ConfigProvider`'s `bodyPointerEvents: false` keeps pointer events from the page with
// capture listeners instead of `pointer-events: none` on the body. These need trusted input.

const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const send = (method: string, params: Record<string, unknown>) => (cdp() as any).send(method, params)

/** CDP input uses top-level viewport coordinates; the test runs inside an iframe. */
function centerOf(element: HTMLElement) {
  const rect = element.getBoundingClientRect()
  const frame = window.frameElement as HTMLElement
  const frameRect = frame.getBoundingClientRect()
  const scale = frameRect.width / frame.offsetWidth
  return {
    x: Math.round(frameRect.left + (rect.left + rect.width / 2) * scale),
    y: Math.round(frameRect.top + (rect.top + rect.height / 2) * scale),
  }
}

function button(id: string, style: string, onClick: () => void) {
  const element = document.createElement('button')
  element.dataset.testid = id
  element.textContent = id
  element.setAttribute('style', `position: fixed; ${style}`)
  element.addEventListener('click', onClick)
  document.body.appendChild(element)
  onTestFinished(() => element.remove())
  return element
}

function guard() {
  const owner = {}
  acquireBodyPointerEvents(document, owner, false)
  onTestFinished(() => releaseBodyPointerEvents(document, owner))
  return () => releaseBodyPointerEvents(document, owner)
}

describe('the outside-pointer guard', () => {
  it('keeps a click from the page and sends a copy to the root element', async () => {
    const onClick = vi.fn()
    const outside = button('outside', 'top: 200px; left: 10px', onClick)
    const rootTargets: EventTarget[] = []
    const onRootClick = (event: Event) => rootTargets.push(event.target!)
    document.addEventListener('click', onRootClick)
    onTestFinished(() => document.removeEventListener('click', onRootClick))
    const release = guard()

    await userEvent.click(outside)
    expect(onClick).not.toHaveBeenCalled()
    expect(rootTargets).toEqual([document.documentElement])

    release()
    await userEvent.click(outside)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('keeps a blocked press from activating a target enabled during dismissal', async () => {
    const onClick = vi.fn()
    const outside = button('outside', 'top: 200px; left: 10px; pointer-events: inherit', onClick)
    const release = guard()
    const onOutsideDown = () => {
      outside.style.pointerEvents = 'auto'
      release()
    }
    document.addEventListener('pointerdown', onOutsideDown, { once: true })
    onTestFinished(() => document.removeEventListener('pointerdown', onOutsideDown))

    await userEvent.click(outside)
    expect(outside.style.pointerEvents).toBe('auto')
    expect(onClick).not.toHaveBeenCalled()

    await userEvent.click(outside)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('lets a click through under an inline pointer-events: auto, also inside a shadow root', async () => {
    const onClick = vi.fn()
    const underAuto = button('under-auto', 'top: 200px; left: 10px; pointer-events: auto', onClick)
    const host = document.createElement('div')
    document.body.appendChild(host)
    onTestFinished(() => host.remove())
    const layer = document.createElement('div')
    layer.style.pointerEvents = 'auto'
    const inShadow = document.createElement('button')
    inShadow.textContent = 'in shadow'
    inShadow.setAttribute('style', 'position: fixed; top: 200px; left: 300px')
    inShadow.addEventListener('click', onClick)
    layer.appendChild(inShadow)
    host.attachShadow({ mode: 'open' }).appendChild(layer)
    guard()

    await userEvent.click(underAuto)
    await userEvent.click(inShadow)
    expect(onClick).toHaveBeenCalledTimes(2)
  })

  it('retargets touch input when TouchList is array-like without an iterator', async () => {
    const touchList = Object.getPrototypeOf(new TouchEvent('touchstart').touches)
    const iterator = Object.getOwnPropertyDescriptor(touchList, Symbol.iterator)
    Object.defineProperty(touchList, Symbol.iterator, { configurable: true, value: undefined })
    onTestFinished(() => {
      if (iterator)
        Object.defineProperty(touchList, Symbol.iterator, iterator)
      else
        Reflect.deleteProperty(touchList, Symbol.iterator)
    })

    const onTouchStart = vi.fn()
    const outside = button('outside', 'top: 200px; left: 10px', () => {})
    outside.addEventListener('touchstart', onTouchStart)
    const rootTouches: TouchEvent[] = []
    const onRootTouchStart = (event: TouchEvent) => rootTouches.push(event)
    document.addEventListener('touchstart', onRootTouchStart)
    onTestFinished(() => document.removeEventListener('touchstart', onRootTouchStart))
    guard()

    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [centerOf(outside)] })
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })

    await expect.poll(() => rootTouches.length).toBe(1)
    expect(onTouchStart).not.toHaveBeenCalled()
    expect(rootTouches[0].target).toBe(document.documentElement)
    expect(rootTouches[0].touches).toHaveLength(1)
    expect(rootTouches[0].targetTouches).toHaveLength(1)
    expect(rootTouches[0].changedTouches).toHaveLength(1)
  })

  it('cancels native touch scrolling outside even on non-iOS browsers', async () => {
    const outside = button('outside', 'top: 200px; left: 10px; width: 100px; height: 160px; overflow: auto; display: block', () => {})
    const scrollContent = document.createElement('div')
    scrollContent.style.height = '400px'
    outside.appendChild(scrollContent)
    const moves: TouchEvent[] = []
    const trackMove = (event: TouchEvent) => moves.push(event)
    window.addEventListener('touchmove', trackMove, { capture: true, passive: true })
    onTestFinished(() => window.removeEventListener('touchmove', trackMove, true))
    guard()

    await userEvent.hover(outside)
    await send('Input.synthesizeScrollGesture', {
      ...centerOf(outside),
      yDistance: -60,
      gestureSourceType: 'touch',
    })

    expect(moves.some(event => event.isTrusted && event.defaultPrevented)).toBe(true)
    expect(outside.scrollTop).toBe(0)
  })

  it('retargets pointercancel and removes a released guard after a cancelled touch', async () => {
    const outside = button('outside', 'top: 200px; left: 10px', () => {})
    const cancelled: PointerEvent[] = []
    const onCancel = (event: PointerEvent) => cancelled.push(event)
    document.addEventListener('pointercancel', onCancel)
    onTestFinished(() => document.removeEventListener('pointercancel', onCancel))
    const removeListener = vi.spyOn(window, 'removeEventListener')
    onTestFinished(() => removeListener.mockRestore())
    const release = guard()

    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [centerOf(outside)] })
    release()
    expect(removeListener).not.toHaveBeenCalledWith('pointercancel', expect.any(Function), { capture: true })
    await send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })

    await expect.poll(() => cancelled.length).toBe(1)
    expect(cancelled[0].target).toBe(document.documentElement)
    expect(cancelled[0].pointerType).toBe('touch')
    expect(removeListener).toHaveBeenCalledWith('pointercancel', expect.any(Function), { capture: true })
  })
})

describe('given a modal DropdownMenu under ConfigProvider with bodyPointerEvents: false', () => {
  function mountMenu() {
    const onOutsideClick = vi.fn()
    const onOutsideHover = vi.fn()
    const wrapper = mount(defineComponent({
      setup: () => () => h(ConfigProvider, { bodyPointerEvents: false }, () => h('div', [
        h('button', { 'data-testid': 'outside', 'style': 'position: fixed; top: 200px; left: 10px', 'onClick': onOutsideClick, 'onPointerenter': onOutsideHover }, 'outside'),
        h(DropdownMenuRoot, () => [
          h(DropdownMenuTrigger, { 'data-testid': 'trigger', 'style': 'position: fixed; top: 10px; left: 10px' }, () => 'menu'),
          h(DropdownMenuPortal, () => h(DropdownMenuContent, { 'data-testid': 'content' }, () =>
            h(DropdownMenuItem, { 'data-testid': 'item' }, () => 'one'))),
        ]),
      ])),
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())
    return { onOutsideClick, onOutsideHover }
  }

  async function open() {
    const listen = vi.spyOn(document, 'addEventListener')
    onTestFinished(() => listen.mockRestore())
    await userEvent.click(get('trigger')!)
    await expect.poll(() => get('content')).not.toBeNull()
    await expect.poll(() => listen.mock.calls.some(([type, , capture]) => type === 'pointerdown' && capture === true)).toBe(true)
    listen.mockRestore()
  }

  it('leaves the body style alone while open', async () => {
    mountMenu()
    await open()
    expect(document.body.style.pointerEvents).toBe('')
  })

  it('closes on a click outside without activating what was clicked, and lets the next click through', async () => {
    const { onOutsideClick } = mountMenu()
    await open()

    await userEvent.click(get('outside')!)
    await expect.poll(() => get('content')).toBeNull()
    expect(onOutsideClick).not.toHaveBeenCalled()

    await userEvent.click(get('outside')!)
    expect(onOutsideClick).toHaveBeenCalledTimes(1)
  })

  it('closes on a tap outside without activating what was tapped', async () => {
    const { onOutsideClick } = mountMenu()
    await open()

    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [centerOf(get('outside')!)] })
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })

    await expect.poll(() => get('content')).toBeNull()
    expect(onOutsideClick).not.toHaveBeenCalled()
  })

  it('lets the page go once a right-click outside, which clicks nothing, has closed the menu', async () => {
    const { onOutsideClick, onOutsideHover } = mountMenu()
    await open()

    const onAuxClick = vi.fn()
    get('outside')!.addEventListener('auxclick', onAuxClick)
    await userEvent.click(get('outside')!, { button: 'right' })
    await expect.poll(() => get('content')).toBeNull()
    await userEvent.unhover(get('outside')!)
    await userEvent.hover(get('outside')!)
    await expect.poll(() => onOutsideHover.mock.calls.length).toBeGreaterThan(0)
    expect(onOutsideClick).not.toHaveBeenCalled()
    expect(onAuxClick).not.toHaveBeenCalled()
    await userEvent.click(get('outside')!, { button: 'right' })
    expect(onAuxClick).toHaveBeenCalledTimes(1)
  })
})

describe('given a Select under ConfigProvider with bodyPointerEvents: false', () => {
  it('closes when the press that opened it is released outside', async () => {
    const wrapper = mount(defineComponent({
      setup: () => () => h(ConfigProvider, { bodyPointerEvents: false }, () => h(SelectRoot, () => [
        h(SelectTrigger, { 'data-testid': 'trigger', 'style': 'position: fixed; top: 10px; left: 10px' }, () => h(SelectValue, { placeholder: 'none' })),
        h(SelectPortal, () => h(SelectContent, { 'data-testid': 'content', 'position': 'popper' }, () =>
          h(SelectViewport, () => ['one', 'two'].map(value =>
            h(SelectItem, { value, 'data-testid': value }, () => h(SelectItemText, () => value)),
          )))),
      ])),
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())

    const press = centerOf(get('trigger')!)
    const away = { x: press.x + 300, y: press.y + 300 }
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...press })
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...press, button: 'left', buttons: 1, clickCount: 1 })
    await expect.poll(() => get('content')).not.toBeNull()
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: away.x, y: away.y - 4, button: 'left', buttons: 1 })
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...away, button: 'left', buttons: 1 })
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...away, button: 'left', clickCount: 1 })

    await expect.poll(() => get('content')).toBeNull()
  })
})
