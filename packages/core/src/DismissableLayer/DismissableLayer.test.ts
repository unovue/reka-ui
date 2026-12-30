import type { DOMWrapper, VueWrapper } from '@vue/test-utils'
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { fireEvent } from '@testing-library/vue'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { createShadowHost } from '@/shared/test/shadowDom'
import { resetBodyScrollLock, useBodyScrollLock } from '@/shared/useBodyScrollLock'
import { sleep } from '@/test'
import { DismissableLayerBranch, DismissableLayer as DismissableLayerPrimitive } from '.'
import { branches, layerElements, resetLayerStack } from './layerStack'
import DismissableLayer from './story/_DismissableLayer.vue'
import { isLayerExist } from './utils'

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
    resetLayerStack()
  })

  it('should leave the branch registry empty after unmounting', async () => {
    const wrapper = mount(DismissableLayerBranch, { attachTo: document.body })
    await nextTick()
    const branch = wrapper.element
    expect(branches.includes(branch)).toBe(true)
    expect(branches.length).toBe(1)

    wrapper.unmount()
    await nextTick()
    expect(branches.includes(branch)).toBe(false)
    expect(branches.length).toBe(0)
  })
})

describe('given unmounted DismissableLayers with disableOutsidePointerEvents (#3465)', () => {
  setFlagsFromString('--expose-gc')
  const gc = runInNewContext('gc') as () => void

  async function mountAndUnmount(disableOutsidePointerEvents: boolean) {
    const wrapper = mount(DismissableLayerPrimitive, { props: { disableOutsidePointerEvents }, attachTo: document.body })
    await nextTick()
    const layer = new WeakRef(wrapper.element)
    wrapper.unmount()
    await nextTick()
    return layer
  }

  // jsdom keeps the element whose computed style was read last (a bare `<div>` that
  // never met a layer is kept the same way), and mounting the backdrop reads the
  // layer's. Read another element's style so that only the layer's own references count.
  function releaseComputedStyle() {
    const other = document.createElement('span')
    document.body.append(other)
    void getComputedStyle(other).position
    other.remove()
  }

  it.each([true, false])('should let the layer elements be garbage collected (disableOutsidePointerEvents=%s)', async (disableOutsidePointerEvents) => {
    const layers: WeakRef<Element>[] = []
    for (let i = 0; i < 5; i++)
      layers.push(await mountAndUnmount(disableOutsidePointerEvents))
    releaseComputedStyle()
    await sleep(1)
    gc()

    expect(layers.filter(layer => layer.deref())).toHaveLength(0)
  })
})

/** Every internal backdrop currently in the document, in DOM order. */
function backdrops() {
  return [...document.querySelectorAll<HTMLElement>('[data-reka-internal-backdrop]')]
}

/** The internal backdrop that sits right below the layer with `testId`. */
function backdropOf(testId: string) {
  const layer = document.querySelector(`[data-testid="${testId}"]`)
  const previous = layer?.previousElementSibling
  return previous?.hasAttribute('data-reka-internal-backdrop') ? previous as HTMLElement : null
}

