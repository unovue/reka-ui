import { mount } from '@vue/test-utils'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { cdp, userEvent } from 'vitest/browser'
import { defineComponent, h, ref, TransitionGroup } from 'vue'
import { hasCDP } from '@/test/browser'
import { ContextMenuContent, ContextMenuItem, ContextMenuPortal, ContextMenuRoot, ContextMenuTrigger } from '.'
import { DialogContent, DialogPortal, DialogRoot, DialogTitle } from '../Dialog'

const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)

function menu(id: string, onOpen = vi.fn(), inner = false) {
  return h(ContextMenuRoot, { 'onUpdate:open': onOpen }, () => [
    h(ContextMenuTrigger, {
      'data-testid': `trigger-${id}`,
      'style': 'display: block; width: 200px; height: 60px; margin: 8px; background: #eee;',
    }, () => inner ? h('div', { 'data-testid': `inner-${id}`, 'style': 'height: 100%;' }, id) : id),
    h(ContextMenuPortal, null, () => h(ContextMenuContent, { 'data-testid': `content-${id}` }, () => h(ContextMenuItem, null, () => `item ${id}`))),
  ])
}

function trackNativeMenu() {
  const native = vi.fn()
  // Bubbles last; if no handler called preventDefault the browser would show its own menu.
  window.addEventListener('contextmenu', e => !e.defaultPrevented && native())
  return native
}

describe('contextMenu trigger pointer-events, in a real browser', () => {
  it('right-clicking a second trigger while the first menu is open opens the second menu', async () => {
    mount(defineComponent({ setup: () => () => h('div', [menu('a'), menu('b')]) }), { attachTo: document.body })
    const native = trackNativeMenu()

    await userEvent.click(get('trigger-a')!, { button: 'right' })
    await expect.poll(() => get('content-a')).not.toBeNull()

    await userEvent.click(get('trigger-b')!, { button: 'right', force: true })
    await expect.poll(() => get('content-b'), { timeout: 1000 }).not.toBeNull()
    expect(native).not.toHaveBeenCalled()
  })

  // As in Base UI, the press lands on the menu's backdrop and dismisses it; the
  // `contextmenu` that follows reaches the trigger and re-opens at the new point.
  it('right-clicking a descendant of the open trigger re-opens the menu at the new point', async () => {
    const onOpen = vi.fn()
    mount(defineComponent({ setup: () => () => h('div', [menu('c', onOpen, true)]) }), { attachTo: document.body })
    const native = trackNativeMenu()

    await userEvent.click(get('inner-c')!, { button: 'right', position: { x: 10, y: 10 } })
    await expect.poll(() => get('content-c')).not.toBeNull()
    const firstLeft = get('content-c')!.getBoundingClientRect().left
    onOpen.mockClear()
    await userEvent.click(get('inner-c')!, { button: 'right', position: { x: 150, y: 40 }, force: true })
    await new Promise(r => setTimeout(r, 100))
    expect(onOpen.mock.calls.map(([open]) => open)).toEqual([false, true])
    expect(get('content-c')).not.toBeNull()
    expect(get('content-c')!.getBoundingClientRect().left - firstLeft).toBeCloseTo(140, -1)
    expect(native).not.toHaveBeenCalled()
  })

  // #1923: like Base UI, the trigger area is not cut out of a modal menu's
  // backdrop, so a left click there only dismisses the menu.
  it('left-clicking the open trigger only dismisses the menu, without clicking what is under it', async () => {
    const onOpen = vi.fn()
    const onTriggerClick = vi.fn()
    const onLinkClick = vi.fn()
    mount(defineComponent({
      setup: () => () => h(ContextMenuRoot, { 'onUpdate:open': onOpen }, () => [
        h(ContextMenuTrigger, {
          'data-testid': 'trigger-e',
          'style': 'display: block; width: 200px; height: 60px; margin: 8px; background: #eee;',
          'onClick': onTriggerClick,
        }, () => h('button', { 'data-testid': 'action-e', 'style': 'width: 100%; height: 100%;', 'onClick': onLinkClick }, 'action')),
        h(ContextMenuPortal, null, () => h(ContextMenuContent, { 'data-testid': 'content-e' }, () => h(ContextMenuItem, null, () => 'item e'))),
      ]),
    }), { attachTo: document.body })

    await userEvent.click(get('action-e')!, { button: 'right', position: { x: 10, y: 10 } })
    await expect.poll(() => get('content-e')).not.toBeNull()
    onOpen.mockClear()

    await userEvent.click(get('action-e')!, { position: { x: 150, y: 40 }, force: true })
    await expect.poll(() => get('content-e')).toBeNull()
    await new Promise(r => setTimeout(r, 100))
    expect(onOpen.mock.calls.map(([open]) => open)).toEqual([false])
    expect(onLinkClick).not.toHaveBeenCalled()
    expect(onTriggerClick).not.toHaveBeenCalled()

    // Once closed, the trigger area is interactive again.
    await userEvent.click(get('action-e')!)
    expect(onLinkClick).toHaveBeenCalledTimes(1)
  })

  // Base UI `ContextMenuTrigger` blocks the native menu on the internal backdrop.
  it('a right click on the backdrop of a menu that stays open shows no native menu', async () => {
    mount(defineComponent({
      setup: () => () => h(ContextMenuRoot, null, () => [
        h(ContextMenuTrigger, {
          'data-testid': 'trigger-f',
          'style': 'display: block; width: 200px; height: 60px; margin: 8px; background: #eee;',
        }, () => 'f'),
        h(ContextMenuPortal, null, () => h(ContextMenuContent, {
          'data-testid': 'content-f',
          'onPointerDownOutside': (event: Event) => event.preventDefault(),
        }, () => h(ContextMenuItem, null, () => 'item f'))),
      ]),
    }), { attachTo: document.body })
    const native = trackNativeMenu()

    await userEvent.click(get('trigger-f')!, { button: 'right', position: { x: 10, y: 10 } })
    await expect.poll(() => get('content-f')).not.toBeNull()
    await userEvent.click(get('trigger-f')!, { button: 'right', position: { x: 150, y: 40 }, force: true })
    await new Promise(r => setTimeout(r, 100))
    expect(get('content-f')).not.toBeNull()
    expect(native).not.toHaveBeenCalled()
  })

  it('a closed trigger behind a modal dialog does not catch right-clicks', async () => {
    const onOpen = vi.fn()
    mount(defineComponent({
      setup: () => () => h('div', [
        menu('d', onOpen),
        h(DialogRoot, { defaultOpen: true }, () => h(DialogPortal, null, () => h(DialogContent, {
          'aria-describedby': undefined,
          'style': 'position: fixed; top: 300px; left: 300px; background: white;',
        }, () => h(DialogTitle, null, () => 'Dialog')))),
      ]),
    }), { attachTo: document.body })
    // v3 keeps the body interactive; the modal dialog blocks the page outside it instead.
    await expect.poll(() => document.querySelector('[role="dialog"]')).not.toBeNull()

    await userEvent.click(get('trigger-d')!, { button: 'right', force: true })
    await new Promise(r => setTimeout(r, 100))
    expect(onOpen).not.toHaveBeenCalled()
  })
})

