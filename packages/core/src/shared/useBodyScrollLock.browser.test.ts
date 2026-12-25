import type { ScrollBodyOption } from './types'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { commands } from 'vitest/browser'
import { defineComponent, h, nextTick } from 'vue'
import { ConfigProvider } from '@/ConfigProvider'
import { useBodyScrollLock } from './useBodyScrollLock'

// These cover the explicit `scrollBody: { padding, margin }` offsets. The default (`true`) keeps the
// layout with `scrollbar-gutter: stable` instead, covered by useBodyScrollLock.test.ts.
// Headless Chromium draws no scrollbar, so the lock sees no gap to make up for. Reporting a
// window wider than the document gives it one. No scrollbar really goes away on lock, so
// instead of standing still the content moves left by exactly the gap that was added.
const GAP = 15
let gap = GAP

const Locker = defineComponent({
  setup(_, { expose }) {
    expose({ locked: useBodyScrollLock(false) })
    return () => null
  },
})

function mountLockers(scrollBody?: boolean | ScrollBodyOption) {
  const lockers: { locked: boolean }[] = []
  const setLocker = (index: number) => (instance: unknown) => {
    lockers[index] = instance as { locked: boolean }
  }
  mount(defineComponent({
    setup: () => () => h(ConfigProvider, { scrollBody }, () => [
      h(Locker, { ref: setLocker(0) }),
      h(Locker, { ref: setLocker(1) }),
    ]),
  }), { attachTo: document.body })

  return async (index: number, locked: boolean) => {
    lockers[index].locked = locked
    await nextTick()
    await nextTick()
    // v3 defers the lock and the unlock by a macrotask
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}

let sheet: HTMLStyleElement
let reference: HTMLElement

function styleBody({ css = '', inline }: { css?: string, inline?: string }) {
  sheet.textContent = `body { margin: 0 } ${css}`
  if (inline)
    document.body.setAttribute('style', inline)
}

function measure() {
  const { paddingRight, marginRight } = getComputedStyle(document.body)
  const { left, right } = reference.getBoundingClientRect()
  return { paddingRight, marginRight, left, right, inline: document.body.getAttribute('style') ?? '' }
}

beforeEach(() => {
  gap = GAP
  vi.spyOn(window, 'innerWidth', 'get').mockImplementation(() => document.documentElement.clientWidth + gap)
  sheet = document.createElement('style')
  document.head.append(sheet)
  reference = document.createElement('div')
  reference.style.height = '3000px'
  document.body.append(reference)
})

afterEach(() => {
  vi.restoreAllMocks()
  sheet.remove()
  reference.remove()
  document.body.removeAttribute('style')
})

describe('useBodyScrollLock, in a real browser', () => {
  it.each<{ name: string, css?: string, inline?: string, scrollBody?: boolean | ScrollBodyOption, padding: number, margin: number }>([
    { name: 'no padding or margin of its own', padding: 0, margin: 0 },
    { name: 'padding from a stylesheet', css: 'body { padding-right: 40px }', padding: 40, margin: 0 },
    { name: 'margin from a stylesheet', css: 'body { margin: 0 24px }', padding: 0, margin: 24 },
    { name: 'inline padding in rem', inline: 'padding-right: 2rem;', padding: 32, margin: 0 },
    { name: 'inline shorthands', inline: 'padding: 10px 20px; margin: 0px 24px;', padding: 20, margin: 24 },
    { name: 'scrollBody { padding: true }', css: 'body { padding-right: 40px }', scrollBody: { padding: true }, padding: 40, margin: 0 },
  ])('adds the scrollbar gap to the padding of a body with $name, and puts it back', async ({ css, inline, scrollBody, padding, margin }) => {
    styleBody({ css, inline })
    const setLocked = mountLockers(scrollBody ?? { padding: true })
    const before = measure()
    expect(before).toMatchObject({ paddingRight: `${padding}px`, marginRight: `${margin}px` })

    await setLocked(0, true)
    const locked = measure()
    expect(locked).toMatchObject({ paddingRight: `${padding + GAP}px`, marginRight: `${margin}px` })
    expect(locked.left).toBe(before.left)
    expect(locked.right).toBe(before.right - GAP)

    await setLocked(0, false)
    expect(measure()).toEqual(before)
  })

  it('keeps a body centred with auto margins in place', async () => {
    styleBody({ css: 'body { margin: 0 auto; max-width: 300px }' })
    const setLocked = mountLockers({ padding: true })
    const before = measure()
    const margin = Number.parseFloat(before.marginRight)
    expect(margin).toBeGreaterThan(GAP)

    // The auto margins are left to the browser. The body grows by the gap, which the
    // returning scrollbar width would absorb; here it comes out of both margins instead.
    await setLocked(0, true)
    const locked = measure()
    expect(locked).toMatchObject({ paddingRight: `${GAP}px`, marginRight: `${margin - GAP / 2}px` })
    expect(locked.inline).not.toContain('margin')
    expect(locked.left).toBe(before.left - GAP / 2)
    expect(locked.right).toBe(before.right - GAP / 2)

    await setLocked(0, false)
    expect(measure()).toEqual(before)
  })

  it.each([
    ['the default compensation', true],
    ['an offset body', { padding: true, margin: true }],
  ] as const)('puts back the `var()` declarations of both elements exactly, with %s', async (_, scrollBody) => {
    const inline = '--gap: 20px; padding: var(--gap); padding-right: 4px; overflow: var(--flow, visible); overflow-x: visible'
    const { documentElement: root, body } = document
    onTestFinished(() => root.removeAttribute('style'))
    styleBody({ inline })
    root.setAttribute('style', inline)
    const setLocked = mountLockers(scrollBody)

    for (let i = 0; i < 2; i++) {
      await setLocked(0, true)
      expect([root, body].some(el => getComputedStyle(el).overflowY === 'hidden')).toBe(true)
      await setLocked(0, false)
      expect(root.getAttribute('style')).toBe(inline)
      expect(body.getAttribute('style')).toBe(inline)
    }
  })

  it('holds the padding until the last of two locks is released', async () => {
    styleBody({ inline: 'padding-right: 20px;' })
    const setLocked = mountLockers({ padding: true })
    const before = measure()

    await setLocked(0, true)
    const locked = measure()
    expect(locked.paddingRight).toBe(`${20 + GAP}px`)

    await setLocked(1, true)
    expect(measure()).toEqual(locked)

    await setLocked(0, false)
    expect(measure()).toEqual(locked)

    await setLocked(1, false)
    expect(measure()).toEqual(before)
  })

  it('leaves the padding of another scroll lock that is already holding the body', async () => {
    // The other lock has hidden the scrollbar, so there is no gap left.
    gap = 0
    styleBody({ inline: 'overflow: hidden; padding-right: 35px;' })
    const setLocked = mountLockers({ padding: true })
    const before = measure()

    await setLocked(0, true)
    expect(measure()).toMatchObject({ paddingRight: '35px', left: before.left, right: before.right })

    await setLocked(0, false)
    expect(measure()).toEqual(before)
  })

  it('leaves the padding and margin alone with scrollBody false', async () => {
    styleBody({ css: 'body { padding-right: 40px; margin-right: 24px }' })
    const setLocked = mountLockers(false)
    const before = measure()

    await setLocked(0, true)
    expect(document.body.style.overflow).toBe('hidden')
    expect(measure()).toMatchObject({ ...before, inline: expect.not.stringMatching(/padding|margin/) })

    await setLocked(0, false)
    expect(measure()).toEqual(before)
  })

  it.each<{ scrollBody: ScrollBodyOption }>([
    { scrollBody: { margin: true } },
    { scrollBody: { padding: false, margin: true } },
  ])('makes up for the scrollbar once, in the margin, with scrollBody $scrollBody', async ({ scrollBody }) => {
    styleBody({ css: 'body { padding-right: 40px }', inline: 'margin-right: 24px;' })
    const setLocked = mountLockers(scrollBody)
    const before = measure()

    await setLocked(0, true)
    const locked = measure()
    expect(locked).toMatchObject({ paddingRight: '40px', marginRight: `${24 + GAP}px` })
    expect(locked.inline).not.toContain('padding')
    expect(locked.left).toBe(before.left)
    expect(locked.right).toBe(before.right - GAP)

    await setLocked(0, false)
    expect(measure()).toEqual(before)
  })

  it('still adds the scrollbar gap to the padding when scrollBody only gives a margin value', async () => {
    styleBody({ css: 'body { padding-right: 40px }', inline: 'margin-right: 24px;' })
    const setLocked = mountLockers({ margin: 30 })
    const before = measure()

    await setLocked(0, true)
    const locked = measure()
    expect(locked).toMatchObject({ paddingRight: `${40 + GAP}px`, marginRight: '30px' })
    expect(locked.right).toBe(before.right - 6 - GAP)

    await setLocked(0, false)
    expect(measure()).toEqual(before)
  })

  it('adds the scrollbar gap to both when scrollBody asks for the padding and the margin', async () => {
    styleBody({ css: 'body { padding-right: 40px }', inline: 'margin-right: 24px;' })
    const setLocked = mountLockers({ padding: true, margin: true })
    const before = measure()

    await setLocked(0, true)
    const locked = measure()
    expect(locked).toMatchObject({ paddingRight: `${40 + GAP}px`, marginRight: `${24 + GAP}px` })
    expect(locked.right).toBe(before.right - GAP * 2)

    await setLocked(0, false)
    expect(measure()).toEqual(before)
  })

  it('applies a scrollBody padding value as written', async () => {
    styleBody({ css: 'body { padding-right: 40px }' })
    const setLocked = mountLockers({ padding: 10 })
    const before = measure()

    await setLocked(0, true)
    expect(measure()).toMatchObject({ paddingRight: '10px', marginRight: '0px', right: before.right + 30 })

    await setLocked(0, false)
    expect(measure()).toEqual(before)
  })
})

describe('useBodyScrollLock, with containment on the root or the body', () => {
  // Containment stops the body's `overflow` from reaching the viewport, so hiding it on the body alone
  // leaves the page scrollable (w3c/csswg-drafts#9003).
  async function wheel() {
    await commands.wheelAt(50, 50, 400)
    await new Promise(resolve => setTimeout(resolve, 300))
    return window.scrollY
  }

  afterEach(() => {
    // Also what a failed assertion leaves behind while locked, so it cannot fail the tests after it.
    document.documentElement.style.removeProperty('overflow')
    document.documentElement.style.removeProperty('--page-overflow')
    window.scrollTo(0, 0)
  })

  it.each([
    ':root { container-type: inline-size }',
    ':root { contain: layout }',
    ':root { content-visibility: auto }',
    'body { contain: paint }',
    'body { contain: style }',
  ])('stops the page from scrolling with %s, and lets it scroll again on release', async (css) => {
    styleBody({ css })
    const setLocked = mountLockers()

    await setLocked(0, true)
    expect(await wheel()).toBe(0)

    await setLocked(0, false)
    expect(document.documentElement.style.overflow).toBe('')
    await commands.wheelAt(50, 50, 400)
    await expect.poll(() => window.scrollY).toBeGreaterThan(0)
  })

  it.each([
    '',
    ':root { container-type: scroll-state }',
  ])('leaves the root overflow alone when the body overflow reaches the viewport (%s)', async (css) => {
    // Hiding the root overflow as well would make the body a scroll container, which moves sticky content.
    styleBody({ css })
    // An engine without scroll-state containers drops the rule, which would repeat the plain case.
    if (css && getComputedStyle(document.documentElement).containerType !== 'scroll-state')
      return
    const setLocked = mountLockers()

    await setLocked(0, true)
    expect(document.documentElement.style.overflow).toBe('')
    expect(await wheel()).toBe(0)

    await setLocked(0, false)
  })

  it('puts back an inline root overflow on release', async () => {
    styleBody({ css: ':root { contain: layout }' })
    document.documentElement.style.overflowX = 'clip'
    const setLocked = mountLockers()

    await setLocked(0, true)
    expect(document.documentElement.style.overflow).toBe('hidden')

    await setLocked(0, false)
    expect(document.documentElement.style.overflowX).toBe('clip')
    expect(document.documentElement.style.overflowY).toBe('')
  })

  it.each([
    'overflow-x: clip !important;',
    'overflow: var(--page-overflow);',
  ])('puts back an inline root "%s" as it was written', async (declaration) => {
    styleBody({ css: ':root { contain: layout }' })
    const root = document.documentElement
    root.style.setProperty('--page-overflow', 'visible')
    root.style.cssText += declaration
    const before = root.style.cssText
    const setLocked = mountLockers()

    await setLocked(0, true)
    expect(getComputedStyle(root).overflowY).toBe('hidden')

    await setLocked(0, false)
    expect(root.style.cssText).toBe(before)
  })

  it('puts back an inline root `var()` shorthand with a longhand after it, on every release', async () => {
    styleBody({ css: ':root { contain: layout; overflow-y: hidden }' })
    const root = document.documentElement
    // Set as an attribute: browsers cannot serialize this pair once a style is written from script.
    root.setAttribute('style', '--page-overflow: visible; color: red; overflow: var(--page-overflow); overflow-x: visible')
    const setLocked = mountLockers()

    for (let i = 0; i < 2; i++) {
      expect(getComputedStyle(root).overflowY).toBe('visible')
      await setLocked(0, true)
      expect(getComputedStyle(root).overflowY).toBe('hidden')
      await setLocked(0, false)
    }

    // The declaration still follows its variable.
    expect(getComputedStyle(root).overflowY).toBe('visible')
    root.style.setProperty('--page-overflow', 'scroll')
    expect(getComputedStyle(root).overflowY).toBe('scroll')
  })

  it('keeps what is written to the root while the page is locked, next to its `var()` declarations', async () => {
    styleBody({ css: ':root { contain: layout }' })
    const root = document.documentElement
    root.setAttribute('style', '--page-overflow: visible; --gap: 4px; color: red; opacity: 0.5; overflow: var(--page-overflow); overflow-x: visible; margin: var(--gap); margin-left: 0px')
    const setLocked = mountLockers()

    await setLocked(0, true)
    root.style.color = 'blue'
    root.style.setProperty('--gap', '8px')
    root.style.removeProperty('opacity')
    await setLocked(0, false)
    expect(root.style.color).toBe('blue')
    expect(root.style.opacity).toBe('')
    expect(getComputedStyle(root).marginTop).toBe('8px')
    expect(getComputedStyle(root).marginLeft).toBe('0px')
    expect(getComputedStyle(root).overflowY).toBe('visible')
  })

  it.each([
    {
      name: 'a `var()` shorthand',
      inline: '--gap: 8px; color: var(--fg, red); margin: 0px',
      write: (style: CSSStyleDeclaration) => style.margin = 'var(--gap)',
      marginLeft: '8px',
    },
    {
      name: 'a declaration moved after another',
      inline: 'color: var(--fg, red); margin-left: 10px; margin-inline-start: 20px',
      write: (style: CSSStyleDeclaration) => {
        style.removeProperty('margin-left')
        style.marginLeft = '10px'
      },
      marginLeft: '10px',
    },
  ])('keeps $name written to the root while the page is locked', async ({ inline, write, marginLeft }) => {
    styleBody({ css: ':root { contain: layout }' })
    const root = document.documentElement
    root.setAttribute('style', inline)
    const setLocked = mountLockers()

    await setLocked(0, true)
    write(root.style)
    expect(getComputedStyle(root).marginLeft).toBe(marginLeft)
    await setLocked(0, false)
    expect(getComputedStyle(root).marginLeft).toBe(marginLeft)
    expect(getComputedStyle(root).overflowY).toBe('visible')
  })

  it.each([
    ['an unquoted URL', 'background-image: url(/icon[.svg)'],
    ['a quoted URL', 'background-image: url("/icon[;overflow-y:hidden.svg")'],
    ['a string', '--label: "; overflow-y: hidden;"'],
    ['a string with an escaped quote', '--label: "\\"; overflow-y: hidden;"'],
    ['a comment', '/* ; overflow-y: hidden; */ --label: a'],
    ['a block', '--label: { a: b; overflow-y: hidden; }'],
    ['an escape', '--label: \\;overflow-y:hidden'],
  ])('puts back an inline root `var()` shorthand next to %s', async (_, declaration) => {
    styleBody({ css: ':root { contain: layout }' })
    const root = document.documentElement
    root.setAttribute('style', `--page-overflow: visible; overflow: var(--page-overflow); ${declaration}; overflow-x: clip`)
    const style = root.getAttribute('style')
    expect(getComputedStyle(root).overflowX).toBe('clip')
    const setLocked = mountLockers()

    await setLocked(0, true)
    expect(getComputedStyle(root).overflowY).toBe('hidden')
    await setLocked(0, false)
    expect(root.getAttribute('style')).toBe(style)
    expect(getComputedStyle(root).overflowX).toBe('clip')
    expect(getComputedStyle(root).overflowY).toBe('visible')
    root.style.setProperty('--page-overflow', 'scroll')
    expect(getComputedStyle(root).overflowY).toBe('scroll')
  })

  it('follows the variable of a stylesheet and of an inline shorthand after a release', async () => {
    styleBody({ css: ':root { contain: layout; overflow-y: var(--page-overflow) }' })
    const root = document.documentElement
    root.setAttribute('style', '--page-overflow: visible; overflow: var(--page-overflow); overflow-x: visible')
    const setLocked = mountLockers()

    await setLocked(0, true)
    await setLocked(0, false)
    expect(getComputedStyle(root).overflowY).toBe('visible')
    root.style.setProperty('--page-overflow', 'hidden')
    expect(getComputedStyle(root).overflowY).toBe('hidden')
  })

  it('puts back the resolved overflow when a script wrote a style after the inline `var()` shorthand', async () => {
    styleBody({ css: ':root { contain: layout; overflow-y: hidden }' })
    const root = document.documentElement
    root.setAttribute('style', '--page-overflow: visible; overflow: var(--page-overflow); overflow-x: visible')
    root.style.color = 'red'
    const setLocked = mountLockers()

    await setLocked(0, true)
    expect(getComputedStyle(root).overflowY).toBe('hidden')
    await setLocked(0, false)
    expect(getComputedStyle(root).overflowY).toBe('visible')
  })

  it('leaves the root alone when a lock is released, the containment removed and a lock taken again in one tick', async () => {
    styleBody({ css: ':root { contain: layout }' })
    const setLocked = mountLockers()

    // Each call sets the lock at once and only then waits, so all three land before the first `nextTick`.
    const pending = [setLocked(0, true), setLocked(0, false)]
    styleBody({ css: '' })
    pending.push(setLocked(0, true))
    await Promise.all(pending)
    expect(document.documentElement.style.overflow).toBe('')
    expect(document.body.style.overflow).toBe('hidden')

    await setLocked(0, false)
  })

  it('keeps the root hidden until the last lock is released', async () => {
    styleBody({ css: ':root { contain: layout }' })
    const setLocked = mountLockers()

    await setLocked(0, true)
    await setLocked(1, true)
    await setLocked(0, false)
    expect(document.documentElement.style.overflow).toBe('hidden')
    expect(await wheel()).toBe(0)

    await setLocked(1, false)
    expect(document.documentElement.style.overflow).toBe('')
  })
})