describe('nested layers with disableOutsidePointerEvents (#2674, #2822)', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    document.body.style.pointerEvents = ''
    resetLayerStack()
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

  it('should mount one backdrop right below each modal layer and never touch body pointer-events', async () => {
    const { wrapper, innerOpen } = mountNested()
    await sleep(1)
    expect(backdrops()).toHaveLength(1)
    expect(backdropOf('outer')).not.toBeNull()
    expect(document.body.style.pointerEvents).toBe('')

    innerOpen.value = true
    await sleep(1)
    expect(backdrops()).toHaveLength(2)
    expect(backdropOf('inner')).not.toBeNull()
    expect(document.body.style.pointerEvents).toBe('')

    innerOpen.value = false
    await sleep(1)
    expect(backdrops()).toHaveLength(1)
    expect(backdropOf('outer')).not.toBeNull()
    expect(document.body.style.pointerEvents).toBe('')

    wrapper.unmount()
    expect(backdrops()).toHaveLength(0)
  })

  it('should remove only the nested backdrop when the nested layer toggles disableOutsidePointerEvents to false', async () => {
    const { wrapper, innerOpen, innerDisable } = mountNested()
    innerOpen.value = true
    await sleep(1)
    expect(backdrops()).toHaveLength(2)

    // Toggle the prop off without unmounting (a modal Menu closing)
    innerDisable.value = false
    await sleep(1)
    expect(backdropOf('inner')).toBeNull()
    expect(backdropOf('outer')).not.toBeNull()

    innerOpen.value = false
    await sleep(1)
    expect(backdrops()).toHaveLength(1)

    wrapper.unmount()
  })

  it('should remove and re-mount the backdrop as the only layer toggles disableOutsidePointerEvents', async () => {
    const disable = ref(true)
    const wrapper = mount(defineComponent({
      setup() {
        return () => h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': disable.value, 'data-testid': 'only' }, () => 'Only')
      },
    }), { attachTo: document.body })

    await sleep(1)
    expect(backdropOf('only')).not.toBeNull()

    disable.value = false
    await sleep(1)
    expect(backdrops()).toHaveLength(0)

    disable.value = true
    await sleep(1)
    expect(backdropOf('only')).not.toBeNull()
    expect(backdrops()).toHaveLength(1)

    wrapper.unmount()
    expect(backdrops()).toHaveLength(0)
  })

  it('should dismiss only the top modal layer on a press on its backdrop', async () => {
    const outerDismiss = vi.fn()
    const innerDismiss = vi.fn()
    const wrapper = mount(defineComponent({
      setup() {
        return () => h('div', [
          h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'data-testid': 'outer', 'onDismiss': outerDismiss }, () => 'Outer'),
          h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'data-testid': 'inner', 'onDismiss': innerDismiss }, () => 'Inner'),
        ])
      },
    }), { attachTo: document.body })
    await sleep(1)

    await fireEvent.pointerDown(backdropOf('inner')!)
    await sleep(1)
    expect(innerDismiss).toHaveBeenCalledWith(expect.objectContaining({ reason: 'outside-press' }))
    expect(outerDismiss).not.toHaveBeenCalled()

    wrapper.unmount()
  })
})

describe('sibling layers with disableOutsidePointerEvents', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    document.body.style.pointerEvents = ''
    // Module-level manager state: keep this suite order-independent even if a
    // failing test skipped its unmounts.
    resetLayerStack()
  })

  // The older disabling layer leaves the stack while a newer sibling is still
  // present: the #2784 scenario (a closing animated Popover whose layer
  // unmounts after a Dialog has already opened).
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

  it('should keep the newer layer\'s backdrop after the older layer unmounts', async () => {
    const { wrapper, popoverOpen, dialogOpen } = mountSiblings()
    await sleep(1)
    expect(backdropOf('popover')).not.toBeNull()

    dialogOpen.value = true
    await sleep(1)
    expect(backdrops()).toHaveLength(2)

    popoverOpen.value = false
    await sleep(1)
    expect(backdrops()).toHaveLength(1)
    expect(backdropOf('dialog')).not.toBeNull()

    dialogOpen.value = false
    await sleep(1)
    expect(backdrops()).toHaveLength(0)
    expect(document.body.style.pointerEvents).toBe('')

    wrapper.unmount()
  })

  it('should hand off the backdrop when both change in the same tick', async () => {
    const { wrapper, popoverOpen, dialogOpen } = mountSiblings()
    await sleep(1)

    popoverOpen.value = false
    dialogOpen.value = true
    await sleep(1)
    expect(backdrops()).toHaveLength(1)
    expect(backdropOf('dialog')).not.toBeNull()

    dialogOpen.value = false
    await sleep(1)
    expect(backdrops()).toHaveLength(0)

    wrapper.unmount()
  })
})

