import type { ToastOpenChangeReason } from '.'
import type { ChangeEventDetails } from '@/shared'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cdp, commands, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref } from 'vue'
import { DialogContent, DialogPortal, DialogRoot, DialogTitle } from '@/Dialog'
import { hasCDP, hoverForMousePointerId } from '@/test/browser'
import { ToastAction, ToastClose, ToastDescription, ToastProvider, ToastRoot, ToastTitle, ToastViewport } from '.'

function mountToast() {
  const open = ref(true)
  const Fixture = defineComponent({
    setup() {
      return () => h(ToastProvider, { duration: 60_000 }, () => [
        h(ToastRoot, {
          'open': open.value,
          'onUpdate:open': (value: boolean) => { open.value = value },
        }, () => [
          h(ToastTitle, { class: 'title' }, () => 'Saved'),
          h(ToastDescription, { class: 'description' }, () => 'Your changes are saved'),
          h(ToastAction, { altText: 'Undo the change' }, () => 'Undo'),
          h(ToastClose, { 'aria-label': 'Close' }, () => '×'),
        ]),
        h(ToastViewport, { 'data-testid': 'viewport' }),
      ])
    },
  })
  mount(Fixture, { attachTo: document.body })
  return { open }
}

describe('given a Toast, in a real browser', () => {
  it('keeps class on the title and description', async () => {
    mountToast()

    await expect.poll(() => document.querySelector('.title')?.textContent).toBe('Saved')
    expect(document.querySelector('.description')?.textContent).toBe('Your changes are saved')
  })

  it.each(['Undo', '×'])('moves focus to the viewport when "%s" is activated by keyboard', async (label) => {
    const { open } = mountToast()
    await expect.poll(() => document.querySelector('[data-testid="viewport"] button')).toBeTruthy()
    const viewport = document.querySelector<HTMLElement>('[data-testid="viewport"]')!
    const button = [...viewport.querySelectorAll('button')].find(el => el.textContent === label)!

    button.focus()
    await userEvent.keyboard('{Enter}')

    await expect.poll(() => open.value).toBe(false)
    expect(document.activeElement).toBe(viewport)
  })

  it('moves focus to the viewport when a focused toast is dismissed with Escape', async () => {
    const { open } = mountToast()
    await expect.poll(() => document.querySelector('[data-testid="viewport"] button')).toBeTruthy()
    const viewport = document.querySelector<HTMLElement>('[data-testid="viewport"]')!
    viewport.querySelector<HTMLElement>('button')!.focus()

    await userEvent.keyboard('{Escape}')

    await expect.poll(() => open.value).toBe(false)
    expect(document.activeElement).toBe(viewport)
  })
})

type Details = ChangeEventDetails<ToastOpenChangeReason>

function mountSwipeToast(onBeforeUpdate?: (value: boolean, details: Details) => void) {
  const updates: Details[] = []
  mount(defineComponent({
    setup: () => () => h(ToastProvider, { duration: 60_000, swipeDirection: 'right', swipeThreshold: 50 }, () => [
      h(ToastRoot, {
        'data-testid': 'toast',
        'style': 'width: 200px; height: 60px',
        'onBeforeUpdate:open': (value: boolean, details: Details) => onBeforeUpdate?.(value, details),
        'onUpdate:open': (_: boolean, details: Details) => updates.push(details),
      }, () => h(ToastTitle, { 'data-testid': 'title' }, () => 'Swipe me')),
      h(ToastViewport),
    ]),
  }), { attachTo: document.body })
  return { updates, toast: () => document.querySelector<HTMLElement>('[data-testid="toast"]') }
}

