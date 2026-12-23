import type { VueWrapper } from '@vue/test-utils'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, h, KeepAlive, nextTick, ref } from 'vue'
import { injectPopperRootContext } from '@/Popper'
import Tooltip from './stories/_Tooltip.vue'
import TooltipContent from './TooltipContent.vue'
import TooltipPortal from './TooltipPortal.vue'
import TooltipProvider from './TooltipProvider.vue'
import TooltipRoot from './TooltipRoot.vue'
import TooltipTrigger from './TooltipTrigger.vue'
import { TOOLTIP_OPEN } from './utils'

function pointerEvent(type: string, init: { clientX?: number, clientY?: number }) {
  const Ctor = typeof PointerEvent !== 'undefined' ? PointerEvent : MouseEvent
  return new Ctor(type, { bubbles: true, ...init }) as PointerEvent
}

describe('given default Tooltip', () => {
  let wrapper: VueWrapper<InstanceType<typeof Tooltip>>

  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(Tooltip, { attachTo: document.body })
  },
  )

  afterEach(async () => {
    wrapper.unmount()
    await flushPromises()
  })

  it('should pass axe accessibility tests', async () => {
    expect(await axe(wrapper.element)).toHaveNoViolations()

    await wrapper.find('button').trigger('focus')
    await vi.waitFor(() => expect(document.body.innerHTML).toContain('Add to library'))
    expect(await axe(document.body)).toHaveNoViolations()
  })

  it('should open when focus', async () => {
    await wrapper.find('button').trigger('focus')
    await vi.waitFor(() => expect(document.body.innerHTML).toContain('Add to library'))
  })

  describe('after focusing out', () => {
    beforeEach(() => {
      document.body.focus()
    })

    it('should close the tooltip', () => {
      expect(document.body.innerHTML).not.toContain('Add to library')
    })
  })

  describe('disabled tooltip', () => {
    it('should not be open when focus', async () => {
      await wrapper.setProps({ disabled: true })

      await wrapper.find('button').trigger('focus')

      expect(document.body.innerHTML).not.toContain('Add to library')
    })
  })

  it('should close when another tooltip broadcasts that it opened', async () => {
    await wrapper.find('button').trigger('focus')
    await vi.waitFor(() => expect(document.body.innerHTML).toContain('Add to library'))

    document.dispatchEvent(new CustomEvent(TOOLTIP_OPEN))
    await flushPromises()

    expect(document.body.innerHTML).not.toContain('Add to library')
  })
})

it('keeps a force-mounted tooltip open until another tooltip opens', async () => {
  const wrapper = mount(() => h(TooltipProvider, null, () => ['First', 'Second'].map(label =>
    h(TooltipRoot, { key: label }, () => [
      h(TooltipTrigger, null, () => label),
      h(TooltipContent, { forceMount: true }, () => label),
    ]))), { attachTo: document.body })

  try {
    await vi.waitFor(() => expect(wrapper.findAll('[role="tooltip"]')).toHaveLength(2))
    const [first, second] = wrapper.findAll('button')
    await first!.trigger('focus')
    expect(first!.attributes('data-state')).toBe('instant-open')

    await second!.trigger('focus')
    expect(first!.attributes('data-state')).toBe('closed')
    expect(second!.attributes('data-state')).toBe('instant-open')
  }
  finally {
    wrapper.unmount()
  }
})

describe('given tooltip within TooltipProvider', () => {
  let wrapper: VueWrapper<InstanceType<typeof Tooltip>>

  beforeEach(() => {
    document.body.innerHTML = ''

    wrapper = mount(Tooltip, {
      global: {
        stubs: {
          teleport: {
            template: '<div><slot /></div>',
          },
        },
      },
      attachTo: document.body,
    })
  })

  afterEach(async () => {
    wrapper.unmount()
    await flushPromises()
  })

  it('should use the provider content values', async () => {
    await wrapper.find('button').trigger('focus')

    const tooltipContentImpl = wrapper.findComponent(TooltipProvider)

    expect(tooltipContentImpl.props('content')).toBe(undefined)

    await vi.waitFor(() => expect(tooltipContentImpl.html()).toContain('data-side="top"'))

    await wrapper.setProps({
      tooltipProvider: {
        content: {
          side: 'left',
        },
      },
    })

    await flushPromises()

    expect(tooltipContentImpl.props('content')).toEqual({
      side: 'left',
    })

    expect(tooltipContentImpl.html()).toContain('data-side="left"')
  })
})

