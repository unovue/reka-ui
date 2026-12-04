import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'
import { defineComponent, h } from 'vue'
import { DrawerPopup, DrawerPortal, DrawerRoot, DrawerTitle } from '.'

const HEIGHT = 400

const STYLES = `
.drawer {
  position: fixed; bottom: 0; left: 0; width: 300px; height: ${HEIGHT}px; background: white;
  transform: translateY(var(--drawer-swipe-movement-y, 0px));
}
`

/**
 * The speed over the whole gesture, in px/ms, from which a flick counts as fast here. The drawer
 * closes from 0.5: a gesture between the two is made again rather than argued over.
 */
const FAST_FLICK = 0.6
const FLICK_ATTEMPTS = 5

const content = () => document.querySelector<HTMLElement>('[data-testid="drawer"]')

// The release decision reads the popup's size and the speed of real pointer
// moves, neither of which jsdom has.
describe('given a Drawer swiped with a real pointer', () => {
  let cleanup: (() => void) | undefined

  afterEach(() => {
    cleanup?.()
    cleanup = undefined
  })

  function setup() {
    const style = document.createElement('style')
    style.textContent = STYLES
    document.head.appendChild(style)
    const wrapper = mount(defineComponent({
      setup() {
        return () => h(DrawerRoot, { defaultOpen: true }, () => [
          h(DrawerPortal, null, () => [
            h(DrawerPopup, { 'data-testid': 'drawer', 'class': 'drawer' }, () => [
              h(DrawerTitle, null, () => 'Drawer'),
            ]),
          ]),
        ])
      },
    }), { attachTo: document.body })
    cleanup = () => {
      wrapper.unmount()
      style.remove()
    }
  }

  /** Drags down from the top of the drawer, then holds before the release unless `holdMs` is 0. */
  async function dragDown(distance: number, holdMs: number) {
    await expect.poll(() => content()).not.toBeNull()
    const box = content()!.getBoundingClientRect()
    const x = box.left + 150
    const y = box.top + 12
    await commands.mouseDrag(x, y, x, y + distance, 10, holdMs)
  }

  /**
   * Flicks down from the top of the drawer and returns the speed of the whole gesture in px/ms,
   * measured as the drawer measures it: from the first move to the moment the release is handled.
   */
  async function flickDown(distance: number) {
    let start: number | undefined
    let end: number | undefined
    const onMove = (event: PointerEvent) => {
      if (event.buttons & 1)
        start ??= event.timeStamp
    }
    // In the bubble phase on the window: after the drawer handled the release, so never shorter than what it measured.
    const onUp = () => end = performance.now()
    window.addEventListener('pointermove', onMove, true)
    window.addEventListener('pointerup', onUp)
    await dragDown(distance, 0)
    window.removeEventListener('pointermove', onMove, true)
    window.removeEventListener('pointerup', onUp)
    return start === undefined || end === undefined || end <= start ? 0 : distance / (end - start)
  }

  it('settles back open after a slow drag of a quarter of its height', async () => {
    setup()
    await dragDown(HEIGHT / 4, 300)

    await new Promise(resolve => setTimeout(resolve, 100))
    expect(content()?.getAttribute('data-state')).toBe('open')
    expect(content()!.hasAttribute('data-swipe-dismissed')).toBe(false)
    expect(content()!.style.getPropertyValue('--drawer-swipe-movement-y')).toBe('0px')
    expect(content()!.getBoundingClientRect().bottom).toBeCloseTo(window.innerHeight, 0)
  })

  it('closes after a slow drag past half of its height', async () => {
    setup()
    await dragDown(HEIGHT * 0.75, 300)

    await expect.poll(() => content()).toBeNull()
  })

  it('closes after a fast flick shorter than half of its height', async () => {
    // The speed is that of real mouse moves sent from another process: on a busy runner they can
    // take longer than a flick does. That is a slow drag, the case of the first test, and not
    // this one: the gesture is made again on a fresh drawer until it was a fast one.
    for (let attempt = 1; ; attempt++) {
      setup()
      const speed = await flickDown(120)
      if (speed >= FAST_FLICK)
        break
      if (attempt === FLICK_ATTEMPTS)
        throw new Error(`No fast flick in ${FLICK_ATTEMPTS} attempts: the last one moved at ${speed.toFixed(2)}px/ms`)
      cleanup?.()
      cleanup = undefined
      await expect.poll(() => content()).toBeNull()
    }

    await expect.poll(() => content()).toBeNull()
  })
})
