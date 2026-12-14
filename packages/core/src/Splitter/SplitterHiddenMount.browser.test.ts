import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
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
    // Let the layout initialise (or, without the fix, stay empty).
    await new Promise(resolve => setTimeout(resolve, 50))

    const rect = query('handle').getBoundingClientRect()
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    const mouse = (type: string, clientX: number, buttons = 1) =>
      document.body.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY: y, buttons }))
    mouse('mousemove', x, 0)
    mouse('mousedown', x)
    for (let step = 1; step <= 5; step++)
      mouse('mousemove', x + step * 10)
    mouse('mouseup', x + 50, 0)

    window.removeEventListener('error', onError)
    expect(uncaught).toEqual([])
    // The left panel followed the pointer 50px to the right: 170px → 220px.
    await expect.poll(() => layout.value[0]).toBeCloseTo(220, 0)
    wrapper.unmount()
  })
})
