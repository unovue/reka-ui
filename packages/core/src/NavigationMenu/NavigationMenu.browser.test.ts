import type { NavigationMenuChangeReason } from '.'
import type { ChangeEventDetails } from '@/shared'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref } from 'vue'
import { DialogContent, DialogPortal, DialogRoot, DialogTitle } from '@/Dialog'
import {
  NavigationMenuContent,
  NavigationMenuIndicator,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuRoot,
  NavigationMenuSub,
  NavigationMenuTrigger,
  NavigationMenuViewport,
} from '.'

type Details = ChangeEventDetails<NavigationMenuChangeReason>

// Hover intent needs real pointer events: jsdom has no `PointerEvent`, no
// layout and no `pointerenter`/`pointerleave` from pointer movement.
function mountMenu(props: Record<string, unknown> = {}) {
  const updates: Array<[string, Details]> = []
  const wrapper = mount(defineComponent({
    setup: () => () => h('div', { style: 'padding: 40px' }, [
      h('button', { 'data-testid': 'outside', 'style': 'display: block; margin-bottom: 120px' }, 'Outside'),
      h(NavigationMenuRoot, {
        ...props,
        'onUpdate:modelValue': (value: string, details: Details) => updates.push([value, details]),
      }, () => [
        h(NavigationMenuList, { style: 'display: flex; gap: 8px; list-style: none; margin: 0; padding: 0' }, () => [
          h(NavigationMenuItem, { value: 'one' }, () => [
            h(NavigationMenuTrigger, { 'data-testid': 'trigger-one' }, () => 'One'),
            h(NavigationMenuContent, { 'data-testid': 'content-one', 'style': 'width: 200px; height: 80px' }, () => h(NavigationMenuLink, { href: '#a' }, () => 'Link A')),
          ]),
          h(NavigationMenuItem, { value: 'two' }, () => [
            h(NavigationMenuTrigger, { 'data-testid': 'trigger-two' }, () => 'Two'),
            h(NavigationMenuContent, { 'data-testid': 'content-two', 'style': 'width: 200px; height: 80px' }, () => h(NavigationMenuLink, { href: '#b' }, () => 'Link B')),
          ]),
        ]),
        h(NavigationMenuViewport, { 'data-testid': 'viewport' }),
      ]),
    ]),
  }), { attachTo: document.body })
  const byTestId = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!
  return { wrapper, updates, byTestId }
}

let current: ReturnType<typeof mountMenu> | undefined
afterEach(() => {
  current?.wrapper.unmount()
  current = undefined
})

describe('given a NavigationMenu with a direction, in a real browser', () => {
  // The arrow keys follow the visual order: in RTL the next trigger or link is on the left.
  it.each([
    { dir: 'ltr', part: 'triggers', from: 'trigger-one', to: 'trigger-two', next: 'ArrowRight', prev: 'ArrowLeft' },
    { dir: 'ltr', part: 'content links', from: 'first', to: 'second', next: 'ArrowRight', prev: 'ArrowLeft' },
    { dir: 'rtl', part: 'triggers', from: 'trigger-one', to: 'trigger-two', next: 'ArrowLeft', prev: 'ArrowRight' },
    { dir: 'rtl', part: 'content links', from: 'first', to: 'second', next: 'ArrowLeft', prev: 'ArrowRight' },
  ] as const)('moves between $part with the horizontal arrow keys in $dir', async ({ dir, from, to, next, prev }) => {
    const Fixture = defineComponent({
      setup() {
        return () => h(NavigationMenuRoot, { dir, modelValue: 'one' }, () => h(NavigationMenuList, () => [
          h(NavigationMenuItem, { value: 'one' }, () => [
            h(NavigationMenuTrigger, { 'data-testid': 'trigger-one' }, () => 'One'),
            h(NavigationMenuContent, () => ['first', 'second'].map(id =>
              h(NavigationMenuLink, { 'href': `#${id}`, 'data-testid': id }, () => id),
            )),
          ]),
          h(NavigationMenuItem, { value: 'two' }, () => [
            h(NavigationMenuTrigger, { 'data-testid': 'trigger-two' }, () => 'Two'),
          ]),
        ]))
      },
    })
    mount(Fixture, { attachTo: document.body })
    const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
    await expect.poll(() => get('second')).toBeTruthy()

    get(from)!.focus()
    await userEvent.keyboard(`{${next}}`)
    expect(document.activeElement).toBe(get(to))
    await userEvent.keyboard(`{${prev}}`)
    expect(document.activeElement).toBe(get(from))
  })
})

