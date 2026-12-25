import type { DOMWrapper, VueWrapper } from '@vue/test-utils'
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { fireEvent } from '@testing-library/vue'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { useBodyScrollLock } from '@/shared/useBodyScrollLock'
import { sleep } from '@/test'
import { DismissableLayerBranch, DismissableLayer as DismissableLayerPrimitive } from '.'
import { context } from './context'
import DismissableLayer from './story/_DismissableLayer.vue'
import { createTriggerPressTracker, isLayerExist } from './utils'

const OPEN_LABEL = 'Open'
const CLOSE_LABEL = 'Close'
const OUTSIDE_LABEL = 'Outside'

describe('isLayerExist', () => {
  it('should return false for non-Element targets without throwing', () => {
    const layer = document.createElement('div')
    layer.setAttribute('data-dismissable-layer', '')

    expect(isLayerExist(layer, document as any)).toBe(false)
    expect(isLayerExist(layer, document.createTextNode('x') as any)).toBe(false)
  })

  it('should treat the layer root and its unmarked descendants as inside (#2803)', () => {
    // Mirrors `FocusScope > DismissableLayer > PopperContent` rendered `asChild`:
    // the layer root is the popper wrapper, `[data-dismissable-layer]` lands on
    // the content element inside it.
    const root = document.createElement('div')
    const layer = document.createElement('div')
    layer.setAttribute('data-dismissable-layer', '')
    root.appendChild(layer)
    const outside = document.createElement('button')
    document.body.append(root, outside)

    expect(isLayerExist(root, root)).toBe(true)
    expect(isLayerExist(root, layer)).toBe(true)
    expect(isLayerExist(root, outside)).toBe(false)

    root.remove()
    outside.remove()
  })

  it('should recognize a nested layer from another realm as inside (#2949)', () => {
    const iframe = document.createElement('iframe')
    document.body.appendChild(iframe)
    onTestFinished(() => iframe.remove())
    const iframeDocument = iframe.contentDocument!
    const parentLayer = iframeDocument.createElement('div')
    parentLayer.setAttribute('data-dismissable-layer', '')
    const childLayer = iframeDocument.createElement('div')
    childLayer.setAttribute('data-dismissable-layer', '')
    const item = iframeDocument.createElement('button')
    childLayer.appendChild(item)
    iframeDocument.body.append(parentLayer, childLayer)

    expect(item instanceof Element).toBe(false)
    expect(isLayerExist(parentLayer, item)).toBe(true)
  })
})

describe('given a DismissableLayerBranch', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    context.branches.clear()
  })

  it('should leave the branch registry empty after unmounting', async () => {
    const wrapper = mount(DismissableLayerBranch, { attachTo: document.body })
    await nextTick()
    const branch = wrapper.element
    expect(context.branches.has(branch)).toBe(true)
    expect(context.branches.size).toBe(1)

    wrapper.unmount()
    await nextTick()
    expect(context.branches.has(branch)).toBe(false)
    expect(context.branches.size).toBe(0)
  })
})

describe('given an unmounted DismissableLayer with disableOutsidePointerEvents (#3465)', () => {
  setFlagsFromString('--expose-gc')
  const gc = runInNewContext('gc') as () => void

  async function mountAndUnmount() {
    const wrapper = mount(DismissableLayerPrimitive, { props: { disableOutsidePointerEvents: true }, attachTo: document.body })
    await nextTick()
    const layer = new WeakRef(wrapper.element)
    wrapper.unmount()
    await nextTick()
    return layer
  }

  it('should let the layer element be garbage collected', async () => {
    const layer = await mountAndUnmount()
    await sleep(1)
    gc()

    expect(layer.deref()).toBeUndefined()
  })
})

