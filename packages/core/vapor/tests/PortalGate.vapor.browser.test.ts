import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { nextTick } from 'vue'
import Fixture from './fixtures/PortalGate.vue'
import KeptFixture from './fixtures/PortalGateKept.vue'
import { byId, exposed, mount, until } from './utils'

declare const __VAPOR__: boolean

type Family = 'menu' | 'dialog' | 'popover' | 'tooltip'
const families: Family[] = ['menu', 'dialog', 'popover', 'tooltip']

const shown = (id: string) => until(() => expect(document.getElementById(id)).not.toBeNull())
const gone = (id: string) => until(() => expect(document.getElementById(id)).toBeNull())
/** Nodes added to `<body>` besides the app's host: Teleport anchors and teleported content. */
function added(before: Set<Node>, host: HTMLElement) {
  return [...document.body.childNodes].filter(node => node !== host && !before.has(node)).map(node => `${node.nodeName}:${node.textContent}`)
}

// A closed popup's portal renders nothing until the popup first opens (or is force-mounted).
describe('portal of a closed popup (Vapor)', () => {
  it('renders nothing for a closed Menu, Dialog, Popover and Tooltip', async () => {
    const before = new Set(document.body.childNodes)
    const host = await mount(Fixture)
    await nextTick()
    expect(added(before, host)).toEqual([])
    for (const family of families)
      expect(document.getElementById(`${family}-content`)).toBeNull()
  })

  it.each(families)('%s: opens, closes and reopens', async (family) => {
    await mount(Fixture)
    const state = exposed<Record<Family, boolean>>()
    state[family] = true
    await shown(`${family}-content`)
    state[family] = false
    await gone(`${family}-content`)
    state[family] = true
    await shown(`${family}-content`)
    state[family] = false
    await gone(`${family}-content`)
  })

  it('opens from the trigger', async () => {
    await mount(Fixture)
    await userEvent.click(byId('popover-trigger'))
    await shown('popover-content')
    await userEvent.keyboard('{Escape}')
    await gone('popover-content')
    await userEvent.click(byId('menu-trigger'))
    await shown('menu-content')
    await userEvent.keyboard('{Escape}')
    await gone('menu-content')
  })

  it('keeps the content rendered with `forceMount`', async () => {
    await mount(KeptFixture)
    const content = byId('forced-content')
    expect(content.dataset.state).toBe('closed')
    exposed<{ forced: boolean }>().forced = true
    await until(() => expect(content.dataset.state).toBe('open'))
    exposed<{ forced: boolean }>().forced = false
    await until(() => expect(content.dataset.state).toBe('closed'))
    expect(content.isConnected).toBe(true)
  })

  // Vapor slots are opaque until they render, so in a Vapor app the portal waits for the first
  // open even when it holds more than content parts. The VDOM app renders that portal right away.
  it('renders an element placed next to the content once the popup opens', async () => {
    await mount(KeptFixture)
    await nextTick()
    expect(document.getElementById('extra-element') === null).toBe(__VAPOR__)
    exposed<{ extra: boolean }>().extra = true
    await shown('extra-content')
    expect(document.getElementById('extra-element')).not.toBeNull()
  })

  it('animates the first open from `data-starting-style`, and plays the exit animation on close', async () => {
    const style = document.createElement('style')
    style.textContent = '@keyframes rk-out { to { opacity: 0 } } #popover-content[data-state=closed] { animation: rk-out 60s }'
    document.head.append(style)
    try {
      await mount(Fixture)
      const state = exposed<Record<Family, boolean>>()
      // Whether the content is inserted with the starting style (in Vapor it is on its popper wrapper)
      const starting = (element: Element) => !!element.closest('[data-starting-style]')
      let inserted: boolean | undefined
      const observer = new MutationObserver(() => {
        const element = document.getElementById('popover-content')
        if (element && inserted === undefined)
          inserted = starting(element)
      })
      observer.observe(document.body, { childList: true, subtree: true })
      state.popover = true
      await shown('popover-content')
      observer.disconnect()
      const content = byId('popover-content')
      expect(inserted).toBe(true)
      await until(() => expect(starting(content)).toBe(false))
      state.popover = false
      // The exit animation runs until the test finishes it, so the content stays while it runs
      await until(() => expect(content.getAnimations().length).toBe(1))
      await new Promise(r => setTimeout(r, 50))
      expect(content.isConnected).toBe(true)
      expect(content.dataset.state).toBe('closed')
      for (const animation of content.getAnimations())
        animation.finish()
      await gone('popover-content')
    }
    finally {
      style.remove()
    }
  })
})
