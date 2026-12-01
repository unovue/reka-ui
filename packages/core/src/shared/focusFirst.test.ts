import { afterEach, describe, expect, it } from 'vitest'
import { focusFirst as focusScopeFocusFirst } from '@/FocusScope/utils'
import { focusFirst as menuFocusFirst } from '@/Menu/utils'
import { focusFirst as navigationMenuFocusFirst } from '@/NavigationMenu/utils'
import { focusFirst as rovingFocusFirst } from '@/RovingFocus/utils'

// Pins what each family's `focusFirst` does today, over the same fixtures: they
// differ in their return value, in whether an already-focused candidate stops
// the walk, in scrolling and in text selection.

let container: HTMLElement

afterEach(() => {
  container?.remove()
  ;(document.activeElement as HTMLElement | null)?.blur?.()
})

function setup(html: string) {
  container = document.createElement('div')
  container.innerHTML = html
  document.body.append(container)
  return [...container.querySelectorAll<HTMLElement>('[data-c]')]
}

function track(elements: HTMLElement[]) {
  const calls: Array<{ id: string, options: FocusOptions | undefined }> = []
  for (const element of elements) {
    const focus = element.focus.bind(element)
    element.focus = (options?: FocusOptions) => {
      calls.push({ id: element.dataset.c!, options })
      focus(options)
    }
  }
  return calls
}

const IMPLEMENTATIONS = {
  rovingFocus: (c: HTMLElement[]) => rovingFocusFirst(c),
  rovingFocusPreventScroll: (c: HTMLElement[]) => rovingFocusFirst(c, true),
  menu: (c: HTMLElement[]) => menuFocusFirst(c),
  navigationMenu: (c: HTMLElement[]) => navigationMenuFocusFirst(c),
  focusScope: (c: HTMLElement[]) => focusScopeFocusFirst(c),
  focusScopeSelect: (c: HTMLElement[]) => focusScopeFocusFirst(c, { select: true }),
} as const
type Name = keyof typeof IMPLEMENTATIONS

interface Outcome {
  active: string | null
  result: unknown
  calls: Array<{ id: string, options: FocusOptions | undefined }>
  selected?: string
}

function run(name: Name, html: string, before?: (candidates: HTMLElement[]) => void): Outcome {
  const candidates = setup(html)
  before?.(candidates)
  const calls = track(candidates)
  const result = IMPLEMENTATIONS[name](candidates)
  const active = (document.activeElement as HTMLElement | null)?.dataset?.c ?? null
  const input = candidates.find(c => c instanceof HTMLInputElement) as HTMLInputElement | undefined
  const outcome: Outcome = { active, result, calls }
  if (input)
    outcome.selected = input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0)
  container.remove()
  return outcome
}

const NONE_FOCUSABLE = '<div data-c="a"></div><div data-c="b"></div>'
const FIRST_FOCUSABLE = '<button data-c="a"></button><button data-c="b"></button>'
const SECOND_FOCUSABLE = '<button data-c="a" disabled></button><button data-c="b"></button>'
const INPUT_FIRST = '<input data-c="a" value="hello"><button data-c="b"></button>'
const INPUT_SECOND = '<div data-c="a"></div><input data-c="b" value="hello">'
const DISABLED_INPUT_FIRST = '<input data-c="a" value="hello" disabled><button data-c="b"></button>'

const DEFAULT_SCROLL = undefined
const NO_SCROLL = { preventScroll: false }
const PREVENT_SCROLL = { preventScroll: true }