describe('nested layers with disableOutsidePointerEvents (#2674)', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    document.body.style.pointerEvents = ''
  })

  function mountNested() {
    const outerOpen = ref(true)
    const innerOpen = ref(false)
    // Mirrors how a modal Menu drives the prop (`menuContext.open.value`):
    // the layer stays mounted while the prop toggles back to `false`.
    const innerDisable = ref(true)

    const wrapper = mount(defineComponent({
      setup() {
        return () => h('div', [
          outerOpen.value
            ? h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'data-testid': 'outer' }, () => 'Outer')
            : null,
          innerOpen.value
            ? h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': innerDisable.value, 'data-testid': 'inner' }, () => 'Inner')
            : null,
        ])
      },
    }), { attachTo: document.body })

    return { wrapper, outerOpen, innerOpen, innerDisable }
  }

  it('should keep body pointer-events none after a nested layer closes while outer stays open', async () => {
    const { wrapper, innerOpen } = mountNested()
    await sleep(1)

    // Outer (dialog) open -> body locked
    expect(document.body.style.pointerEvents).toBe('none')

    // Open inner (menu) layer
    innerOpen.value = true
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    // Close inner layer while outer is still open
    innerOpen.value = false
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    wrapper.unmount()
  })

  it('should keep body pointer-events none when a nested layer toggles disableOutsidePointerEvents to false while mounted', async () => {
    const { wrapper, innerOpen, innerDisable } = mountNested()
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    // Open inner layer (still disabling outside pointer events)
    innerOpen.value = true
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    // Toggle the prop off without unmounting (a modal Menu closing)
    innerDisable.value = false
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    // Now unmount the inner layer entirely; outer still open
    innerOpen.value = false
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    wrapper.unmount()
  })

  it('should restore and re-lock body pointer-events as the only layer toggles disableOutsidePointerEvents', async () => {
    const disable = ref(true)
    const wrapper = mount(defineComponent({
      setup() {
        return () => h(DismissableLayerPrimitive, { disableOutsidePointerEvents: disable.value }, () => 'Only')
      },
    }), { attachTo: document.body })

    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    // Toggle off -> body restored, and the layer must leave the tracking set
    disable.value = false
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('')

    // Toggle back on -> body must lock again (would stay '' if a stale entry
    // remained in the set, making `size === 0` false on re-add)
    disable.value = true
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    wrapper.unmount()
  })

  it('should restore body pointer-events after the last layer closes', async () => {
    const { wrapper, outerOpen } = mountNested()
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    outerOpen.value = false
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('')

    wrapper.unmount()
  })
})

describe('sibling layers with disableOutsidePointerEvents', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    document.body.style.pointerEvents = ''
    // Module-level layer registry: make this suite order-independent even if
    // a failing test skipped its unmounts.
    context.layersRoot.clear()
    context.layersWithOutsidePointerEventsDisabled.clear()
  })

  // The mirrored direction of the #2674 tests above: the OLDER disabling
  // layer leaves the set while a NEWER sibling is still present. This is the
  // layer-registry half of the #2784 scenario (a closing animated Popover
  // whose layer unmounts after a Dialog has already opened).
  function mountSiblings() {
    const popoverOpen = ref(true)
    const dialogOpen = ref(false)

    const wrapper = mount(defineComponent({
      setup() {
        return () => h('div', [
          popoverOpen.value
            ? h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'data-testid': 'popover' }, () => 'Popover')
            : null,
          dialogOpen.value
            ? h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'data-testid': 'dialog' }, () => 'Dialog')
            : null,
        ])
      },
    }), { attachTo: document.body })

    return { wrapper, popoverOpen, dialogOpen }
  }

  it('should keep body pointer-events none after the older layer unmounts while a newer one is open', async () => {
    const { wrapper, popoverOpen, dialogOpen } = mountSiblings()
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    // Dialog mounts while the popover is still animating out (still mounted)
    dialogOpen.value = true
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    // Popover's exit animation ends -> its layer unmounts; dialog still open
    popoverOpen.value = false
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    // Closing the dialog restores the body
    dialogOpen.value = false
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('')

    wrapper.unmount()
  })

  it('should keep body pointer-events none when the handoff happens in the same tick', async () => {
    const { wrapper, popoverOpen, dialogOpen } = mountSiblings()
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    // "Pick" action: close the popover and open the dialog in the same tick
    popoverOpen.value = false
    dialogOpen.value = true
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    dialogOpen.value = false
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('')

    wrapper.unmount()
  })
})

describe('scroll-lock handoff to a modal layer without its own scroll lock (#2784)', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    document.body.style.pointerEvents = ''
    // Module-level layer registry: make this suite order-independent even if
    // a failing test skipped its unmounts.
    context.layersRoot.clear()
    context.layersWithOutsidePointerEventsDisabled.clear()
  })

  // Mimics `PopoverContentModal`: a modal layer that also holds a body scroll
  // lock, released when the content unmounts (for an animated popover that is
  // the end of the exit animation).
  const ModalLayerWithScrollLock = defineComponent({
    setup() {
      useBodyScrollLock(true)
      return () => h(DismissableLayerPrimitive, { disableOutsidePointerEvents: true }, () => 'popover')
    },
  })

  // Mimics an overlay-less modal `DialogContent`: disables outside pointer
  // events but registers no scroll lock (that lives on `DialogOverlayImpl`).
  function mountHandoff() {
    const popoverOpen = ref(false)
    const dialogOpen = ref(false)

    const wrapper = mount(defineComponent({
      setup() {
        return () => h('div', [
          popoverOpen.value ? h(ModalLayerWithScrollLock) : null,
          dialogOpen.value
            ? h(DismissableLayerPrimitive, { disableOutsidePointerEvents: true }, () => 'dialog')
            : null,
        ])
      },
    }), { attachTo: document.body })

    return { wrapper, popoverOpen, dialogOpen }
  }

  it('should keep body pointer-events none when the scroll-lock holder unmounts while a modal layer remains open', async () => {
    const { wrapper, popoverOpen, dialogOpen } = mountHandoff()

    // Modal popover opens: dismissable layer + scroll lock
    popoverOpen.value = true
    await nextTick() // scroll lock applies its own pointer-events on next tick
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    // Modal dialog (no overlay -> no scroll lock) opens while the popover
    // is still mounted (e.g. animating out)
    dialogOpen.value = true
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    // Popover unmounts: the last scroll lock releases and must not clear the
    // body pointer-events still owned by the dialog's dismissable layer
    popoverOpen.value = false
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    // Closing the dialog restores the body
    dialogOpen.value = false
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('')

    wrapper.unmount()
  })

  it('should keep body pointer-events none when a scroll-locking layer opens and closes over a modal layer', async () => {
    const { wrapper, popoverOpen, dialogOpen } = mountHandoff()

    // Overlay-less modal dialog open first
    dialogOpen.value = true
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    // A modal popover (scroll-lock holder) opens on top, then closes
    popoverOpen.value = true
    await nextTick()
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    popoverOpen.value = false
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    dialogOpen.value = false
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('')

    wrapper.unmount()
  })
})