describe('scroll locks and modal layers are independent (#2784, #2867, #2822)', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    document.body.style.pointerEvents = ''
    resetLayerStack()
    resetBodyScrollLock()
  })

  // Mimics a modal content that holds a page scroll lock while mounted.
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
            ? h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'data-testid': 'dialog' }, () => 'dialog')
            : null,
        ])
      },
    }), { attachTo: document.body })

    return { wrapper, lockOpen, layerOpen }
  }

  const isScrollLocked = () => getComputedStyle(document.body).overflowY === 'hidden'

  it.each([
    ['the lock', 'the layer'],
    ['the layer', 'the lock'],
  ] as const)('should restore the page once %s and then %s release', async (first, _then) => {
    const { wrapper, lockOpen, layerOpen } = mountLockAndLayer()
    lockOpen.value = true
    layerOpen.value = true
    // the scroll lock applies a macrotask after the flush, which can outlast a fixed sleep under load
    await vi.waitFor(() => expect(isScrollLocked()).toBe(true))
    expect(backdrops()).toHaveLength(1)

    if (first === 'the lock')
      lockOpen.value = false
    else
      layerOpen.value = false
    await vi.waitFor(() => {
      expect(isScrollLocked()).toBe(first !== 'the lock')
      expect(backdrops()).toHaveLength(first === 'the lock' ? 1 : 0)
    })

    lockOpen.value = false
    layerOpen.value = false
    await vi.waitFor(() => {
      expect(isScrollLocked()).toBe(false)
      expect(backdrops()).toHaveLength(0)
    })
    expect(document.body.style.pointerEvents).toBe('')

    wrapper.unmount()
  })

  it('should preserve a page-defined body pointer-events value through the whole cycle', async () => {
    document.body.style.pointerEvents = 'auto'
    const { wrapper, lockOpen, layerOpen } = mountLockAndLayer()
    lockOpen.value = true
    layerOpen.value = true
    await vi.waitFor(() => expect(isScrollLocked()).toBe(true))
    expect(document.body.style.pointerEvents).toBe('auto')

    lockOpen.value = false
    layerOpen.value = false
    await vi.waitFor(() => expect(isScrollLocked()).toBe(false))
    expect(document.body.style.pointerEvents).toBe('auto')

    wrapper.unmount()
  })
})

