import type { VueWrapper } from '@vue/test-utils'
import { findAllByRole, findByRole, fireEvent, render } from '@testing-library/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, h, nextTick, ref } from 'vue'
import { injectMenuContext } from '@/Menu/MenuRoot.vue'
import {
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuRoot,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '.'
import DropdownMenu from './story/_DropdownMenu.vue'

describe('given a DropdownMenu root that stays mounted', () => {
  it.each([true, false])('should preserve replaced submenu content and keyboard focus with modal=%s', async (modal) => {
    let menuContext!: ReturnType<typeof injectMenuContext>
    const ContextProbe = defineComponent({
      setup() {
        menuContext = injectMenuContext()
        return () => null
      },
    })
    const contentKey = ref(0)
    const open = ref(true)
    const wrapper = mount(defineComponent({
      components: {
        ContextProbe,
        DropdownMenuRoot,
        DropdownMenuTrigger,
        DropdownMenuContent,
        DropdownMenuSub,
        DropdownMenuSubTrigger,
        DropdownMenuSubContent,
        DropdownMenuItem,
      },
      setup: () => ({ contentKey, open, modal }),
      template: `<DropdownMenuRoot :open="true" :modal="modal">
        <DropdownMenuTrigger>Open</DropdownMenuTrigger>
        <DropdownMenuContent @close-auto-focus.prevent>
          <DropdownMenuSub :open="open">
            <ContextProbe />
            <DropdownMenuSubTrigger data-testid="sub-trigger">Submenu</DropdownMenuSubTrigger>
            <DropdownMenuSubContent :key="contentKey" data-testid="sub-content">
              <DropdownMenuItem>Sub Item</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenuRoot>`,
    }), { attachTo: document.body })

    try {
      await flushPromises()
      let content = wrapper.get('[data-testid="sub-content"]').element
      expect(menuContext.content.value).toBe(content)

      for (let cycle = 0; cycle < 2; cycle++) {
        contentKey.value++
        await flushPromises()
        const replacement = wrapper.get('[data-testid="sub-content"]').element
        expect(replacement).not.toBe(content)
        expect(menuContext.content.value).toBe(replacement)

        const trigger = wrapper.get<HTMLElement>('[data-testid="sub-trigger"]')
        trigger.element.focus()
        expect(document.activeElement).toBe(trigger.element)
        await trigger.trigger('keydown', { key: 'ArrowRight' })
        expect(replacement.contains(document.activeElement)).toBe(true)
        content = replacement
      }

      open.value = false
      await flushPromises()
      expect(menuContext.content.value).toBeUndefined()
    }
    finally {
      wrapper.unmount()
    }
  })

  it('should keep the registered submenu content when an older one unmounts', async () => {
    let menuContext!: ReturnType<typeof injectMenuContext>
    const ContextProbe = defineComponent({
      setup() {
        menuContext = injectMenuContext()
        return () => null
      },
    })
    const showFirst = ref(true)
    const showSecond = ref(false)
    const wrapper = mount(defineComponent({
      components: {
        ContextProbe,
        DropdownMenuRoot,
        DropdownMenuTrigger,
        DropdownMenuContent,
        DropdownMenuSub,
        DropdownMenuSubTrigger,
        DropdownMenuSubContent,
        DropdownMenuItem,
      },
      setup: () => ({ showFirst, showSecond }),
      template: `<DropdownMenuRoot :open="true">
        <DropdownMenuTrigger>Open</DropdownMenuTrigger>
        <DropdownMenuContent @close-auto-focus.prevent>
          <DropdownMenuSub :open="true">
            <ContextProbe />
            <DropdownMenuSubTrigger data-testid="sub-trigger">Submenu</DropdownMenuSubTrigger>
            <DropdownMenuSubContent v-if="showFirst" data-testid="first-content">
              <DropdownMenuItem>First Item</DropdownMenuItem>
            </DropdownMenuSubContent>
            <DropdownMenuSubContent v-if="showSecond" data-testid="second-content">
              <DropdownMenuItem>Second Item</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenuRoot>`,
    }), { attachTo: document.body })

    try {
      await flushPromises()
      expect(menuContext.content.value).toBe(wrapper.get('[data-testid="first-content"]').element)

      showSecond.value = true
      await flushPromises()
      const second = wrapper.get('[data-testid="second-content"]').element
      expect(menuContext.content.value).toBe(second)

      showFirst.value = false
      await flushPromises()
      expect(wrapper.find('[data-testid="first-content"]').exists()).toBe(false)
      expect(menuContext.content.value).toBe(second)

      const trigger = wrapper.get<HTMLElement>('[data-testid="sub-trigger"]')
      trigger.element.focus()
      expect(document.activeElement).toBe(trigger.element)
      await trigger.trigger('keydown', { key: 'ArrowRight' })
      expect(second.contains(document.activeElement)).toBe(true)

      showSecond.value = false
      await flushPromises()
      expect(menuContext.content.value).toBeUndefined()
    }
    finally {
      wrapper.unmount()
    }
  })

  it.each([true, false])('should release closed content with modal=%s', async (modal) => {
    let menuContext!: ReturnType<typeof injectMenuContext>
    const ContextProbe = defineComponent({
      setup() {
        menuContext = injectMenuContext()
        return () => null
      },
    })
    const open = ref(false)
    const wrapper = mount(defineComponent({
      setup: () => () => h(DropdownMenuRoot, { open: open.value, modal }, () => [
        h(ContextProbe),
        h(DropdownMenuTrigger, () => 'Open'),
        h(DropdownMenuPortal, { disabled: true }, () => h(DropdownMenuContent, () => h(DropdownMenuItem, () => 'Item'))),
      ]),
    }), { attachTo: document.body })

    for (let cycle = 0; cycle < 2; cycle++) {
      open.value = true
      await flushPromises()
      expect(menuContext.content.value).toBe(wrapper.get('[role="menu"]').element)

      open.value = false
      await flushPromises()
      expect(wrapper.find('[role="menu"]').exists()).toBe(false)
      expect(menuContext.content.value).toBeUndefined()
    }

    wrapper.unmount()
  })
})

const DropdownMenuTabTest = defineComponent({
  components: {
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuPortal,
    DropdownMenuRoot,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuSubTrigger,
    DropdownMenuTrigger,
  },
  props: {
    modal: {
      type: Boolean,
      default: true,
    },
  },
  template: `
    <div>
      <button>Before</button>
      <DropdownMenuRoot :open="true" :modal="modal">
        <DropdownMenuTrigger>Open</DropdownMenuTrigger>
        <DropdownMenuPortal disabled>
          <DropdownMenuContent @close-auto-focus.prevent>
            <DropdownMenuItem>Item</DropdownMenuItem>
            <DropdownMenuSub :open="true">
              <DropdownMenuSubTrigger>Sub Trigger</DropdownMenuSubTrigger>
              <DropdownMenuPortal disabled>
                <DropdownMenuSubContent>
                  <DropdownMenuItem>Sub Item</DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuPortal>
            </DropdownMenuSub>
          </DropdownMenuContent>
        </DropdownMenuPortal>
      </DropdownMenuRoot>
      <button>After</button>
    </div>
  `,
})

describe('given default DropdownMenu', () => {
  let wrapper: VueWrapper<InstanceType<typeof DropdownMenu>>
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(DropdownMenu, { attachTo: document.body })
  })

  it('should render trigger button', () => {
    expect(wrapper.find('button').exists()).toBeTruthy()
  })

  it('should pass axe accessibility tests', async () => {
    expect(await axe(wrapper.element)).toHaveNoViolations()
  })

  describe('after opening the dropdown', () => {
    beforeEach(async () => {
      await wrapper.find('button').trigger('click')
    })

    it('should pass axe accessibility tests', async () => {
      expect(await axe(wrapper.element)).toHaveNoViolations()
    })

    it('should render the menu', async () => {
      expect(await findByRole(wrapper.element as HTMLElement, 'menu')).toBeTruthy()
    })

    describe('after selecting the first item', () => {
      beforeEach(async () => {
        const item = wrapper.find('[role="menuitem"]')
        await item.trigger('click')
      })

      it('should close the modal', () => {
        expect(wrapper.find('[role="menu"]').exists()).toBeFalsy()
      })

      it('should emit select event', () => {
        expect(wrapper.emitted('select')?.length).toBe(1)
      })
    })
  })
})

