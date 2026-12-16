import type { VueWrapper } from '@vue/test-utils'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { ColorSliderRoot, ColorSliderThumb } from './'
import ColorSlider from './story/_ColorSlider.vue'

globalThis.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
window.HTMLElement.prototype.scrollIntoView = vi.fn()
window.HTMLElement.prototype.hasPointerCapture = vi.fn().mockImplementation(id => id)
window.HTMLElement.prototype.releasePointerCapture = vi.fn()
window.HTMLElement.prototype.setPointerCapture = vi.fn()

describe('given default ColorSlider', () => {
  let wrapper: VueWrapper<InstanceType<typeof ColorSlider>>

  beforeEach(() => {
    wrapper = mount(ColorSlider, {
      props: {
        defaultValue: '#ff0000',
        channel: 'hue',
        colorSpace: 'hsl',
      },
    })
  })

  it('should pass axe accessibility tests', async () => {
    expect(await axe(wrapper.element, {
      rules: {
        label: { enabled: false },
      },
    })).toHaveNoViolations()
  })

  it('should render with initial value', () => {
    const thumb = wrapper.find('[role="slider"]')
    expect(thumb.exists()).toBe(true)
    expect(thumb.attributes('aria-valuemin')).toBe('0')
    expect(thumb.attributes('aria-valuemax')).toBe('360')
  })

  it('should have correct aria attributes', () => {
    const thumb = wrapper.find('[role="slider"]')
    expect(thumb.attributes('aria-label')).toBe('Hue')
    expect(thumb.attributes('aria-orientation')).toBe('horizontal')
  })

  describe('when disabled', () => {
    beforeEach(async () => {
      await wrapper.setProps({ disabled: true })
    })

    it('should not have tabindex when disabled', () => {
      const thumb = wrapper.find('[role="slider"]')
      expect(thumb.attributes('tabindex')).toBeUndefined()
    })

    it('should have data-disabled attribute', () => {
      const thumb = wrapper.find('[role="slider"]')
      expect(thumb.attributes('data-disabled')).toBe('')
    })

    it('should mark the thumb as aria-disabled', () => {
      expect(wrapper.find('[role="slider"]').attributes('aria-disabled')).toBe('true')
    })
  })

  describe('keyboard navigation', () => {
    it('should increment on ArrowRight', async () => {
      const thumb = wrapper.find('[role="slider"]')
      const initialValue = Number(thumb.attributes('aria-valuenow'))
      await thumb.trigger('keydown', { key: 'ArrowRight' })
      const newValue = Number(thumb.attributes('aria-valuenow'))
      expect(newValue).toBe(initialValue + 1)
    })

    it('should decrement on ArrowLeft', async () => {
      const thumb = wrapper.find('[role="slider"]')
      // First increment to have room to decrement
      await thumb.trigger('keydown', { key: 'ArrowRight' })
      const afterIncrement = Number(thumb.attributes('aria-valuenow'))
      await thumb.trigger('keydown', { key: 'ArrowLeft' })
      const afterDecrement = Number(thumb.attributes('aria-valuenow'))
      expect(afterDecrement).toBeLessThan(afterIncrement)
    })

    it('should jump to min on Home key', async () => {
      const w = mount(ColorSlider, {
        props: {
          defaultValue: '#7f007f',
          channel: 'red',
          colorSpace: 'rgb',
        },
      })
      const thumb = w.find('[role="slider"]')
      await thumb.trigger('keydown', { key: 'Home' })
      expect(thumb.attributes('aria-valuenow')).toBe('0')
    })
  })
})

