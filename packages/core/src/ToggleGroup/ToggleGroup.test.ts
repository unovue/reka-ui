import type { DOMWrapper, VueWrapper } from '@vue/test-utils'
import { renderToString } from '@vue/server-renderer'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { createSSRApp, defineComponent, h, nextTick, reactive, ref } from 'vue'
import ToggleGroup from './story/_ToggleGroup.vue'
import ToggleGroupItem from './ToggleGroupItem.vue'
import ToggleGroupRoot from './ToggleGroupRoot.vue'

describe('given default Toggle Group', () => {
  let wrapper: VueWrapper<InstanceType<typeof ToggleGroup>>
  let triggers: DOMWrapper<HTMLButtonElement>[]

  beforeEach(() => {
    wrapper = mount(ToggleGroup, {
      attachTo: document.body,
      props: {
        defaultValue: 'center',
      },
    })
    triggers = wrapper.findAll('button')
  })

  it('should pass axe accessibility tests', async () => {
    expect(await axe(wrapper.element)).toHaveNoViolations()
  })

  it('should have active toggle=center', () => {
    expect(triggers[0].attributes('data-state')).toBe('off')
    expect(triggers[1].attributes('data-state')).toBe('on')
    expect(triggers[2].attributes('data-state')).toBe('off')
  })

  describe('after toggling current active', () => {
    beforeEach(async () => {
      triggers[1].element.focus()
      triggers[1].element.click()
      await nextTick()
    })

    it('should deselect pre-existing value', () => {
      expect(triggers[0].attributes('data-state')).toBe('off')
      expect(triggers[1].attributes('data-state')).toBe('off')
      expect(triggers[2].attributes('data-state')).toBe('off')
    })
  })

  describe('after triggering ArrowRight', () => {
    beforeEach(async () => {
      triggers[1].element.focus()
      await triggers[1].trigger('keydown', { key: 'ArrowRight' })
    })

    it('should received focus for the next toggle', () => {
      expect(triggers[2].element).toBe(document.activeElement)
    })

    describe('after toggling', () => {
      beforeEach(() => {
        triggers[2].element.click()
      })

      it('should have next active value', () => {
        expect(triggers[0].attributes('data-state')).toBe('off')
        expect(triggers[1].attributes('data-state')).toBe('off')
        expect(triggers[2].attributes('data-state')).toBe('on')
      })

      describe('after triggering ArrowRight again', () => {
        beforeEach(async () => {
          await triggers[2].trigger('keydown', { key: 'ArrowRight' })
        })

        it('should received focus for the first toggle', () => {
          expect(triggers[0].element).toBe(document.activeElement)
        })
      })
    })
  })

  describe('after triggering ArrowLeft', () => {
    beforeEach(async () => {
      triggers[1].element.focus()
      await triggers[1].trigger('keydown', { key: 'ArrowLeft' })
    })

    it('should received focus for the next toggle', () => {
      expect(triggers[0].element).toBe(document.activeElement)
    })

    describe('after toggling', () => {
      beforeEach(() => {
        triggers[0].element.click()
      })

      it('should have next active value', () => {
        expect(triggers[0].attributes('data-state')).toBe('on')
        expect(triggers[1].attributes('data-state')).toBe('off')
        expect(triggers[2].attributes('data-state')).toBe('off')
      })
    })
  })
})