describe('given DropdownMenu tab navigation', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('should allow Tab to move focus out of non-modal menu', async () => {
    const { container } = render(DropdownMenuTabTest, {
      props: { modal: false },
    })

    const menu = (await findAllByRole(container, 'menu'))[0]
    const event = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      key: 'Tab',
    })
    fireEvent(menu, event)

    expect(event.defaultPrevented).toBe(false)
  })

  it('should prevent Tab in modal menu', async () => {
    const { container } = render(DropdownMenuTabTest, {
      props: { modal: true },
    })

    const menu = (await findAllByRole(container, 'menu'))[0]
    const event = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      key: 'Tab',
    })
    fireEvent(menu, event)

    expect(event.defaultPrevented).toBe(true)
  })

  it('should prevent Tab in modal submenu', async () => {
    const { container } = render(DropdownMenuTabTest, {
      props: { modal: true },
    })

    const submenu = (await findAllByRole(container, 'menu'))[1]
    const event = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      key: 'Tab',
    })
    fireEvent(submenu, event)

    expect(event.defaultPrevented).toBe(true)
  })
})

describe('given DropdownMenu checkbox and radio item slot props', () => {
  it('should expose `checked` on both checkbox and radio items', async () => {
    const checkbox = ref(false)
    const radio = ref('a')
    const wrapper = mount(defineComponent({
      setup() {
        return () => h(DropdownMenuRoot, { open: true }, () => [
          h(DropdownMenuTrigger, () => 'open'),
          h(DropdownMenuContent, () => [
            h(DropdownMenuCheckboxItem, {
              'modelValue': checkbox.value,
              'onUpdate:modelValue': (v: boolean) => { checkbox.value = v },
            }, {
              default: ({ checked, modelValue }: { checked: boolean, modelValue: boolean }) =>
                h('span', { 'data-testid': 'checkbox' }, `${checked}:${modelValue}`),
            }),
            h(DropdownMenuRadioGroup, { modelValue: radio.value }, () => ['a', 'b'].map(value =>
              h(DropdownMenuRadioItem, { value }, {
                default: ({ checked }: { checked: boolean }) =>
                  h('span', { 'data-testid': `radio-${value}` }, String(checked)),
              }),
            )),
          ]),
        ])
      },
    }), { attachTo: document.body })
    await nextTick()

    const text = (id: string) => document.querySelector(`[data-testid=${id}]`)?.textContent
    expect(text('checkbox')).toBe('false:false')
    expect(text('radio-a')).toBe('true')
    expect(text('radio-b')).toBe('false')

    checkbox.value = true
    radio.value = 'b'
    await nextTick()
    expect(text('checkbox')).toBe('true:true')
    expect(text('radio-a')).toBe('false')
    expect(text('radio-b')).toBe('true')

    wrapper.unmount()
  })
})