describe('given a DismissableLayer inside a positioned popper wrapper', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    resetLayerStack()
  })

  it('should mount the backdrop next to the wrapper, not inside it, and cut the cutout element out', async () => {
    const cutout = document.createElement('button')
    document.body.append(cutout)
    const wrapper = mount(defineComponent({
      setup() {
        return () => h('div', { 'data-reka-popper-content-wrapper': '', 'style': 'transform: translate(10px, 10px)' }, [
          h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'backdropCutout': cutout, 'data-testid': 'content' }, () => 'Content'),
        ])
      },
    }), { attachTo: document.body })
    await sleep(1)

    const popperWrapper = document.querySelector('[data-reka-popper-content-wrapper]')!
    const [backdrop] = backdrops()
    expect(backdrop.nextElementSibling).toBe(popperWrapper)
    expect(backdrop.style.position).toBe('fixed')
    expect(backdrop.getAttribute('role')).toBe('presentation')
    expect(backdrop.style.clipPath).toContain('polygon(')

    wrapper.unmount()
    expect(backdrops()).toHaveLength(0)
  })

  it('should keep the cutout in place as the cutout or the viewport resizes, and stop tracking on unmount', async () => {
    const observers: { callback: () => void, disconnect: ReturnType<typeof vi.fn> }[] = []
    vi.stubGlobal('ResizeObserver', class {
      disconnect = vi.fn()
      constructor(public callback: () => void) {
        observers.push(this)
      }

      observe() {}
    })
    onTestFinished(() => { vi.unstubAllGlobals() })

    const cutout = document.createElement('button')
    document.body.append(cutout)
    let rect = { left: 10, top: 20, right: 110, bottom: 60 }
    vi.spyOn(cutout, 'getBoundingClientRect').mockImplementation(() => ({ ...rect }) as DOMRect)

    const wrapper = mount(defineComponent({
      setup: () => () => h(DismissableLayerPrimitive, { disableOutsidePointerEvents: true, backdropCutout: cutout }, () => 'Content'),
    }), { attachTo: document.body })
    await sleep(1)

    const [backdrop] = backdrops()
    expect(backdrop.style.clipPath).toContain('10px 20px')

    rect = { left: 30, top: 40, right: 130, bottom: 80 }
    observers[0].callback()
    expect(backdrop.style.clipPath).toContain('30px 40px')

    rect = { left: 50, top: 60, right: 150, bottom: 100 }
    window.dispatchEvent(new Event('resize'))
    expect(backdrop.style.clipPath).toContain('50px 60px')

    wrapper.unmount()
    expect(observers[0].disconnect).toHaveBeenCalled()
    rect = { left: 70, top: 80, right: 170, bottom: 120 }
    window.dispatchEvent(new Event('resize'))
    expect(backdrop.style.clipPath).toContain('50px 60px')
  })

  it('should give the backdrop the z-index of the layer, or of the popper wrapper', async () => {
    const wrapper = mount(defineComponent({
      setup() {
        return () => [
          h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'style': 'position: fixed; z-index: 30', 'data-testid': 'fixed' }, () => 'Fixed'),
          h('div', { 'data-reka-popper-content-wrapper': '', 'style': 'position: fixed' }, [
            h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'style': 'z-index: 50', 'data-testid': 'popper' }, () => 'Popper'),
          ]),
        ]
      },
    }), { attachTo: document.body })
    await sleep(1)

    const zIndexes = backdrops().map(el => el.style.zIndex)
    expect(zIndexes).toEqual(['30', '50'])
    wrapper.unmount()
  })

  it('should read the anchor\'s computed style once, and still lift a static anchor above the backdrop', async () => {
    const getComputedStyle = vi.spyOn(window, 'getComputedStyle')
    onTestFinished(() => { getComputedStyle.mockRestore() })
    const wrapper = mount(defineComponent({
      setup() {
        return () => [
          h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'data-testid': 'static' }, () => 'Static'),
          h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'style': 'position: fixed; z-index: 30', 'data-testid': 'fixed' }, () => 'Fixed'),
        ]
      },
    }), { attachTo: document.body })
    await sleep(1)

    const staticLayer = document.querySelector<HTMLElement>('[data-testid="static"]')!
    const fixedLayer = document.querySelector<HTMLElement>('[data-testid="fixed"]')!
    const readsOf = (el: Element) => getComputedStyle.mock.calls.filter(([target]) => target === el).length
    expect(readsOf(staticLayer)).toBe(1)
    expect(readsOf(fixedLayer)).toBe(1)

    expect(backdrops().map(el => el.style.zIndex)).toEqual(['', '30'])
    expect(staticLayer.style.position).toBe('relative')
    expect(fixedLayer.style.position).toBe('fixed')

    wrapper.unmount()
    expect(staticLayer.style.position).toBe('')
    expect(backdrops()).toHaveLength(0)
  })

  it('should mount the backdrop in body, with a hole over the layer, when a transformed ancestor would contain it', async () => {
    const wrapper = mount(defineComponent({
      setup() {
        return () => h('div', { 'data-testid': 'card', 'style': 'transform: translateX(0)' }, [
          h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'style': 'position: fixed; z-index: 50', 'data-testid': 'layer' }, () => 'Content'),
        ])
      },
    }), { attachTo: document.body })
    const layer = document.querySelector<HTMLElement>('[data-testid="layer"]')!
    vi.spyOn(layer, 'getBoundingClientRect').mockReturnValue({ left: 5, top: 6, right: 105, bottom: 106 } as DOMRect)
    await sleep(1)
    window.dispatchEvent(new Event('resize'))

    const [backdrop] = backdrops()
    expect(backdrop.parentElement).toBe(document.body)
    expect(document.querySelector('[data-testid="card"]')!.contains(backdrop)).toBe(false)
    expect(backdrop.style.zIndex).toBe('50')
    expect(backdrop.style.clipPath).toContain('5px 6px')

    wrapper.unmount()
    expect(backdrops()).toHaveLength(0)
  })

  it('should mount the backdrop before a fixed container that wraps the layer (scrollable overlay)', async () => {
    const wrapper = mount(defineComponent({
      setup() {
        return () => h('div', { 'data-testid': 'overlay', 'style': 'position: fixed; inset: 0; overflow-y: auto' }, [
          h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'data-testid': 'content' }, () => 'Content'),
        ])
      },
    }), { attachTo: document.body })
    await sleep(1)

    const [backdrop] = backdrops()
    expect(backdrop.nextElementSibling).toBe(document.querySelector('[data-testid="overlay"]'))

    wrapper.unmount()
    expect(backdrops()).toHaveLength(0)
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
        expect(layer.emitted('dismiss')?.[0][0]).toMatchObject({ reason: 'escape-key' })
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
        const layer = wrapper.findComponent('#layer') as VueWrapper
        const outsideEl = document.getElementById('outside') as HTMLElement
        outsideEl.focus()
        await sleep(1)
        expect(document.body.innerHTML).not.toContain(CLOSE_LABEL)
        expect(layer.emitted('dismiss')?.[0][0]).toMatchObject({ reason: 'focus-outside' })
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
    resetLayerStack()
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
  // deferred dispatch stays pending. The next tap INSIDE the layer (or a nested
  // layer above it) must drop that stale deferral instead of letting its own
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
    resetLayerStack()
  })

  // Regression: with `unmountOnHide: false` the layer stays mounted while
  // `disableOutsidePointerEvents` toggles `true` -> `false`. Its backdrop must
  // go away even though the component is never unmounted.
  it('should remove the backdrop when toggled off while staying mounted', async () => {
    const wrapper = mount(DismissableLayerPrimitive, {
      attachTo: document.body,
      props: { disableOutsidePointerEvents: true },
    })
    await nextTick()
    expect(backdrops()).toHaveLength(1)

    await wrapper.setProps({ disableOutsidePointerEvents: false })
    await nextTick()
    expect(backdrops()).toHaveLength(0)
    expect(document.body.style.pointerEvents).toBe('')
  })

  it('should keep the other layer\'s backdrop while it still disables pointer events', async () => {
    const first = mount(DismissableLayerPrimitive, {
      attachTo: document.body,
      props: { disableOutsidePointerEvents: true },
    })
    const second = mount(DismissableLayerPrimitive, {
      attachTo: document.body,
      props: { disableOutsidePointerEvents: true },
    })
    await nextTick()
    expect(backdrops()).toHaveLength(2)

    // Close the second (topmost) layer without unmounting it.
    await second.setProps({ disableOutsidePointerEvents: false })
    await nextTick()
    expect(backdrops()).toHaveLength(1)
    expect(backdrops()[0].nextElementSibling).toBe(first.element)

    await first.setProps({ disableOutsidePointerEvents: false })
    await nextTick()
    expect(backdrops()).toHaveLength(0)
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
    await sleep(1) // let the freshly-registered subscriber arm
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
    expect(wrapper.emitted('dismiss')?.[0][0]).toMatchObject({
      reason: 'outside-press',
      event: wrapper.emitted('pointerDownOutside')?.[0][0],
    })

    wrapper.unmount()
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
    expect(wrapper.emitted('dismiss')?.[0][0]).toMatchObject({
      reason: 'escape-key',
      event: wrapper.emitted('escapeKeyDown')?.[0][0],
    })
  })
})

