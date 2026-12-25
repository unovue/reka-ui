import type { DOMWrapper, VueWrapper } from '@vue/test-utils'
import type { ChangeEventDetails } from '@/shared'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, h, KeepAlive, nextTick, ref } from 'vue'
import { sleep } from '@/test'
import { HoverCardContent, HoverCardRoot, HoverCardTrigger } from '.'
import { injectHoverCardRootContext } from './HoverCardRoot.vue'
import HoverCard from './story/_HoverCard.vue'

describe('given a default HoverCard', () => {
  let wrapper: VueWrapper<InstanceType<typeof HoverCard>>
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  beforeEach(() => {
    wrapper = mount(HoverCard, { attachTo: document.body })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should pass axe accessibility tests', async () => {
    expect(await axe(wrapper.element)).toHaveNoViolations()
  })

  describe('after mouse enter for a 100ms', () => {
    it('should pass axe accessibility tests', async () => {
      vi.useFakeTimers()
      await wrapper.find('a').trigger('mouseenter')
      await vi.advanceTimersByTimeAsync(100)
      // axe schedules its own timers.
      vi.useRealTimers()
      expect(await axe(document.body)).toHaveNoViolations()
    })
  })

  describe('a touch tap on the trigger', () => {
    it('should not open the hover card by default', async () => {
      vi.useFakeTimers()
      await wrapper.find('a').trigger('pointerup', { pointerType: 'touch' })
      await vi.advanceTimersByTimeAsync(100)
      expect(wrapper.find('a').attributes('data-popup-open')).toBeUndefined()
    })
  })

  // HoverCard mainly depends on Popper, test for Popper is not required here
})

describe('given a HoverCard with enableTouch', () => {
  let wrapper: VueWrapper<InstanceType<typeof HoverCard>>
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  beforeEach(() => {
    // The open delay and the leave guard are timers: drive them.
    vi.useFakeTimers()
    wrapper = mount(HoverCard, { props: { enableTouch: true }, attachTo: document.body })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should toggle open/closed on touch tap', async () => {
    const trigger = wrapper.find('a')

    await trigger.trigger('pointerup', { pointerType: 'touch' })
    await vi.advanceTimersByTimeAsync(10)
    expect(trigger.attributes('data-popup-open')).toBe('')

    await trigger.trigger('pointerup', { pointerType: 'touch' })
    await vi.advanceTimersByTimeAsync(10)
    expect(trigger.attributes('data-popup-open')).toBeUndefined()
  })

  it('should ignore non-touch pointers', async () => {
    const trigger = wrapper.find('a')

    await trigger.trigger('pointerup', { pointerType: 'mouse' })
    await vi.advanceTimersByTimeAsync(10)
    expect(trigger.attributes('data-popup-open')).toBeUndefined()
  })

  it('should not reopen from a pending focus timer after closing on touch', async () => {
    const trigger = wrapper.find('a')

    // focus schedules a delayed open (openDelay), then a touch tap opens immediately
    await trigger.trigger('focus')
    await trigger.trigger('pointerup', { pointerType: 'touch' })
    await vi.advanceTimersByTimeAsync(10)
    expect(trigger.attributes('data-popup-open')).toBe('')

    // closing must cancel the pending open timer so it doesn't reopen
    await trigger.trigger('pointerup', { pointerType: 'touch' })
    await vi.advanceTimersByTimeAsync(150)
    expect(trigger.attributes('data-popup-open')).toBeUndefined()
  })
})

it('keeps the type of an asChild component on HoverCardTrigger', () => {
  const MyButton = defineComponent(() => () => h('button', { type: 'button' }, 'trigger'))
  const wrapper = mount(() => h(HoverCardRoot, () => h(HoverCardTrigger, { asChild: true }, () => h(MyButton))))

  expect(wrapper.get('button').attributes('type')).toBe('button')
  wrapper.unmount()
})