describe('given multiple value Toggle Group', () => {
  let wrapper: VueWrapper<InstanceType<typeof ToggleGroup>>
  let triggers: DOMWrapper<HTMLButtonElement>[]

  beforeEach(() => {
    wrapper = mount(ToggleGroup, {
      attachTo: document.body,
      props: {
        'modelValue': ['center', 'right'],
        'onUpdate:modelValue': (ev) => {
          wrapper.setProps({ modelValue: ev })
        },
        'type': 'multiple',
      },
    })
    triggers = wrapper.findAll('button')
  })

  it('should pass axe accessibility tests', async () => {
    expect(await axe(wrapper.element)).toHaveNoViolations()
  })

  it('should have active toggle=center', () => {
    expect(triggers[0].attributes('data-state')).toBe('off')
    expect(triggers[1].attributes('data-state')).toBe('on')
    expect(triggers[2].attributes('data-state')).toBe('on')
  })

  describe('after triggering ArrowRight', () => {
    beforeEach(async () => {
      triggers[1].element.focus()
      await triggers[1].trigger('keydown', { key: 'ArrowRight' })
    })

    it('should received focus for the next toggle', () => {
      expect(triggers[2].element).toBe(document.activeElement)
    })

    describe('after toggling', () => {
      beforeEach(() => {
        triggers[2].element.click()
      })

      it('should have next active value', () => {
        expect(triggers[0].attributes('data-state')).toBe('off')
        expect(triggers[1].attributes('data-state')).toBe('on')
        expect(triggers[2].attributes('data-state')).toBe('off')
      })

      describe('after triggering ArrowRight again', () => {
        beforeEach(async () => {
          await triggers[2].trigger('keydown', { key: 'ArrowRight' })
        })

        it('should received focus for the first toggle', () => {
          expect(triggers[0].element).toBe(document.activeElement)
        })
      })
    })
  })

  describe('after triggering ArrowLeft', () => {
    beforeEach(async () => {
      triggers[1].element.focus()
      await triggers[1].trigger('keydown', { key: 'ArrowLeft' })
    })

    it('should received focus for the next toggle', () => {
      expect(triggers[0].element).toBe(document.activeElement)
    })

    describe('after toggling', () => {
      beforeEach(() => {
        triggers[0].element.click()
      })

      it('should have next active value', () => {
        expect(triggers[0].attributes('data-state')).toBe('on')
        expect(triggers[1].attributes('data-state')).toBe('on')
        expect(triggers[2].attributes('data-state')).toBe('on')
      })
    })
  })
})

describe('given Toggle Group in a form', () => {
  const template = (attrs = '') => `<form><ToggleGroupRoot name="align" default-value="center" ${attrs}><ToggleGroupItem value="left" aria-label="Left" /><ToggleGroupItem value="center" aria-label="Center" /></ToggleGroupRoot></form>`

  it('submits its value', () => {
    const wrapper = mount({ components: { ToggleGroupRoot, ToggleGroupItem }, template: template() })
    expect([...new FormData(wrapper.find('form').element)]).toEqual([['align', 'center']])
    wrapper.unmount()
  })

  it('does not submit while disabled', () => {
    const wrapper = mount({ components: { ToggleGroupRoot, ToggleGroupItem }, template: template('disabled') })
    expect([...new FormData(wrapper.find('form').element)]).toEqual([])
    wrapper.unmount()
  })
})

describe('ssr: pre-mount tab stop', () => {
  const Fixture = defineComponent({
    setup() {
      return () => h(ToggleGroupRoot, { type: 'multiple', defaultValue: ['b', 'c'] }, () => [
        h(ToggleGroupItem, { value: 'a' }, () => 'A'),
        h(ToggleGroupItem, { value: 'b' }, () => 'B'),
        h(ToggleGroupItem, { value: 'c' }, () => 'C'),
      ])
    },
  })

  it('makes only the first pressed item the tab stop when several are pressed', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})

    const container = document.createElement('div')
    container.innerHTML = await renderToString(createSSRApp(Fixture))
    document.body.innerHTML = ''
    document.body.append(container)

    const tabindexes = () => Array.from(container.querySelectorAll('button'), button => button.getAttribute('tabindex'))
    expect(tabindexes()).toEqual(['-1', '0', '-1'])

    createSSRApp(Fixture).mount(container)
    await nextTick()

    expect(tabindexes()).toEqual(['-1', '-1', '-1'])
    expect(warn.mock.calls.flat().join('\n')).not.toContain('Hydration attribute mismatch')
    expect(error.mock.calls.flat().join('\n')).not.toContain('Hydration completed but contains mismatches')
    warn.mockRestore()
    error.mockRestore()
  })
})