describe('nested layers inside a shadow root', () => {
  beforeEach(() => {
    resetLayerStack()
    document.body.innerHTML = ''
  })

  function pointerDown(target: EventTarget) {
    // `composed` so the event reaches the shared document listener from inside
    // the shadow root (jsdom has no `PointerEvent`; a plain mouse path is fine).
    target.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }))
  }

  // Regression: layer order used to come from a document-wide
  // `querySelectorAll('[data-dismissable-layer]')`, which does not pierce shadow
  // roots. Two layers inside one shadow root both indexed `-1`, so a pointerdown
  // inside the child layer was treated as outside its parent and dismissed it.
  it('should treat a pointerdown inside the child layer as inside the parent, and dismiss only the top layer on outside', async () => {
    const { shadowRoot, mountTarget, cleanup } = createShadowHost()
    const childOpen = ref(false)
    const onParentDismiss = vi.fn()
    const onChildDismiss = vi.fn()

    const wrapper = mount(defineComponent({
      setup() {
        return () => h('div', [
          h(DismissableLayerPrimitive, { onDismiss: onParentDismiss }, () => 'Parent'),
          childOpen.value
            ? h(DismissableLayerPrimitive, { disableOutsidePointerEvents: true, onDismiss: onChildDismiss }, () => [
                h('button', { 'data-testid': 'child-button' }, 'Child'),
              ])
            : null,
        ])
      },
    }), { attachTo: mountTarget })
    await sleep(1)
    childOpen.value = true
    // Flush the render first: the child's outside subscriber arms on a macrotask
    // scheduled during setup, which would otherwise be queued *after* a `sleep`
    // started on this line and leave the first pointerdown below unarmed.
    await nextTick()
    await sleep(1) // child registered above the parent; its subscriber is armed

    // Neither layer is reachable through the document.
    expect(document.querySelectorAll('[data-dismissable-layer]')).toHaveLength(0)
    expect(shadowRoot.querySelectorAll('[data-dismissable-layer]')).toHaveLength(2)
    const childButton = shadowRoot.querySelector('[data-testid="child-button"]') as HTMLElement

    pointerDown(childButton)
    await sleep(1)
    expect(onParentDismiss).not.toHaveBeenCalled()
    expect(onChildDismiss).not.toHaveBeenCalled()

    // Outside both: only the top (child) layer dismisses; the child disables
    // outside pointer events, so the parent's are off and it stays put.
    const outside = document.createElement('div')
    document.body.appendChild(outside)
    pointerDown(outside)
    await sleep(1)
    expect(onChildDismiss).toHaveBeenCalledOnce()
    expect(onParentDismiss).not.toHaveBeenCalled()

    wrapper.unmount()
    cleanup()
  })
})