describe('given a controlled ColorSlider', () => {
  it.each([
    { channel: 'alpha', defaultValue: '#000000', step: 1, key: 'ArrowLeft', hex: '#000000fc', value: '99' },
    { channel: 'red', defaultValue: '#400000', step: 0.5, key: 'ArrowRight', hex: '#410000', value: '64.5' },
  ] as const)('keeps the precise $channel step when v-model returns the rounded hex', async ({ channel, defaultValue, step, key, hex, value }) => {
    const wrapper = mount(ColorSlider, { props: { channel, defaultValue, step } })
    const thumb = wrapper.get('[role="slider"]')

    await thumb.trigger('keydown', { key })
    expect(wrapper.getComponent(ColorSliderRoot).props('modelValue')).toBe(hex)
    expect(thumb.attributes('aria-valuenow')).toBe(value)
    wrapper.unmount()
  })

  it('accepts a later parent update even if it matches an ignored slider emission', async () => {
    const wrapper = mount(ColorSliderRoot, {
      props: { modelValue: '#400000', channel: 'red', step: 0.5 },
      slots: { default: ColorSliderThumb },
    })
    const thumb = wrapper.get('[role="slider"]')

    await thumb.trigger('keydown', { key: 'ArrowRight' })
    expect(thumb.attributes('aria-valuenow')).toBe('64.5')
    await wrapper.setProps({ modelValue: '#410000' })
    expect(thumb.attributes('aria-valuenow')).toBe('65')
    wrapper.unmount()
  })

  it('keeps hue and saturation steady when a sibling changes lightness through a shared hex model', async () => {
    const wrapper = mount({
      components: { ColorSliderRoot, ColorSliderThumb },
      data: () => ({ color: '#3aa663' }),
      template: `
        <ColorSliderRoot v-for="channel in ['hue', 'saturation', 'lightness']" :key="channel" v-model="color" :channel="channel">
          <ColorSliderThumb />
        </ColorSliderRoot>
      `,
    })
    await wrapper.vm.$nextTick()
    const [hue, saturation, lightness] = wrapper.findAll('[role="slider"]')
    const initialHue = hue.attributes('aria-valuenow')
    const initialSaturation = saturation.attributes('aria-valuenow')

    for (const key of ['ArrowLeft', 'ArrowRight']) {
      const previousColor = wrapper.vm.color
      for (let i = 0; i < 30; i++) {
        await lightness.trigger('keydown', { key })
        expect(hue.attributes('aria-valuenow')).toBe(initialHue)
        expect(saturation.attributes('aria-valuenow')).toBe(initialSaturation)
      }
      expect(wrapper.vm.color).not.toBe(previousColor)
    }

    // At black, saturation is lost but the hue thumb should still stay put.
    for (let i = 0; i < 48; i++) {
      await lightness.trigger('keydown', { key: 'ArrowLeft' })
      expect(hue.attributes('aria-valuenow')).toBe(initialHue)
    }
    expect(wrapper.vm.color).toBe('#000000')
    wrapper.unmount()
  })

  it('reflects a one-step parent update in the thumb and form value', async () => {
    const form = document.createElement('form')
    const wrapper = mount(ColorSliderRoot, {
      attachTo: form,
      props: { modelValue: '#400000', channel: 'red', name: 'color' },
      slots: { default: ColorSliderThumb },
    })

    await wrapper.setProps({ modelValue: '#410000' })
    expect(wrapper.get('[role="slider"]').attributes('aria-valuenow')).toBe('65')
    expect(new FormData(form).get('color')).toBe('#410000')
    wrapper.unmount()
  })

  it('accepts a small alpha change even when both values round to the same hex', async () => {
    const wrapper = mount(ColorSliderRoot, {
      props: { modelValue: '#00000080', channel: 'alpha' },
      slots: { default: ColorSliderThumb },
    })

    await wrapper.setProps({ modelValue: 'rgba(0, 0, 0, 0.5)' })
    expect(wrapper.get('[role="slider"]').attributes('aria-valuenow')).toBe('50')
    wrapper.unmount()
  })

  it('preserves hue for a grayscale hex update and accepts an explicit achromatic hue', async () => {
    const wrapper = mount(ColorSliderRoot, {
      props: { modelValue: '#00ff00', channel: 'hue' },
      slots: { default: ColorSliderThumb },
    })
    const thumb = wrapper.get('[role="slider"]')

    await wrapper.setProps({ modelValue: '#808080' })
    expect(thumb.attributes('aria-valuenow')).toBe('120')
    await wrapper.setProps({ modelValue: { space: 'hsl', h: 180, s: 0, l: 50, alpha: 1 } })
    expect(thumb.attributes('aria-valuenow')).toBe('180')
    await wrapper.setProps({ modelValue: { space: 'hsb', h: 200, s: 0, b: 50, alpha: 1 } })
    expect(thumb.attributes('aria-valuenow')).toBe('200')
    await wrapper.setProps({ modelValue: 'hsl(201, 0%, 50%)' })
    expect(thumb.attributes('aria-valuenow')).toBe('201')
    await wrapper.setProps({ modelValue: 'hsb(202, 0%, 50%)' })
    expect(thumb.attributes('aria-valuenow')).toBe('202')
    wrapper.unmount()
  })
})