describe('body pointer-events shared by scroll locks and modal layers (#2867)', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    document.body.style.pointerEvents = ''
    context.layersRoot.clear()
    context.layersWithOutsidePointerEventsDisabled.clear()
  })

  // Mimics `DialogOverlayImpl`: holds a body scroll lock while mounted.
  const ScrollLock = defineComponent({
    setup() {
      useBodyScrollLock(true)
      return () => h('div', 'overlay')
    },
  })

  /** Mounts a scroll-lock holder and a modal layer, each toggled by its own ref. */
  function mountLockAndLayer() {
    const lockOpen = ref(false)
    const layerOpen = ref(false)

    const wrapper = mount(defineComponent({
      setup() {
        return () => h('div', [
          lockOpen.value ? h(ScrollLock) : null,
          layerOpen.value
            ? h(DismissableLayerPrimitive, { disableOutsidePointerEvents: true }, () => 'dialog')
            : null,
        ])
      },
    }), { attachTo: document.body })

    /**
     * Engages the scroll lock (its `nextTick` included) before the layer mounts,
     * as happens when an open modal Dialog hydrates outside a scheduler flush.
     */
    async function openLockThenLayer() {
      lockOpen.value = true
      await nextTick()
      await sleep(1)
      expect(document.body.style.pointerEvents).toBe('none')
      layerOpen.value = true
      await sleep(1)
      expect(document.body.style.pointerEvents).toBe('none')
    }

    return { wrapper, lockOpen, layerOpen, openLockThenLayer }
  }

  it('should restore body pointer-events when the lock releases before a layer that mounted under it', async () => {
    const { wrapper, lockOpen, layerOpen, openLockThenLayer } = mountLockAndLayer()
    await openLockThenLayer()

    lockOpen.value = false
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    layerOpen.value = false
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('')

    wrapper.unmount()
  })

  it('should restore body pointer-events when a layer that mounted under the lock releases first', async () => {
    const { wrapper, lockOpen, layerOpen, openLockThenLayer } = mountLockAndLayer()
    await openLockThenLayer()

    layerOpen.value = false
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    lockOpen.value = false
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('')

    wrapper.unmount()
  })

  it('should keep body pointer-events none while a scroll lock still holds after the layer releases', async () => {
    const { wrapper, lockOpen, layerOpen } = mountLockAndLayer()

    layerOpen.value = true
    await sleep(1)
    lockOpen.value = true
    await nextTick()
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    layerOpen.value = false
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    lockOpen.value = false
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('')

    wrapper.unmount()
  })

  it('should preserve a page-defined body pointer-events value through the whole cycle', async () => {
    document.body.style.pointerEvents = 'auto'
    const { wrapper, lockOpen, layerOpen, openLockThenLayer } = mountLockAndLayer()
    await openLockThenLayer()

    lockOpen.value = false
    await sleep(1)
    layerOpen.value = false
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('auto')

    lockOpen.value = true
    await nextTick()
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('none')

    lockOpen.value = false
    await sleep(1)
    expect(document.body.style.pointerEvents).toBe('auto')

    wrapper.unmount()
  })
})

