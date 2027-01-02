import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { ConfigProvider } from '@/ConfigProvider'
import { SplitterGroup, SplitterPanel, SplitterResizeHandle } from '.'

describe.each(['ltr', 'rtl'] as const)('splitter keyboard resizing in %s', (dir) => {
  describe.each(['horizontal', 'vertical'] as const)('%s group', (direction) => {
    it.each([
      ['Home', 20],
      ['End', 80],
      [direction === 'horizontal' ? 'ArrowLeft' : 'ArrowUp', direction === 'horizontal' && dir === 'rtl' ? 60 : 40],
      [direction === 'horizontal' ? 'ArrowRight' : 'ArrowDown', direction === 'horizontal' && dir === 'rtl' ? 40 : 60],
    ])('%s sets the primary panel size to %s', async (key, expected) => {
      const wrapper = mount(defineComponent({
        setup: () => () => h(ConfigProvider, { dir }, () => h(SplitterGroup, { direction }, () => [
          h(SplitterPanel, { defaultSize: 50, minSize: 20, maxSize: 80 }),
          h(SplitterResizeHandle),
          h(SplitterPanel),
        ])),
      }), { attachTo: document.body })
      try {
        await nextTick()
        await nextTick()
        const handle = wrapper.find('[data-panel-resize-handle-id]')
        expect(handle.attributes('aria-valuenow')).toBe('50')
        await handle.trigger('keydown', { key })
        expect(handle.attributes('aria-valuenow')).toBe(String(expected))
      }
      finally {
        wrapper.unmount()
      }
    })
  })
})
