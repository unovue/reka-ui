import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { AccordionContent, AccordionItem, AccordionRoot, AccordionTrigger } from '@/Accordion'
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger } from '.'

// Navigating to a fragment inside `hidden="until-found"` content runs the same ancestor revealing
// steps as find-in-page: the browser fires `beforematch` at every hidden ancestor, innermost first,
// and the event bubbles.
let unmount: (() => void) | undefined
const events: string[] = []

function level(name: string, children: () => unknown) {
  return h(CollapsibleRoot, { 'unmountOnHide': false, 'data-testid': `root-${name}` }, () => [
    h(CollapsibleTrigger, () => `Toggle ${name}`),
    h(CollapsibleContent, {
      'data-testid': `content-${name}`,
      'onContentFound': () => events.push(`found ${name}`),
    }, children),
  ])
}

function mountNested(depth: number) {
  const names = ['outer', 'middle', 'inner'].slice(0, depth)
  const build = (index: number): unknown => index === names.length
    ? h('p', { id: 'find-target' }, 'needle')
    : level(names[index], () => build(index + 1))
  const wrapper = mount(defineComponent({ setup: () => () => build(0) }), { attachTo: document.body })
  unmount = () => wrapper.unmount()
  return names
}

const state = (name: string) => document.querySelector(`[data-testid="root-${name}"]`)!.getAttribute('data-state')
async function frames(count = 4) {
  for (let i = 0; i < count; i++)
    await new Promise(resolve => requestAnimationFrame(resolve))
}

describe('given nested Collapsibles kept in the DOM, when the browser reveals a match inside them', () => {
  afterEach(() => {
    unmount?.()
    unmount = undefined
    events.length = 0
    history.replaceState(null, '', location.pathname + location.search)
  })

  it('opens a single Collapsible', async () => {
    mountNested(1)
    location.hash = '#find-target'
    await frames()
    expect(state('outer')).toBe('open')
  })

  it.each([2, 3])('opens every one of %s nested levels', async (depth) => {
    const names = mountNested(depth)
    location.hash = '#find-target'
    await frames()
    expect(names.map(name => `${name}:${state(name)}`)).toEqual(names.map(name => `${name}:open`))
    expect([...events].sort()).toEqual(names.map(name => `found ${name}`).sort())
  })
})

describe('given nested Accordions kept in the DOM, when the browser reveals a match inside them', () => {
  afterEach(() => {
    unmount?.()
    unmount = undefined
    history.replaceState(null, '', location.pathname + location.search)
  })

  it('opens both levels', async () => {
    const accordion = (name: string, children: () => unknown) => h(AccordionRoot, { type: 'single', collapsible: true, unmountOnHide: false }, () =>
      h(AccordionItem, { 'value': name, 'data-testid': `item-${name}` }, () => [
        h(AccordionTrigger, () => `Toggle ${name}`),
        h(AccordionContent, children),
      ]))
    const wrapper = mount(defineComponent({
      setup: () => () => accordion('outer', () => accordion('inner', () => h('p', { id: 'find-target' }, 'needle'))),
    }), { attachTo: document.body })
    unmount = () => wrapper.unmount()

    location.hash = '#find-target'
    await frames()
    const itemState = (name: string) => document.querySelector(`[data-testid="item-${name}"]`)!.getAttribute('data-state')
    expect([itemState('outer'), itemState('inner')]).toEqual(['open', 'open'])
  })
})