describe('given a default DismissableLayer', () => {
  let wrapper: VueWrapper<InstanceType<typeof DismissableLayer>>
  let trigger: DOMWrapper<HTMLElement>

  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(DismissableLayer, { attachTo: document.body, props: { openLabel: OPEN_LABEL, closeLabel: CLOSE_LABEL, outsideLabel: OUTSIDE_LABEL } })
    trigger = wrapper.find('button')
  })

  it('should render button without content', async () => {
    expect(document.body.innerHTML).not.toContain(CLOSE_LABEL)
  })

  describe('after clicking a trigger', () => {
    beforeEach(async () => {
      await fireEvent.click(trigger.element)
      const buttons = wrapper.findAll('button')
      buttons.find(i => i.text() === CLOSE_LABEL)?.element.focus()
    })

    it('should render the content', () => {
      expect(document.body.innerHTML).toContain(CLOSE_LABEL)
    })

    describe('pressing Escape', () => {
      it('should close layer', async () => {
        const layer = wrapper.findComponent('#layer') as VueWrapper
        await fireEvent.keyDown(document.body, { key: 'Escape' })
        expect(document.body.innerHTML).not.toContain(CLOSE_LABEL)
        expect(layer.emitted('escapeKeyDown')?.length).toBe(1)
        expect(layer.emitted('dismiss')?.length).toBe(1)
      })

      it('should prevent the default of the Escape it dismisses on', async () => {
        const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
        document.body.dispatchEvent(event)
        await nextTick()
        expect(event.defaultPrevented).toBe(true)
      })

      it('should not close layer when prevented', async () => {
        await wrapper.setProps({ preventEscapeKeyDownEvent: true })
        const layer = wrapper.findComponent('#layer') as VueWrapper
        await fireEvent.keyDown(document.body, { key: 'Escape' })
        expect(document.body.innerHTML).toContain(CLOSE_LABEL)
        expect(layer.emitted('escapeKeyDown')?.length).toBe(1)
      })
    })

    describe('focus Outside', () => {
      it('should close layer', async () => {
        const outsideEl = document.getElementById('outside') as HTMLElement
        outsideEl.focus()
        await sleep(1)
        expect(document.body.innerHTML).not.toContain(CLOSE_LABEL)
      })

      it('should not close layer when prevented', async () => {
        await wrapper.setProps({ preventFocusOutsideEvent: true })
        const outsideEl = document.getElementById('outside') as HTMLElement
        outsideEl.focus()
        await sleep(1)
        expect(document.body.innerHTML).toContain(CLOSE_LABEL)
      })
    })
  })
})

describe('given a DismissableLayer after a cancelled touch tap outside', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  // jsdom has no `PointerEvent`, so `fireEvent.pointerDown` loses `pointerType`
  // and would take the mouse path instead of the deferred touch one.
  function touchPointerDown(target: EventTarget) {
    const event = new MouseEvent('pointerdown', { bubbles: true })
    Object.defineProperty(event, 'pointerType', { value: 'touch' })
    target.dispatchEvent(event)
  }

  // Regression: on touch, `pointerDownOutside` is deferred to the next `click`.
  // When the outside tap turns into a scroll or drag no `click` follows, so the
  // deferred listener stays armed. The next tap INSIDE the layer (or a nested
  // layer above it) must drop that stale listener instead of letting its own
  // `click` dismiss the layer. Mirrors radix-ui/primitives#2171.
  it('should not dismiss on the next tap inside a nested layer', async () => {
    const wrapper = mount(defineComponent({
      setup() {
        return () => h('div', [
          h(DismissableLayerPrimitive, { 'data-testid': 'outer' }, () => 'Outer'),
          h(DismissableLayerPrimitive, { 'data-testid': 'inner' }, () => [
            h('button', { 'data-testid': 'inner-button' }, 'Inner'),
          ]),
        ])
      },
    }), { attachTo: document.body })
    await sleep(1)

    const outer = wrapper.findComponent('[data-testid="outer"]') as VueWrapper
    const innerButton = wrapper.find('[data-testid="inner-button"]').element

    // Outside touch that is cancelled: no `click` follows the `pointerdown`.
    touchPointerDown(document.body)
    await sleep(1)

    // Next tap lands inside the nested layer.
    touchPointerDown(innerButton)
    await fireEvent.click(innerButton)
    await sleep(1)

    expect(outer.emitted('pointerDownOutside')).toBeUndefined()
    expect(outer.emitted('dismiss')).toBeUndefined()

    // A completed tap outside still dismisses the outer layer.
    touchPointerDown(document.body)
    await fireEvent.click(document.body)
    await sleep(1)

    expect(outer.emitted('pointerDownOutside')?.length).toBe(1)
    expect(outer.emitted('dismiss')?.length).toBe(1)

    wrapper.unmount()
  })

  it('should not dismiss on the next tap inside the layer itself', async () => {
    const wrapper = mount(DismissableLayerPrimitive, {
      attachTo: document.body,
      slots: { default: () => h('button', { 'data-testid': 'inside' }, 'Inside') },
    })
    await sleep(1)

    const inside = wrapper.find('[data-testid="inside"]').element

    touchPointerDown(document.body)
    await sleep(1)

    touchPointerDown(inside)
    await fireEvent.click(inside)
    await sleep(1)

    expect(wrapper.emitted('pointerDownOutside')).toBeUndefined()
    expect(wrapper.emitted('dismiss')).toBeUndefined()

    wrapper.unmount()
  })
})

