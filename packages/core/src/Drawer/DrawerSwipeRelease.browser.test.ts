import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'
import { defineComponent, h } from 'vue'
import { DrawerContent, DrawerPortal, DrawerRoot, DrawerTitle } from '.'

const HEIGHT = 400

// A flick: well under half of the height, at 0.6 px/ms or more over the whole gesture.
const FLICK_DISTANCE = 120
const FLICK_MS = 200
// Few moves, so that few round trips from the runner sit between the first move and the release.
const FLICK_STEPS = 3

const STYLES = `
.drawer {
  position: fixed; bottom: 0; left: 0; width: 300px; height: ${HEIGHT}px; background: white;
  transform: translateY(var(--drawer-swipe-movement-y, 0px));
}
`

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
            h(DrawerContent, { 'data-testid': 'drawer', 'class': 'drawer' }, () => [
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

  /**
   * Drags down from the top of the drawer in `steps` moves, then holds before the release unless
   * `holdMs` is 0.
   */
  async function dragDown(distance: number, holdMs: number, steps = 10) {
    await expect.poll(() => content()).not.toBeNull()
    const box = content()!.getBoundingClientRect()
    const x = box.left + 150
    const y = box.top + 12
    await commands.mouseDrag(x, y, x, y + distance, steps, holdMs)
  }

  /**
   * A flick down from the top of the drawer: `distance` covered in at most `FLICK_MS`, from the
   * first move to the release as the page saw them, which is what the drawer times. Each move and
   * the release is a round trip from the runner, and a loaded runner can spread them over more
   * time than that. Such a drag is a slow one, which the drawer rightly leaves open and which is
   * another gesture than the one under test, so it is made again on a fresh drawer.
   */
  async function flickDown(distance: number) {
    for (let attempt = 1; ; attempt++) {
      setup()
      let firstMove: number | undefined
      let duration: number | undefined
      const onMove = (event: PointerEvent) => {
        if (event.buttons & 1)
          firstMove ??= event.timeStamp
      }
      // Bubbling, so the clock is read after the drawer has handled the release and read its own.
      const onUp = () => {
        if (firstMove !== undefined)
          duration = performance.now() - firstMove
      }
      window.addEventListener('pointermove', onMove, { capture: true })
      window.addEventListener('pointerup', onUp, { once: true })
      await dragDown(distance, 0, FLICK_STEPS)
      window.removeEventListener('pointermove', onMove, { capture: true })
      window.removeEventListener('pointerup', onUp)
      if (duration === undefined)
        throw new Error('flickDown: the release never reached the page')
      if (duration <= FLICK_MS)
        return
      if (attempt === 5)
        throw new Error(`flickDown: the runner delivered no flick within ${FLICK_MS}ms in 5 drags, the last took ${Math.round(duration)}ms`)
      cleanup?.()
    }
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
    await flickDown(FLICK_DISTANCE)

    await expect.poll(() => content()).toBeNull()
  })
})