describe('given a NavigationMenu, in a real browser', () => {
  it('opens on hover after delayDuration with trigger-hover and closes on leave with pointer-leave', async () => {
    current = mountMenu({ delayDuration: 100 })
    const { byTestId, updates } = current

    // The delay itself is asserted with fake timers in `useNavigationMenu.test.ts`.
    await userEvent.hover(byTestId('trigger-one'))
    await expect.poll(() => byTestId('trigger-one').hasAttribute('data-popup-open')).toBe(true)
    expect(updates[0][0]).toBe('one')
    expect(updates[0][1].reason).toBe('trigger-hover')
    expect(updates[0][1].event).toBeInstanceOf(PointerEvent)

    await userEvent.hover(byTestId('outside'))
    await expect.poll(() => byTestId('trigger-one').hasAttribute('data-popup-open')).toBe(false)
    expect(updates.map(([value, d]) => [value, d.reason])).toEqual([['one', 'trigger-hover'], ['', 'pointer-leave']])
  })

  it('switches between open triggers on hover without closing', async () => {
    current = mountMenu({ delayDuration: 100 })
    const { byTestId, updates } = current

    await userEvent.hover(byTestId('trigger-one'))
    await expect.poll(() => byTestId('trigger-one').hasAttribute('data-popup-open')).toBe(true)
    await userEvent.hover(byTestId('trigger-two'))
    await expect.poll(() => byTestId('trigger-two').hasAttribute('data-popup-open')).toBe(true)
    expect(updates.map(([value, d]) => [value, d.reason])).toEqual([['one', 'trigger-hover'], ['two', 'trigger-hover']])
  })

  it('does not open on hover with disableHoverTrigger', async () => {
    current = mountMenu({ delayDuration: 50, disableHoverTrigger: true })
    const { byTestId, updates } = current

    await userEvent.hover(byTestId('trigger-one'))
    await new Promise(resolve => setTimeout(resolve, 200))
    expect(updates).toHaveLength(0)
    await userEvent.click(byTestId('trigger-one'))
    await expect.poll(() => updates.map(([value, d]) => [value, d.reason])).toEqual([['one', 'trigger-press']])
  })

  it('sizes the viewport from the open content', async () => {
    current = mountMenu({ delayDuration: 50 })
    const { byTestId } = current

    await userEvent.click(byTestId('trigger-one'))
    await expect.poll(() => byTestId('viewport').style.getPropertyValue('--reka-navigation-menu-viewport-width')).toBe('200px')
    expect(byTestId('viewport').style.getPropertyValue('--reka-navigation-menu-viewport-height')).toBe('80px')
  })
})