describe('focusFirst: today’s behaviour per family', () => {
  it('(a) no candidate is focusable', () => {
    expect(run('rovingFocus', NONE_FOCUSABLE)).toEqual({ active: null, result: undefined, calls: [{ id: 'a', options: NO_SCROLL }, { id: 'b', options: NO_SCROLL }] })
    expect(run('menu', NONE_FOCUSABLE)).toEqual({ active: null, result: undefined, calls: [{ id: 'a', options: DEFAULT_SCROLL }, { id: 'b', options: DEFAULT_SCROLL }] })
    expect(run('navigationMenu', NONE_FOCUSABLE)).toEqual({ active: null, result: false, calls: [{ id: 'a', options: DEFAULT_SCROLL }, { id: 'b', options: DEFAULT_SCROLL }] })
    expect(run('focusScope', NONE_FOCUSABLE)).toEqual({ active: null, result: undefined, calls: [{ id: 'a', options: PREVENT_SCROLL }, { id: 'b', options: PREVENT_SCROLL }] })
  })

  it('(b) the first candidate is focusable', () => {
    expect(run('rovingFocus', FIRST_FOCUSABLE)).toEqual({ active: 'a', result: undefined, calls: [{ id: 'a', options: NO_SCROLL }] })
    expect(run('rovingFocusPreventScroll', FIRST_FOCUSABLE)).toEqual({ active: 'a', result: undefined, calls: [{ id: 'a', options: PREVENT_SCROLL }] })
    expect(run('menu', FIRST_FOCUSABLE)).toEqual({ active: 'a', result: undefined, calls: [{ id: 'a', options: DEFAULT_SCROLL }] })
    expect(run('navigationMenu', FIRST_FOCUSABLE)).toEqual({ active: 'a', result: true, calls: [{ id: 'a', options: DEFAULT_SCROLL }] })
    expect(run('focusScope', FIRST_FOCUSABLE)).toEqual({ active: 'a', result: true, calls: [{ id: 'a', options: PREVENT_SCROLL }] })
  })

  it('(c) the first candidate is already focused', () => {
    const focusA = (c: HTMLElement[]) => c[0].focus()
    expect(run('rovingFocus', FIRST_FOCUSABLE, focusA)).toEqual({ active: 'a', result: undefined, calls: [] })
    expect(run('menu', FIRST_FOCUSABLE, focusA)).toEqual({ active: 'a', result: undefined, calls: [] })
    expect(run('navigationMenu', FIRST_FOCUSABLE, focusA)).toEqual({ active: 'a', result: true, calls: [] })
    // No early return: focusing `a` again does not move focus, so the walk goes on to `b`.
    expect(run('focusScope', FIRST_FOCUSABLE, focusA)).toEqual({ active: 'b', result: true, calls: [{ id: 'a', options: PREVENT_SCROLL }, { id: 'b', options: PREVENT_SCROLL }] })
  })

  it('(d) the first candidate is disabled, the second focusable', () => {
    expect(run('rovingFocus', SECOND_FOCUSABLE)).toEqual({ active: 'b', result: undefined, calls: [{ id: 'a', options: NO_SCROLL }, { id: 'b', options: NO_SCROLL }] })
    expect(run('menu', SECOND_FOCUSABLE)).toEqual({ active: 'b', result: undefined, calls: [{ id: 'a', options: DEFAULT_SCROLL }, { id: 'b', options: DEFAULT_SCROLL }] })
    expect(run('navigationMenu', SECOND_FOCUSABLE)).toEqual({ active: 'b', result: true, calls: [{ id: 'a', options: DEFAULT_SCROLL }, { id: 'b', options: DEFAULT_SCROLL }] })
    expect(run('focusScope', SECOND_FOCUSABLE)).toEqual({ active: 'b', result: true, calls: [{ id: 'a', options: PREVENT_SCROLL }, { id: 'b', options: PREVENT_SCROLL }] })
  })

  it('(e) an input candidate, with and without `select`', () => {
    expect(run('focusScopeSelect', INPUT_FIRST).selected).toBe('hello')
    expect(run('focusScope', INPUT_FIRST).selected).toBe('')
    for (const name of ['rovingFocus', 'menu', 'navigationMenu'] as const)
      expect(run(name, INPUT_FIRST).selected).toBe('')
    // An input that is already focused is not selected again.
    const focusAndCollapse = (c: HTMLElement[]) => {
      c[0].focus()
      ;(c[0] as HTMLInputElement).setSelectionRange(0, 0)
    }
    expect(run('focusScopeSelect', INPUT_FIRST, focusAndCollapse)).toMatchObject({ active: 'b', selected: '' })
    expect(run('focusScopeSelect', INPUT_SECOND)).toMatchObject({ active: 'b', selected: 'hello' })
    // An input that does not take focus is still selected on the way past it.
    expect(run('focusScopeSelect', DISABLED_INPUT_FIRST)).toMatchObject({ active: 'b', selected: 'hello' })
    expect(run('focusScope', DISABLED_INPUT_FIRST)).toMatchObject({ active: 'b', selected: '' })
  })
})