describe('stacked layers Escape routing', () => {
  beforeEach(() => {
    resetLayerStack()
    document.body.innerHTML = ''
  })

  it('routes Escape to the top present layer, then falls through after it dismisses', async () => {
    const bottom = mount(DismissableLayerPrimitive, { attachTo: document.body, props: { present: true } })
    const top = mount(DismissableLayerPrimitive, { attachTo: document.body, props: { present: true } })
    await nextTick()

    await fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(top.emitted('escapeKeyDown')?.length).toBe(1)
    expect(bottom.emitted('escapeKeyDown')).toBeUndefined()

    // Top layer closes → leaves the stack; Escape now targets the lower layer.
    top.unmount()
    await nextTick()

    await fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(bottom.emitted('escapeKeyDown')?.length).toBe(1)

    bottom.unmount()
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
    const { wrapper, iframeDocument } = mountInIframe(true)
    await sleep(1)

    // v3 blocks with a backdrop inside the layer's own document
    expect(iframeDocument.querySelector('[data-reka-internal-backdrop]')).not.toBeNull()
    expect(document.querySelector('[data-reka-internal-backdrop]')).toBeNull()
    expect((main.element as HTMLElement).style.pointerEvents).toBe('')
    await fireEvent.pointerDown(document.body)
    await nextTick()
    expect(main.emitted('dismiss')).toHaveLength(1)
    expect(wrapper.emitted('dismiss')).toBeUndefined()
  })

  it('does not complete a touch press of the main document with a click in the iframe', async () => {
    const main = mount(DismissableLayerPrimitive, { attachTo: document.body })
    onTestFinished(() => main.unmount())
    const { outside } = mountInIframe()
    await sleep(1)

    // jsdom has no `PointerEvent`, so `fireEvent.pointerDown` loses `pointerType`.
    const touch = (target: EventTarget) => {
      const event = new MouseEvent('pointerdown', { bubbles: true })
      Object.defineProperty(event, 'pointerType', { value: 'touch' })
      target.dispatchEvent(event)
    }

    // A touch that ends without a click, such as a scroll
    touch(document.body)
    touch(outside)
    await fireEvent.click(outside)
    await sleep(1)
    expect(main.emitted('dismiss')).toBeUndefined()

    touch(document.body)
    await fireEvent.click(document.body)
    await sleep(1)
    expect(main.emitted('dismiss')).toHaveLength(1)
  })

  it('ignores presses and focus in the iframe for a layer of the main document', async () => {
    const main = mount(DismissableLayerPrimitive, { attachTo: document.body })
    onTestFinished(() => main.unmount())
    const { outside } = mountInIframe()
    await sleep(1)

    await fireEvent.pointerDown(outside)
    outside.focus()
    await sleep(1)
    expect(main.emitted('interactOutside')).toBeUndefined()
    expect(main.emitted('dismiss')).toBeUndefined()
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

describe('given a layer that is animating out', () => {
  function mountPair(bExiting: { value: boolean }, showC?: { value: boolean }) {
    const onDismissA = vi.fn()
    const onDismissB = vi.fn()
    const wrapper = mount(defineComponent({
      setup() {
        return () => [
          h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'data-testid': 'a', 'onDismiss': onDismissA }, () => 'A'),
          h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'exiting': bExiting.value, 'data-testid': 'b', 'onDismiss': onDismissB } as any, () => 'B'),
          showC?.value ? h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'data-testid': 'c' }, () => 'C') : null,
        ]
      },
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())
    return { wrapper, onDismissA, onDismissB }
  }

  it('hands Escape to the layer below while it leaves', async () => {
    const bExiting = ref(false)
    const { onDismissA, onDismissB } = mountPair(bExiting)
    await nextTick()

    bExiting.value = true
    await nextTick()
    await fireEvent.keyDown(document.body, { key: 'Escape' })

    expect(onDismissB).not.toHaveBeenCalled()
    expect(onDismissA).toHaveBeenCalledTimes(1)
  })

  it('keeps its backdrop until it is no longer present', async () => {
    const bExiting = ref(false)
    const { wrapper } = mountPair(bExiting)
    await nextTick()
    const backdrops = () => document.querySelectorAll('[data-reka-internal-backdrop]').length
    const before = backdrops()

    bExiting.value = true
    await nextTick()
    expect(backdrops()).toBe(before)

    const a = wrapper.find<HTMLElement>('[data-testid="a"]').element
    expect(a.style.pointerEvents).toBe('auto')
  })

  it('lets the reopened layer, now on top, take pointer events and not the one below', async () => {
    const bExiting = ref(false)
    const showC = ref(false)
    const { wrapper } = mountPair(bExiting, showC)
    await nextTick()

    // B animates out, C opens, then B reopens before it unmounts: the stack is [A, C, B].
    bExiting.value = true
    await nextTick()
    showC.value = true
    await nextTick()
    bExiting.value = false
    await nextTick()

    const b = wrapper.find<HTMLElement>('[data-testid="b"]').element
    const c = wrapper.find<HTMLElement>('[data-testid="c"]').element
    expect(b.style.pointerEvents).toBe('auto')
    expect(c.style.pointerEvents).toBe('none')
  })
})

