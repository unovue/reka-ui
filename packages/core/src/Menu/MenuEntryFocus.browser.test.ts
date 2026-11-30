import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createApp, defineComponent, h, ref } from 'vue'
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRoot,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/DropdownMenu'
import { MenuAnchor, MenuContent, MenuItem, MenuRoot, MenuSub, MenuSubContent, MenuSubTrigger } from '.'

// A keyboard open moves focus straight to the first item: the content itself is
// not focused on the way (no focus/blur pair on it), while `entryFocus` is still
// emitted, and preventing it still keeps the focus on the content.

const wait = (ms = 60) => new Promise(resolve => setTimeout(resolve, ms))
const active = () => (document.activeElement as HTMLElement | null)?.dataset?.t ?? document.activeElement?.tagName.toLowerCase()

let cleanup: (() => void) | undefined
afterEach(() => {
  cleanup?.()
  cleanup = undefined
})

function render(renderFn: () => ReturnType<typeof h>) {
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp(defineComponent({ setup: () => renderFn }))
  app.mount(host)
  cleanup = () => {
    app.unmount()
    host.remove()
  }
}

/** Every element that received focus, in order, from now on (`focus`, which a nested focus does not skip). */
function recordFocus() {
  const focused: string[] = []
  const onFocusIn = (event: FocusEvent) => focused.push((event.target as HTMLElement).dataset?.t ?? (event.target as HTMLElement).tagName.toLowerCase())
  document.addEventListener('focus', onFocusIn, true)
  const prev = cleanup
  cleanup = () => {
    document.removeEventListener('focus', onFocusIn, true)
    prev?.()
  }
  return focused
}

describe('dropdown menu keyboard open', () => {
  function renderDropdown(dir?: 'ltr' | 'rtl') {
    render(() => h(DropdownMenuRoot, { modal: false, dir }, () => [
      h(DropdownMenuTrigger, { 'data-t': 'trigger' }, () => 'Open'),
      h(DropdownMenuContent, { 'data-t': 'content' }, () => [
        h(DropdownMenuItem, { 'data-t': 'a' }, () => 'A'),
        h(DropdownMenuSub, () => [
          h(DropdownMenuSubTrigger, { 'data-t': 'sub-trigger' }, () => 'More'),
          h(DropdownMenuSubContent, { 'data-t': 'sub-content' }, () => [
            h(DropdownMenuItem, { 'data-t': 'sa' }, () => 'SA'),
            h(DropdownMenuItem, { 'data-t': 'sb' }, () => 'SB'),
          ]),
        ]),
        h(DropdownMenuItem, { 'data-t': 'b' }, () => 'B'),
      ]),
    ]))
  }

  it('focuses the first item without focusing the content first', async () => {
    renderDropdown()
    ;(document.querySelector('[data-t=trigger]') as HTMLElement).focus()
    const focused = recordFocus()
    await userEvent.keyboard('{Enter}')
    await wait()
    expect(active()).toBe('a')
    expect(focused).toEqual(['a'])
  })

  it('focuses the first submenu item without focusing the submenu content first', async () => {
    renderDropdown()
    ;(document.querySelector('[data-t=trigger]') as HTMLElement).focus()
    await userEvent.keyboard('{Enter}')
    await wait()
    await userEvent.keyboard('{ArrowDown}')
    expect(active()).toBe('sub-trigger')
    const focused = recordFocus()
    await userEvent.keyboard('{ArrowRight}')
    await wait()
    expect(active()).toBe('sa')
    expect(focused).not.toContain('sub-content')
    expect(focused.at(-1)).toBe('sa')
  })

  it('opens a right-to-left submenu with ArrowLeft onto its first item', async () => {
    renderDropdown('rtl')
    ;(document.querySelector('[data-t=trigger]') as HTMLElement).focus()
    await userEvent.keyboard('{Enter}')
    await wait()
    await userEvent.keyboard('{ArrowDown}')
    const focused = recordFocus()
    await userEvent.keyboard('{ArrowLeft}')
    await wait()
    expect(active()).toBe('sa')
    expect(focused).not.toContain('sub-content')
  })
})