describe('given a tooltip trigger whose element is replaced after mount', () => {
  let wrapper: VueWrapper

  const AnchorProbe = defineComponent({
    setup() {
      return { anchor: injectPopperRootContext().anchor }
    },
    template: '<span />',
  })

  const SwappableTrigger = defineComponent({
    components: { AnchorProbe, TooltipContent, TooltipPortal, TooltipProvider, TooltipRoot, TooltipTrigger },
    setup() {
      return { tag: ref('button') }
    },
    template: `
      <TooltipProvider>
        <TooltipRoot>
          <TooltipTrigger :as="tag">trigger</TooltipTrigger>
          <AnchorProbe />
          <TooltipPortal>
            <TooltipContent>tooltip content</TooltipContent>
          </TooltipPortal>
        </TooltipRoot>
      </TooltipProvider>
    `,
  })

  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(SwappableTrigger, {
      global: {
        stubs: {
          teleport: { template: '<div><slot /></div>' },
        },
      },
      attachTo: document.body,
    })
  })

  afterEach(async () => {
    wrapper.unmount()
    await flushPromises()
  })

  it('should still close on pointerleave after the trigger element is replaced', async () => {
    await wrapper.find('button').trigger('focus')
    await vi.waitFor(() => expect(document.body.innerHTML).toContain('tooltip content'))

    wrapper.vm.tag = 'a'
    await flushPromises()

    expect(document.body.innerHTML).toContain('tooltip content')

    const trigger = wrapper.find('a').element as HTMLElement
    trigger.dispatchEvent(pointerEvent('pointerleave', { clientX: 0, clientY: 0 }))
    await flushPromises()
    document.body.dispatchEvent(pointerEvent('pointermove', { clientX: 9999, clientY: 9999 }))
    await flushPromises()

    expect(document.body.innerHTML).not.toContain('tooltip content')
  })

  it('should stop listening on the replaced trigger element', async () => {
    await wrapper.find('button').trigger('focus')
    await vi.waitFor(() => expect(document.body.innerHTML).toContain('tooltip content'))
    const replacedTrigger = wrapper.find('button').element as HTMLElement

    wrapper.vm.tag = 'a'
    await flushPromises()

    replacedTrigger.dispatchEvent(pointerEvent('pointerleave', { clientX: 0, clientY: 0 }))
    await flushPromises()
    document.body.dispatchEvent(pointerEvent('pointermove', { clientX: 9999, clientY: 9999 }))
    await flushPromises()

    expect(document.body.innerHTML).toContain('tooltip content')
  })

  it('should anchor the content to the new trigger element', async () => {
    const probe = wrapper.findComponent(AnchorProbe)
    expect(probe.vm.anchor).toBe(wrapper.find('button').element)

    wrapper.vm.tag = 'a'
    await flushPromises()

    expect(probe.vm.anchor).toBe(wrapper.find('a').element)
  })

  it('should anchor the content to the new as-child element', async () => {
    const swapped = ref(false)
    const asChild = mount(defineComponent({
      components: { AnchorProbe, TooltipProvider, TooltipRoot, TooltipTrigger },
      setup: () => ({ swapped }),
      template: `
        <TooltipProvider>
          <TooltipRoot>
            <TooltipTrigger as-child>
              <button v-if="!swapped" id="a">A</button>
              <button v-else id="b">B</button>
            </TooltipTrigger>
            <AnchorProbe />
          </TooltipRoot>
        </TooltipProvider>
      `,
    }), { attachTo: document.body })
    await flushPromises()
    const probe = asChild.findComponent(AnchorProbe)
    expect(probe.vm.anchor).toBe(asChild.find('#a').element)

    swapped.value = true
    await flushPromises()
    expect(probe.vm.anchor).toBe(asChild.find('#b').element)

    asChild.unmount()
  })

  it('should not run an as-child slot in a loop when it renders a new element every time', async () => {
    const tick = ref(0)
    let renders = 0
    // Capped, so a loop ends before Vue's recursion limit and can't break the tests after this one
    const unstable = mount(() => h(TooltipProvider, null, () => h(TooltipRoot, null, () => [
      h(TooltipTrigger, { 'asChild': true, 'data-tick': tick.value }, () => h('button', { key: Math.min(++renders, 10) })),
    ])), { attachTo: document.body })
    await flushPromises()
    renders = 0

    tick.value++
    await flushPromises()
    expect(renders).toBe(1)

    unstable.unmount()
  })
})