describe('hoverCardRoot change events (v3 foundation contract)', () => {
  // No Portal: keeps the content inside `wrapper` so DOM assertions stay local.
  const HoverCardWithModel = defineComponent({
    components: { HoverCardRoot, HoverCardTrigger, HoverCardContent },
    props: {
      onBeforeUpdateOpen: { type: Function, default: undefined },
    },
    setup() {
      return { open: ref(false) }
    },
    template: `
      <HoverCardRoot v-model:open="open" :open-delay="700" :close-delay="300" @before-update:open="onBeforeUpdateOpen">
        <HoverCardTrigger href="#">Trigger</HoverCardTrigger>
        <HoverCardContent>Content</HoverCardContent>
      </HoverCardRoot>
    `,
  })

  const mounted: VueWrapper<any>[] = []

  function mountHoverCard(props: Record<string, unknown> = {}) {
    const wrapper = mount(HoverCardWithModel, { props, attachTo: document.body })
    mounted.push(wrapper)
    const root = wrapper.findComponent(HoverCardRoot)
    const vm = wrapper.vm as unknown as { open: boolean }
    const trigger = () => wrapper.find('[data-grace-area-trigger]')
    // `DismissableLayer` is `as-child`, so its attribute lands on the content element itself.
    const content = () => wrapper.find('[data-dismissable-layer]')
    return { wrapper, root, vm, trigger, content }
  }

  // Hover, then let `openDelay` elapse. Two ticks: one for the open render, one
  // for the grace-area listeners that register once the content element exists.
  async function hoverOpen(trigger: () => DOMWrapper<Element>) {
    await trigger().trigger('pointerenter', { pointerType: 'mouse' })
    vi.advanceTimersByTime(700)
    await nextTick()
    await nextTick()
  }

  // Leave `element` at (0, 0), then move outside the grace area. Both rects are
  // empty in jsdom, so any point away from the origin exits the polygon.
  async function leaveAndExitGraceArea(element: DOMWrapper<Element>) {
    // Dispatched directly: `trigger()` assigns the init onto the event, and `clientX` is getter-only.
    element.element.dispatchEvent(new MouseEvent('pointerleave', { clientX: 0, clientY: 0 }))
    await nextTick()
    document.body.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 100, clientY: 100 }))
    await nextTick()
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    document.body.innerHTML = ''
  })

  // Unmount (not just clear the DOM) so each layer leaves the shared
  // DismissableLayer stack and Escape keeps routing to the right hover card.
  afterEach(() => {
    mounted.splice(0).forEach(w => w.unmount())
    vi.useRealTimers()
  })

  it('emits beforeUpdate:open then update:open with (value, details) once openDelay elapses after a hover', async () => {
    const { root, trigger, content } = mountHoverCard()
    await trigger().trigger('pointerenter', { pointerType: 'mouse' })
    vi.advanceTimersByTime(699)
    await nextTick()
    // Timer has not fired yet: nothing emitted, still closed.
    expect(root.emitted('beforeUpdate:open')).toBeUndefined()
    expect(trigger().attributes('data-popup-open')).toBeUndefined()

    vi.advanceTimersByTime(1)
    await nextTick()

    const keys = Object.keys(root.emitted()).filter(k => k.endsWith(':open'))
    expect(keys).toEqual(['beforeUpdate:open', 'update:open'])
    const [beforeValue, beforeDetails] = root.emitted<[boolean, ChangeEventDetails]>('beforeUpdate:open')![0]
    const [value, details] = root.emitted<[boolean, ChangeEventDetails]>('update:open')![0]
    expect(beforeValue).toBe(true)
    expect(value).toBe(true)
    expect(beforeDetails).toBe(details)
    expect(details).toMatchObject({ reason: 'trigger-hover', isCanceled: false })
    expect(details.event).toBeInstanceOf(Event)
    expect(details.event?.type).toBe('pointerenter')
    expect(typeof details.cancel).toBe('function')
    expect(trigger().attributes('data-popup-open')).toBe('')
    expect(content().exists()).toBe(true)
  })

  it('reports reason "trigger-leave" after closeDelay when the pointer leaves the trigger and the grace area', async () => {
    const { root, vm, trigger, content } = mountHoverCard()
    await hoverOpen(trigger)
    expect(vm.open).toBe(true)

    await leaveAndExitGraceArea(trigger())
    // The close is deferred by `closeDelay`.
    expect(root.emitted('update:open')).toHaveLength(1)
    vi.advanceTimersByTime(300)
    // Presence resolves the exit after its own `nextTick`; flush so the content is gone.
    await flushPromises()

    const [value, details] = root.emitted<[boolean, ChangeEventDetails]>('update:open')![1]
    expect(value).toBe(false)
    expect(details).toMatchObject({ reason: 'trigger-leave' })
    expect(details.event?.type).toBe('pointerleave')
    expect(vm.open).toBe(false)
    expect(trigger().attributes('data-popup-open')).toBeUndefined()
    expect(content().exists()).toBe(false)
  })

  it('reports reason "content-leave" when the pointer last left the content before exiting the grace area', async () => {
    const { root, vm, trigger, content } = mountHoverCard()
    await hoverOpen(trigger)

    // Trigger -> content (inside the grace area), then content -> away.
    // Dispatched directly: `trigger()` assigns the init onto the event, and `clientX` is getter-only.
    trigger().element.dispatchEvent(new MouseEvent('pointerleave', { clientX: 0, clientY: 0 }))
    await nextTick()
    await content().trigger('pointerenter', { pointerType: 'mouse' })
    await leaveAndExitGraceArea(content())
    vi.advanceTimersByTime(300)
    await flushPromises()

    const [value, details] = root.emitted<[boolean, ChangeEventDetails]>('update:open')![1]
    expect(value).toBe(false)
    expect(details).toMatchObject({ reason: 'content-leave' })
    expect(details.event?.type).toBe('pointerleave')
    expect(vm.open).toBe(false)
  })

  it('reports reason "trigger-focus" once openDelay elapses after focus', async () => {
    const { root, vm, trigger } = mountHoverCard()
    await trigger().trigger('focus')
    expect(root.emitted('update:open')).toBeUndefined()

    vi.advanceTimersByTime(700)
    await nextTick()

    const [value, details] = root.emitted<[boolean, ChangeEventDetails]>('update:open')![0]
    expect(value).toBe(true)
    expect(details).toMatchObject({ reason: 'trigger-focus' })
    expect(details.event).toBeInstanceOf(FocusEvent)
    expect(vm.open).toBe(true)
  })

  it('reports reason "trigger-blur" after closeDelay when the trigger blurs', async () => {
    const { root, vm, trigger } = mountHoverCard()
    await trigger().trigger('focus')
    vi.advanceTimersByTime(700)
    await nextTick()

    await trigger().trigger('blur')
    vi.advanceTimersByTime(300)
    await flushPromises()

    const [value, details] = root.emitted<[boolean, ChangeEventDetails]>('update:open')![1]
    expect(value).toBe(false)
    expect(details).toMatchObject({ reason: 'trigger-blur' })
    expect(details.event).toBeInstanceOf(FocusEvent)
    expect(vm.open).toBe(false)
  })

  it('reports reason "escape-key" when Escape dismisses the hover card', async () => {
    const { root, vm, trigger, content } = mountHoverCard()
    await hoverOpen(trigger)
    expect(content().exists()).toBe(true)

    await content().trigger('keydown', { key: 'Escape' })
    await flushPromises()

    const [value, details] = root.emitted<[boolean, ChangeEventDetails]>('update:open')![1]
    expect(value).toBe(false)
    expect(details).toMatchObject({ reason: 'escape-key' })
    expect(details.event).toBeInstanceOf(KeyboardEvent)
    expect(vm.open).toBe(false)
    expect(content().exists()).toBe(false)
  })

  it('details.cancel() in @before-update:open keeps the current state and skips update:open', async () => {
    const onBeforeUpdateOpen = vi.fn((_value: boolean, details: { cancel: () => void }) => details.cancel())
    const { root, vm, trigger, content } = mountHoverCard({ onBeforeUpdateOpen })
    await hoverOpen(trigger)

    expect(onBeforeUpdateOpen).toHaveBeenCalledTimes(1)
    expect(onBeforeUpdateOpen.mock.calls[0][1]).toMatchObject({ reason: 'trigger-hover', isCanceled: true })
    expect(root.emitted('update:open')).toBeUndefined()
    expect(vm.open).toBe(false)
    expect(trigger().attributes('data-popup-open')).toBeUndefined()

    // The open was cancelled: force the model open directly, then cancel a close.
    vm.open = true
    await nextTick()
    await nextTick()
    expect(content().exists()).toBe(true)
    onBeforeUpdateOpen.mockClear()

    await trigger().trigger('blur')
    vi.advanceTimersByTime(300)
    await flushPromises()

    expect(onBeforeUpdateOpen).toHaveBeenCalledTimes(1)
    expect(onBeforeUpdateOpen.mock.calls[0][1]).toMatchObject({ reason: 'trigger-blur', isCanceled: true })
    expect(root.emitted('beforeUpdate:open')).toHaveLength(2)
    expect(root.emitted('update:open')).toBeUndefined()
    expect(vm.open).toBe(true)
    expect(trigger().attributes('data-popup-open')).toBe('')
    expect(content().exists()).toBe(true)
  })

  it('v-model:open round-trips through a wrapper component', async () => {
    const { root, vm, trigger, content } = mountHoverCard()
    expect(vm.open).toBe(false)
    expect(trigger().attributes('data-popup-open')).toBeUndefined()

    await hoverOpen(trigger)
    expect(vm.open).toBe(true)
    expect(trigger().attributes('data-popup-open')).toBe('')
    expect(content().exists()).toBe(true)

    await trigger().trigger('blur')
    vi.advanceTimersByTime(300)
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

describe('given a HoverCardTrigger rendered as a button', () => {
  function mountTrigger(triggerProps: Record<string, unknown> = {}) {
    const wrapper = mount(() => h(HoverCardRoot, () => h(HoverCardTrigger, { as: 'button', ...triggerProps }, () => 'trigger')))
    return wrapper.get('button')
  }

  it('should set type="button" so it does not submit a surrounding form', () => {
    expect(mountTrigger().attributes('type')).toBe('button')
  })

  it('should keep an explicit type', () => {
    expect(mountTrigger({ type: 'submit' }).attributes('type')).toBe('submit')
  })
})

function mountInKeepAlivePage(root: Record<string, unknown>) {
  const onPage = ref(true)
  const Page = defineComponent({
    name: 'Page',
    setup: () => () => h(HoverCardRoot, root, () => h(HoverCardTrigger, { href: '#' }, () => 'trigger')),
  })
  const wrapper = mount(defineComponent({
    setup: () => () => h(KeepAlive, null, () => onPage.value ? h(Page) : h('p', 'other page')),
  }), { attachTo: document.body })
  return { wrapper, onPage }
}

describe('given a hover card waiting to open in a KeepAlive page', () => {
  it('does not open once the page is deactivated', async () => {
    vi.useFakeTimers()
    const onUpdateOpen = vi.fn()
    const { wrapper, onPage } = mountInKeepAlivePage({ 'openDelay': 50, 'onUpdate:open': onUpdateOpen })
    try {
      await wrapper.find('a').trigger('pointerenter', { pointerType: 'mouse' })
      onPage.value = false
      await nextTick()
      vi.advanceTimersByTime(100)
      await nextTick()

      expect(onUpdateOpen).not.toHaveBeenCalled()
    }
    finally {
      wrapper.unmount()
      vi.useRealTimers()
    }
  })
})

describe('given a HoverCardContent with outside interaction listeners', () => {
  function mountWithListeners(preventClose: boolean) {
    const counts = { pointerDownOutside: 0, focusOutside: 0, interactOutside: 0 }
    const wrapper = mount(defineComponent({
      setup: () => () => h('div', [
        h('button', { id: 'outside' }, 'outside'),
        h(HoverCardRoot, { defaultOpen: true }, () => [
          h(HoverCardTrigger, () => 'trigger'),
          h(HoverCardContent, {
            onPointerDownOutside: () => counts.pointerDownOutside++,
            onFocusOutside: () => counts.focusOutside++,
            onInteractOutside: (event: Event) => {
              counts.interactOutside++
              if (preventClose)
                event.preventDefault()
            },
          }, () => 'content'),
        ]),
      ]),
    }), { attachTo: document.body })
    return { wrapper, counts }
  }

  async function waitForContent() {
    await vi.waitFor(() => expect(document.querySelector('[data-dismissable-layer]')).not.toBeNull())
    // The outside listeners are registered on the next macrotask
    await sleep(0)
  }

  it.each([false, true])('should emit pointerDownOutside and interactOutside once per outside pointer down (preventClose=%s)', async (preventClose) => {
    const { wrapper, counts } = mountWithListeners(preventClose)
    try {
      await waitForContent()

      document.getElementById('outside')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
      await flushPromises()

      expect(counts.pointerDownOutside).toBe(1)
      expect(counts.interactOutside).toBe(1)
      expect(wrapper.find('[data-dismissable-layer]').exists()).toBe(preventClose)
    }
    finally {
      wrapper.unmount()
    }
  })

  // Focus outside never closes a hover card
  it('should emit focusOutside and interactOutside once per outside focus and stay open', async () => {
    const { wrapper, counts } = mountWithListeners(false)
    try {
      await waitForContent()

      document.getElementById('outside')!.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
      // Focus outside is reported a couple of ticks after the focus event
      await vi.waitFor(() => expect(counts.focusOutside).toBeGreaterThan(0))
      await flushPromises()

      expect(counts).toMatchObject({ focusOutside: 1, interactOutside: 1 })
      expect(wrapper.find('[data-dismissable-layer]').exists()).toBe(true)
    }
    finally {
      wrapper.unmount()
    }
  })
})

describe('given a HoverCard that unmounts while its open delay is running', () => {
  it('should not leave its open timer pending', async () => {
    vi.useFakeTimers()
    try {
      const wrapper = mount(
        () => h(HoverCardRoot, { openDelay: 500 }, () => h(HoverCardTrigger, null, () => 'trigger')),
        { attachTo: document.body },
      )
      await wrapper.find('a').trigger('pointerenter', { pointerType: 'mouse' })
      expect(vi.getTimerCount()).toBeGreaterThan(0)

      wrapper.unmount()

      expect(vi.getTimerCount()).toBe(0)
    }
    finally {
      vi.useRealTimers()
    }
  })
})

describe('given a HoverCard trigger that is hovered then focused within the open delay', () => {
  it('should not leave a stale open timer after unmount', async () => {
    vi.useFakeTimers()
    try {
      const wrapper = mount(
        () => h(HoverCardRoot, { openDelay: 500 }, () => h(HoverCardTrigger, null, () => 'trigger')),
        { attachTo: document.body },
      )
      await wrapper.find('a').trigger('pointerenter', { pointerType: 'mouse' })
      try {
        await wrapper.find('a').trigger('focus')
        expect(vi.getTimerCount()).toBe(1)
      }
      finally {
        wrapper.unmount()
      }

      expect(vi.getTimerCount()).toBe(0)
    }
    finally {
      vi.useRealTimers()
    }
  })
})

describe('given a HoverCardTrigger that unmounts after the pointer left but before the leave check ran', () => {
  it('should cancel the pending open request', async () => {
    vi.useFakeTimers()
    try {
      const show = ref(true)
      const wrapper = mount(
        () => h(HoverCardRoot, { openDelay: 500 }, () => show.value ? h(HoverCardTrigger, null, () => 'trigger') : null),
        { attachTo: document.body },
      )
      try {
        const trigger = wrapper.find('a')
        await trigger.trigger('pointerenter', { pointerType: 'mouse' })
        await trigger.trigger('pointerleave', { pointerType: 'mouse' })
        show.value = false
        await nextTick()

        expect(vi.getTimerCount()).toBe(0)
      }
      finally {
        wrapper.unmount()
      }
    }
    finally {
      vi.useRealTimers()
    }
  })
})

describe('given a HoverCardTrigger that unmounts right after the pointer left an open card', () => {
  it('should not close the card or emit update:open', async () => {
    vi.useFakeTimers()
    try {
      const show = ref(true)
      const onUpdateOpen = vi.fn()
      const wrapper = mount(
        () => h(
          HoverCardRoot,
          { 'open': true, 'onUpdate:open': onUpdateOpen },
          () => show.value ? h(HoverCardTrigger, null, () => 'trigger') : null,
        ),
        { attachTo: document.body },
      )
      try {
        await wrapper.find('a').trigger('pointerleave', { pointerType: 'mouse' })
        show.value = false
        await nextTick()

        expect(onUpdateOpen).not.toHaveBeenCalled()
      }
      finally {
        wrapper.unmount()
      }
    }
    finally {
      vi.useRealTimers()
    }
  })
})

describe('given a controlled closed HoverCard that unmounts after the pointer left', () => {
  it('should not emit update:open during unmount', async () => {
    vi.useFakeTimers()
    try {
      const onUpdateOpen = vi.fn()
      const wrapper = mount(
        () => h(
          HoverCardRoot,
          { 'open': false, 'onUpdate:open': onUpdateOpen },
          () => h(HoverCardTrigger, null, () => 'trigger'),
        ),
        { attachTo: document.body },
      )
      await wrapper.find('a').trigger('pointerleave', { pointerType: 'mouse' })
      wrapper.unmount()

      expect(onUpdateOpen).not.toHaveBeenCalled()
    }
    finally {
      vi.useRealTimers()
    }
  })
})

describe('given a controlled open HoverCard whose trigger unmounts with an open request pending', () => {
  it('should not emit update:open(true) after the card is closed', async () => {
    vi.useFakeTimers()
    try {
      const show = ref(true)
      const open = ref(true)
      const onUpdateOpen = vi.fn()
      const wrapper = mount(
        () => h(HoverCardRoot, { 'open': open.value, 'openDelay': 500, 'onUpdate:open': onUpdateOpen }, () => show.value ? h(HoverCardTrigger, null, () => 'trigger') : null),
        { attachTo: document.body },
      )
      try {
        await wrapper.find('a').trigger('pointerenter', { pointerType: 'mouse' })
        show.value = false
        await nextTick()
        open.value = false
        await nextTick()

        vi.advanceTimersByTime(1000)

        expect(onUpdateOpen).not.toHaveBeenCalledWith(true)
      }
      finally {
        wrapper.unmount()
      }
    }
    finally {
      vi.useRealTimers()
    }
  })
})

describe('given a HoverCard whose open delay is already running', () => {
  function mountWithDelay() {
    return mount(
      () => h(HoverCardRoot, { openDelay: 500 }, () => h(HoverCardTrigger, null, () => 'trigger')),
      { attachTo: document.body },
    )
  }

  it('should keep the first deadline when another open request arrives', async () => {
    vi.useFakeTimers()
    const wrapper = mountWithDelay()
    try {
      const trigger = wrapper.find('a')
      await trigger.trigger('pointerenter', { pointerType: 'mouse' })
      vi.advanceTimersByTime(450)
      await trigger.trigger('focus')

      vi.advanceTimersByTime(49)
      await nextTick()
      expect(trigger.attributes('data-popup-open')).toBeUndefined()

      vi.advanceTimersByTime(1)
      await nextTick()
      expect(trigger.attributes('data-popup-open')).toBe('')
    }
    finally {
      wrapper.unmount()
      vi.useRealTimers()
    }
  })

  it('should start a fresh delay when the pointer leaves and re-enters', async () => {
    vi.useFakeTimers()
    const wrapper = mountWithDelay()
    try {
      const trigger = wrapper.find('a')
      await trigger.trigger('pointerenter', { pointerType: 'mouse' })
      vi.advanceTimersByTime(100)
      await trigger.trigger('pointerleave', { pointerType: 'mouse' })
      vi.advanceTimersByTime(350)
      await trigger.trigger('pointerenter', { pointerType: 'mouse' })

      vi.advanceTimersByTime(499)
      await nextTick()
      expect(trigger.attributes('data-popup-open')).toBeUndefined()

      vi.advanceTimersByTime(1)
      await nextTick()
      expect(trigger.attributes('data-popup-open')).toBe('')
    }
    finally {
      wrapper.unmount()
      vi.useRealTimers()
    }
  })
})

describe('given a controlled HoverCard that is dismissed', () => {
  const DismissButton = defineComponent({
    setup() {
      const rootContext = injectHoverCardRootContext()
      return () => h('button', { onClick: () => rootContext.onDismiss() }, 'dismiss')
    },
  })

  function mountControlled(open: boolean) {
    const onUpdateOpen = vi.fn()
    const wrapper = mount(
      () => h(HoverCardRoot, { 'open': open, 'onUpdate:open': onUpdateOpen }, () => h(DismissButton)),
      { attachTo: document.body },
    )
    return { wrapper, onUpdateOpen }
  }

  it('should emit update:open(false) when it was open', async () => {
    const { wrapper, onUpdateOpen } = mountControlled(true)
    await wrapper.find('button').trigger('click')
    expect(onUpdateOpen).toHaveBeenCalledOnce()
    expect(onUpdateOpen.mock.calls[0][0]).toBe(false)
    wrapper.unmount()
  })

  it('should not emit update:open when it was already closed', async () => {
    const { wrapper, onUpdateOpen } = mountControlled(false)
    await wrapper.find('button').trigger('click')
    expect(onUpdateOpen).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})