// Real `PointerEvent`s with pointer capture: jsdom has neither. The swipe captures
// the pointer, so the events carry the real mouse's id.
async function swipe(target: HTMLElement, dx: number) {
  const pointerId = await hoverForMousePointerId(target)
  const rect = target.getBoundingClientRect()
  const x = rect.left + 10
  const y = rect.top + 10
  const init = { bubbles: true, cancelable: true, pointerId, pointerType: 'mouse', isPrimary: true, button: 0 }
  target.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientX: x, clientY: y }))
  target.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: x + 5, clientY: y }))
  target.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: x + dx, clientY: y }))
  const moveX = target.style.getPropertyValue('--reka-toast-swipe-move-x')
  const state = target.getAttribute('data-swipe')
  const userSelect = target.style.getPropertyValue('user-select')
  target.dispatchEvent(new PointerEvent('pointerup', { ...init, clientX: x + dx, clientY: y }))
  return { moveX, state, userSelect }
}

describe('given a Toast with a short duration, in a real browser', () => {
  it('pauses while the pointer is over the viewport and times out after it leaves', async () => {
    // Long enough for a slow machine to move the pointer over the toast before it closes.
    const duration = 4000
    const start = performance.now()
    const events: string[] = []
    const updates: Details[] = []
    mount(defineComponent({
      setup: () => () => h('div', [
        h('button', { 'data-testid': 'outside' }, 'Outside'),
        h(ToastProvider, { duration }, () => [
          h(ToastRoot, {
            'data-testid': 'toast',
            'onPause': () => events.push('pause'),
            'onResume': () => events.push('resume'),
            'onUpdate:open': (_: boolean, details: Details) => updates.push(details),
          }, () => h(ToastTitle, () => 'Hover me')),
          h(ToastViewport),
        ]),
      ]),
    }), { attachTo: document.body })
    await expect.poll(() => document.querySelector('[data-testid="toast"]')).toBeTruthy()

    await userEvent.hover(document.querySelector<HTMLElement>('[data-testid="toast"]')!)
    await expect.poll(() => events).toEqual(['pause'])
    // Paused well past the duration: still open.
    await new Promise(resolve => setTimeout(resolve, start + duration + 300 - performance.now()))
    expect(updates).toHaveLength(0)

    await userEvent.hover(document.querySelector<HTMLElement>('[data-testid="outside"]')!)
    await expect.poll(() => updates.map(d => d.reason), { timeout: duration + 2000 }).toEqual(['timeout'])
    expect(events).toEqual(['pause', 'resume'])
  })
})

describe('given a swipeable Toast, in a real browser', () => {
  it('sets the move variables while swiping and closes past the threshold with reason swipe', async () => {
    const { updates, toast } = mountSwipeToast()
    await expect.poll(() => toast()).toBeTruthy()

    const during = await swipe(toast()!, 80)
    expect(during).toEqual({ moveX: '80px', state: 'move', userSelect: 'none' })
    expect(toast()!.getAttribute('data-swipe')).toBe('end')
    expect(toast()!.style.getPropertyValue('--reka-toast-swipe-end-x')).toBe('80px')
    expect(updates.map(d => d.reason)).toEqual(['swipe'])
    expect(updates[0].event).toBeInstanceOf(PointerEvent)
  })

  it('snaps back below the threshold without closing', async () => {
    const { updates, toast } = mountSwipeToast()
    await expect.poll(() => toast()).toBeTruthy()

    await swipe(toast()!, 30)
    expect(toast()!.getAttribute('data-swipe')).toBe('cancel')
    expect(toast()!.style.getPropertyValue('user-select')).toBe('')
    expect(updates).toHaveLength(0)
  })

  it('snaps back when the swipe close is cancelled', async () => {
    const { updates, toast } = mountSwipeToast((_, details) => details.cancel())
    await expect.poll(() => toast()).toBeTruthy()

    await swipe(toast()!, 80)
    expect(toast()!.getAttribute('data-swipe')).toBe('cancel')
    expect(toast()!.style.getPropertyValue('--reka-toast-swipe-end-x')).toBe('')
    expect(toast()!.getAttribute('data-state')).toBe('open')
    expect(toast()!.style.getPropertyValue('user-select')).toBe('')
    expect(updates).toHaveLength(0)
  })
})

