import type { TooltipContentProps } from '.'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { PopperContent } from '@/Popper'
import { TooltipContent, TooltipProvider, TooltipRoot, TooltipTrigger } from '.'

globalThis.ResizeObserver ??= class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// What `PopperContent` receives: the content's props first, then the
// provider's `content`, then the defaults. Arrays are concatenated and plain
// objects merged; a `null` or `undefined` value doesn't count.
async function popperProps(content: Partial<TooltipContentProps>, provider?: Partial<TooltipContentProps>) {
  const wrapper = mount(defineComponent(() => () => h(TooltipProvider, { content: provider as TooltipContentProps }, () =>
    h(TooltipRoot, { defaultOpen: true }, () => [
      h(TooltipTrigger, () => 'Trigger'),
      h(TooltipContent, content, () => 'Content'),
    ]))), { attachTo: document.body })
  await flushPromises()
  const props = wrapper.findComponent(PopperContent).props()
  wrapper.unmount()
  return props
}

// DOM nodes compare by `isEqualNode` under `toEqual`: check each by identity.
function expectElements(actual: unknown, expected: Element[]) {
  expect(Array.isArray(actual)).toBe(true)
  const list = actual as unknown[]
  expect(list).toHaveLength(expected.length)
  expected.forEach((element, index) => expect(list[index]).toBe(element))
}

describe('tooltipContent props passed to the popper', () => {
  const elA = document.createElement('div')
  const elB = document.createElement('div')
  const elC = document.createElement('div')

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('defaults collisionBoundary to an empty array', async () => {
    expect((await popperProps({})).collisionBoundary).toEqual([])
  })

  it('concatenates the content and provider collisionBoundary arrays', async () => {
    expectElements((await popperProps({ collisionBoundary: [elA] }, { collisionBoundary: [elB, elC] })).collisionBoundary, [elA, elB, elC])
  })

  it('takes the provider collisionBoundary array when the content sets none', async () => {
    expectElements((await popperProps({}, { collisionBoundary: [elB] })).collisionBoundary, [elB])
  })

  it('keeps a single content collisionBoundary over a provider array', async () => {
    expect((await popperProps({ collisionBoundary: elA }, { collisionBoundary: [elB] })).collisionBoundary).toBe(elA)
  })

  it('keeps a content collisionBoundary array over a single provider element', async () => {
    expectElements((await popperProps({ collisionBoundary: [elA] }, { collisionBoundary: elB })).collisionBoundary, [elA])
  })

  it('merges object collisionPadding values', async () => {
    expect((await popperProps({ collisionPadding: { top: 4 } }, { collisionPadding: { bottom: 8, top: 2 } })).collisionPadding).toEqual({ top: 4, bottom: 8 })
  })

  it('keeps a numeric content collisionPadding over a provider object', async () => {
    expect((await popperProps({ collisionPadding: 3 }, { collisionPadding: { bottom: 8 } })).collisionPadding).toBe(3)
  })

  it('takes the provider value for a prop the content leaves undefined', async () => {
    const props = await popperProps({ side: undefined }, { side: 'left', sideOffset: 6, align: 'end', sticky: 'always' })
    expect(props).toMatchObject({ side: 'left', sideOffset: 6, align: 'end', sticky: 'always' })
  })

  it('prefers the content value over the provider value', async () => {
    const props = await popperProps({ side: 'bottom', sideOffset: 2 }, { side: 'left', sideOffset: 6 })
    expect(props).toMatchObject({ side: 'bottom', sideOffset: 2 })
  })

  it('falls back to the defaults', async () => {
    expect(await popperProps({})).toMatchObject({
      side: 'top',
      sideOffset: 0,
      align: 'center',
      avoidCollisions: true,
      collisionPadding: 0,
      arrowPadding: 0,
      sticky: 'partial',
      hideWhenDetached: false,
    })
  })

  it('reads boolean provider values', async () => {
    const props = await popperProps({}, { avoidCollisions: false, hideWhenDetached: true })
    expect(props).toMatchObject({ avoidCollisions: false, hideWhenDetached: true })
  })
})