describe('given stacked tooltips whose content covers another trigger', () => {
  // Two triggers stacked vertically, like rows in a table. The second one's
  // tooltip opens on top of it, i.e. over the first trigger.
  const StackedTooltips = defineComponent({
    components: { TooltipProvider, TooltipRoot, TooltipTrigger, TooltipPortal, TooltipContent },
    template: `
      <TooltipProvider>
        <TooltipRoot>
          <TooltipTrigger data-testid="trigger-1">First</TooltipTrigger>
          <TooltipPortal>
            <TooltipContent data-testid="content-1">First tooltip</TooltipContent>
          </TooltipPortal>
        </TooltipRoot>
        <TooltipRoot>
          <TooltipTrigger data-testid="trigger-2">Second</TooltipTrigger>
          <TooltipPortal>
            <TooltipContent data-testid="content-2">Second tooltip</TooltipContent>
          </TooltipPortal>
        </TooltipRoot>
      </TooltipProvider>
    `,
  })

  let wrapper: VueWrapper<InstanceType<typeof StackedTooltips>>

  // jsdom has no layout, so `elementsFromPoint` is stubbed with the hit-test
  // stack a browser would return for the given scenario.
  function stubElementsFromPoint(stack: () => Element[]) {
    Object.defineProperty(document, 'elementsFromPoint', { value: vi.fn(stack), configurable: true })
  }

  function pointerMove(target: Element, pointerType = 'mouse') {
    const event = new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 })
    Object.defineProperty(event, 'pointerType', { value: pointerType })
    target.dispatchEvent(event)
    return flushPromises()
  }

  const getContent = () => document.querySelector('[data-testid="content-2"]')

  beforeEach(async () => {
    document.body.innerHTML = ''
    wrapper = mount(StackedTooltips, { attachTo: document.body })
    await wrapper.find('[data-testid="trigger-2"]').trigger('focus')
    await vi.waitFor(() => expect(getContent()).not.toBeNull())
  })

  afterEach(async () => {
    // @ts-expect-error jsdom does not implement it, remove the stub entirely
    delete document.elementsFromPoint
    wrapper.unmount()
    await flushPromises()
  })

  it('should close when the pointer over the content sits above another trigger', async () => {
    const content = getContent()!
    const otherTrigger = wrapper.find('[data-testid="trigger-1"]').element
    stubElementsFromPoint(() => [content, otherTrigger, document.body])

    await pointerMove(content)

    expect(getContent()).toBeNull()
  })

  it('should close when the covered trigger is hit through a descendant of the trigger', async () => {
    const content = getContent()!
    const otherTrigger = wrapper.find('[data-testid="trigger-1"]').element
    const icon = document.createElement('svg')
    otherTrigger.appendChild(icon)
    stubElementsFromPoint(() => [content, icon, document.body])

    await pointerMove(content)

    expect(getContent()).toBeNull()
  })

  it('should stay open while the pointer over the content covers nothing interactive', async () => {
    const content = getContent()!
    stubElementsFromPoint(() => [content, document.body])

    await pointerMove(content)

    expect(getContent()).not.toBeNull()
  })

  it('should stay open when the content only covers its own trigger', async () => {
    const content = getContent()!
    const ownTrigger = wrapper.find('[data-testid="trigger-2"]').element
    stubElementsFromPoint(() => [content, ownTrigger, document.body])

    await pointerMove(content)

    expect(getContent()).not.toBeNull()
  })

  it('should ignore touch pointers', async () => {
    const content = getContent()!
    const otherTrigger = wrapper.find('[data-testid="trigger-1"]').element
    stubElementsFromPoint(() => [content, otherTrigger, document.body])

    await pointerMove(content, 'touch')

    expect(getContent()).not.toBeNull()
  })

  it('should not throw when elementsFromPoint is unavailable', async () => {
    const content = getContent()!

    await expect(pointerMove(content)).resolves.not.toThrow()
    expect(getContent()).not.toBeNull()
  })
})

