import type { VueWrapper } from '@vue/test-utils'
import type { ChangeEventDetails } from '@/shared'
import { renderToString } from '@vue/server-renderer'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { createCommentVNode, createSSRApp, defineComponent, h, KeepAlive, nextTick, ref } from 'vue'
import { injectPopperRootContext } from '@/Popper'
import { TooltipContent, TooltipPortal, TooltipProvider, TooltipRoot, TooltipTrigger } from '.'
import Tooltip from './stories/_Tooltip.vue'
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
    expect(await axe(document.body)).toHaveNoViolations()
  })

  it('should open when focus', async () => {
    await wrapper.find('button').trigger('focus')
    expect(document.body.innerHTML).toContain('Add to library')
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
      await wrapper.setProps({ tooltipProvider: { disabled: true } })

      await wrapper.find('button').trigger('focus')

      expect(document.body.innerHTML).not.toContain('Add to library')
    })
  })

  it('should close when another tooltip broadcasts that it opened', async () => {
    await wrapper.find('button').trigger('focus')
    expect(document.body.innerHTML).toContain('Add to library')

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
    expect(first!.attributes('data-popup-open')).toBe('')

    await second!.trigger('focus')
    expect(first!.attributes('data-popup-open')).toBeUndefined()
    expect(second!.attributes('data-popup-open')).toBe('')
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

    expect(tooltipContentImpl.html()).toContain('data-side="top"')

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

// `data-state` is the disclosure axis only (`open` | `closed`, #2823); whether the
// open was delayed is a separate boolean qualifier, `data-delayed`.
describe('given tooltip data-state / data-delayed contract', () => {
  let wrapper: VueWrapper<InstanceType<typeof Tooltip>>

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    document.body.innerHTML = ''
    wrapper = mount(Tooltip, {
      global: { stubs: { teleport: { template: '<div><slot /></div>' } } },
      attachTo: document.body,
      props: { tooltipProvider: { delayDuration: 700 } },
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('is `closed` without `data-delayed` initially', () => {
    const trigger = wrapper.find('button')
    expect(trigger.attributes('data-popup-open')).toBeUndefined()
    expect(trigger.attributes('data-delayed')).toBeUndefined()
  })

  it('is `open` without `data-delayed` after an instant open (focus)', async () => {
    const trigger = wrapper.find('button')
    await trigger.trigger('focus')
    await nextTick()

    expect(trigger.attributes('data-popup-open')).toBe('')
    expect(trigger.attributes('data-delayed')).toBeUndefined()
    const content = wrapper.find('[data-state="open"]:not(button)')
    expect(content.exists()).toBe(true)
    expect(content.attributes('data-delayed')).toBeUndefined()
  })

  it('is `open` with `data-delayed=""` after a delayed open (pointer + timer)', async () => {
    const trigger = wrapper.find('button')
    await trigger.trigger('pointermove', { pointerType: 'mouse' })
    await nextTick()
    // Timer has not fired yet: still closed, no qualifier.
    expect(trigger.attributes('data-popup-open')).toBeUndefined()
    expect(trigger.attributes('data-delayed')).toBeUndefined()

    vi.advanceTimersByTime(700)
    await nextTick()
    await nextTick()

    expect(trigger.attributes('data-popup-open')).toBe('')
    expect(trigger.attributes('data-delayed')).toBe('')
    const content = wrapper.find('[data-state="open"]:not(button)')
    expect(content.exists()).toBe(true)
    expect(content.attributes('data-delayed')).toBe('')
  })

  it('drops `data-delayed` again once closed', async () => {
    const trigger = wrapper.find('button')
    await trigger.trigger('pointermove', { pointerType: 'mouse' })
    vi.advanceTimersByTime(700)
    await nextTick()
    expect(trigger.attributes('data-delayed')).toBe('')

    await trigger.trigger('blur')
    await nextTick()
    expect(trigger.attributes('data-popup-open')).toBeUndefined()
    expect(trigger.attributes('data-delayed')).toBeUndefined()
  })
})

describe('tooltipRoot change events (v3 foundation contract)', () => {
  // No Portal: keeps the content inside `wrapper` so DOM assertions stay local.
  const TooltipWithModel = defineComponent({
    components: { TooltipProvider, TooltipRoot, TooltipTrigger, TooltipContent },
    props: {
      disableHoverableContent: { type: Boolean, default: false },
      onBeforeUpdateOpen: { type: Function, default: undefined },
    },
    setup() {
      return { open: ref(false) }
    },
    template: `
      <TooltipProvider :delay-duration="700" :disable-hoverable-content="disableHoverableContent">
        <TooltipRoot v-model:open="open" @before-update:open="onBeforeUpdateOpen">
          <TooltipTrigger>Trigger</TooltipTrigger>
          <TooltipContent>Content</TooltipContent>
        </TooltipRoot>
      </TooltipProvider>
    `,
  })

  const mounted: VueWrapper<any>[] = []

  function mountTooltip(props: Record<string, unknown> = {}) {
    const wrapper = mount(TooltipWithModel, { props, attachTo: document.body })
    mounted.push(wrapper)
    const root = wrapper.findComponent(TooltipRoot)
    const vm = wrapper.vm as unknown as { open: boolean }
    const trigger = () => wrapper.find('button')
    const content = () => wrapper.find('[role="tooltip"]')
    return { wrapper, root, vm, trigger, content }
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    document.body.innerHTML = ''
  })

  // Unmount (not just clear the DOM) so each layer leaves the shared
  // DismissableLayer stack and Escape keeps routing to the right tooltip.
  afterEach(() => {
    mounted.splice(0).forEach(w => w.unmount())
    vi.useRealTimers()
  })

  it('emits beforeUpdate:open then update:open with (value, details) on a delayed hover open', async () => {
    const { root, trigger } = mountTooltip()
    await trigger().trigger('pointermove', { pointerType: 'mouse' })
    // Timer has not fired yet: nothing emitted.
    expect(root.emitted('beforeUpdate:open')).toBeUndefined()
    expect(root.emitted('update:open')).toBeUndefined()

    vi.advanceTimersByTime(700)
    await nextTick()
    await nextTick()

    expect(root.emitted('beforeUpdate:open')).toHaveLength(1)
    expect(root.emitted('update:open')).toHaveLength(1)
    const [beforeValue, beforeDetails] = root.emitted<[boolean, ChangeEventDetails]>('beforeUpdate:open')![0]
    const [value, details] = root.emitted<[boolean, ChangeEventDetails]>('update:open')![0]
    expect(beforeValue).toBe(true)
    expect(beforeDetails).toMatchObject({ reason: 'trigger-hover' })
    expect(value).toBe(true)
    expect(details).toMatchObject({ reason: 'trigger-hover', isCanceled: false })
    // The `pointermove` that armed the timer travels with the delayed open.
    expect(details.event).toBeInstanceOf(Event)
    expect(details.event?.type).toBe('pointermove')
    expect(typeof details.cancel).toBe('function')
    expect(trigger().attributes('data-popup-open')).toBe('')
    expect(trigger().attributes('data-delayed')).toBe('')
  })

  it('reports reason "trigger-focus" when focus opens the tooltip', async () => {
    const { root, vm, trigger } = mountTooltip()
    await trigger().trigger('focus')
    await nextTick()

    const [value, details] = root.emitted<[boolean, ChangeEventDetails]>('update:open')![0]
    expect(value).toBe(true)
    expect(details).toMatchObject({ reason: 'trigger-focus', isCanceled: false })
    expect(details.event).toBeInstanceOf(Event)
    expect(details.event?.type).toBe('focus')
    expect(vm.open).toBe(true)
    expect(trigger().attributes('data-delayed')).toBeUndefined()
  })

  it('reports reason "trigger-press" when clicking the trigger closes the tooltip', async () => {
    const { root, vm, trigger } = mountTooltip()
    await trigger().trigger('focus')
    await nextTick()
    expect(vm.open).toBe(true)

    await trigger().trigger('click')
    await nextTick()

    const [value, details] = root.emitted<[boolean, ChangeEventDetails]>('update:open')![1]
    expect(value).toBe(false)
    expect(details).toMatchObject({ reason: 'trigger-press' })
    expect(details.event).toBeInstanceOf(MouseEvent)
    expect(vm.open).toBe(false)
  })

  it('reports reason "trigger-blur" when the trigger loses focus', async () => {
    const { root, vm, trigger } = mountTooltip()
    await trigger().trigger('focus')
    await nextTick()

    await trigger().trigger('blur')
    await nextTick()

    const [value, details] = root.emitted<[boolean, ChangeEventDetails]>('update:open')![1]
    expect(value).toBe(false)
    expect(details).toMatchObject({ reason: 'trigger-blur' })
    expect(details.event?.type).toBe('blur')
    expect(vm.open).toBe(false)
  })

  it('reports reason "trigger-leave" when the pointer leaves a trigger without hoverable content', async () => {
    const { root, vm, trigger } = mountTooltip({ disableHoverableContent: true })
    await trigger().trigger('pointermove', { pointerType: 'mouse' })
    vi.advanceTimersByTime(700)
    await nextTick()
    await nextTick()
    expect(vm.open).toBe(true)

    await trigger().trigger('pointerleave')
    await nextTick()

    const [value, details] = root.emitted<[boolean, ChangeEventDetails]>('update:open')![1]
    expect(value).toBe(false)
    expect(details).toMatchObject({ reason: 'trigger-leave' })
    expect(details.event).toBeInstanceOf(Event)
    expect(details.event?.type).toBe('pointerleave')
    expect(vm.open).toBe(false)
  })

  it('only cancels the pending delayed open when the pointer leaves a hoverable trigger', async () => {
    const { root, vm, trigger } = mountTooltip()
    await trigger().trigger('pointermove', { pointerType: 'mouse' })
    await trigger().trigger('pointerleave')
    vi.advanceTimersByTime(700)
    await nextTick()
    await nextTick()

    expect(root.emitted('beforeUpdate:open')).toBeUndefined()
    expect(root.emitted('update:open')).toBeUndefined()
    expect(vm.open).toBe(false)
  })

  it('reports reason "escape-key" when Escape closes the tooltip', async () => {
    const { root, vm, trigger, content } = mountTooltip()
    await trigger().trigger('focus')
    await nextTick()
    expect(content().exists()).toBe(true)

    await trigger().trigger('keydown', { key: 'Escape' })
    await nextTick()

    const [value, details] = root.emitted<[boolean, ChangeEventDetails]>('update:open')![1]
    expect(value).toBe(false)
    expect(details).toMatchObject({ reason: 'escape-key' })
    expect(details.event).toBeInstanceOf(KeyboardEvent)
    expect(vm.open).toBe(false)
  })

  it('details.cancel() in @before-update:open keeps the tooltip closed and skips update:open', async () => {
    const onBeforeUpdateOpen = vi.fn((_value: boolean, details: { cancel: () => void }) => details.cancel())
    const { root, vm, trigger, content } = mountTooltip({ onBeforeUpdateOpen })
    await trigger().trigger('pointermove', { pointerType: 'mouse' })
    vi.advanceTimersByTime(700)
    await nextTick()
    await nextTick()

    expect(onBeforeUpdateOpen).toHaveBeenCalledTimes(1)
    expect(onBeforeUpdateOpen.mock.calls[0][0]).toBe(true)
    expect(onBeforeUpdateOpen.mock.calls[0][1]).toMatchObject({ reason: 'trigger-hover', isCanceled: true })
    expect(root.emitted('beforeUpdate:open')).toHaveLength(1)
    expect(root.emitted('update:open')).toBeUndefined()
    expect(vm.open).toBe(false)
    expect(trigger().attributes('data-popup-open')).toBeUndefined()
    expect(trigger().attributes('data-delayed')).toBeUndefined()
    expect(content().exists()).toBe(false)

    // A cancelled delayed open must not leave the "delayed" flag behind: a later
    // parent-driven open is not a delayed one.
    vm.open = true
    await nextTick()
    expect(trigger().attributes('data-popup-open')).toBe('')
    expect(trigger().attributes('data-delayed')).toBeUndefined()
    expect(content().exists()).toBe(true)
    onBeforeUpdateOpen.mockClear()

    // A cancelled close keeps it open.
    await trigger().trigger('blur')
    await flushPromises()

    expect(onBeforeUpdateOpen).toHaveBeenCalledTimes(1)
    expect(onBeforeUpdateOpen.mock.calls[0][1]).toMatchObject({ reason: 'trigger-blur', isCanceled: true })
    expect(root.emitted('beforeUpdate:open')).toHaveLength(2)
    expect(root.emitted('update:open')).toBeUndefined()
    expect(vm.open).toBe(true)
    expect(trigger().attributes('data-popup-open')).toBe('')
    expect(content().exists()).toBe(true)
  })

  it('forgets a delayed open once closed: a later parent-driven open carries no data-delayed', async () => {
    const { vm, trigger } = mountTooltip()
    await trigger().trigger('pointermove', { pointerType: 'mouse' })
    vi.advanceTimersByTime(700)
    await nextTick()
    await nextTick()
    expect(trigger().attributes('data-delayed')).toBe('')

    await trigger().trigger('blur')
    await nextTick()
    expect(vm.open).toBe(false)
    expect(trigger().attributes('data-popup-open')).toBeUndefined()

    vm.open = true
    await nextTick()
    expect(trigger().attributes('data-popup-open')).toBe('')
    expect(trigger().attributes('data-delayed')).toBeUndefined()
  })

  it('v-model:open round-trips through a wrapper component', async () => {
    const { root, vm, trigger, content } = mountTooltip()
    expect(vm.open).toBe(false)
    expect(trigger().attributes('data-popup-open')).toBeUndefined()

    await trigger().trigger('focus')
    await nextTick()
    expect(vm.open).toBe(true)
    expect(trigger().attributes('data-popup-open')).toBe('')
    expect(trigger().attributes('aria-describedby')).toBe(content().attributes('id'))

    await trigger().trigger('click')
    // Presence resolves the exit after its own `nextTick`; flush so the content is gone.
    await flushPromises()
    expect(vm.open).toBe(false)
    expect(trigger().attributes('data-popup-open')).toBeUndefined()
    expect(content().exists()).toBe(false)

    // Parent-driven change: the prop wins and nothing is emitted for it.
    vm.open = true
    await nextTick()
    expect(trigger().attributes('data-popup-open')).toBe('')
    expect(root.emitted('update:open')).toHaveLength(2)
  })
})

describe('given a tooltip trigger whose element is replaced after mount', () => {
  let wrapper: VueWrapper<InstanceType<typeof SwappableTrigger>>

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
    expect(document.body.innerHTML).toContain('tooltip content')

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
    expect(getContent()).not.toBeNull()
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

    expect(onUpdateOpen).toHaveBeenCalledOnce()
    expect(onUpdateOpen.mock.calls[0][0]).toBe(false)
    wrapper.unmount()
  })

  it('should not emit update:open when it is already closed', async () => {
    const { wrapper, onUpdateOpen } = mountControlled(false)
    await wrapper.get('button').trigger('pointerdown')

    expect(onUpdateOpen).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})

describe('given an open Tooltip whose text changes', () => {
  let wrapper: VueWrapper | undefined
  afterEach(async () => {
    wrapper?.unmount()
    wrapper = undefined
    await flushPromises()
    document.body.innerHTML = ''
  })

  function mountTooltip(contentProps: Record<string, unknown> = {}, extra: () => unknown[] = () => []) {
    const text = ref('Copy')
    const updates: Record<string, number> = {}
    wrapper = mount(() => h(TooltipProvider, () => h(TooltipRoot, null, () => [
      h(TooltipTrigger, () => 'trigger'),
      h(TooltipPortal, () => h(TooltipContent, contentProps, () => [text.value, ...extra()])),
    ])), {
      attachTo: document.body,
      global: {
        mixins: [{
          updated(this: { $options: { name?: string, __name?: string } }) {
            const name = this.$options.__name ?? this.$options.name ?? ''
            updates[name] = (updates[name] ?? 0) + 1
          },
        }],
      },
    })
    return { text, updates }
  }

  const label = () => document.querySelector('[role="tooltip"]')!

  async function open() {
    await wrapper!.find('button').trigger('focus')
    await flushPromises()
  }

  it('should announce the new text', async () => {
    const { text } = mountTooltip()
    await open()
    expect(label().textContent).toBe('Copy')

    text.value = 'Copied!'
    await nextTick()
    await nextTick()
    expect(label().textContent).toBe('Copied!')
  })

  it('should not repeat the text in the label', async () => {
    const { text } = mountTooltip()
    await open()
    text.value = 'Copied!'
    await nextTick()
    await nextTick()
    expect(label().textContent).not.toBe('Copied!Copied!')
    expect(label().textContent).not.toBe('Copied!Copy')
  })

  it('should leave comment placeholders out of the label', async () => {
    const { text } = mountTooltip({}, () => [createCommentVNode('v-if')])
    await open()
    expect(label().textContent).toBe('Copy')

    text.value = 'Copied!'
    await nextTick()
    await nextTick()
    expect(label().textContent).toBe('Copied!')
  })

  it('should keep the text when an element is added to asChild content', async () => {
    const icon = ref(false)
    wrapper = mount(() => h(TooltipProvider, () => h(TooltipRoot, null, () => [
      h(TooltipTrigger, () => 'trigger'),
      h(TooltipPortal, () => h(TooltipContent, { asChild: true }, () => h('div', [
        'Copy',
        icon.value ? h('svg', { 'aria-hidden': 'true' }) : null,
      ]))),
    ])), { attachTo: document.body })
    await open()
    expect(label().textContent).toBe('Copy')

    icon.value = true
    await nextTick()
    await nextTick()
    expect(label().textContent).toBe('Copy')
  })

  it('should follow the text after the asChild element is replaced', async () => {
    const tag = ref('div')
    const text = ref('Copy')
    const Text = defineComponent(() => () => text.value)
    wrapper = mount(() => h(TooltipProvider, () => h(TooltipRoot, null, () => [
      h(TooltipTrigger, () => 'trigger'),
      h(TooltipPortal, () => h(TooltipContent, { asChild: true }, () => h(tag.value, { key: tag.value }, h(Text)))),
    ])), { attachTo: document.body })
    await open()
    expect(label().textContent).toBe('Copy')

    tag.value = 'section'
    await flushPromises()
    text.value = 'Copied!'
    await nextTick()
    await nextTick()
    expect(label().textContent).toBe('Copied!')
  })

  it('should render the ariaLabel prop on the server', async () => {
    const html = await renderToString(createSSRApp({
      render: () => h(TooltipProvider, () => h(TooltipRoot, { defaultOpen: true }, () => [
        h(TooltipTrigger, () => 'trigger'),
        h(TooltipContent, { forceMount: true, ariaLabel: 'Custom' }, () => 'Copy'),
      ])),
    }))
    const container = document.createElement('div')
    container.innerHTML = html
    expect(container.querySelector('[role="tooltip"]')?.textContent).toBe('Custom')
  })

  it('should keep one label with the right text as the ariaLabel prop changes and goes', async () => {
    const ariaLabel = ref<string | undefined>('Custom')
    wrapper = mount(() => h(TooltipProvider, () => h(TooltipRoot, null, () => [
      h(TooltipTrigger, () => 'trigger'),
      h(TooltipPortal, () => h(TooltipContent, { ariaLabel: ariaLabel.value }, () => 'Copy')),
    ])), { attachTo: document.body })
    await open()
    const expectLabel = (text: string) => {
      expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(1)
      expect(label().children).toHaveLength(0)
      expect(label().textContent).toBe(text)
      expect(document.querySelector('button')!.getAttribute('aria-describedby')).toBe(label().id)
    }
    expectLabel('Custom')

    for (const [value, text] of [['Other', 'Other'], [undefined, 'Copy']] as const) {
      ariaLabel.value = value
      await flushPromises()
      expectLabel(text)
    }
  })

  it('should take the ariaLabel prop again after it was removed', async () => {
    const ariaLabel = ref<string | undefined>('a')
    wrapper = mount(() => h(TooltipProvider, () => h(TooltipRoot, null, () => [
      h(TooltipTrigger, () => 'trigger'),
      h(TooltipPortal, () => h(TooltipContent, { ariaLabel: ariaLabel.value }, () => 'Copy')),
    ])), { attachTo: document.body })
    await open()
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
    await open()
    expect(label().textContent).toBe('a')

    ariaLabel.value = undefined
    await flushPromises()
    expect(label().textContent).toBe('Copy')

    await wrapper.find('button').trigger('blur')
    await flushPromises()
    expect(document.querySelector('[role="tooltip"]')).toBeNull()
    await open()
    expect(label().textContent).toBe('Copy')
  })

  it('should label with the content text alone when reopened after the ariaLabel prop was removed while closed', async () => {
    const ariaLabel = ref<string | undefined>('a')
    wrapper = mount(() => h(TooltipProvider, () => h(TooltipRoot, null, () => [
      h(TooltipTrigger, () => 'trigger'),
      h(TooltipPortal, () => h(TooltipContent, { ariaLabel: ariaLabel.value }, () => 'Copy')),
    ])), { attachTo: document.body })
    await open()
    expect(label().textContent).toBe('a')

    await wrapper.find('button').trigger('blur')
    await flushPromises()
    ariaLabel.value = undefined
    await flushPromises()
    await open()
    expect(label().textContent).toBe('Copy')
  })

  it('should keep the ariaLabel prop over the text', async () => {
    const { text } = mountTooltip({ ariaLabel: 'Custom' })
    await open()
    expect(label().textContent).toBe('Custom')

    text.value = 'Copied!'
    await nextTick()
    await nextTick()
    expect(label().textContent).toBe('Custom')
  })

  it('should fill the label without rendering it again on open', async () => {
    const { updates } = mountTooltip()
    await open()
    expect(label().textContent).toBe('Copy')
    expect(updates.VisuallyHidden ?? 0).toBe(0)
  })
})
