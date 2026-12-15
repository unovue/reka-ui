import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { SplitterGroup, SplitterPanel, SplitterResizeHandle } from '.'

// Needs real layout: a group inside a `display: none` container measures 0px,
// and the ResizeObserver only reports a size once the container is shown.
describe('given a px Splitter group mounted in a hidden container, in a real browser', () => {
  function mountHidden() {
    const visible = ref(false)
    const layout = ref<number[]>([])
    const wrapper = mount(defineComponent({
      setup() {
        return () => h('div', { style: { width: '608px', height: '200px', display: visible.value ? 'block' : 'none' } }, [
          h(SplitterGroup, { direction: 'horizontal', onLayout: (sizes: number[]) => layout.value = sizes }, () => [
            h(SplitterPanel, { 'data-testid': 'left', 'sizeUnit': 'px', 'defaultSize': 170, 'minSize': 140 }, () => 'Left'),
            h(SplitterResizeHandle, { 'data-testid': 'handle', 'style': 'width: 8px;' }),
            h(SplitterPanel, { 'data-testid': 'right', 'sizeUnit': 'px', 'minSize': 220 }, () => 'Right'),
          ]),
        ])
      },
    }), { attachTo: document.body })
    const query = (testId: string) => document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!
    return { visible, layout, wrapper, query }
  }

  it('sizes the panels from their px constraints once the container is shown', async () => {
    const { visible, wrapper, query } = mountHidden()

    visible.value = true

    // 608px group − 8px handle = 600px for the panels; 170 / 608 of it goes left.
    await expect.poll(() => query('left').getBoundingClientRect().width).toBeCloseTo(170 / 608 * 600, 0)
    expect(query('left').getBoundingClientRect().width + query('right').getBoundingClientRect().width).toBeCloseTo(600, 0)
    wrapper.unmount()
  })

  it('lets the handle be dragged once the container is shown', async () => {
    const { visible, layout, wrapper, query } = mountHidden()
    const uncaught: string[] = []
    const onError = (event: ErrorEvent) => {
      uncaught.push(event.message)
      event.preventDefault()
    }
    window.addEventListener('error', onError)

    visible.value = true
    await expect.poll(() => query('handle').getBoundingClientRect().width).toBe(8)
    // The group size arrives through a ResizeObserver; wait for the layout it
    // triggers. Without the fix it never comes.
    await expect.poll(() => layout.value.length).toBe(2)
    await expect.poll(() => query('left').getBoundingClientRect().width).toBeCloseTo(170 / 608 * 600, 0)

    // Press the middle of the handle and release 50px to its right.
    const group = query('left').parentElement!
    const handle = query('handle').getBoundingClientRect()
    const origin = group.getBoundingClientRect()
    await userEvent.dragAndDrop(query('handle'), group, {
      targetPosition: { x: handle.left + handle.width / 2 - origin.left + 50, y: handle.top + handle.height / 2 - origin.top },
      steps: 5,
    })

    window.removeEventListener('error', onError)
    expect(uncaught).toEqual([])
    // The left panel followed the pointer 50px to the right: 170px → 220px.
    await expect.poll(() => Math.abs(layout.value[0]! - 220)).toBeLessThanOrEqual(1)
    wrapper.unmount()
  })
})