it('animates the remaining row when a context menu removes its own row (#613)', async () => {
  const style = document.createElement('style')
  style.textContent = `
    .rows-move { transition: transform 200ms; }
    .rows-leave-active { position: absolute; }
  `
  document.head.appendChild(style)
  onTestFinished(() => style.remove())

  const rows = ref(['a', 'b'])
  mount(defineComponent({
    setup: () => () => h(TransitionGroup, { name: 'rows', tag: 'div' }, () =>
      rows.value.map(id => h('div', { 'key': id, 'data-testid': id }, [
        h(ContextMenuRoot, null, () => [
          h(ContextMenuTrigger, { style: 'display: block' }, () => id),
          h(ContextMenuPortal, null, () => h(ContextMenuContent, null, () =>
            h(ContextMenuItem, {
              'data-testid': 'remove',
              'onSelect': () => rows.value = rows.value.filter(row => row !== id),
            }, () => 'Remove'))),
        ]),
      ]))),
  }), { attachTo: document.body, global: { stubs: { 'transition-group': false } } })

  const move: string[] = []
  for (const type of ['transitionrun', 'transitioncancel', 'transitionend'])
    get('b')!.addEventListener(type, () => move.push(type))
  await userEvent.click(get('a')!, { button: 'right', position: { x: 2, y: 2 } })
  await expect.poll(() => get('remove')).not.toBeNull()
  await userEvent.click(get('remove')!)

  expect(rows.value).toEqual(['b'])
  await expect.poll(() => move).toEqual(['transitionrun', 'transitionend'])
})

// https://github.com/unovue/reka-ui/issues/1844
describe('nested contextMenu triggers, in a real browser', () => {
  // A real long press needs touch input from CDP: see `hasCDP`.
  it.skipIf(!hasCDP)('a long press on the inner trigger opens only the inner menu', async () => {
    const onOuterOpen = vi.fn()
    mount(defineComponent({
      setup: () => () => h(ContextMenuRoot, { 'onUpdate:open': onOuterOpen }, () => [
        h(ContextMenuTrigger, {
          'data-testid': 'trigger-outer',
          'style': 'display: block; width: 300px; padding: 40px; background: #ddd;',
        }, () => menu('inner')),
        h(ContextMenuPortal, null, () => h(ContextMenuContent, { 'data-testid': 'content-outer' }, () => h(ContextMenuItem, null, () => 'item outer'))),
      ]),
    }), { attachTo: document.body })

    // CDP input uses top-level viewport coordinates; the test runs inside an iframe.
    const rect = get('trigger-inner')!.getBoundingClientRect()
    const frame = window.frameElement as HTMLElement
    const frameRect = frame.getBoundingClientRect()
    const scale = frameRect.width / frame.offsetWidth
    const point = {
      x: Math.round(frameRect.left + (rect.left + rect.width / 2) * scale),
      y: Math.round(frameRect.top + (rect.top + rect.height / 2) * scale),
    }
    const send = (method: string, params: Record<string, unknown>) => (cdp() as any).send(method, params)
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
    await new Promise(r => setTimeout(r, 1000))
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })

    await expect.poll(() => get('content-inner')).not.toBeNull()
    expect(get('content-outer')).toBeNull()
    expect(onOuterOpen).not.toHaveBeenCalled()
  })
})
