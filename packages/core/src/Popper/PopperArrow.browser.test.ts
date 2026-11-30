import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import PopperAnchor from './PopperAnchor.vue'
import PopperArrow from './PopperArrow.vue'
import PopperContent from './PopperContent.vue'
import PopperRoot from './PopperRoot.vue'

async function settle() {
  for (let i = 0; i < 4; i++) {
    await new Promise(resolve => requestAnimationFrame(resolve))
    await nextTick()
  }
}

const ANCHOR_STYLE = 'position: fixed; top: 100px; left: 100px; width: 80px; height: 20px'

function mountPopper(showArrow: { value: boolean }, arrowHeight: { value: number } = { value: 5 }, contentStyle = '') {
  return mount(defineComponent({
    setup: () => () => h(PopperRoot, null, () => [
      h(PopperAnchor, { 'data-testid': 'anchor', 'style': ANCHOR_STYLE }, () => 'Anchor'),
      h(PopperContent, { 'data-testid': 'content', 'side': 'bottom', 'sideOffset': 0, 'style': `width: 100px; height: 40px; ${contentStyle}` }, () => [
        'Content',
        showArrow.value ? h(PopperArrow, { width: 10, height: arrowHeight.value }) : null,
      ]),
    ]),
  }), { attachTo: document.body })
}

const contentTop = () => document.querySelector<HTMLElement>('[data-testid="content"]')!.getBoundingClientRect().top

describe('given PopperContent with a PopperArrow', () => {
  let wrapper: ReturnType<typeof mount> | undefined
  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
    vi.restoreAllMocks()
  })

  it('should offset the content by the height of an arrow added after it opened', async () => {
    const showArrow = ref(false)
    wrapper = mountPopper(showArrow)
    await settle()
    const before = contentTop()

    showArrow.value = true
    await settle()
    expect(contentTop() - before).toBeCloseTo(5, 0)
  })

  it('should drop the arrow height from the offset when the arrow is removed', async () => {
    const showArrow = ref(true)
    wrapper = mountPopper(showArrow)
    await settle()
    const before = contentTop()

    showArrow.value = false
    await settle()
    expect(before - contentTop()).toBeCloseTo(5, 0)
  })

  it('should follow an arrow that is resized while open', async () => {
    const arrowHeight = ref(5)
    wrapper = mountPopper(ref(true), arrowHeight)
    await settle()
    const before = contentTop()

    arrowHeight.value = 8
    await settle()
    expect(contentTop() - before).toBeCloseTo(3, 0)
  })

  it('should follow a new sideOffset while open', async () => {
    const sideOffset = ref(0)
    wrapper = mount(defineComponent({
      setup: () => () => h(PopperRoot, null, () => [
        h(PopperAnchor, { style: ANCHOR_STYLE }, () => 'Anchor'),
        h(PopperContent, { 'data-testid': 'content', 'side': 'bottom', 'sideOffset': sideOffset.value, 'style': 'width: 100px; height: 40px' }, () => [
          'Content',
          h(PopperArrow, { width: 10, height: 5 }),
        ]),
      ]),
    }), { attachTo: document.body })
    await settle()
    const before = contentTop()

    sideOffset.value = 7
    await settle()
    expect(contentTop() - before).toBeCloseTo(7, 0)
  })

  it('should offset by the arrow height that follows the anchor size variables', async () => {
    // The arrow is 8 px tall only once positioning has written `--reka-popper-anchor-width` (80 px).
    wrapper = mount(defineComponent({
      setup: () => () => h(PopperRoot, null, () => [
        h(PopperAnchor, { style: ANCHOR_STYLE }, () => 'Anchor'),
        h(PopperContent, { 'data-testid': 'content', 'side': 'bottom', 'sideOffset': 0, 'style': 'width: 100px; height: 40px' }, () => [
          'Content',
          h(PopperArrow, { width: 10, style: 'height: calc(var(--reka-popper-anchor-width, 0px) / 10)' }),
        ]),
      ]),
    }), { attachTo: document.body })
    await settle()
    // anchor bottom is 120 px
    expect(contentTop()).toBeCloseTo(128, 0)
  })

  it.each([
    ['a whole-pixel arrow', 5, ''],
    ['a fractional arrow', 7.5, ''],
    ['an arrow in vertical writing mode', 5, 'writing-mode: vertical-rl'],
  ])('should position the content as many times on open with %s as without one', async (_, height, contentStyle) => {
    // Each position pass reads the anchor's box once. An arrow must not add a pass.
    async function countPasses(withArrow: boolean) {
      let reads = 0
      const original = HTMLElement.prototype.getBoundingClientRect
      const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        if (this.dataset.testid === 'anchor')
          reads++
        return original.call(this)
      })
      wrapper = mountPopper(ref(withArrow), ref(height), contentStyle)
      await settle()
      spy.mockRestore()
      wrapper.unmount()
      wrapper = undefined
      return reads
    }

    const without = await countPasses(false)
    const withArrow = await countPasses(true)
    expect(without).toBeGreaterThan(0)
    expect(withArrow).toBe(without)
  })
})