// #2827: the viewport and contents wait for CSS transitions; the root reports
// `update:openComplete` from the viewport.
describe('given a NavigationMenu with CSS transitions', () => {
  it('keeps the viewport until its exit transition ends and reports both directions', async () => {
    const style = document.createElement('style')
    style.textContent = `
      .fade { opacity: 1; transition: opacity 150ms linear; }
      .fade[data-starting-style], .fade[data-ending-style] { opacity: 0; }
    `
    document.head.appendChild(style)
    const value = ref('')
    const onOpenComplete = vi.fn()
    const wrapper = mount(defineComponent({
      setup: () => () => h(NavigationMenuRoot, { 'modelValue': value.value, 'onUpdate:openComplete': onOpenComplete }, () => [
        h(NavigationMenuList, () => ['a', 'b'].map(item => h(NavigationMenuItem, { value: item }, () => [
          h(NavigationMenuTrigger, () => item),
          h(NavigationMenuContent, { 'data-testid': `content-${item}`, 'class': 'fade' }, () => h('div', { style: 'width: 100px; height: 50px' }, item)),
        ]))),
        h(NavigationMenuViewport, { 'data-testid': 'viewport', 'class': 'fade' }),
      ]),
    }), { attachTo: document.body })
    const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
    await new Promise(resolve => requestAnimationFrame(resolve))

    value.value = 'a'
    await vi.waitFor(() => expect(onOpenComplete).toHaveBeenCalledWith(true))
    expect(get('content-a')).not.toBeNull()

    // Switching items keeps the viewport open: the old content fades out.
    value.value = 'b'
    await vi.waitFor(() => expect(get('content-a')?.hasAttribute('data-ending-style')).toBe(true))
    await vi.waitFor(() => expect(get('content-b')).not.toBeNull())
    await vi.waitFor(() => expect(get('content-a')).toBeNull())
    expect(onOpenComplete.mock.calls).toEqual([[true]])

    const closedAt = performance.now()
    value.value = ''
    await vi.waitFor(() => expect(get('viewport')?.hasAttribute('data-ending-style')).toBe(true))
    await vi.waitFor(() => expect(get('viewport')).toBeNull())
    expect(performance.now() - closedAt).toBeGreaterThanOrEqual(130)
    expect(onOpenComplete.mock.calls).toEqual([[true], [false]])

    wrapper.unmount()
    style.remove()
  })
})