describe('given a swipeable Toast, with the real mouse', () => {
  const selected = () => document.getSelection()?.toString() ?? ''

  it('selects its text with a triple-click', async () => {
    const { updates, toast } = mountSwipeToast()
    await expect.poll(() => toast()).toBeTruthy()
    document.getSelection()?.removeAllRanges()

    await userEvent.tripleClick(document.querySelector<HTMLElement>('[data-testid="title"]')!)

    expect(selected()).toContain('Swipe me')
    expect(updates).toHaveLength(0)
  })

  it('selects its text with a drag that does not become a swipe', async () => {
    const { updates, toast } = mountSwipeToast()
    await expect.poll(() => toast()).toBeTruthy()
    document.getSelection()?.removeAllRanges()
    const title = document.querySelector<HTMLElement>('[data-testid="title"]')!
    const range = document.createRange()
    range.selectNodeContents(title)
    const text = range.getBoundingClientRect()
    const y = text.top + text.height / 2

    // Leftwards, against the right swipe: a text selection, not a swipe.
    await commands.mouseDrag(text.right - 1, y, text.left + 1, y, 10)

    expect(selected().length).toBeGreaterThan(0)
    expect(toast()!.hasAttribute('data-swipe')).toBe(false)
    expect(updates).toHaveLength(0)
  })

  // The text the drag had selected when the button was released, before the toast closes.
  async function dragAcrossTitle(dx: number) {
    const title = document.querySelector<HTMLElement>('[data-testid="title"]')!
    const range = document.createRange()
    range.selectNodeContents(title)
    const text = range.getBoundingClientRect()
    const y = text.top + text.height / 2
    let selectedOnRelease: string | undefined
    const read = () => { selectedOnRelease = selected() }
    window.addEventListener('pointerup', read, { capture: true, once: true })
    // 2px steps: the swipe starts once the pointer has moved past its 2px buffer.
    await commands.mouseDrag(text.left + 1, y, text.left + 1 + dx, y, dx / 2)
    return selectedOnRelease
  }

  it('closes on a swipe without selecting its text', async () => {
    const { updates, toast } = mountSwipeToast()
    await expect.poll(() => toast()).toBeTruthy()
    document.getSelection()?.removeAllRanges()

    expect(await dragAcrossTitle(80)).toBe('')

    await expect.poll(() => updates.map(d => d.reason)).toEqual(['swipe'])
  })

  it('snaps back on a short swipe without selecting its text, and stays selectable', async () => {
    const { updates, toast } = mountSwipeToast()
    await expect.poll(() => toast()).toBeTruthy()
    document.getSelection()?.removeAllRanges()

    expect(await dragAcrossTitle(30)).toBe('')

    expect(toast()!.getAttribute('data-swipe')).toBe('cancel')
    expect(toast()!.style.getPropertyValue('user-select')).toBe('')
    expect(updates).toHaveLength(0)
    await userEvent.tripleClick(document.querySelector<HTMLElement>('[data-testid="title"]')!)
    expect(selected()).toContain('Swipe me')
  })
})

// The toasts below count down in real time, and one `userEvent` action can take longer
// than a short toast lives when the machine is busy. So a toast that a test still has to
// act on gets `HOLD`, and only a toast that is left to close on its own gets `DURATION`.
const DURATION = 300
const HOLD = 60_000
// An upper bound for a toast to close on its own, not a margin a test has to fit in.
const CLOSES = { timeout: 5000 }

