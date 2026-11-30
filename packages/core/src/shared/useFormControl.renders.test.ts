import type { App } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSSRApp, defineComponent, nextTick } from 'vue'
import { RadioGroupItem, RadioGroupRoot } from '../RadioGroup'
import { SelectRoot, SelectTrigger, SelectValue } from '../Select'
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from '../Slider'
import { SwitchRoot, SwitchThumb } from '../Switch'
import { Toggle } from '../Toggle'
import { ToggleGroupItem, ToggleGroupRoot } from '../ToggleGroup'

// jsdom lacks ResizeObserver, which the Slider thumb measures itself with.
globalThis.ResizeObserver ??= class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const components = {
  RadioGroupItem,
  RadioGroupRoot,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SliderRange,
  SliderRoot,
  SliderThumb,
  SliderTrack,
  SwitchRoot,
  SwitchThumb,
  Toggle,
  ToggleGroupItem,
  ToggleGroupRoot,
}

let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.restoreAllMocks()
})

function mountCounted(template: string) {
  const updates = { count: 0, names: new Map<string, number>() }
  wrapper = mount(defineComponent({ components, template }), {
    attachTo: document.body,
    global: {
      plugins: [{
        install(app: App) {
          app.mixin({
            beforeUpdate() {
              updates.count++
              const name = this.$options.name ?? this.$options.__name ?? 'anonymous'
              updates.names.set(name, (updates.names.get(name) ?? 0) + 1)
            },
          })
        },
      }],
    },
  })
  return { wrapper, updates }
}

// Optimisation-pinning: a form control without a `name` can never render its hidden
// input, so it must not look up its form on mount, nor re-render once its element is
// known. The components listed per case are the ones whose render holds the hidden
// input (Select's sits in the slot `PopperRoot` renders). Some cases see updates with
// other causes (in components not listed), which this does not pin.
describe('form controls mount with one render', () => {
  it.each([
    ['SwitchRoot', `<SwitchRoot><SwitchThumb /></SwitchRoot>`, ['SwitchRoot']],
    ['Toggle', `<Toggle>B</Toggle>`, ['Toggle']],
    ['RadioGroupRoot', `<RadioGroupRoot><RadioGroupItem value="a" /><RadioGroupItem value="b" /><RadioGroupItem value="c" /></RadioGroupRoot>`, ['Radio', 'RadioGroupItem']],
    ['ToggleGroupRoot', `<ToggleGroupRoot type="single"><ToggleGroupItem value="a" /><ToggleGroupItem value="b" /><ToggleGroupItem value="c" /></ToggleGroupRoot>`, ['ToggleGroupRoot', 'ToggleGroupItem', 'Toggle']],
    ['SliderRoot', `<SliderRoot :default-value="[50]"><SliderTrack><SliderRange /></SliderTrack><SliderThumb /></SliderRoot>`, ['SliderRoot']],
    ['SelectRoot', `<SelectRoot><SelectTrigger><SelectValue /></SelectTrigger></SelectRoot>`, ['SelectRoot', 'PopperRoot']],
  ])('%s without a name does not re-render after mount', async (_, template, owners) => {
    const closest = vi.spyOn(Element.prototype, 'closest')
    const { updates } = mountCounted(template)
    await nextTick()
    await nextTick()
    expect(closest.mock.calls.filter(([selector]) => selector === 'form')).toEqual([])
    expect(owners.filter(name => updates.names.has(name))).toEqual([])
  })

  it('a named control inside a form renders its hidden input', async () => {
    const { wrapper } = mountCounted(`<form><SwitchRoot name="x"><SwitchThumb /></SwitchRoot></form>`)
    await nextTick()
    expect(wrapper.find('input[name=x]').exists()).toBe(true)
  })
})

describe('form controls on the server', () => {
  function render(template: string) {
    return renderToString(createSSRApp(defineComponent({ components, template })))
  }

  it('renders the hidden input for named controls', async () => {
    const html = await render(`<form><SwitchRoot name="x" /><SliderRoot name="s" :default-value="[1]"><SliderThumb /></SliderRoot></form>`)
    expect(html).toMatch(/<input[^>]*name="x"/)
    expect(html).toMatch(/<input[^>]*name="s/)
  })

  it('renders no hidden input for an unnamed control', async () => {
    const html = await render(`<SwitchRoot />`)
    expect(html).not.toContain('<input')
  })
})