// #1522: a list that wraps onto several rows (or columns). The existing
// variables keep today's values; the cross-offset variables follow the active
// trigger's row (or column).
describe('given a NavigationMenu whose list wraps', () => {
  const VIEWPORT_VARS = ['left', 'top', 'width', 'height', 'cross-offset'] as const
  const INDICATOR_VARS = ['size', 'position', 'cross-offset'] as const
  const pick = (from: Record<string, string>, keys: Record<string, string> = {}) =>
    Object.fromEntries(Object.keys(keys).map(key => [key, from[key]]))

  function mountWrapped(options: { rootTop?: number, contentHeight?: number, rootWidth?: number, orientation?: 'horizontal' | 'vertical', dir?: 'ltr' | 'rtl', itemStyle?: string } = {}) {
    const { rootTop = 300, contentHeight = 200, rootWidth = 300, orientation = 'horizontal', dir = 'ltr', itemStyle = '' } = options
    const vertical = orientation === 'vertical'
    const value = ref('')
    const wrapper = mount(defineComponent({
      setup: () => () => h('div', { style: `position: absolute; left: 100px; top: ${rootTop}px` }, [
        h(NavigationMenuRoot, {
          'style': `position: relative; width: ${rootWidth}px`,
          orientation,
          dir,
          'modelValue': value.value,
          'onUpdate:modelValue': (next: string) => { value.value = next },
        }, () => [
          h(NavigationMenuList, {
            style: `display: flex; flex-wrap: wrap; ${vertical ? 'flex-direction: column; height: 80px;' : ''} margin: 0; padding: 0; list-style: none`,
          }, () => [
            ...['a', 'b', 'c', 'd', 'e'].map(item => h(NavigationMenuItem, { value: item, style: itemStyle }, () => [
              h(NavigationMenuTrigger, { 'data-testid': item, 'style': 'box-sizing: border-box; width: 100px; height: 40px' }, () => item),
              h(NavigationMenuContent, { style: `width: 150px; height: ${contentHeight}px` }, () => item),
            ])),
            h(NavigationMenuIndicator, { 'data-testid': 'indicator', 'style': 'position: absolute' }),
          ]),
          h(NavigationMenuViewport, { 'data-testid': 'viewport', 'style': 'position: absolute' }),
        ]),
      ]),
    }), { attachTo: document.body })

    const read = (id: string, prefix: string, names: readonly string[]): Record<string, string> => {
      const style = document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!.style
      return Object.fromEntries(names.map(name => [name, style.getPropertyValue(`--reka-navigation-menu-${prefix}-${name}`)]))
    }
    const snapshot = () => ({ viewport: read('viewport', 'viewport', VIEWPORT_VARS), indicator: read('indicator', 'indicator', INDICATOR_VARS) })
    // Opened through the model: the center-aligned viewport covers the triggers.
    // The values settle over a few frames (content swap, resize observers), so
    // poll until they match.
    async function expectOpen(item: string, expected: Record<string, Record<string, string>>) {
      value.value = item
      await nextTick()
      await expect.poll(() => {
        const current = snapshot()
        return { viewport: pick(current.viewport, expected.viewport), indicator: pick(current.indicator, expected.indicator) }
      }).toEqual({ viewport: expected.viewport ?? {}, indicator: expected.indicator ?? {} })
    }
    return { wrapper, expectOpen }
  }

  let wrapped: ReturnType<typeof mountWrapped> | undefined
  afterEach(() => {
    wrapped?.wrapper.unmount()
    wrapped = undefined
  })

  it('places the cross offsets on the active trigger\'s row and keeps the existing values', async () => {
    await page.viewport(1280, 800)
    wrapped = mountWrapped()

    // `a` is on the first row, `d` starts the second one.
    await wrapped.expectOpen('a', {
      viewport: { 'left': '-25px', 'top': '-80px', 'width': '150px', 'height': '200px', 'cross-offset': '40px' },
      indicator: { 'size': '100px', 'position': '0px', 'cross-offset': '40px' },
    })
    await wrapped.expectOpen('d', {
      viewport: { 'left': '-25px', 'top': '-40px', 'width': '150px', 'height': '200px', 'cross-offset': '80px' },
      indicator: { 'size': '100px', 'position': '0px', 'cross-offset': '80px' },
    })
  })

  it('measures the indicator cross offset from the list when the items are positioned', async () => {
    await page.viewport(1280, 800)
    wrapped = mountWrapped({ itemStyle: 'position: relative' })

    await wrapped.expectOpen('a', { indicator: { 'size': '100px', 'position': '0px', 'cross-offset': '40px' } })
    await wrapped.expectOpen('d', { indicator: { 'size': '100px', 'position': '0px', 'cross-offset': '80px' } })
  })

  it('keeps the clamped top while the cross offset follows the row', async () => {
    await page.viewport(1280, 800)
    wrapped = mountWrapped({ rootTop: 10 })

    await wrapped.expectOpen('a', { viewport: { 'top': '0px', 'cross-offset': '40px' } })
    await wrapped.expectOpen('d', { viewport: { 'top': '0px', 'cross-offset': '80px' } })
  })

  it('gives a single row the same values as before', async () => {
    await page.viewport(1280, 800)
    wrapped = mountWrapped({ rootWidth: 600, contentHeight: 30 })

    await wrapped.expectOpen('d', {
      viewport: { 'left': '275px', 'top': '5px', 'width': '150px', 'height': '30px', 'cross-offset': '40px' },
      indicator: { 'size': '100px', 'position': '300px', 'cross-offset': '40px' },
    })
  })

  it('places the cross offsets on the active trigger\'s column when vertical', async () => {
    await page.viewport(1280, 800)
    wrapped = mountWrapped({ orientation: 'vertical', contentHeight: 30 })

    // Two triggers per column: `d` is in the second one.
    await wrapped.expectOpen('a', {
      viewport: { 'left': '-25px', 'top': '5px', 'width': '150px', 'height': '30px', 'cross-offset': '100px' },
      indicator: { 'size': '40px', 'position': '0px', 'cross-offset': '100px' },
    })
    await wrapped.expectOpen('d', {
      viewport: { 'left': '75px', 'top': '45px', 'width': '150px', 'height': '30px', 'cross-offset': '200px' },
      indicator: { 'size': '40px', 'position': '40px', 'cross-offset': '200px' },
    })
  })

  it('measures the vertical cross offsets from the right in RTL', async () => {
    await page.viewport(1280, 800)
    wrapped = mountWrapped({ orientation: 'vertical', dir: 'rtl', contentHeight: 30 })

    await wrapped.expectOpen('a', { viewport: { 'cross-offset': '100px' }, indicator: { 'cross-offset': '100px' } })
    await wrapped.expectOpen('d', { viewport: { 'cross-offset': '200px' }, indicator: { 'cross-offset': '200px' } })
  })
})