function mountToasts({ inDialog = false } = {}) {
  const open = ref<Record<string, boolean>>({})
  const durations = ref<Record<string, number>>({})
  const events = ref<Record<string, string[]>>({})
  const Fixture = defineComponent({
    setup() {
      const toasts = () => Object.keys(open.value).map(name => h(ToastRoot, {
        'key': name,
        'open': open.value[name],
        'duration': durations.value[name],
        'onUpdate:open': (value: boolean) => { open.value[name] = value },
        'onPause': () => events.value[name].push('pause'),
        'onResume': () => events.value[name].push('resume'),
        'style': 'height: 40px',
        'data-toast': name,
      }, () => [
        h(ToastDescription, () => name),
        h(ToastAction, { 'altText': 'Undo', 'data-action': name }, () => 'Undo'),
        h(ToastClose, { 'data-close': name }, () => 'x'),
      ]))
      const content = () => [
        h('button', { 'data-testid': 'outside', 'style': 'margin-top: 300px' }, 'outside'),
        h(ToastViewport, { style: 'position: fixed; top: 0; right: 0; width: 300px; list-style: none; margin: 0' }),
      ]
      // A modal layer mounts a backdrop below itself, so the content is positioned to stay
      // above it, as real dialog content is.
      const dialogContentProps = { 'aria-describedby': undefined, 'style': 'position: relative' }
      return () => h(ToastProvider, () => [
        ...toasts(),
        inDialog
          ? h(DialogRoot, { open: true }, () => h(DialogPortal, () => h(DialogContent, dialogContentProps, () => [h(DialogTitle, () => 'Dialog'), ...content()])))
          : content(),
      ])
    },
  })
  mount(Fixture, { attachTo: document.body })

  function show(name: string, duration: number) {
    durations.value[name] = duration
    events.value[name] = []
    open.value[name] = true
  }
  return { open, durations, events, show }
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const el = (selector: string) => document.querySelector<HTMLElement>(selector)

describe('toast close pause, in a real browser', () => {
  it.each(['action', 'close'])('starts the next toast timer after the last toast is closed by its %s button (#3154)', async (kind) => {
    const { open, show } = mountToasts()
    show('a', HOLD)
    await expect.poll(() => el(`[data-${kind}="a"]`)).toBeTruthy()
    await userEvent.click(el(`[data-${kind}="a"]`)!)
    await expect.poll(() => el('li')).toBeNull()
    await userEvent.hover(el('[data-testid="outside"]')!)

    show('b', DURATION)
    await expect.poll(() => open.value.b, CLOSES).toBe(false)
  })

  // No event tells the viewport that a toast went away under the pointer: it stops
  // listening with its last toast, and the hover pause has to be released right there.
  it('starts the next toast timer after the last toast is closed from code while hovered', async () => {
    const { open, events, show } = mountToasts()
    // The pause is only released while the document has focus, as it does for someone using the page.
    el('[data-testid="outside"]')!.focus()
    show('a', HOLD)
    await expect.poll(() => el('[data-toast="a"]')).toBeTruthy()
    await userEvent.hover(el('[data-toast="a"]')!)
    await expect.poll(() => events.value.a).toEqual(['pause'])

    open.value.a = false
    await expect.poll(() => el('li')).toBeNull()
    // Off the viewport, so the next toast is not paused by the pointer resting where it shows up.
    await userEvent.hover(el('[data-testid="outside"]')!)

    show('b', DURATION)
    await expect.poll(() => open.value.b, CLOSES).toBe(false)
  })

  it('resumes the other toast once the pointer leaves after one of two is closed by its action (#3154 variant)', async () => {
    const { open, durations, events, show } = mountToasts()
    show('a', HOLD)
    show('b', HOLD)
    await expect.poll(() => el('[data-action="a"]')).toBeTruthy()
    await userEvent.click(el('[data-action="a"]')!)
    await expect.poll(() => el('[data-action="a"]')).toBeNull()
    expect(events.value.b).toContain('pause')
    await userEvent.hover(el('[data-testid="outside"]')!)
    await expect.poll(() => events.value.b.at(-1)).toBe('resume')

    // A timer starts only while the toasts are not paused, so a pause that was never released keeps this one open.
    durations.value.b = DURATION
    await expect.poll(() => open.value.b, CLOSES).toBe(false)
  })

  it('starts the next toast timer after toasts are closed inside a modal dialog (#1795)', async () => {
    const { open, show } = mountToasts({ inDialog: true })
    show('a', HOLD)
    show('b', HOLD)
    await expect.poll(() => el('[data-close="b"]')).toBeTruthy()
    await userEvent.click(el('[data-close="b"]')!)
    await expect.poll(() => el('[data-close="b"]')).toBeNull()
    await userEvent.click(el('[data-close="a"]')!)
    await expect.poll(() => el('li')).toBeNull()
    await userEvent.hover(el('[data-testid="outside"]')!)

    show('c', DURATION)
    await expect.poll(() => open.value.c, CLOSES).toBe(false)
  })
})

describe('given a Toast with a native radio group, in a real browser', () => {
  // A native radio group is one tab stop, so Tab leaves it for the next element.
  it.each([null, 'b'])('tabs out of a radio group in a toast (checked: %s)', async (checked) => {
    const Fixture = defineComponent({
      setup() {
        return () => h(ToastProvider, { duration: 60_000 }, () => [
          h(ToastRoot, { open: true }, () => [
            h(ToastTitle, () => 'Pick one'),
            ...['a', 'b', 'c'].map(value => h('input', {
              'type': 'radio',
              'name': 'size',
              value,
              'checked': value === checked,
              'aria-label': value,
              'data-testid': value,
            })),
            h(ToastAction, { 'altText': 'Apply', 'data-testid': 'apply' }, () => 'Apply'),
          ]),
          h(ToastViewport),
        ])
      },
    })
    mount(Fixture, { attachTo: document.body })
    await expect.poll(() => document.querySelector('[data-testid="a"]')).toBeTruthy()

    // Start from the group's tab stop: Tab from an unchecked radio stops at the checked one first.
    document.querySelector<HTMLElement>(`[data-testid="${checked ?? 'a'}"]`)!.focus()
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(document.querySelector('[data-testid="apply"]'))
  })

  // A hidden radio can't take focus, so it is not the tab stop of its group.
  it('tabs to the first visible radio of a group whose first radio is hidden', async () => {
    const Fixture = defineComponent({
      setup() {
        return () => h(ToastProvider, { duration: 60_000 }, () => [
          h(ToastRoot, { open: true }, () => [
            h(ToastTitle, () => 'Pick one'),
            h(ToastAction, { 'altText': 'Undo', 'data-testid': 'undo' }, () => 'Undo'),
            ...['a', 'b', 'c'].map(value => h('input', {
              'type': 'radio',
              'name': 'size',
              value,
              'style': value === 'a' ? 'display: none' : undefined,
              'aria-label': value,
              'data-testid': value,
            })),
            h(ToastAction, { 'altText': 'Apply', 'data-testid': 'apply' }, () => 'Apply'),
          ]),
          h(ToastViewport),
        ])
      },
    })
    mount(Fixture, { attachTo: document.body })
    await expect.poll(() => document.querySelector('[data-testid="b"]')).toBeTruthy()

    document.querySelector<HTMLElement>('[data-testid="undo"]')!.focus()
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(document.querySelector('[data-testid="b"]'))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(document.querySelector('[data-testid="apply"]'))
  })
})

function mountPausableToast(providerProps: { disableHoverPause?: boolean, disableWindowBlurPause?: boolean } = {}) {
  const open = ref(true)
  const duration = ref(HOLD)
  const events: string[] = []
  const Fixture = defineComponent({
    setup() {
      return () => h(ToastProvider, { duration: duration.value, ...providerProps }, () => [
        h(ToastRoot, {
          'open': open.value,
          'onUpdate:open': (value: boolean) => { open.value = value },
          'onPause': () => events.push('pause'),
          'onResume': () => events.push('resume'),
          'style': 'height: 40px',
          'data-testid': 'toast',
        }, () => [
          h(ToastDescription, () => 'Saved'),
          h(ToastAction, { 'altText': 'Undo', 'data-action': '' }, () => 'Undo'),
        ]),
        h('button', { 'data-testid': 'outside', 'style': 'margin-top: 300px' }, 'outside'),
        h(ToastViewport, { style: 'position: fixed; top: 0; right: 0; width: 300px; list-style: none; margin: 0; padding: 0' }),
      ])
    },
  })
  mount(Fixture, { attachTo: document.body })

  // Called once the pointer, focus or window is where the test wants it. The toast holds
  // until then, and from here it closes after `DURATION` unless the toasts are paused.
  async function startCountdown() {
    duration.value = DURATION
    await nextTick()
  }
  return { open, events, startCountdown }
}

describe('toast pause options, in a real browser', () => {
  afterEach(async () => {
    window.dispatchEvent(new Event('focus'))
    await userEvent.unhover(document.body)
  })

  it('pauses while hovered by default, and closes once the pointer leaves', async () => {
    const { open, startCountdown } = mountPausableToast()
    await expect.poll(() => el('[data-testid="toast"]')).toBeTruthy()
    await userEvent.hover(el('[data-testid="toast"]')!)
    await startCountdown()
    await sleep(DURATION * 3)
    expect(open.value).toBe(true)

    await userEvent.hover(el('[data-testid="outside"]')!)
    await expect.poll(() => open.value, CLOSES).toBe(false)
  })

  it('keeps a hovered toast paused when focus leaves its action', async () => {
    const { open, events, startCountdown } = mountPausableToast()
    await expect.poll(() => el('[data-action]')).toBeTruthy()
    await userEvent.hover(el('[data-testid="toast"]')!)
    el('[data-action]')!.focus()
    el('[data-testid="outside"]')!.focus()

    await startCountdown()
    await sleep(DURATION * 3)
    expect(open.value).toBe(true)
    expect(events).toEqual(['pause'])

    await userEvent.hover(el('[data-testid="outside"]')!)
    await expect.poll(() => open.value, CLOSES).toBe(false)
    expect(events).toEqual(['pause', 'resume'])
  })

  it('keeps a toast paused by the window blur when the pointer leaves it', async () => {
    const { open, events, startCountdown } = mountPausableToast()
    await expect.poll(() => el('[data-testid="toast"]')).toBeTruthy()
    window.dispatchEvent(new Event('blur'))
    await userEvent.hover(el('[data-testid="toast"]')!)
    await userEvent.hover(el('[data-testid="outside"]')!)

    await startCountdown()
    await sleep(DURATION * 3)
    expect(open.value).toBe(true)
    expect(events).toEqual(['pause'])

    window.dispatchEvent(new Event('focus'))
    await expect.poll(() => open.value, CLOSES).toBe(false)
    expect(events).toEqual(['pause', 'resume'])
  })

  it('closes on time while hovered when the hover pause is off', async () => {
    const { open, startCountdown } = mountPausableToast({ disableHoverPause: true })
    await expect.poll(() => el('[data-testid="toast"]')).toBeTruthy()
    await userEvent.hover(el('[data-testid="toast"]')!)
    await startCountdown()
    await expect.poll(() => open.value, CLOSES).toBe(false)
  })

  it('stays open while its action is focused with both pauses off, and closes once focus leaves', async () => {
    const { open, startCountdown } = mountPausableToast({ disableHoverPause: true, disableWindowBlurPause: true })
    await expect.poll(() => el('[data-action]')).toBeTruthy()
    el('[data-action]')!.focus()
    await userEvent.hover(el('[data-testid="toast"]')!)
    await startCountdown()
    await sleep(DURATION * 3)
    expect(open.value).toBe(true)
    expect(document.activeElement).toBe(el('[data-action]'))

    el('[data-testid="outside"]')!.focus()
    await expect.poll(() => open.value, CLOSES).toBe(false)
  })

  it('stays open during a swipe when the hover pause is off, and closes after the swipe is let go', async () => {
    const { open, startCountdown } = mountPausableToast({ disableHoverPause: true })
    await expect.poll(() => el('[data-testid="toast"]')).toBeTruthy()
    const toast = el('[data-testid="toast"]')!
    const { left, top } = toast.getBoundingClientRect()
    // The swipe captures the pointer, which needs the id of an active one: see `hoverForMousePointerId`.
    const pointerId = await hoverForMousePointerId(toast)
    const init = { bubbles: true, pointerId, pointerType: 'touch', button: 0, isPrimary: true, clientY: top + 20 }
    toast.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientX: left + 20 }))
    toast.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: left + 40 }))
    await startCountdown()
    await sleep(DURATION * 3)
    expect(open.value).toBe(true)

    // Let go before the swipe threshold, so only the timer can close the toast.
    toast.dispatchEvent(new PointerEvent('pointerup', { ...init, clientX: left + 40 }))
    await expect.poll(() => open.value, CLOSES).toBe(false)
  })

  it('pauses while the window is blurred by default, and closes once it is focused again', async () => {
    const { open, startCountdown } = mountPausableToast()
    await expect.poll(() => el('[data-testid="toast"]')).toBeTruthy()
    window.dispatchEvent(new Event('blur'))
    await startCountdown()
    await sleep(DURATION * 3)
    expect(open.value).toBe(true)

    window.dispatchEvent(new Event('focus'))
    await expect.poll(() => open.value, CLOSES).toBe(false)
  })

  // When the window gets its focus back, the `focus` of the element that had it can come
  // in a later task than the `focus` of the window. The window `focus` alone must not
  // resume toasts that the focused action still holds.
  it.each([
    ['by default', {}],
    ['when the blur pause is off', { disableWindowBlurPause: true }],
  ])('stays paused by a focused action when the window is focused before the action, %s', async (_, props) => {
    const { open, events, startCountdown } = mountPausableToast(props)
    await expect.poll(() => el('[data-action]')).toBeTruthy()
    el('[data-action]')!.focus()
    window.dispatchEvent(new Event('blur'))
    window.dispatchEvent(new Event('focus'))
    expect(events).toEqual(['pause'])

    await startCountdown()
    await sleep(DURATION * 3)
    expect(open.value).toBe(true)

    el('[data-testid="outside"]')!.focus()
    await expect.poll(() => open.value, CLOSES).toBe(false)
  })

  it('closes on time while the window is blurred when the blur pause is off', async () => {
    const { open, startCountdown } = mountPausableToast({ disableWindowBlurPause: true })
    await expect.poll(() => el('[data-testid="toast"]')).toBeTruthy()
    window.dispatchEvent(new Event('blur'))
    await startCountdown()
    await expect.poll(() => open.value, CLOSES).toBe(false)
  })
})