describe('given different channels', () => {
  it('should render saturation slider', () => {
    const wrapper = mount(ColorSlider, {
      props: {
        defaultValue: '#7f007f',
        channel: 'saturation',
        colorSpace: 'hsl',
      },
    })
    const thumb = wrapper.find('[role="slider"]')
    expect(thumb.attributes('aria-label')).toBe('Saturation')
    expect(thumb.attributes('aria-valuemax')).toBe('100')
  })

  it('should render lightness slider', () => {
    const wrapper = mount(ColorSlider, {
      props: {
        defaultValue: '#7f007f',
        channel: 'lightness',
        colorSpace: 'hsl',
      },
    })
    const thumb = wrapper.find('[role="slider"]')
    expect(thumb.attributes('aria-label')).toBe('Lightness')
    expect(thumb.attributes('aria-valuemax')).toBe('100')
  })

  it('should render alpha slider', () => {
    const wrapper = mount(ColorSlider, {
      props: {
        defaultValue: 'rgba(127, 0, 127, 0.5)',
        channel: 'alpha',
        colorSpace: 'hsl',
      },
    })
    const thumb = wrapper.find('[role="slider"]')
    expect(thumb.attributes('aria-label')).toBe('Alpha')
    expect(thumb.attributes('aria-valuemax')).toBe('100')
  })

  it('should render red slider with RGB range', () => {
    const wrapper = mount(ColorSlider, {
      props: {
        defaultValue: '#7f007f',
        channel: 'red',
        colorSpace: 'rgb',
      },
    })
    const thumb = wrapper.find('[role="slider"]')
    expect(thumb.attributes('aria-label')).toBe('Red')
    expect(thumb.attributes('aria-valuemax')).toBe('255')
  })
})

describe('given vertical orientation', () => {
  it('should have vertical aria-orientation', () => {
    const wrapper = mount(ColorSlider, {
      props: {
        defaultValue: '#ff0000',
        channel: 'hue',
        colorSpace: 'hsl',
        orientation: 'vertical',
      },
    })
    const thumb = wrapper.find('[role="slider"]')
    expect(thumb.attributes('aria-orientation')).toBe('vertical')
  })
})

describe('alpha channel aria-valuetext', () => {
  it('should display correct percentage for alpha', () => {
    const wrapper = mount(ColorSlider, {
      props: {
        defaultValue: 'rgba(127, 0, 127, 0.5)',
        channel: 'alpha',
        colorSpace: 'hsl',
      },
    })
    const thumb = wrapper.find('[role="slider"]')
    expect(thumb.attributes('aria-valuetext')).toBe('50%')
  })

  it('should display 100% for full alpha', () => {
    const wrapper = mount(ColorSlider, {
      props: {
        defaultValue: '#ff0000',
        channel: 'alpha',
        colorSpace: 'hsl',
      },
    })
    const thumb = wrapper.find('[role="slider"]')
    expect(thumb.attributes('aria-valuetext')).toBe('100%')
  })
})

describe('custom step prop', () => {
  it('should use custom step value', () => {
    const wrapper = mount(ColorSlider, {
      props: {
        defaultValue: '#ff0000',
        channel: 'hue',
        colorSpace: 'hsl',
        step: 10,
      },
    })
    const thumb = wrapper.find('[role="slider"]')
    expect(thumb.exists()).toBe(true)
    // The SliderRoot should receive step=10
    expect(thumb.attributes('aria-valuemin')).toBe('0')
    expect(thumb.attributes('aria-valuemax')).toBe('360')
  })
})
