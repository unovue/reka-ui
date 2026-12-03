import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { AutocompleteAnchor, AutocompleteContent, AutocompleteInput, AutocompleteItem, AutocompletePortal, AutocompleteRoot, AutocompleteViewport } from '@/Autocomplete'
import { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxPortal, ComboboxRoot, ComboboxViewport } from '@/Combobox'

// The exit animation is paused, so that a closing list stays in its exit until it reopens.
const STYLES = `
  @keyframes out { from { opacity: 1 } to { opacity: 0 } }
  .exit[data-state="closed"] { animation: out 1s linear paused; }
`
let sheet: HTMLStyleElement
beforeEach(() => {
  // `useHideOthers` does nothing in test mode.
  vi.stubEnv('MODE', 'development')
  sheet = document.createElement('style')
  sheet.textContent = STYLES
  document.head.append(sheet)
})
afterEach(() => {
  vi.unstubAllEnvs()
  sheet.remove()
})

const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const exiting = () => get('list')?.getAnimations().some(animation => animation.playState === 'paused') ?? false
const hidden = (id: string) => !!get(id)?.closest('[aria-hidden="true"]')
// `useHideOthers` waits two ticks before it hides anything: give it frames to do so.
const afterFrames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))))

const FAMILIES = {
  Combobox: { Root: ComboboxRoot, Anchor: ComboboxAnchor, Input: ComboboxInput, Portal: ComboboxPortal, Content: ComboboxContent, Viewport: ComboboxViewport, Item: ComboboxItem },
  Autocomplete: { Root: AutocompleteRoot, Anchor: AutocompleteAnchor, Input: AutocompleteInput, Portal: AutocompletePortal, Content: AutocompleteContent, Viewport: AutocompleteViewport, Item: AutocompleteItem },
}
type Family = keyof typeof FAMILIES
const FAMILY_NAMES = Object.keys(FAMILIES) as Family[]

function mountList(family: Family, rootProps: Record<string, unknown> = {}, portal = true) {
  const { Root, Anchor, Input, Portal, Content, Viewport, Item } = FAMILIES[family] as Record<string, any>
  const open = ref(false)
  const content = () => h(Content, { 'data-testid': 'list', 'class': 'exit', 'position': 'popper' }, () =>
    h(Viewport, null, () => ['Apple', 'Apricot', 'Banana'].map(fruit => h(Item, { key: fruit, value: fruit }, () => fruit))))
  mount(defineComponent({
    setup: () => () => h('div', null, [
      h('p', { 'data-testid': 'outside' }, 'Outside'),
      h(Root, { 'onUpdate:open': (value: boolean) => open.value = value, ...rootProps }, () => [
        h(Anchor, null, () => h(Input, { 'data-testid': 'input', 'aria-label': 'Fruit' })),
        portal ? h(Portal, null, content) : content(),
      ]),
    ]),
  }), { attachTo: document.body })
  return open
}

async function expectAccessible() {
  await afterFrames()
  expect(get('list')?.dataset.state).toBe('open')
  expect(hidden('list')).toBe(false)
  expect(hidden('input')).toBe(false)
  expect(hidden('outside')).toBe(false)
  expect(page.getByRole('listbox').elements()).toHaveLength(1)
  const options = document.querySelectorAll('[role="option"]').length
  expect(options).toBeGreaterThan(0)
  expect(page.getByRole('option').elements()).toHaveLength(options)
}

describe.each(FAMILY_NAMES)('given a %s with a portalled list, in a real browser', (family) => {
  it('keeps the list in the accessibility tree on a first open', async () => {
    mountList(family)
    await userEvent.click(get('input')!)
    await userEvent.keyboard('a')
    await expect.poll(() => get('list')).not.toBeNull()
    await expectAccessible()
  })

  it('keeps the list in the accessibility tree when Escape closes it and typing reopens it during the exit animation', async () => {
    const open = mountList(family)
    await userEvent.click(get('input')!)
    await userEvent.keyboard('a')
    await expect.poll(() => get('list')).not.toBeNull()

    await userEvent.keyboard('{Escape}')
    await expect.poll(exiting).toBe(true)
    await userEvent.keyboard('p')
    expect(open.value).toBe(true)
    await expectAccessible()
  })

  it('keeps the list in the accessibility tree when selecting an item closes it and typing reopens it during the exit animation', async () => {
    const open = mountList(family)
    await userEvent.click(get('input')!)
    await userEvent.keyboard('a')
    await expect.poll(() => get('list')).not.toBeNull()

    await userEvent.keyboard('{Enter}')
    await expect.poll(exiting).toBe(true)
    await userEvent.keyboard('{Backspace}')
    expect(open.value).toBe(true)
    await expectAccessible()
  })

  it('keeps a kept-mounted list in the accessibility tree when it opens', async () => {
    mountList(family, { unmountOnHide: false })
    await userEvent.click(get('input')!)
    await userEvent.keyboard('a')
    await expectAccessible()

    await userEvent.keyboard('{Escape}')
    await expect.poll(() => get('list')?.dataset.state).toBe('closed')
    await userEvent.keyboard('p')
    await expectAccessible()
  })

  it('keeps the list in the accessibility tree when it is open from the start', async () => {
    mountList(family, { defaultOpen: true })
    await userEvent.click(get('input')!)
    await userEvent.keyboard('a')
    await expectAccessible()
  })
})

describe.each(FAMILY_NAMES)('given a %s with an inline list, in a real browser', (family) => {
  it.each([
    ['unmounted on hide', {}],
    ['kept mounted', { unmountOnHide: false }],
    ['open from the start', { defaultOpen: true }],
  ])('hides nothing from assistive technology when it opens (%s)', async (_, rootProps) => {
    mountList(family, rootProps, false)
    await userEvent.click(get('input')!)
    await userEvent.keyboard('a')
    await expectAccessible()
  })
})
