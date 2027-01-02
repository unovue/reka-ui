import type { VueWrapper } from '@vue/test-utils'
import { findByAltText, findByText, queryByText, waitForElementToBeRemoved } from '@testing-library/vue'
import { mount } from '@vue/test-utils'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, h, nextTick, ref } from 'vue'
import { componentNames } from '@/test'
import { AvatarFallback, AvatarImage, AvatarRoot } from '.'
import Avatar from './story/_Avatar.vue'

const FALLBACK = 'CT'
const DELAY = 350

const ImgClass = class MockImage {
  onload: () => void = () => {}
  src = ''
  eventListeners: Record<string, Array<() => void>> = {}

  constructor() {
    setTimeout(() => {
      this.onload()
      // Also trigger 'load' event listeners
      if (this.eventListeners.load) {
        this.eventListeners.load.forEach(callback => callback())
      }
    }, DELAY)
    return this
  }

  addEventListener(event: string, callback: () => void) {
    if (!this.eventListeners[event]) {
      this.eventListeners[event] = []
    }
    this.eventListeners[event].push(callback)
  }

  removeEventListener(event: string, callback: () => void) {
    if (this.eventListeners[event]) {
      this.eventListeners[event] = this.eventListeners[event].filter(cb => cb !== callback)
    }
  }
}

it('should pass axe accessibility tests', async () => {
  const wrapper = mount(Avatar)
  expect(await axe(wrapper.element)).toHaveNoViolations()
})

describe('given an Avatar with fallback and a working image', async () => {
  let wrapper: VueWrapper<InstanceType<typeof Avatar>>
  beforeAll(async () => {
    (window.Image as any) = ImgClass
    // Attached so `toHaveStyle` can read computed styles: detached elements have none.
    wrapper = mount(Avatar, { attachTo: document.body })
  })

  afterAll(() => wrapper.unmount())

  it('should render the fallback initially', async () => {
    await nextTick()
    expect(wrapper.html()).includes(FALLBACK)
  })

  it('should render the image, but show `display:none` initially', () => {
    const image = wrapper.find('img')
    expect(image.exists()).toBeTruthy()
    expect(image.element).toHaveStyle({ display: 'none' })
  })

  it('should have alt text on the image', async () => {
    const image = await findByAltText(wrapper.element as HTMLElement, 'Colm Tuite')
    expect(image).toBeTruthy()
  })

  it('should match before image loaded snapshot', () => {
    expect(wrapper.html()).toMatchSnapshot()
  })

  it('should match after image loaded snapshot', async () => {
    await waitForElementToBeRemoved(() => queryByText(wrapper.element as HTMLElement, 'CT'))
    expect(wrapper.html()).toMatchSnapshot()
  })
})

describe('given an Avatar with fallback and delayed render', () => {
  let wrapper: VueWrapper<InstanceType<typeof Avatar>>

  beforeAll(async () => {
    (window.Image as any) = ImgClass
    wrapper = mount(Avatar, {
      props: {
        delay: 300,
      },
    })
  })

  it('should not render a fallback immediately', async () => {
    expect(wrapper.text()).not.toContain(FALLBACK)
  })

  it('should render a fallback after the delay', async () => {
    expect(wrapper.text()).not.toContain(FALLBACK)
    const fallback = await findByText(wrapper.element as HTMLElement, FALLBACK)
    expect(wrapper.element).toContain(fallback)
  })
})

describe('one component per part', () => {
  it('renders each part as its own element, with no Primitive', () => {
    const wrapper = mount(defineComponent({
      setup: () => () => h(AvatarRoot, () => [
        h(AvatarImage, { src: 'data:,', alt: '' }, () => 'ignored'),
        h(AvatarFallback, () => 'CT'),
      ]),
    }))
    expect(componentNames(wrapper.vm.$)).toEqual(['Anonymous', 'AvatarRoot', 'AvatarImage', 'AvatarFallback'])
    const img = wrapper.find('img')
    expect(img.exists()).toBe(true)
    // `img` renders no children even though the part passes its slot.
    expect(img.element.childNodes.length).toBe(0)
  })

  it('renders AvatarImage children when it is not an img', () => {
    const wrapper = mount(defineComponent({
      setup: () => () => h(AvatarRoot, () => h(AvatarImage, { src: 'data:,', as: 'div' }, () => 'inner')),
    }))
    expect(wrapper.find('div div').text()).toBe('inner')
  })
})