// #3360: iOS WebKit fires a tap's compatibility mouse events in a later task than its
// pointer events, and its `mousedown` focuses the tapped button's focusable ancestor.
// That focus move comes before the `click` a touch `pointerDownOutside` waits for, so
// it is held back until the press ends, keeping the order a mouse press produces.
describe('given a DismissableLayer and a focus move during a press outside', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  function pointerEvent(type: string, pointerType: string) {
    // jsdom has no `PointerEvent`; see `touchPointerDown` above.
    const event = new MouseEvent(type, { bubbles: true })
    Object.defineProperty(event, 'pointerType', { value: pointerType })
    return event
  }

  async function setup() {
    const events: string[] = []
    const record = (name: string) => (event: CustomEvent<{ originalEvent: Event }>) =>
      events.push(`${name}:${event.detail.originalEvent.type}`)
    const wrapper = mount(defineComponent({
      setup() {
        return () => h('div', [
          h('div', { 'data-testid': 'container', 'tabindex': '-1' }, [
            h('button', { 'data-testid': 'outside' }, 'Outside'),
          ]),
          h(DismissableLayerPrimitive, {
            onPointerDownOutside: record('pointerDownOutside'),
            onFocusOutside: record('focusOutside'),
            onDismiss: () => events.push('dismiss'),
          }, () => h('button', { 'data-testid': 'inside' }, 'Inside')),
        ])
      },
    }), { attachTo: document.body })
    await sleep(1)
    ;(wrapper.find('[data-testid="inside"]').element as HTMLElement).focus()
    await sleep(1)
    const get = (id: string) => wrapper.find(`[data-testid="${id}"]`).element as HTMLElement
    return { events, wrapper, outside: get('outside'), container: get('container') }
  }

  it('handles the focus move after the touch press it belongs to, on its click', async () => {
    const { events, wrapper, outside, container } = await setup()

    outside.dispatchEvent(pointerEvent('pointerdown', 'touch'))
    outside.dispatchEvent(pointerEvent('pointerup', 'touch'))
    await sleep(1)
    // WebKit: `mousedown` focuses the button's focusable ancestor.
    container.focus()
    await sleep(1)
    expect(events).toEqual([])

    await fireEvent.click(outside)
    await sleep(1)
    expect(events).toEqual(['pointerDownOutside:pointerdown', 'focusOutside:focusin', 'dismiss', 'dismiss'])

    wrapper.unmount()
  })

  it('handles the focus move once a touch press is cancelled instead of clicked', async () => {
    const { events, wrapper, outside, container } = await setup()

    outside.dispatchEvent(pointerEvent('pointerdown', 'touch'))
    container.focus()
    await sleep(1)
    expect(events).toEqual([])

    outside.dispatchEvent(pointerEvent('pointercancel', 'touch'))
    await sleep(1)
    expect(events).toEqual(['focusOutside:focusin', 'dismiss'])

    wrapper.unmount()
  })

  it('handles the focus move once the press is clicked even if the click stops propagating', async () => {
    const { events, wrapper, outside, container } = await setup()
    outside.addEventListener('click', event => event.stopPropagation())

    outside.dispatchEvent(pointerEvent('pointerdown', 'touch'))
    container.focus()
    await sleep(1)
    expect(events).toEqual([])

    await fireEvent.click(outside)
    await sleep(1)
    expect(events).toEqual(['focusOutside:focusin', 'dismiss'])

    wrapper.unmount()
  })

  it('keeps no click listener from a cancelled touch press', async () => {
    const { wrapper, outside } = await setup()
    const captureClickListeners = new Set<unknown>()
    const add = vi.spyOn(document, 'addEventListener').mockImplementation(function (this: Document, type, listener, options) {
      if (type === 'click' && options === true)
        captureClickListeners.add(listener)
      return EventTarget.prototype.addEventListener.call(this, type, listener, options)
    })
    const remove = vi.spyOn(document, 'removeEventListener').mockImplementation(function (this: Document, type, listener, options) {
      if (type === 'click' && options === true)
        captureClickListeners.delete(listener)
      return EventTarget.prototype.removeEventListener.call(this, type, listener, options)
    })
    onTestFinished(() => {
      add.mockRestore()
      remove.mockRestore()
    })

    for (let i = 0; i < 3; i++) {
      outside.dispatchEvent(pointerEvent('pointerdown', 'touch'))
      outside.dispatchEvent(pointerEvent('pointercancel', 'touch'))
    }
    expect(captureClickListeners.size).toBe(0)

    outside.dispatchEvent(pointerEvent('pointerdown', 'touch'))
    expect(captureClickListeners.size).toBe(1)
    wrapper.unmount()
    expect(captureClickListeners.size).toBe(0)
  })

  it('handles the focus move before the next press when the last one never ended', async () => {
    const { events, wrapper, outside, container } = await setup()

    outside.dispatchEvent(pointerEvent('pointerdown', 'touch'))
    container.focus()
    await sleep(1)
    expect(events).toEqual([])

    document.body.dispatchEvent(pointerEvent('pointerdown', 'mouse'))
    await sleep(1)
    expect(events.slice(0, 2)).toEqual(['focusOutside:focusin', 'dismiss'])

    wrapper.unmount()
  })

  it('handles the focus move of a mouse press right away, as before', async () => {
    const { events, wrapper, outside, container } = await setup()

    outside.dispatchEvent(pointerEvent('pointerdown', 'mouse'))
    container.focus()
    await sleep(1)
    expect(events).toEqual(['pointerDownOutside:pointerdown', 'dismiss', 'focusOutside:focusin', 'dismiss'])

    wrapper.unmount()
  })

  it('handles a focus move outside right away when no press is in flight', async () => {
    const { events, wrapper, container } = await setup()

    container.focus()
    await sleep(1)
    expect(events).toEqual(['focusOutside:focusin', 'dismiss'])

    wrapper.unmount()
  })
})