describe('given an open NavigationMenu with native radios, in a real browser', () => {
  // A native radio group is one tab stop, so Tab leaves it for the next element.
  it.each([
    { checked: null, from: 'a' },
    { checked: 'b', from: 'b' },
  ])('tabs out of a radio group in the content (checked: $checked)', async ({ checked, from }) => {
    const Fixture = defineComponent({
      setup() {
        return () => h(NavigationMenuRoot, { modelValue: 'one' }, () => h(NavigationMenuList, () => [
          h(NavigationMenuItem, { value: 'one' }, () => [
            h(NavigationMenuTrigger, () => 'One'),
            h(NavigationMenuContent, () => [
              ...['a', 'b', 'c'].map(value => h('input', {
                'type': 'radio',
                'name': 'size',
                value,
                'checked': value === checked,
                'aria-label': value,
                'data-testid': value,
              })),
              h(NavigationMenuLink, { 'href': '#link', 'data-testid': 'link' }, () => 'Link'),
            ]),
          ]),
        ]))
      },
    })
    mount(Fixture, { attachTo: document.body })
    await expect.poll(() => document.querySelector('[data-testid="link"]')).toBeTruthy()

    document.querySelector<HTMLElement>(`[data-testid="${from}"]`)!.focus()
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(document.querySelector('[data-testid="link"]'))
  })

  // A hidden radio can't take focus, so it is not the tab stop of its group.
  it('tabs to the first visible radio of a group whose first radio is hidden', async () => {
    const Fixture = defineComponent({
      setup() {
        return () => h(NavigationMenuRoot, { modelValue: 'one' }, () => h(NavigationMenuList, () => [
          h(NavigationMenuItem, { value: 'one' }, () => [
            h(NavigationMenuTrigger, () => 'One'),
            h(NavigationMenuContent, () => [
              h(NavigationMenuLink, { 'href': '#first', 'data-testid': 'first' }, () => 'First'),
              ...['a', 'b', 'c'].map(value => h('input', {
                'type': 'radio',
                'name': 'size',
                value,
                'style': value === 'a' ? 'display: none' : undefined,
                'aria-label': value,
                'data-testid': value,
              })),
              h(NavigationMenuLink, { 'href': '#link', 'data-testid': 'link' }, () => 'Link'),
            ]),
          ]),
        ]))
      },
    })
    mount(Fixture, { attachTo: document.body })
    await expect.poll(() => document.querySelector('[data-testid="link"]')).toBeTruthy()

    document.querySelector<HTMLElement>('[data-testid="first"]')!.focus()
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(document.querySelector('[data-testid="b"]'))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(document.querySelector('[data-testid="link"]'))
  })

  // Leaving the content takes all of it out of the tab order. With its checked radio out,
  // the browser would otherwise make the group's unchecked radios tab stops.
  it('takes every radio out of the tab order when focus leaves the content, and restores it', async () => {
    const Fixture = defineComponent({
      setup() {
        return () => h('div', [
          h(NavigationMenuRoot, { modelValue: 'one' }, () => h(NavigationMenuList, () => [
            h(NavigationMenuItem, { value: 'one' }, () => [
              h(NavigationMenuTrigger, () => 'One'),
              h(NavigationMenuContent, () => [
                ...['a', 'b', 'c'].map(value => h('input', {
                  'type': 'radio',
                  'name': 'size',
                  value,
                  'checked': value === 'b',
                  'aria-label': value,
                  'data-testid': value,
                })),
                h(NavigationMenuLink, { 'href': '#link', 'data-testid': 'link' }, () => 'Link'),
              ]),
            ]),
          ])),
          h('button', { 'type': 'button', 'data-testid': 'outside' }, 'Outside'),
        ])
      },
    })
    mount(Fixture, { attachTo: document.body })
    await expect.poll(() => document.querySelector('[data-testid="link"]')).toBeTruthy()
    const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!

    get('link').focus()
    get('outside').focus()
    await expect.poll(() => get('link').tabIndex).toBe(-1)
    expect(['a', 'b', 'c'].map(id => get(id).tabIndex)).toEqual([-1, -1, -1])

    // Coming back restores all of it.
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    expect(document.activeElement).toBe(get('link'))
    expect(['a', 'b', 'c', 'link'].map(id => get(id).tabIndex)).toEqual([0, 0, 0, 0])
  })

  // A radio inside `<fieldset disabled>` can't take focus, so it is not its group's tab stop.
  it('enters the content at an enabled radio when the checked radio of its group is in a disabled fieldset', async () => {
    const Fixture = defineComponent({
      setup() {
        return () => h(NavigationMenuRoot, { modelValue: 'one' }, () => h(NavigationMenuList, () => [
          h(NavigationMenuItem, { value: 'one' }, () => [
            h(NavigationMenuTrigger, { 'data-testid': 'trigger' }, () => 'One'),
            h(NavigationMenuContent, () => [
              h('fieldset', { disabled: true }, [
                h('input', { 'type': 'radio', 'name': 'size', 'value': 'a', 'checked': true, 'aria-label': 'a' }),
              ]),
              h('input', { 'type': 'radio', 'name': 'size', 'value': 'b', 'aria-label': 'b', 'data-testid': 'b' }),
            ]),
          ]),
        ]))
      },
    })
    mount(Fixture, { attachTo: document.body })
    await expect.poll(() => document.querySelector('[data-testid="b"]')).toBeTruthy()

    document.querySelector<HTMLElement>('[data-testid="trigger"]')!.focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(document.querySelector('[data-testid="b"]'))
  })
})