describe('given a parent that starts undefined and refuses to clear the value', () => {
  function mountFixture(type: 'single' | 'multiple') {
    const value = ref<string | string[] | undefined>(undefined)
    const wrapper = mount(defineComponent({
      setup() {
        return () => h(ToggleGroupRoot, {
          type,
          'modelValue': value.value,
          'onUpdate:modelValue': (v: string | string[] | undefined) => {
            if (v && v.length)
              value.value = v
          },
        }, () => [
          h(ToggleGroupItem, { value: 'a' }, () => 'A'),
          h(ToggleGroupItem, { value: 'b' }, () => 'B'),
        ])
      },
    }), { attachTo: document.body })
    return { value, wrapper, triggers: wrapper.findAll('button') }
  }

  it('keeps the item on in single mode', async () => {
    const { value, wrapper, triggers } = mountFixture('single')
    await triggers[0].trigger('click')
    await triggers[0].trigger('click')
    expect(value.value).toBe('a')
    expect(triggers[0].attributes('data-state')).toBe('on')

    await triggers[1].trigger('click')
    expect(value.value).toBe('b')
    expect(triggers.map(t => t.attributes('data-state'))).toEqual(['off', 'on'])
    wrapper.unmount()
  })

  it('keeps the last item on in multiple mode', async () => {
    const { value, wrapper, triggers } = mountFixture('multiple')
    await triggers[0].trigger('click')
    await triggers[0].trigger('click')
    expect(value.value).toEqual(['a'])
    expect(triggers[0].attributes('data-state')).toBe('on')

    await triggers[1].trigger('click')
    expect(value.value).toEqual(['a', 'b'])
    expect(triggers.map(t => t.attributes('data-state'))).toEqual(['on', 'on'])
    wrapper.unmount()
  })
})

describe('given a parent that starts with a value, clears it and refuses the next update', () => {
  it('keeps every item off', async () => {
    const value = ref<string | undefined>('a')
    const wrapper = mount(defineComponent({
      setup: () => () => h(ToggleGroupRoot, { type: 'single', modelValue: value.value }, () => [
        h(ToggleGroupItem, { value: 'a' }, () => 'A'),
        h(ToggleGroupItem, { value: 'b' }, () => 'B'),
      ]),
    }), { attachTo: document.body })
    const triggers = wrapper.findAll('button')
    value.value = undefined
    await nextTick()
    expect(triggers.map(t => t.attributes('data-state'))).toEqual(['off', 'off'])

    await triggers[1].trigger('click')
    expect(triggers.map(t => t.attributes('data-state'))).toEqual(['off', 'off'])
    wrapper.unmount()
  })
})

describe('given an uncontrolled value that is mutated in place', () => {
  it('emits the mutated value', async () => {
    const defaultValue = reactive(['a'])
    const onUpdate = vi.fn()
    const wrapper = mount(defineComponent({
      setup: () => () => h(ToggleGroupRoot, { 'type': 'multiple', defaultValue, 'onUpdate:modelValue': onUpdate }, () => [
        h(ToggleGroupItem, { value: 'a' }, () => 'A'),
        h(ToggleGroupItem, { value: 'b' }, () => 'B'),
      ]),
    }), { attachTo: document.body })
    defaultValue.push('b')
    await nextTick()
    expect(wrapper.findAll('button').map(t => t.attributes('data-state'))).toEqual(['on', 'on'])
    expect(onUpdate).toHaveBeenCalledTimes(1)
    expect(onUpdate).toHaveBeenCalledWith(['a', 'b'])

    // A click replaces the value, which emits once more and not twice.
    await wrapper.findAll('button')[0].trigger('click')
    await nextTick()
    expect(onUpdate).toHaveBeenCalledTimes(2)
    expect(onUpdate).toHaveBeenLastCalledWith(['b'])
    wrapper.unmount()
  })
})

describe('given a disabled item rendered as a non-button', () => {
  it.each([
    ['the item', '', 'disabled'],
    ['the group', 'disabled', ''],
  ])('should not toggle on click when %s is disabled', async (_name, root, item) => {
    const wrapper = mount({
      components: { ToggleGroupRoot, ToggleGroupItem },
      template: `<ToggleGroupRoot type="single" ${root}><ToggleGroupItem as="div" value="a" ${item}>A</ToggleGroupItem></ToggleGroupRoot>`,
    })
    const toggle = wrapper.get<HTMLElement>('[data-state]')

    toggle.element.click()
    await nextTick()

    expect(toggle.attributes('data-state')).toBe('off')
    expect(wrapper.getComponent(ToggleGroupRoot).emitted('update:modelValue')).toBeUndefined()
  })
})