describe('given a mounted DismissableLayer toggling disableOutsidePointerEvents', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    document.body.style.pointerEvents = ''
  })

  // Regression: with `unmountOnHide: false` the layer stays mounted while
  // `disableOutsidePointerEvents` toggles `true` -> `false`. The body pointer-events
  // must be restored even though the component is never unmounted.
  it('should restore body pointer-events when toggled off while staying mounted', async () => {
    const wrapper = mount(DismissableLayerPrimitive, {
      attachTo: document.body,
      props: { disableOutsidePointerEvents: true },
    })
    await nextTick()

    expect(document.body.style.pointerEvents).toBe('none')

    await wrapper.setProps({ disableOutsidePointerEvents: false })
    await nextTick()

    expect(document.body.style.pointerEvents).toBe('')
  })

  it('should keep body locked while another layer still disables pointer events', async () => {
    const first = mount(DismissableLayerPrimitive, {
      attachTo: document.body,
      props: { disableOutsidePointerEvents: true },
    })
    const second = mount(DismissableLayerPrimitive, {
      attachTo: document.body,
      props: { disableOutsidePointerEvents: true },
    })
    await nextTick()

    expect(document.body.style.pointerEvents).toBe('none')

    // Close the second (topmost) layer without unmounting it.
    await second.setProps({ disableOutsidePointerEvents: false })
    await nextTick()

    // First layer is still open, so the body stays locked.
    expect(document.body.style.pointerEvents).toBe('none')

    await first.setProps({ disableOutsidePointerEvents: false })
    await nextTick()

    expect(document.body.style.pointerEvents).toBe('')
  })
})

describe('given a not-present DismissableLayer (e.g. unmountOnHide hidden)', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  // Regression: a layer kept mounted while hidden (`present: false`) is out of
  // the layer stack, so its `index` is `-1`. With no visible layer present,
  // `-1 === size - 1` would otherwise make it look like the highest layer and
  // emit `escapeKeyDown` / `dismiss` for a dialog that is already closed.
  it('should not emit escapeKeyDown or dismiss on Escape while not present', async () => {
    const wrapper = mount(DismissableLayerPrimitive, {
      attachTo: document.body,
      props: { present: false },
    })
    await nextTick()

    await fireEvent.keyDown(document, { key: 'Escape' })
    await nextTick()

    expect(wrapper.emitted('escapeKeyDown')).toBeUndefined()
    expect(wrapper.emitted('dismiss')).toBeUndefined()
  })

  // Regression: on touch, `pointerDownOutside` is deferred to the `click` event.
  // A layer listening while not present captures the `pointerdown` of the tap that
  // opens it, and dismisses itself when that tap's `click` arrives.
  it('should not dismiss on the tap that made it present', async () => {
    // jsdom has no `PointerEvent`, so `fireEvent.pointerDown` loses `pointerType`
    // and would take the mouse path instead of the deferred touch one.
    function touchPointerDown() {
      const event = new MouseEvent('pointerdown', { bubbles: true })
      Object.defineProperty(event, 'pointerType', { value: 'touch' })
      document.body.dispatchEvent(event)
    }

    const wrapper = mount(DismissableLayerPrimitive, {
      attachTo: document.body,
      props: { present: false },
    })
    await sleep(1)

    touchPointerDown()
    await wrapper.setProps({ present: true })
    await sleep(1)
    await fireEvent.click(document.body)
    await sleep(1)

    expect(wrapper.emitted('pointerDownOutside')).toBeUndefined()
    expect(wrapper.emitted('dismiss')).toBeUndefined()

    // a later tap outside still dismisses it
    touchPointerDown()
    await fireEvent.click(document.body)
    await sleep(1)

    expect(wrapper.emitted('pointerDownOutside')?.length).toBe(1)
    expect(wrapper.emitted('dismiss')?.length).toBe(1)
  })

  it('should emit escapeKeyDown and dismiss on Escape once present', async () => {
    const wrapper = mount(DismissableLayerPrimitive, {
      attachTo: document.body,
      props: { present: true },
    })
    await nextTick()

    await fireEvent.keyDown(document, { key: 'Escape' })
    await nextTick()

    expect(wrapper.emitted('escapeKeyDown')?.length).toBe(1)
    expect(wrapper.emitted('dismiss')?.length).toBe(1)
  })
})