// A touch press outside is handled on its `click`, but its eligibility is the
// stack's at `pointerdown`. A layer below that leaves (or starts animating out)
// in between must not change which layers that press reaches.
describe('given a touch press outside while the stack changes before its click', () => {
  beforeEach(() => {
    resetLayerStack()
    document.body.innerHTML = ''
  })

  // jsdom has no `PointerEvent`; see `touchPointerDown` above.
  function touchPointerDown(target: EventTarget) {
    const event = new MouseEvent('pointerdown', { bubbles: true })
    Object.defineProperty(event, 'pointerType', { value: 'touch' })
    target.dispatchEvent(event)
  }

  function mountStack(a: { exiting: { value: boolean }, present: { value: boolean } }) {
    const onDismissA = vi.fn()
    const onDismissB = vi.fn()
    const onDismissC = vi.fn()
    const wrapper = mount(defineComponent({
      setup() {
        return () => [
          a.present.value
            ? h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'exiting': a.exiting.value, 'data-testid': 'a', 'onDismiss': onDismissA } as any, () => 'A')
            : null,
          h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'data-testid': 'b', 'onDismiss': onDismissB }, () => 'B'),
          h(DismissableLayerPrimitive, { 'data-testid': 'c', 'onDismiss': onDismissC }, () => 'C'),
        ]
      },
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())
    return { onDismissA, onDismissB, onDismissC }
  }

  it('still dismisses the layers it reached when a layer below starts animating out', async () => {
    const a = { exiting: ref(false), present: ref(true) }
    const { onDismissA, onDismissB, onDismissC } = mountStack(a)
    await sleep(1)

    touchPointerDown(document.body)
    a.exiting.value = true
    await nextTick()
    await fireEvent.click(document.body)
    await sleep(1)

    expect(onDismissA).not.toHaveBeenCalled()
    expect(onDismissB).toHaveBeenCalledTimes(1)
    expect(onDismissC).toHaveBeenCalledTimes(1)
  })

  it('still dismisses the layers it reached when a layer below is removed', async () => {
    const a = { exiting: ref(false), present: ref(true) }
    const { onDismissB, onDismissC } = mountStack(a)
    await sleep(1)

    touchPointerDown(document.body)
    a.present.value = false
    await nextTick()
    await fireEvent.click(document.body)
    await sleep(1)

    expect(onDismissB).toHaveBeenCalledTimes(1)
    expect(onDismissC).toHaveBeenCalledTimes(1)
  })

  it('keeps a layer that was below a modal one at pointerdown open when the modal one leaves', async () => {
    const onDismissLower = vi.fn()
    const onDismissModal = vi.fn()
    const modalExiting = ref(false)
    const wrapper = mount(defineComponent({
      setup() {
        return () => [
          h(DismissableLayerPrimitive, { 'data-testid': 'lower', 'onDismiss': onDismissLower }, () => 'Lower'),
          h(DismissableLayerPrimitive, { 'disableOutsidePointerEvents': true, 'exiting': modalExiting.value, 'data-testid': 'modal', 'onDismiss': onDismissModal } as any, () => 'Modal'),
        ]
      },
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())
    await sleep(1)

    touchPointerDown(document.body)
    modalExiting.value = true
    await nextTick()
    await fireEvent.click(document.body)
    await sleep(1)

    expect(onDismissLower).not.toHaveBeenCalled()
    expect(onDismissModal).not.toHaveBeenCalled()
  })
})

it('does not render the parent again when removing a layer (#613)', async () => {
  const open = ref(true)
  const render = vi.fn(() => open.value ? h(DismissableLayerPrimitive, { disableOutsidePointerEvents: true }) : null)
  const wrapper = mount(defineComponent({ setup: () => render }), { attachTo: document.body })
  onTestFinished(() => wrapper.unmount())
  await nextTick()
  expect(layerElements()).toHaveLength(1)
  render.mockClear()

  open.value = false
  await nextTick()

  expect(layerElements()).toHaveLength(0)
  expect(render).toHaveBeenCalledTimes(1)
})