describe('given an open NavigationMenu inside a modal Dialog, in a real browser', () => {
  // The content moves focus itself on Tab, so the Dialog's focus trap must not move it a second time.
  it('tabs through every link of the content without skipping the last one', async () => {
    const Fixture = defineComponent({
      setup() {
        return () => h(DialogRoot, { open: true }, () => h(DialogPortal, () => h(DialogContent, { 'aria-describedby': undefined }, () => [
          h(DialogTitle, () => 'Title'),
          h(NavigationMenuRoot, { modelValue: 'one' }, () => h(NavigationMenuList, () => [
            h(NavigationMenuItem, { value: 'one' }, () => [
              h(NavigationMenuTrigger, { 'data-testid': 'trigger' }, () => 'One'),
              h(NavigationMenuContent, () => ['first', 'second', 'last'].map(id =>
                h(NavigationMenuLink, { 'href': `#${id}`, 'data-testid': id }, () => id),
              )),
            ]),
          ])),
        ])))
      },
    })
    mount(Fixture, { attachTo: document.body })
    const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
    await expect.poll(() => get('last')).toBeTruthy()

    get('first')!.focus()
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('second'))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(get('last'))
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    expect(document.activeElement).toBe(get('second'))
  })
})

// The content stays while the viewport animates out, whoever closed the menu.
it.each(['link', 'parent'])('keeps the content in the viewport until its exit animation ends when the %s closes the menu', async (closedBy) => {
  const value = ref('one')
  const wrapper = mount(() => h(NavigationMenuRoot, {
    'modelValue': value.value,
    'onUpdate:modelValue': (next: string) => { value.value = next },
  }, () => [
    h('style', `
      @keyframes fadeOut { to { opacity: 0 } }
      .viewport[data-state="closed"] { animation: fadeOut 1s paused }
    `),
    h(NavigationMenuList, () => h(NavigationMenuItem, { value: 'one' }, () => [
      h(NavigationMenuTrigger, () => 'One'),
      h(NavigationMenuContent, () => h(NavigationMenuLink, { href: '#link' }, () => 'Link')),
    ])),
    h(NavigationMenuViewport, { class: 'viewport' }),
  ]), { attachTo: document.body })
  await expect.poll(() => document.querySelector('.viewport')?.textContent).toBe('Link')
  const viewport = document.querySelector('.viewport')!
  if (closedBy === 'link')
    await userEvent.click(viewport.querySelector('a')!)
  else
    value.value = ''
  await expect.poll(() => viewport.getAttribute('data-state')).toBe('closed')

  expect(viewport.textContent).toBe('Link')
  viewport.getAnimations()[0].finish()
  await expect.poll(() => viewport.isConnected).toBe(false)
  wrapper.unmount()
})