describe('given an Avatar whose image unmounts and remounts', () => {
  it('should show fallback again after AvatarImage unmounts and hide it when remounted', async () => {
    ;(window.Image as any) = ImgClass
    const showImage = ref(true)
    const wrapper = mount({
      components: { AvatarRoot, AvatarImage, AvatarFallback },
      setup: () => ({ showImage }),
      template: `
        <AvatarRoot>
          <AvatarImage v-if="showImage" src="https://example.com/avatar.png" alt="User" />
          <AvatarFallback>${FALLBACK}</AvatarFallback>
        </AvatarRoot>
      `,
    })

    // Wait for image to load so fallback is removed
    await waitForElementToBeRemoved(() => queryByText(wrapper.element as HTMLElement, FALLBACK))
    expect(wrapper.find('img').exists()).toBe(true)

    // Unmount AvatarImage -> fallback should appear again
    showImage.value = false
    await nextTick()
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).toContain(FALLBACK)

    // Remount AvatarImage -> fallback stays visible while loading, then hides on load
    showImage.value = true
    await nextTick()
    expect(wrapper.find('img').exists()).toBe(true)
    await waitForElementToBeRemoved(() => queryByText(wrapper.element as HTMLElement, FALLBACK))
    expect(wrapper.text()).not.toContain(FALLBACK)

    wrapper.unmount()
  })

  it('should not leave root status stuck at idle when swapping keyed AvatarImage instances', async () => {
    ;(window.Image as any) = ImgClass
    const useFirst = ref(true)
    const wrapper = mount({
      components: { AvatarRoot, AvatarImage, AvatarFallback },
      setup: () => ({ useFirst }),
      template: `
        <AvatarRoot>
          <AvatarImage v-if="useFirst" key="first" src="https://example.com/a.png" alt="First" />
          <AvatarImage v-else key="second" src="https://example.com/b.png" alt="Second" />
          <AvatarFallback>${FALLBACK}</AvatarFallback>
        </AvatarRoot>
      `,
    })

    await waitForElementToBeRemoved(() => queryByText(wrapper.element as HTMLElement, FALLBACK))

    useFirst.value = false
    await nextTick()
    expect(wrapper.find('img').attributes('alt')).toBe('Second')
    await waitForElementToBeRemoved(() => queryByText(wrapper.element as HTMLElement, FALLBACK))
    expect(wrapper.text()).not.toContain(FALLBACK)

    wrapper.unmount()
  })
})

describe('given an AvatarImage with an empty alt', () => {
  async function mountLoaded(attrs: Record<string, unknown>) {
    ;(window.Image as any) = ImgClass
    const wrapper = mount({
      components: { AvatarRoot, AvatarImage, AvatarFallback },
      setup: () => ({ attrs }),
      template: `
        <AvatarRoot>
          <AvatarImage src="https://example.com/avatar.png" v-bind="attrs" />
          <AvatarFallback>${FALLBACK}</AvatarFallback>
        </AvatarRoot>
      `,
    }, { attachTo: document.body })
    // axe skips the image while it is hidden
    await waitForElementToBeRemoved(() => queryByText(wrapper.element as HTMLElement, FALLBACK))
    return wrapper
  }

  it('should not expose the decorative image with an img role', async () => {
    const wrapper = await mountLoaded({ alt: '' })
    const image = wrapper.find('img')
    expect(image.attributes('alt')).toBe('')
    expect(image.attributes('role')).toBeUndefined()
    expect(await axe(wrapper.element)).toHaveNoViolations()
    wrapper.unmount()
  })

  it('should keep the img role when the alt describes the image', async () => {
    const wrapper = await mountLoaded({ alt: 'User' })
    expect(wrapper.find('img').attributes('role')).toBe('img')
    wrapper.unmount()
  })
})