describe('menu content `entryFocus`', () => {
  function renderMenu(onEntryFocus: (event: Event) => void, onSubEntryFocus: (event: Event) => void = () => {}) {
    const open = ref(false)
    render(() => h('div', [
      h('button', {
        'data-t': 'opener',
        'onKeydown': (event: KeyboardEvent) => {
          if (event.key === 'Enter')
            open.value = true
        },
        'onClick': () => {
          open.value = true
        },
      }, 'Open'),
      h(MenuRoot, { 'open': open.value, 'onUpdate:open': (value: boolean) => open.value = value, 'modal': false }, () => [
        h(MenuAnchor),
        h(MenuContent, { 'data-t': 'content', onEntryFocus }, () => [
          h(MenuItem, { 'data-t': 'a' }, () => 'A'),
          h(MenuSub, () => [
            h(MenuSubTrigger, { 'data-t': 'sub-trigger' }, () => 'More'),
            h(MenuSubContent, { 'data-t': 'sub-content', 'onEntryFocus': onSubEntryFocus }, () => [
              h(MenuItem, { 'data-t': 'sa' }, () => 'SA'),
            ]),
          ]),
        ]),
      ]),
    ]))
  }

  it('is emitted once on a keyboard open, which then focuses the first item', async () => {
    const onEntryFocus = vi.fn()
    renderMenu(onEntryFocus)
    ;(document.querySelector('[data-t=opener]') as HTMLElement).focus()
    const focused = recordFocus()
    await userEvent.keyboard('{Enter}')
    await wait()
    expect(onEntryFocus).toHaveBeenCalledTimes(1)
    expect(onEntryFocus.mock.calls[0][0].defaultPrevented).toBe(false)
    expect(active()).toBe('a')
    expect(focused).toEqual(['a'])
  })

  it('keeps the focus on the content when prevented', async () => {
    const onEntryFocus = vi.fn((event: Event) => event.preventDefault())
    renderMenu(onEntryFocus)
    ;(document.querySelector('[data-t=opener]') as HTMLElement).focus()
    const focused = recordFocus()
    await userEvent.keyboard('{Enter}')
    await wait()
    expect(onEntryFocus).toHaveBeenCalledTimes(1)
    expect(active()).toBe('content')
    expect(focused).toEqual(['content'])
  })

  it('is emitted once on a pointer open, which keeps the focus on the content', async () => {
    const onEntryFocus = vi.fn()
    renderMenu(onEntryFocus)
    await userEvent.click(document.querySelector('[data-t=opener]') as HTMLElement)
    const focused = recordFocus()
    await wait()
    // The pointer open has already focused the content (emitting `entryFocus`) or does now.
    expect(onEntryFocus).toHaveBeenCalledTimes(1)
    expect(onEntryFocus.mock.calls[0][0].defaultPrevented).toBe(true)
    expect(active()).toBe('content')
    expect(focused).not.toContain('a')
  })

  it('is emitted by a submenu opened from the keyboard, and preventing it keeps the focus on the submenu content', async () => {
    const onSubEntryFocus = vi.fn((event: Event) => event.preventDefault())
    renderMenu(() => {}, onSubEntryFocus)
    ;(document.querySelector('[data-t=opener]') as HTMLElement).focus()
    await userEvent.keyboard('{Enter}')
    await wait()
    await userEvent.keyboard('{ArrowDown}')
    expect(active()).toBe('sub-trigger')
    await userEvent.keyboard('{ArrowRight}')
    await wait()
    expect(onSubEntryFocus).toHaveBeenCalled()
    expect(active()).toBe('sub-content')
  })

  it('is emitted once by a submenu opened from the keyboard, which then focuses its first item', async () => {
    const onSubEntryFocus = vi.fn()
    renderMenu(() => {}, onSubEntryFocus)
    ;(document.querySelector('[data-t=opener]') as HTMLElement).focus()
    await userEvent.keyboard('{Enter}')
    await wait()
    await userEvent.keyboard('{ArrowDown}')
    const focused = recordFocus()
    await userEvent.keyboard('{ArrowRight}')
    await wait()
    expect(onSubEntryFocus).toHaveBeenCalledTimes(1)
    expect(active()).toBe('sa')
    expect(focused).toEqual(['sa'])
  })
})