// Closed but still animating out, the content leaves Escape to whatever is below it.
it.each(['link', 'parent'])('does not take Escape during the exit animation when the %s closed the menu', async (closedBy) => {
  const value = ref('')
  const isDialogOpen = ref(true)
  const wrapper = mount(() => h(DialogRoot, {
    'open': isDialogOpen.value,
    'onUpdate:open': (next: boolean) => { isDialogOpen.value = next },
  }, () => h(DialogPortal, () => h(DialogContent, { 'aria-describedby': undefined }, () => [
    h(DialogTitle, () => 'Dialog'),
    h('button', { 'data-testid': 'outside' }, 'Outside'),
    h(NavigationMenuRoot, {
      'modelValue': value.value,
      'onUpdate:modelValue': (next: string) => { value.value = next },
    }, () => [
      h('style', `
        @keyframes fadeOut { to { opacity: 0 } }
        .viewport[data-state="closed"] { animation: fadeOut 1s paused }
      `),
      h(NavigationMenuList, () => h(NavigationMenuItem, { value: 'one' }, () => [
        h(NavigationMenuTrigger, () => 'One'),
        h(NavigationMenuContent, () => h(NavigationMenuLink, { href: '#link' }, () => 'Link')),
      ])),
      h(NavigationMenuViewport, { class: 'viewport' }),
    ]),
  ]))), { attachTo: document.body })
  await expect.poll(() => document.querySelector('[data-testid="outside"]')).toBeTruthy()
  value.value = 'one'
  await expect.poll(() => document.querySelector('.viewport')?.textContent).toBe('Link')
  const viewport = document.querySelector('.viewport')!
  if (closedBy === 'link')
    await userEvent.click(viewport.querySelector('a')!)
  else
    value.value = ''
  await expect.poll(() => viewport.getAttribute('data-state')).toBe('closed')
  expect(viewport.textContent).toBe('Link')

  const outside = document.querySelector<HTMLElement>('[data-testid="outside"]')!
  outside.focus()
  const focused: (EventTarget | null)[] = []
  document.addEventListener('focusin', event => focused.push(event.target), { once: true })
  await userEvent.keyboard('{Escape}')

  await expect.poll(() => isDialogOpen.value).toBe(false)
  expect(focused.filter(target => (target as HTMLElement).textContent === 'One')).toEqual([])
  wrapper.unmount()
})

