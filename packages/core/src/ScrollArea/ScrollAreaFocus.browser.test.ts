import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, onMounted, ref } from 'vue'
import { ScrollAreaRoot, ScrollAreaScrollbar, ScrollAreaThumb, ScrollAreaViewport } from '.'

const Child = defineComponent({
  props: { autofocus: Boolean },
  setup(props) {
    const input = ref<HTMLInputElement>()
    onMounted(() => props.autofocus && input.value!.focus())
    return () => h('input', { 'ref': input, 'data-testid': 'inside' })
  },
})

function setup(options: { autofocus?: boolean } = {}) {
  const as = ref('div')
  const removed = ref(false)
  const wrapper = mount(defineComponent({
    setup: () => () => h(ScrollAreaRoot, { as: as.value, type: 'scroll', scrollHideDelay: 0, style: 'width: 200px; height: 200px;' }, () => [
      h(ScrollAreaViewport, { style: 'width: 100%; height: 100%;' }, () => h('div', { style: 'height: 2000px;' }, removed.value ? [] : [h(Child, options)])),
      h(ScrollAreaScrollbar, { orientation: 'vertical', style: 'width: 10px; height: 200px;' }, () => h(ScrollAreaThumb)),
    ]),
  }), { attachTo: document.body })
  return {
    wrapper,
    as,
    removed,
    input: () => wrapper.get('[data-testid=inside]').element as HTMLInputElement,
    scrollbar: () => wrapper.element.querySelector('[data-orientation=vertical]'),
  }
}

describe('scroll area focus in a real browser', () => {
  it('shows the scrollbar for a child that takes the focus while mounting', async () => {
    const { wrapper, scrollbar } = setup({ autofocus: true })

    await expect.poll(scrollbar).not.toBeNull()
    wrapper.unmount()
  })

  it('hides the scrollbar once the focused element is removed', async () => {
    const { wrapper, removed, input, scrollbar } = setup()
    input().focus()
    await expect.poll(scrollbar).not.toBeNull()

    removed.value = true

    await expect.poll(scrollbar).toBeNull()
    wrapper.unmount()
  })

  it('keeps the scrollbar in a closed shadow root when content is added', async () => {
    const host = document.body.appendChild(document.createElement('div'))
    const target = host.attachShadow({ mode: 'closed' }).appendChild(document.createElement('div'))
    const items = ref(1)
    const wrapper = mount(defineComponent({
      setup: () => () => h(ScrollAreaRoot, { type: 'scroll', scrollHideDelay: 0, style: 'width: 200px; height: 200px;' }, () => [
        h(ScrollAreaViewport, { style: 'width: 100%; height: 100%;' }, () => h('div', { style: 'height: 2000px;' }, [
          Array.from({ length: items.value }, (_, index) => h('input', { key: index })),
        ])),
        h(ScrollAreaScrollbar, { orientation: 'vertical', style: 'width: 10px; height: 200px;' }, () => h(ScrollAreaThumb)),
      ]),
    }), { attachTo: target })
    const scrollbar = () => wrapper.element.querySelector('[data-orientation=vertical]')
    wrapper.element.querySelector('input').focus()
    await expect.poll(scrollbar).not.toBeNull()

    items.value = 2
    // Past the hide delay.
    await new Promise(resolve => setTimeout(resolve, 100))

    expect(scrollbar()).not.toBeNull()
    wrapper.unmount()
    host.remove()
  })

  it('keeps the scrollbar for a slotted input when content is added', async () => {
    const host = document.body.appendChild(document.createElement('div'))
    const target = host.attachShadow({ mode: 'open' }).appendChild(document.createElement('div'))
    const input = host.appendChild(document.createElement('input'))
    const items = ref(1)
    const wrapper = mount(defineComponent({
      setup: () => () => h(ScrollAreaRoot, { type: 'scroll', scrollHideDelay: 0, style: 'width: 200px; height: 200px;' }, () => [
        h(ScrollAreaViewport, { style: 'width: 100%; height: 100%;' }, () => h('div', { style: 'height: 2000px;' }, [
          h('slot'),
          Array.from({ length: items.value }, (_, index) => h('span', { key: index })),
        ])),
        h(ScrollAreaScrollbar, { orientation: 'vertical', style: 'width: 10px; height: 200px;' }, () => h(ScrollAreaThumb)),
      ]),
    }), { attachTo: target })
    const scrollbar = () => wrapper.element.querySelector('[data-orientation=vertical]')
    input.focus()
    await expect.poll(scrollbar).not.toBeNull()

    items.value = 2
    // Past the hide delay.
    await new Promise(resolve => setTimeout(resolve, 100))

    expect(scrollbar()).not.toBeNull()
    wrapper.unmount()
    host.remove()
  })

  it('tracks the focus on an element that replaces the root', async () => {
    const { wrapper, as, input, scrollbar } = setup()
    as.value = 'section'
    await nextTick()
    expect(wrapper.element.tagName).toBe('SECTION')

    input().focus()

    await expect.poll(scrollbar).not.toBeNull()
    wrapper.unmount()
  })
})