// The window blur above is a dispatched event, which leaves the document focused. Here
// the window really loses focus, so the browser itself blurs the focused element and the
// window, and `document.hasFocus()` turns false.
//
// A headless page counts as focused whatever happens to its window, because the browser
// provider turns on the focus emulation of DevTools for it. The setting is one flag on
// the page that the last caller wins, so turning it on and off again from the session of
// the test leaves it off. Minimizing the window then takes the focus away, and restoring
// it gives the focus back. Both go through CDP: see `hasCDP`.
const send = (method: string, params: Record<string, unknown> = {}) => (cdp() as any).send(method, params)

async function setFocusEmulation(enabled: boolean) {
  await send('Emulation.setFocusEmulationEnabled', { enabled: !enabled })
  await send('Emulation.setFocusEmulationEnabled', { enabled })
}

async function setWindowFocused(focused: boolean) {
  const changed = new Promise(resolve => window.addEventListener(focused ? 'focus' : 'blur', resolve, { once: true }))
  const { windowId } = await send('Browser.getWindowForTarget')
  await send('Browser.setWindowBounds', { windowId, bounds: { windowState: focused ? 'normal' : 'minimized' } })
  await changed
}

describe.skipIf(!hasCDP)('toast window blur pause, when the window really loses focus', () => {
  beforeEach(() => setFocusEmulation(false))

  afterEach(async () => {
    if (!document.hasFocus())
      await setWindowFocused(true)
    await setFocusEmulation(true)
  })

  it('pauses while the window is blurred by default, and closes once it is focused again', async () => {
    const { open, events, startCountdown } = mountPausableToast()
    await expect.poll(() => el('[data-testid="outside"]')).toBeTruthy()
    el('[data-testid="outside"]')!.focus()

    await setWindowFocused(false)
    expect(document.hasFocus()).toBe(false)
    expect(events).toEqual(['pause'])
    await startCountdown()

    await setWindowFocused(true)
    expect(events).toEqual(['pause', 'resume'])
    await expect.poll(() => open.value, CLOSES).toBe(false)
  })

  it('keeps a toast with a focused action paused across a window blur by default', async () => {
    const { open, events, startCountdown } = mountPausableToast()
    await expect.poll(() => el('[data-action]')).toBeTruthy()
    el('[data-action]')!.focus()
    expect(events).toEqual(['pause'])

    // The blur of the action ends the focus pause, and the blur of the window pauses again.
    await setWindowFocused(false)
    expect(events).toEqual(['pause', 'resume', 'pause'])
    await startCountdown()

    // The window gets its focus back with the action active again, which keeps the pause.
    await setWindowFocused(true)
    expect(document.activeElement).toBe(el('[data-action]'))
    expect(events).toEqual(['pause', 'resume', 'pause'])
    expect(open.value).toBe(true)

    el('[data-testid="outside"]')!.focus()
    await expect.poll(() => open.value, CLOSES).toBe(false)
  })

  it('keeps a toast with a focused action paused by focus while the window is blurred and the blur pause is off', async () => {
    const { open, events, startCountdown } = mountPausableToast({ disableWindowBlurPause: true })
    await expect.poll(() => el('[data-action]')).toBeTruthy()
    const action = el('[data-action]')!
    action.focus()
    expect(events).toEqual(['pause'])

    // What the viewport goes by to tell a window blur from focus that moves elsewhere.
    const focusOut: Record<string, unknown> = {}
    action.addEventListener('focusout', (event) => {
      Object.assign(focusOut, {
        relatedTarget: event.relatedTarget,
        isActiveElement: document.activeElement === action,
        hasFocus: document.hasFocus(),
      })
    }, { once: true })

    await setWindowFocused(false)
    expect(focusOut).toEqual({ relatedTarget: null, isActiveElement: true, hasFocus: false })
    expect(document.activeElement).toBe(action)
    expect(events).toEqual(['pause'])
    await startCountdown()
    expect(events).toEqual(['pause'])
    expect(open.value).toBe(true)

    await setWindowFocused(true)
    expect(document.activeElement).toBe(action)
    // The window gets its focus back with the action active again, which keeps the pause.
    expect(events).toEqual(['pause'])
    expect(open.value).toBe(true)

    el('[data-testid="outside"]')!.focus()
    await expect.poll(() => open.value, CLOSES).toBe(false)
  })

  it('closes on time while the window is blurred when the blur pause is off and focus is outside the toasts', async () => {
    const { open, events, startCountdown } = mountPausableToast({ disableWindowBlurPause: true })
    await expect.poll(() => el('[data-testid="outside"]')).toBeTruthy()
    el('[data-testid="outside"]')!.focus()

    await setWindowFocused(false)
    expect(events).toEqual([])
    await startCountdown()
    await expect.poll(() => open.value, CLOSES).toBe(false)
    expect(document.hasFocus()).toBe(false)
  })

  // With the action focused the toasts are paused when the window blurs, and with the
  // last toast gone nothing is left to resume them. A pause that only a window blur would
  // justify must not outlive the toast when the blur pause is off.
  it('starts the next toast timer when the last toast closes in a blurred window and the blur pause is off', async () => {
    const { open, events, startCountdown } = mountPausableToast({ disableWindowBlurPause: true })
    await expect.poll(() => el('[data-action]')).toBeTruthy()
    el('[data-action]')!.focus()
    await setWindowFocused(false)
    expect(events).toEqual(['pause'])

    open.value = false
    await expect.poll(() => el('li')).toBeNull()
    await startCountdown()
    open.value = true
    await expect.poll(() => el('li')).toBeTruthy()

    await expect.poll(() => open.value, CLOSES).toBe(false)
    expect(document.hasFocus()).toBe(false)
  })
})