describe('given two tooltips in a row', () => {
  // The pointer travels straight from the first trigger to the second, as when
  // sweeping across a toolbar; no tooltip content is crossed on the way.
  const RowTooltips = defineComponent({
    components: { TooltipProvider, TooltipRoot, TooltipTrigger, TooltipPortal, TooltipContent },
    template: `
      <TooltipProvider :delay-duration="0">
        <TooltipRoot>
          <TooltipTrigger data-testid="trigger-1">First</TooltipTrigger>
          <TooltipPortal>
            <TooltipContent data-testid="content-1">First tooltip</TooltipContent>
          </TooltipPortal>
        </TooltipRoot>
        <TooltipRoot>
          <TooltipTrigger data-testid="trigger-2">Second</TooltipTrigger>
          <TooltipPortal>
            <TooltipContent data-testid="content-2">Second tooltip</TooltipContent>
          </TooltipPortal>
        </TooltipRoot>
      </TooltipProvider>
    `,
  })

  let wrapper: VueWrapper<InstanceType<typeof RowTooltips>>

  const getContent = (id: number) => document.querySelector(`[data-testid="content-${id}"]`)

  beforeEach(async () => {
    document.body.innerHTML = ''
    wrapper = mount(RowTooltips, { attachTo: document.body })
    await wrapper.find('[data-testid="trigger-1"]').trigger('pointermove', { pointerType: 'mouse' })
    await vi.waitFor(() => expect(getContent(1)).not.toBeNull())
  })

  afterEach(async () => {
    wrapper.unmount()
    await flushPromises()
  })

  it('should open the next tooltip when the pointer moves straight from one trigger to another', async () => {
    wrapper.find('[data-testid="trigger-1"]').element.dispatchEvent(pointerEvent('pointerleave', { clientX: 10, clientY: 10 }))
    wrapper.find('[data-testid="trigger-2"]').element.dispatchEvent(pointerEvent('pointermove', { clientX: 10, clientY: 10 }))

    await vi.waitFor(() => expect(getContent(2)).not.toBeNull())
    expect(getContent(1)).toBeNull()
  })
})