describe('given a DismissableLayer rendered inside an iframe (#2949)', () => {
  function mountInIframe(disableOutsidePointerEvents = false) {
    const iframe = document.createElement('iframe')
    document.body.appendChild(iframe)
    const iframeDocument = iframe.contentDocument!
    const outside = iframeDocument.createElement('button')
    iframeDocument.body.appendChild(outside)
    const container = iframeDocument.createElement('div')
    iframeDocument.body.appendChild(container)

    const wrapper = mount(DismissableLayerPrimitive, {
      attachTo: container,
      props: { disableOutsidePointerEvents },
      slots: { default: () => h('button', { id: 'inside' }, 'Inside') },
    })
    onTestFinished(() => {
      wrapper.unmount()
      iframe.remove()
    })
    const inside = iframeDocument.getElementById('inside')!
    return { wrapper, iframeDocument, inside, outside }
  }

  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('dismisses the top layer of the window that received Escape', async () => {
    const main = mount(DismissableLayerPrimitive, { attachTo: document.body })
    onTestFinished(() => main.unmount())
    const { wrapper, iframeDocument } = mountInIframe()
    await nextTick()

    await fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(main.emitted('dismiss')).toHaveLength(1)
    expect(wrapper.emitted('dismiss')).toBeUndefined()

    await fireEvent.keyDown(iframeDocument.body, { key: 'Escape' })
    expect(wrapper.emitted('dismiss')).toHaveLength(1)
    expect(main.emitted('dismiss')).toHaveLength(1)
  })

  it('keeps the main document interactive when the iframe blocks outside pointers', async () => {
    const main = mount(DismissableLayerPrimitive, { attachTo: document.body })
    onTestFinished(() => main.unmount())
    const { iframeDocument } = mountInIframe(true)
    await sleep(1)

    expect(iframeDocument.body.style.pointerEvents).toBe('none')
    expect(document.body.style.pointerEvents).toBe('')
    expect((main.element as HTMLElement).style.pointerEvents).toBe('')
    await fireEvent.pointerDown(document.body)
    await nextTick()
    expect(main.emitted('dismiss')).toHaveLength(1)
  })

  it('should dismiss on pointerdown outside within the iframe', async () => {
    const { wrapper, outside } = mountInIframe()
    await sleep(1)

    await fireEvent.pointerDown(outside)
    await sleep(1)

    expect(wrapper.emitted('pointerDownOutside')?.length).toBe(1)
    expect(wrapper.emitted('dismiss')?.length).toBe(1)
  })

  it('should not dismiss on pointerdown inside the layer', async () => {
    const { wrapper, inside } = mountInIframe()
    await sleep(1)

    await fireEvent.pointerDown(inside)
    await sleep(1)

    expect(wrapper.emitted('pointerDownOutside')).toBeUndefined()
    expect(wrapper.emitted('dismiss')).toBeUndefined()
  })

  it('should dismiss when focus moves outside within the iframe', async () => {
    const { wrapper, inside, outside } = mountInIframe()
    inside.focus()
    await sleep(1)

    outside.focus()
    await sleep(1)

    expect(wrapper.emitted('focusOutside')?.length).toBe(1)
    expect(wrapper.emitted('dismiss')?.length).toBe(1)
  })

  it('should dismiss on Escape pressed within the iframe', async () => {
    const { wrapper, iframeDocument } = mountInIframe()
    await nextTick()

    await fireEvent.keyDown(iframeDocument.body, { key: 'Escape' })
    await nextTick()

    expect(wrapper.emitted('escapeKeyDown')?.length).toBe(1)
    expect(wrapper.emitted('dismiss')?.length).toBe(1)
  })
})

describe('given a layer that comes back while it is still exiting', () => {
  it('lets the reopened layer, now on top, take pointer events and not the one below', async () => {
    const bExiting = ref(false)
    const showC = ref(false)
    const wrapper = mount(defineComponent({
      setup() {
        return () => [
          h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'exiting': bExiting.value, 'data-testid': 'b' } as any, () => 'B'),
          showC.value ? h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'data-testid': 'c' }, () => 'C') : null,
        ]
      },
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())
    await nextTick()

    // B animates out, C opens, then B reopens before it unmounts: the stack is [C, B].
    bExiting.value = true
    await nextTick()
    showC.value = true
    await nextTick()
    bExiting.value = false
    await nextTick()

    const b = wrapper.find<HTMLElement>('[data-testid="b"]').element
    const c = wrapper.find<HTMLElement>('[data-testid="c"]').element
    expect(document.body.style.pointerEvents).toBe('none')
    expect(b.style.pointerEvents).toBe('auto')
    expect(c.style.pointerEvents).toBe('none')
  })
})

