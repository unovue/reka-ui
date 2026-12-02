import type { App } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { RovingFocusGroup, RovingFocusItem } from '.'
import { RadioGroupItem, RadioGroupRoot } from '../RadioGroup'
import { TabsList, TabsRoot, TabsTrigger } from '../Tabs'
import { ToggleGroupItem, ToggleGroupRoot } from '../ToggleGroup'
import { ToolbarButton, ToolbarRoot } from '../Toolbar'

const components = {
  RadioGroupItem,
  RadioGroupRoot,
  RovingFocusGroup,
  RovingFocusItem,
  TabsList,
  TabsRoot,
  TabsTrigger,
  ToggleGroupItem,
  ToggleGroupRoot,
  ToolbarButton,
  ToolbarRoot,
}

let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

function mountCounted(template: string, setup?: () => Record<string, unknown>) {
  const updates = { names: new Map<string, number>() }
  wrapper = mount(defineComponent({ components, template, setup }), {
    attachTo: document.body,
    global: {
      plugins: [{
        install(app: App) {
          app.mixin({
            beforeUpdate() {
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

async function settle() {
  await nextTick()
  await nextTick()
  await nextTick()
}

// Optimisation-pinning: a roving focus group is tabbable once it has a focusable
// item. Its items register while the group's first render is being patched, so
// a client-side mount assumes one until it has mounted, instead of rendering
// again to become tabbable.
describe('roving focus groups mount with one render', () => {
  it.each([
    ['RadioGroupRoot', `<RadioGroupRoot data-testid="g"><RadioGroupItem value="a" /><RadioGroupItem value="b" /></RadioGroupRoot>`],
    ['ToggleGroupRoot', `<ToggleGroupRoot data-testid="g" type="single"><ToggleGroupItem value="a" /><ToggleGroupItem value="b" /></ToggleGroupRoot>`],
    ['RovingFocusGroup', `<RovingFocusGroup data-testid="g"><RovingFocusItem>a</RovingFocusItem><RovingFocusItem>b</RovingFocusItem></RovingFocusGroup>`],
    ['ToolbarRoot', `<ToolbarRoot data-testid="g"><ToolbarButton>a</ToolbarButton><ToolbarButton>b</ToolbarButton></ToolbarRoot>`],
    ['TabsList', `<TabsRoot default-value="a"><TabsList data-testid="g"><TabsTrigger value="a">a</TabsTrigger><TabsTrigger value="b">b</TabsTrigger></TabsList></TabsRoot>`],
  ])('%s does not re-render after mount and is tabbable', async (_, template) => {
    const { wrapper, updates } = mountCounted(template)
    await settle()
    expect([...updates.names.keys()]).toEqual([])
    expect(wrapper.find('[data-testid=g]').attributes('tabindex')).toBe('0')
  })

  it('a group without focusable items is not tabbable', async () => {
    const { wrapper } = mountCounted(`<RovingFocusGroup data-testid="g"><RovingFocusItem :focusable="false">a</RovingFocusItem></RovingFocusGroup>`)
    await settle()
    expect(wrapper.find('[data-testid=g]').attributes('tabindex')).toBe('-1')
  })

  it('an empty group is not tabbable', async () => {
    const { wrapper } = mountCounted(`<RovingFocusGroup data-testid="g" />`)
    await settle()
    expect(wrapper.find('[data-testid=g]').attributes('tabindex')).toBe('-1')
  })

  it('a group follows its items being added and removed after mount', async () => {
    const show = ref(false)
    const { wrapper } = mountCounted(
      `<RovingFocusGroup data-testid="g"><RovingFocusItem v-if="show">a</RovingFocusItem></RovingFocusGroup>`,
      () => ({ show }),
    )
    await settle()
    const group = () => wrapper.find('[data-testid=g]').attributes('tabindex')
    expect(group()).toBe('-1')
    show.value = true
    await settle()
    expect(group()).toBe('0')
    show.value = false
    await settle()
    expect(group()).toBe('-1')
  })
})