describe('given DropdownMenuTrigger with consumer event listeners', () => {
  function mountDropdownMenu(triggerListeners: Record<string, (event: Event) => void> = {}) {
    document.body.innerHTML = ''
    const open = ref(false)
    const wrapper = mount(defineComponent({
      setup: () => () => h(DropdownMenuRoot, {
        'open': open.value,
        'onUpdate:open': (value: boolean) => { open.value = value },
      }, () => [
        h(DropdownMenuTrigger, triggerListeners, () => 'Open'),
        h(DropdownMenuPortal, () => h(DropdownMenuContent, () => h(DropdownMenuItem, () => 'Item'))),
      ]),
    }), { attachTo: document.body })
    return { open, trigger: wrapper.find('button') }
  }

  it.each(['Enter', ' ', 'ArrowDown'])('should open on %j keydown', async (key) => {
    const { open, trigger } = mountDropdownMenu()
    await trigger.trigger('keydown', { key })
    expect(open.value).toBe(true)
  })

  it.each(['Enter', ' ', 'ArrowDown'])('should not open on %j keydown when the consumer prevents default', async (key) => {
    const { open, trigger } = mountDropdownMenu({ onKeydown: event => event.preventDefault() })
    await trigger.trigger('keydown', { key })
    expect(open.value).toBe(false)
  })

  it('should open on click', async () => {
    const { open, trigger } = mountDropdownMenu()
    await trigger.trigger('click', { button: 0, ctrlKey: false })
    expect(open.value).toBe(true)
  })

  it('should not open on click when the consumer prevents default', async () => {
    const { open, trigger } = mountDropdownMenu({ onClick: event => event.preventDefault() })
    await trigger.trigger('click', { button: 0, ctrlKey: false })
    expect(open.value).toBe(false)
  })
})

describe('given a non-modal DropdownMenu opened with ArrowDown', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should focus the first item when the clock does not move during the open', async () => {
    document.body.innerHTML = ''
    vi.useFakeTimers({ toFake: ['Date'] })
    const open = ref(false)
    const wrapper = mount(defineComponent({
      setup: () => () => h(DropdownMenuRoot, {
        'open': open.value,
        'modal': false,
        'onUpdate:open': (value: boolean) => { open.value = value },
      }, () => [
        h(DropdownMenuTrigger, () => 'Open'),
        h(DropdownMenuPortal, () => h(DropdownMenuContent, () => h(DropdownMenuItem, () => 'Item'))),
      ]),
    }), { attachTo: document.body })
    const trigger = wrapper.find('button')
    trigger.element.focus()

    await trigger.trigger('keydown', { key: 'ArrowDown' })
    await flushPromises()

    expect(document.activeElement?.getAttribute('role')).toBe('menuitem')
    wrapper.unmount()
  })
})