describe('createTriggerPressTracker', () => {
  function setupTrigger(onRelease?: () => void) {
    const { trackTriggerPress, isTriggerPressInFlight, endTriggerPress } = createTriggerPressTracker()
    const trigger = document.createElement('button')
    const icon = document.createElement('span')
    trigger.append(icon)
    const sibling = document.createElement('button')
    document.body.append(trigger, sibling)
    trigger.addEventListener('pointerdown', event => trackTriggerPress(event, onRelease))
    return { trigger, icon, sibling, isTriggerPressInFlight, endTriggerPress, cleanup: () => {
      trigger.remove()
      sibling.remove()
    } }
  }

  const nextTask = () => new Promise(resolve => setTimeout(resolve, 0))

  it.each([
    ['the trigger', (els: ReturnType<typeof setupTrigger>) => els.trigger],
    ['an element in the trigger', (els: ReturnType<typeof setupTrigger>) => els.icon],
    ['an element around the trigger', () => document.body],
  ])('releases the press after a click on %s', async (_, getTarget) => {
    const els = setupTrigger()
    try {
      await fireEvent.pointerDown(els.icon, { button: 0, pointerId: 1 })
      expect(els.isTriggerPressInFlight(els.trigger)).toBe(true)

      getTarget(els).click()
      await nextTask()

      expect(els.isTriggerPressInFlight(els.trigger)).toBe(false)
    }
    finally {
      els.cleanup()
    }
  })

  it('keeps the press after a click elsewhere', async () => {
    const els = setupTrigger()
    try {
      await fireEvent.pointerDown(els.trigger, { button: 0, pointerId: 1 })
      els.sibling.click()
      await nextTask()

      expect(els.isTriggerPressInFlight(els.trigger)).toBe(true)
    }
    finally {
      await fireEvent.pointerCancel(els.trigger, { pointerId: 1 })
      els.cleanup()
    }
  })

  it('releases the press after a click anywhere once the trigger is removed', async () => {
    const els = setupTrigger()
    try {
      await fireEvent.pointerDown(els.trigger, { button: 0, pointerId: 1 })
      els.trigger.remove()
      els.sibling.click()
      await nextTask()

      expect(els.isTriggerPressInFlight(els.trigger)).toBe(false)
    }
    finally {
      els.cleanup()
    }
  })

  it('ends the press on a pointercancel of its own pointer only', async () => {
    const els = setupTrigger()
    try {
      await fireEvent.pointerDown(els.trigger, { button: 0, pointerId: 1 })
      await fireEvent.pointerCancel(els.sibling, { pointerId: 2 })
      await nextTask()
      expect(els.isTriggerPressInFlight(els.trigger)).toBe(true)

      await fireEvent.pointerCancel(els.trigger, { pointerId: 1 })
      await nextTask()
      expect(els.isTriggerPressInFlight(els.trigger)).toBe(false)
    }
    finally {
      els.cleanup()
    }
  })

  it('ends the press on a later press of a primary pointer only', async () => {
    const els = setupTrigger()
    try {
      await fireEvent.pointerDown(els.trigger, { button: 0, pointerId: 1, isPrimary: true })
      // A second finger while the first one still holds the trigger.
      await fireEvent.pointerDown(els.sibling, { button: 0, pointerId: 2, isPrimary: false })
      expect(els.isTriggerPressInFlight(els.trigger)).toBe(true)

      await fireEvent.pointerDown(els.sibling, { button: 0, pointerId: 3, isPrimary: true })
      expect(els.isTriggerPressInFlight(els.trigger)).toBe(false)
    }
    finally {
      els.cleanup()
    }
  })

  it('keeps the press when a second pointer also presses the trigger and is cancelled', async () => {
    const els = setupTrigger()
    try {
      await fireEvent.pointerDown(els.trigger, { button: 0, pointerId: 1, isPrimary: true })
      await fireEvent.pointerDown(els.trigger, { button: 0, pointerId: 2, isPrimary: false })
      await fireEvent.pointerCancel(els.trigger, { pointerId: 2 })
      await nextTask()

      expect(els.isTriggerPressInFlight(els.trigger)).toBe(true)
    }
    finally {
      await fireEvent.pointerCancel(els.trigger, { pointerId: 1 })
      els.cleanup()
    }
  })

  it('keeps the press after another pointer\'s click around the trigger', async () => {
    const els = setupTrigger()
    const click = (pointerId: number) => fireEvent(document.body, new PointerEvent('click', { bubbles: true, pointerId }))
    try {
      await fireEvent.pointerDown(els.trigger, { button: 0, pointerId: 1, isPrimary: true })
      await click(2)
      await nextTask()
      expect(els.isTriggerPressInFlight(els.trigger)).toBe(true)

      await click(1)
      await nextTask()
      expect(els.isTriggerPressInFlight(els.trigger)).toBe(false)
    }
    finally {
      els.cleanup()
    }
  })

  it('ends the press being tracked with endTriggerPress', async () => {
    const onRelease = vi.fn()
    const els = setupTrigger(onRelease)
    try {
      await fireEvent.pointerDown(els.trigger, { button: 0, pointerId: 1 })
      els.endTriggerPress()

      expect(els.isTriggerPressInFlight(els.trigger)).toBe(false)
      expect(onRelease).toHaveBeenCalledOnce()
    }
    finally {
      els.cleanup()
    }
  })
})