describe('given a controlled tooltip whose trigger is pressed', () => {
  function mountControlled(open: boolean) {
    const onUpdateOpen = vi.fn()
    const wrapper = mount(() => h(TooltipProvider, () => h(
      TooltipRoot,
      { 'open': open, 'onUpdate:open': onUpdateOpen },
      () => h(TooltipTrigger, () => 'trigger'),
    )), { attachTo: document.body })
    return { wrapper, onUpdateOpen }
  }

  it('should close the tooltip when it is open', async () => {
    const { wrapper, onUpdateOpen } = mountControlled(true)
    await wrapper.get('button').trigger('pointerdown')

    expect(onUpdateOpen).toHaveBeenCalledExactlyOnceWith(false)
    wrapper.unmount()
  })

  it('should not emit update:open when it is already closed', async () => {
    const { wrapper, onUpdateOpen } = mountControlled(false)
    await wrapper.get('button').trigger('pointerdown')

    expect(onUpdateOpen).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})

describe('given a tooltip trigger inside a form', () => {
  function mountInForm(triggerProps: Record<string, unknown> = {}) {
    const onSubmit = vi.fn((event: Event) => event.preventDefault())
    const wrapper = mount(defineComponent({
      setup() {
        return () => h('form', { onSubmit }, [
          h(TooltipProvider, null, () => h(TooltipRoot, null, () => [
            h(TooltipTrigger, { 'data-testid': 'trigger', ...triggerProps }, () => 'trigger'),
          ])),
        ])
      },
    }), { attachTo: document.body })
    return { onSubmit, trigger: wrapper.get('[data-testid="trigger"]') }
  }

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('should not submit the form when the trigger is clicked', async () => {
    const { trigger, onSubmit } = mountInForm()

    expect(trigger.attributes('type')).toBe('button')
    await trigger.trigger('click')

    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('should keep an explicit type', async () => {
    const { trigger, onSubmit } = mountInForm({ type: 'submit' })

    expect(trigger.attributes('type')).toBe('submit')
    await trigger.trigger('click')

    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('should keep the type of an asChild button', () => {
    const wrapper = mount(() => h(TooltipProvider, null, () => h(TooltipRoot, null, () => [
      h(TooltipTrigger, { asChild: true }, () => h('button', { type: 'submit' }, 'save')),
    ])), { attachTo: document.body })

    expect(wrapper.get('button').attributes('type')).toBe('submit')
  })

  it('should keep the type of an asChild component', async () => {
    const MyButton = defineComponent(() => () => h('button', { type: 'button' }, 'save'))
    const onSubmit = vi.fn((event: Event) => event.preventDefault())
    const wrapper = mount(() => h('form', { onSubmit }, [
      h(TooltipProvider, null, () => h(TooltipRoot, null, () => [
        h(TooltipTrigger, { asChild: true }, () => h(MyButton)),
      ])),
    ]), { attachTo: document.body })

    expect(wrapper.get('button').attributes('type')).toBe('button')
    await wrapper.get('button').trigger('click')

    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('should pass an explicit type to an asChild component', () => {
    const MyButton = defineComponent(() => () => h('button', { type: 'button' }, 'save'))
    const wrapper = mount(() => h(TooltipProvider, null, () => h(TooltipRoot, null, () => [
      h(TooltipTrigger, { asChild: true, type: 'submit' }, () => h(MyButton)),
    ])), { attachTo: document.body })

    expect(wrapper.get('button').attributes('type')).toBe('submit')
  })

  it('should not add a type to an asChild child', () => {
    const wrapper = mount(() => h(TooltipProvider, null, () => h(TooltipRoot, null, () => [
      h(TooltipTrigger, { asChild: true }, () => h('input', { 'aria-label': 'name' })),
    ])), { attachTo: document.body })

    expect(wrapper.get('input').attributes('type')).toBeUndefined()
  })

  it('should not set a type when not rendered as a button', () => {
    const { trigger } = mountInForm({ as: 'span' })

    expect(trigger.attributes('type')).toBeUndefined()
  })
})

describe('given a Tooltip trigger that unmounts while it is pressed', () => {
  it('should remove its document pointerup listener', async () => {
    const wrapper = mount(
      () => h(TooltipProvider, null, () => h(TooltipRoot, null, () => h(TooltipTrigger, null, () => 'trigger'))),
      { attachTo: document.body },
    )
    const addSpy = vi.spyOn(document, 'addEventListener')
    const removeSpy = vi.spyOn(document, 'removeEventListener')

    await wrapper.find('button').trigger('pointerdown')
    const [, listener] = addSpy.mock.calls.find(([type]) => type === 'pointerup')!
    wrapper.unmount()

    expect(removeSpy).toHaveBeenCalledWith('pointerup', listener)
    addSpy.mockRestore()
    removeSpy.mockRestore()
  })
})

describe('given a tooltip waiting to open in a KeepAlive page', () => {
  it('does not open once the page is deactivated', async () => {
    const onUpdateOpen = vi.fn()
    const onPage = ref(true)
    const Page = defineComponent({
      name: 'Page',
      setup: () => () => h(TooltipProvider, { delayDuration: 50 }, () => h(TooltipRoot, { 'onUpdate:open': onUpdateOpen }, () =>
        h(TooltipTrigger, () => 'trigger'))),
    })
    const wrapper = mount(defineComponent({
      setup: () => () => h(KeepAlive, null, () => onPage.value ? h(Page) : h('p', 'other page')),
    }), { attachTo: document.body })

    await wrapper.find('button').trigger('pointermove', { pointerType: 'mouse' })
    onPage.value = false
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 100))

    expect(onUpdateOpen).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})

describe('given a Tooltip with an accessible description', () => {
  let wrapper: VueWrapper | undefined
  afterEach(async () => {
    wrapper?.unmount()
    wrapper = undefined
    await flushPromises()
    document.body.innerHTML = ''
  })

  it('should keep the trigger description in sync when a slotted child changes its text', async () => {
    const text = ref('Copy')
    const Child = defineComponent({ setup: () => () => h('span', text.value) })
    wrapper = mount(() => h(TooltipProvider, () => h(TooltipRoot, null, () => [
      h(TooltipTrigger, () => 'trigger'),
      h(TooltipPortal, () => h(TooltipContent, null, () => h(Child))),
    ])), { attachTo: document.body })

    const trigger = wrapper.get('button')
    await trigger.trigger('focus')
    const label = () => document.getElementById(trigger.attributes('aria-describedby'))
    await vi.waitFor(() => expect(label()?.textContent).toBe('Copy'))

    text.value = 'Copied'
    await flushPromises()
    expect(label()?.textContent).toBe('Copied')
  })

  it('should keep the trigger description in sync when the slot text itself changes', async () => {
    const text = ref('Copy')
    wrapper = mount(defineComponent({
      components: { TooltipProvider, TooltipRoot, TooltipTrigger, TooltipPortal, TooltipContent },
      setup: () => ({ text }),
      template: `
        <TooltipProvider>
          <TooltipRoot>
            <TooltipTrigger>trigger</TooltipTrigger>
            <TooltipPortal><TooltipContent>{{ text }}</TooltipContent></TooltipPortal>
          </TooltipRoot>
        </TooltipProvider>
      `,
    }), { attachTo: document.body })

    const trigger = wrapper.get('button')
    await trigger.trigger('focus')
    const label = () => document.getElementById(trigger.attributes('aria-describedby'))
    await vi.waitFor(() => expect(label()?.textContent).toBe('Copy'))

    text.value = 'Copied'
    await flushPromises()
    expect(label()?.textContent).toBe('Copied')
  })

  it('should not follow the slot text while an ariaLabel is set, and pick up the latest text once it is removed', async () => {
    const text = ref('Copy')
    const ariaLabel = ref<string | undefined>('a')
    const Child = defineComponent({ setup: () => () => h('span', text.value) })
    wrapper = mount(() => h(TooltipProvider, () => h(TooltipRoot, null, () => [
      h(TooltipTrigger, () => 'trigger'),
      h(TooltipPortal, () => h(TooltipContent, { ariaLabel: ariaLabel.value }, () => h(Child))),
    ])), { attachTo: document.body })
    await wrapper.find('button').trigger('focus')
    const label = () => document.querySelector('[role="tooltip"]')
    await vi.waitFor(() => expect(label()?.textContent).toBe('a'))

    text.value = 'Copied'
    await flushPromises()
    expect(label()?.textContent).toBe('a')

    ariaLabel.value = undefined
    await flushPromises()
    expect(label()?.textContent).toBe('Copied')
  })

  it('should take the ariaLabel prop again after it was removed', async () => {
    const ariaLabel = ref<string | undefined>('a')
    wrapper = mount(() => h(TooltipProvider, () => h(TooltipRoot, null, () => [
      h(TooltipTrigger, () => 'trigger'),
      h(TooltipPortal, () => h(TooltipContent, { ariaLabel: ariaLabel.value }, () => 'Copy')),
    ])), { attachTo: document.body })
    await wrapper.find('button').trigger('focus')
    await flushPromises()
    const label = () => document.querySelector('[role="tooltip"]')!
    expect(label().textContent).toBe('a')

    ariaLabel.value = undefined
    await flushPromises()
    expect(label().textContent).toBe('Copy')

    ariaLabel.value = 'b'
    await flushPromises()
    expect(label().textContent).toBe('b')
  })

  it('should label with the content text alone after the ariaLabel prop is removed, open or reopened', async () => {
    const ariaLabel = ref<string | undefined>('a')
    wrapper = mount(() => h(TooltipProvider, () => h(TooltipRoot, null, () => [
      h(TooltipTrigger, () => 'trigger'),
      h(TooltipPortal, () => h(TooltipContent, { ariaLabel: ariaLabel.value }, () => 'Copy')),
    ])), { attachTo: document.body })
    const label = () => document.querySelector('[role="tooltip"]')!
    await wrapper.find('button').trigger('focus')
    await flushPromises()
    expect(label().textContent).toBe('a')

    ariaLabel.value = undefined
    await flushPromises()
    expect(label().textContent).toBe('Copy')

    await wrapper.find('button').trigger('blur')
    await flushPromises()
    expect(document.querySelector('[role="tooltip"]')).toBeNull()
    await wrapper.find('button').trigger('focus')
    await flushPromises()
    expect(label().textContent).toBe('Copy')
  })

  it('should label with the content text alone when reopened after the ariaLabel prop was removed while closed', async () => {
    const ariaLabel = ref<string | undefined>('a')
    wrapper = mount(() => h(TooltipProvider, () => h(TooltipRoot, null, () => [
      h(TooltipTrigger, () => 'trigger'),
      h(TooltipPortal, () => h(TooltipContent, { ariaLabel: ariaLabel.value }, () => 'Copy')),
    ])), { attachTo: document.body })
    const label = () => document.querySelector('[role="tooltip"]')!
    await wrapper.find('button').trigger('focus')
    await flushPromises()
    expect(label().textContent).toBe('a')

    await wrapper.find('button').trigger('blur')
    await flushPromises()
    ariaLabel.value = undefined
    await flushPromises()
    await wrapper.find('button').trigger('focus')
    await flushPromises()
    expect(label().textContent).toBe('Copy')
  })
})