it('does not take Escape in an open sub menu while the root viewport closes, and does again once reopened', async () => {
  const value = ref('')
  const subValue = ref('sub')
  const isDialogOpen = ref(true)
  const wrapper = mount(() => h(DialogRoot, {
    'open': isDialogOpen.value,
    'onUpdate:open': (next: boolean) => { isDialogOpen.value = next },
  }, () => h(DialogPortal, () => h(DialogContent, { 'aria-describedby': undefined }, () => [
    h(DialogTitle, () => 'Dialog'),
    h('button', { 'data-testid': 'outside' }, 'Outside'),
    h(NavigationMenuRoot, {
      'modelValue': value.value,
      'onUpdate:modelValue': (next: string) => { value.value = next },
    }, () => [
      h('style', `
        @keyframes fadeOut { to { opacity: 0 } }
        .viewport[data-state="closed"] { animation: fadeOut 1s paused }
      `),
      h(NavigationMenuList, () => h(NavigationMenuItem, { value: 'one' }, () => [
        h(NavigationMenuTrigger, () => 'One'),
        h(NavigationMenuContent, () => h(NavigationMenuSub, {
          'modelValue': subValue.value,
          'onUpdate:modelValue': (next: string) => { subValue.value = next },
        }, () => h(NavigationMenuList, () => h(NavigationMenuItem, { value: 'sub' }, () => [
          h(NavigationMenuTrigger, { 'data-testid': 'sub-trigger' }, () => 'Sub'),
          h(NavigationMenuContent, () => h(NavigationMenuLink, { href: '#link' }, () => 'Link')),
        ])))),
      ])),
      h(NavigationMenuViewport, { class: 'viewport' }),
    ]),
  ]))), { attachTo: document.body })
  await expect.poll(() => document.querySelector('[data-testid="outside"]')).toBeTruthy()
  value.value = 'one'
  await expect.poll(() => document.querySelector('.viewport')?.textContent).toContain('Link')
  const viewport = document.querySelector('.viewport')!
  value.value = ''
  await expect.poll(() => viewport.getAttribute('data-state')).toBe('closed')
  expect(viewport.textContent).toContain('Link')

  // Open again before the exit ends: the sub menu is still open, and takes Escape.
  value.value = 'one'
  await expect.poll(() => viewport.getAttribute('data-state')).toBe('open')
  await userEvent.keyboard('{Escape}')
  await expect.poll(() => subValue.value).toBe('')
  expect(isDialogOpen.value).toBe(true)

  subValue.value = 'sub'
  await expect.poll(() => viewport.textContent).toContain('Link')
  value.value = ''
  await expect.poll(() => viewport.getAttribute('data-state')).toBe('closed')
  document.querySelector<HTMLElement>('[data-testid="outside"]')!.focus()
  await userEvent.keyboard('{Escape}')
  await expect.poll(() => isDialogOpen.value).toBe(false)
  expect(subValue.value).toBe('sub')
  wrapper.unmount()
})

it('takes Escape in a menu of its own, in a dialog under the content of a closed menu', async () => {
  const outer = ref('')
  const inner = ref('')
  const isDialogOpen = ref(true)
  const wrapper = mount(() => h(NavigationMenuRoot, { modelValue: outer.value, unmountOnHide: false }, () => [
    h(NavigationMenuList, () => h(NavigationMenuItem, { value: 'outer' }, () => [
      h(NavigationMenuTrigger, () => 'Outer'),
      h(NavigationMenuContent, () => h(DialogRoot, {
        'open': isDialogOpen.value,
        'onUpdate:open': (next: boolean) => { isDialogOpen.value = next },
      }, () => h(DialogPortal, () => h(DialogContent, { 'aria-describedby': undefined }, () => [
        h(DialogTitle, () => 'Dialog'),
        h(NavigationMenuRoot, {
          'modelValue': inner.value,
          'onUpdate:modelValue': (next: string) => { inner.value = next },
        }, () => h(NavigationMenuList, () => h(NavigationMenuItem, { value: 'inner' }, () => [
          h(NavigationMenuTrigger, () => 'Inner'),
          h(NavigationMenuContent, { 'data-testid': 'inner' }, () => h(NavigationMenuLink, { href: '#link' }, () => 'Link')),
        ]))),
      ])))),
    ])),
    h(NavigationMenuViewport, { class: 'viewport' }),
  ]), { attachTo: document.body })
  await expect.poll(() => document.querySelector('.viewport, [role="dialog"]')).toBeTruthy()
  outer.value = 'outer'
  await nextTick()
  await expect.poll(() => document.querySelector('[role="dialog"]')).toBeTruthy()
  outer.value = ''
  await nextTick()
  inner.value = 'inner'
  await expect.poll(() => document.querySelector('[data-testid="inner"]')).toBeTruthy()

  await userEvent.keyboard('{Escape}')
  await expect.poll(() => inner.value).toBe('')
  expect(isDialogOpen.value).toBe(true)
  wrapper.unmount()
})
