import type { Component, ComponentInternalInstance, ComponentPublicInstance } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { unrefElement } from '@vueuse/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, Fragment, getCurrentInstance, h, isRef, KeepAlive, markRaw, nextTick, ref, watchPostEffect } from 'vue'
import { DialogContent, DialogPortal, DialogRoot } from '../Dialog'
import { Label } from '../Label'
import { Primitive } from '../Primitive'
import { SwitchRoot } from '../Switch'
import { mergeExpose, useForwardElement } from './useForwardElement'
import { useForwardExpose } from './useForwardExpose'

/** A part built on the contract: `defineExpose(expose)` via the options-API `expose`. */
function definePart(template: string, extra: Record<string, unknown> = {}, components: Record<string, Component> = {}) {
  return defineComponent({
    components,
    props: { label: { type: String, default: 'part' } },
    setup(_, { expose }) {
      const api = useForwardElement()
      expose(mergeExpose(api.expose, extra))
      return { forwardRef: api.forwardRef }
    },
    template,
  })
}

/** Mounts `comp` under a parent that reads `$el` off its ref inside a computed. */
function mountReadingEl(comp: ReturnType<typeof defineComponent>) {
  return mount(defineComponent(() => {
    const el = ref()
    const forwardedRef = computed(() => el.value?.$el)
    return () => h('div', { test: forwardedRef.value }, [h(comp, { ref: el })])
  }))
}

afterEach(() => {
  vi.restoreAllMocks()
})

// The fragment cases of `useForwardExpose.test.ts` are the frozen spec (#2808):
// the same templates must resolve the same element through the new contract.
describe('useForwardElement — frozen spec from useForwardExpose', () => {
  it('should forward plain DOM element ref', async () => {
    const wrapper = mountReadingEl(definePart(`
      <div>
        <span :ref="forwardRef"> inner element </span>
      </div>
    `))
    await flushPromises()
    expect(wrapper.attributes('test')).toBe('[object HTMLSpanElement]')
  })

  it('should forward plain DOM element ref - 2', async () => {
    const wrapper = mountReadingEl(definePart(`
      <div>
        <span :ref="_=>forwardRef({$el: _})"> inner element </span>
      </div>
    `))
    await flushPromises()
    expect(wrapper.attributes('test')).toBe('[object HTMLSpanElement]')
  })

  it('should forward plain DOM element ref - fragment', async () => {
    const wrapper = mountReadingEl(definePart(`
      <div>multiple node root</div>
      <div>
        <span :ref="forwardRef"> inner element </span>
      </div>
    `))
    await flushPromises()
    expect(wrapper.attributes('test')).toBe('[object HTMLSpanElement]')
  })

  it('should forward plain DOM element ref - fragment - 2', async () => {
    const Frag = defineComponent((_, { slots }) => () => h(Fragment, {}, [slots.default?.()]))
    const comp = definePart(`
      <Frag>
        <Frag>
          <div>
            <span :ref="forwardRef"> inner element </span>
          </div>
        </Frag>
      </Frag>
    `, {}, { Frag })
    const wrapper = mountReadingEl(comp)
    await flushPromises()
    expect(wrapper.attributes('test')).toBe('[object HTMLSpanElement]')
  })

  it('should forward plain DOM element ref - fragment - 3', async () => {
    const wrapper = mountReadingEl(definePart(`
      <div>
        <template>
          <div>
            <span :ref="forwardRef"> inner element </span>
          </div>
        </template>
      </div>
    `))
    await flushPromises()
    expect(wrapper.attributes('test')).toBe('[object HTMLSpanElement]')
  })

  it('should forward component instance for component', async () => {
    const InnerComp = defineComponent(() => () => h('span', {}, 'inner component'))
    const comp = definePart(`
      <div>
        <InnerComp :ref="forwardRef" />
      </div>
    `, {}, { InnerComp })
    const wrapper = mountReadingEl(comp)
    await flushPromises()
    expect(wrapper.attributes('test')).toBe('[object HTMLSpanElement]')
  })

  it('resolves a multi-root (fragment) child through its anchor', async () => {
    const MultiRoot = defineComponent(() => () => [h('span', 'first'), h('div', 'second')])
    const comp = definePart(`<div><MultiRoot :ref="forwardRef" /></div>`, {}, { MultiRoot })
    const wrapper = mountReadingEl(comp)
    await flushPromises()
    expect(wrapper.attributes('test')).toBe('[object HTMLSpanElement]')
  })

  it('should update currentElement when as-child conditional child swaps', async () => {
    const toggle = ref(true)
    let renderNode: string | undefined

    mount(defineComponent({
      setup() {
        const { forwardRef, currentElement } = useForwardElement()
        watchPostEffect(() => {
          renderNode = currentElement.value?.nodeName.toLowerCase()
        })
        return () => {
          const showButton = toggle.value
          return h(Primitive, { ref: forwardRef, asChild: true }, {
            default: () => [showButton ? h('button') : h('span')],
          })
        }
      },
    }))

    await flushPromises()
    expect(renderNode).toBe('button')

    toggle.value = !toggle.value
    await flushPromises()
    expect(renderNode).toBe('span')
  })
})

describe('useForwardElement — dual-key expose (`element` + `$el`)', () => {
  const MultiRootPart = definePart(`
    <i>anchor sibling</i>
    <span :ref="forwardRef">target</span>
  `)

  it('the exposed `$el` shadows the builtin (even for multi-root parts)', async () => {
    const partRef = ref<any>()
    const wrapper = mount(defineComponent(() => () => h('div', [h(MultiRootPart, { ref: partRef })])))
    await nextTick()

    const span = wrapper.find('span').element
    // The builtin `$el` of a fragment-root component is its anchor text node.
    expect(partRef.value.$.vnode.el.nodeName).toBe('#text')
    expect(partRef.value.$el).toBe(span)
    expect(partRef.value.element).toBe(span)
  })

  it('both keys are unwrapped by the expose proxy (`proxyRefs`)', async () => {
    const partRef = ref<any>()
    mount(defineComponent(() => () => h(MultiRootPart, { ref: partRef })))
    await nextTick()

    expect(isRef(partRef.value.element)).toBe(false)
    expect(isRef(partRef.value.$el)).toBe(false)
    expect(partRef.value.element).toBeInstanceOf(HTMLSpanElement)
    expect(partRef.value.$el).toBe(partRef.value.element)
  })

  it('stays reactive across a `v-if` root swap', async () => {
    const asButton = ref(true)
    const SwappingPart = defineComponent({
      setup(_, { expose }) {
        const { forwardRef, expose: elementExpose } = useForwardElement()
        expose(elementExpose)
        return () => asButton.value ? h('button', { ref: forwardRef }) : h('a', { ref: forwardRef })
      },
    })

    const partRef = ref<any>()
    const seen: string[] = []
    mount(defineComponent(() => {
      const $el = computed(() => partRef.value?.$el?.nodeName)
      const element = computed(() => partRef.value?.element?.nodeName)
      watchPostEffect(() => {
        if ($el.value)
          seen.push(`${$el.value}/${element.value}`)
      })
      return () => h(SwappingPart, { ref: partRef })
    }))
    await flushPromises()

    asButton.value = false
    await flushPromises()
    asButton.value = true
    await flushPromises()

    expect(seen).toEqual(['BUTTON/BUTTON', 'A/A', 'BUTTON/BUTTON'])
  })

  it('follows a root swap through a chain of conforming parts', async () => {
    const asButton = ref(true)
    const Inner = defineComponent({
      setup(_, { expose }) {
        const { forwardRef, expose: elementExpose } = useForwardElement()
        expose(elementExpose)
        return () => h(asButton.value ? 'button' : 'a', { ref: forwardRef, key: String(asButton.value) })
      },
    })
    // Outer wraps Inner through Primitive `as-child` — Inner is never re-bound,
    // so only reactivity can carry the swap up.
    const Outer = definePart(`<Primitive as-child :ref="forwardRef"><Inner /></Primitive>`, {}, { Primitive, Inner })

    const partRef = ref<any>()
    mount(defineComponent(() => () => h(Outer, { ref: partRef })))
    await flushPromises()
    const nodeName = computed(() => partRef.value?.$el?.nodeName)
    expect(nodeName.value).toBe('BUTTON')

    asButton.value = false
    await flushPromises()
    expect(nodeName.value).toBe('A')
  })

  it('interops with VueUse `unrefElement`', async () => {
    const partRef = ref<any>()
    const wrapper = mount(defineComponent(() => () => h('div', [h(MultiRootPart, { ref: partRef })])))
    await nextTick()
    expect(unrefElement(partRef)).toBe(wrapper.find('span').element)
  })

  it('keeps documented exposed methods next to the element keys', async () => {
    const focus = vi.fn()
    const Part = definePart(`<button :ref="forwardRef" />`, { focus })
    const partRef = ref<any>()
    mount(defineComponent(() => () => h(Part, { ref: partRef })))
    await nextTick()

    partRef.value.focus()
    expect(focus).toHaveBeenCalledOnce()
    expect(partRef.value.element).toBeInstanceOf(HTMLButtonElement)
  })
})

describe('useForwardElement — removed accidental surface', () => {
  it('prop reads off a part ref return undefined and warn once in dev', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const Part = definePart(`<button :ref="forwardRef" />`)
    Part.name = 'WarnPart'
    const partRef = ref<any>()
    mount(defineComponent(() => () => h(Part, { ref: partRef, label: 'hello' })))
    await nextTick()

    expect(partRef.value.label).toBeUndefined()
    expect(partRef.value.label).toBeUndefined()
    const warnings = warn.mock.calls.flat().filter(m => String(m).includes('reading the prop'))
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('<WarnPart>: reading the prop `label`')

    // Non-prop keys do not warn.
    void partRef.value.element
    void partRef.value.notAProp
    expect(warn.mock.calls.flat().filter(m => String(m).includes('reading the prop'))).toHaveLength(1)
  })

  it('does not implicitly forward the exposed methods of an `as` component', async () => {
    const AsComp = markRaw(defineComponent({
      setup(_, { expose }) {
        expose({ innerMethod: () => 'inner' })
        return () => h('span')
      },
    }))
    const partRef = ref<any>()
    mount(defineComponent(() => () => h(Primitive, { ref: partRef, as: AsComp })))
    await nextTick()

    expect(partRef.value.innerMethod).toBeUndefined()
    expect(partRef.value.element).toBeInstanceOf(HTMLSpanElement)
  })

  it('a real part (SwitchRoot) exposes element + reactive $el only', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const partRef = ref<ComponentPublicInstance & Record<string, any>>()
    const wrapper = mount(defineComponent(() => () => h(SwitchRoot, { ref: partRef, disabled: true })))
    await nextTick()

    const button = wrapper.find('button').element
    expect(partRef.value!.element).toBe(button)
    expect(partRef.value!.$el).toBe(button)
    expect(partRef.value!.disabled).toBeUndefined()
    expect(warn.mock.calls.flat().join('\n')).toContain('<SwitchRoot>: reading the prop `disabled`')
  })
})

describe('useForwardElement — extra refs are released on detach', () => {
  function mountWithExtraRefs(show = ref(true)) {
    const objectRef = ref<HTMLElement | null>(null)
    const log: string[] = []
    const callbackRef = (el: HTMLElement | null) => {
      log.push(`attach:${el?.tagName}`)
      return () => log.push('cleanup')
    }
    const Part = defineComponent({
      setup(_, { expose }) {
        const api = useForwardElement<HTMLElement>(objectRef, callbackRef)
        expose(api.expose)
        return () => h('div', [show.value ? h('section', { ref: api.forwardRef }) : null])
      },
    })
    const wrapper = mount(Part)
    return { wrapper, objectRef, log, show }
  }

  it('clears an object ref and runs a callback cleanup on unmount', async () => {
    const { wrapper, objectRef, log } = mountWithExtraRefs()
    await nextTick()
    expect(objectRef.value?.tagName).toBe('SECTION')
    wrapper.unmount()
    expect(objectRef.value).toBeNull()
    expect(log).toEqual(['attach:SECTION', 'cleanup'])
  })

  it('clears an object ref and runs a callback cleanup when the element is removed by `v-if`', async () => {
    const { objectRef, log, show } = mountWithExtraRefs()
    await nextTick()
    show.value = false
    await nextTick()
    expect(objectRef.value).toBeNull()
    expect(log).toEqual(['attach:SECTION', 'cleanup'])
  })
})

describe('useForwardElement — an extra object ref gets each element as it changes', () => {
  // Each write to the extra ref is logged, so the test sees every value it was given, in order.
  function mountPart(render: (forwardRef: (el: any) => void) => ReturnType<typeof h>) {
    const log: unknown[] = []
    const show = ref(true)
    const tick = ref(0)
    const Part = defineComponent({
      setup(_, { expose }) {
        const target = ref<HTMLElement | null>()
        const logged = {
          get value() {
            return target.value
          },
          set value(el) {
            log.push(el ? el.tagName : el)
            target.value = el
          },
        }
        const api = useForwardElement<HTMLElement>(logged as any)
        expose(api.expose)
        return () => {
          void tick.value
          return h('div', [show.value ? render(api.forwardRef) : null])
        }
      },
    })
    const wrapper = mount(Part)
    return { wrapper, log, show, tick }
  }

  it('writes the element on mount, once per change, `null` on detach and on unmount', async () => {
    const { wrapper, log, show, tick } = mountPart(forwardRef => h('section', { ref: forwardRef }))
    await nextTick()
    tick.value++
    await nextTick()
    show.value = false
    await nextTick()
    show.value = true
    await nextTick()
    wrapper.unmount()
    expect(log).toEqual(['SECTION', null, 'SECTION', null])
  })

  it('follows a component child\'s root swap', async () => {
    const swap = ref(false)
    const Child = defineComponent({
      setup(_, { expose }) {
        const api = useForwardElement()
        expose(api.expose)
        return () => swap.value ? h('article', { ref: api.forwardRef }) : h('aside', { ref: api.forwardRef })
      },
    })
    const { wrapper, log } = mountPart(forwardRef => h(Child, { ref: forwardRef }))
    await nextTick()
    swap.value = true
    await nextTick()
    wrapper.unmount()
    // The old root's ref is cleared before the new one is set, and each write is synchronous.
    expect(log).toEqual(['ASIDE', null, 'ARTICLE', null])
  })
})

describe('useForwardElement — a part that renders no element', () => {
  function mountClosedDialog(Inner: ReturnType<typeof defineComponent> | typeof DialogContent = DialogContent) {
    const partRef = ref<any>()
    const label = ref('a')
    const wrapper = mount(defineComponent(() => () =>
      // No portal: a closed popup's portal renders nothing until it first opens.
      h(DialogRoot, { open: false }, () => h(Inner as any, { ref: partRef }, () => label.value))), { attachTo: document.body })
    return { wrapper, partRef, label }
  }

  it('exposes `element` as null and falls back `$el` to the placeholder node (v2 parity)', async () => {
    const { wrapper, partRef } = mountClosedDialog()
    await nextTick()
    expect(partRef.value.element).toBeNull()
    expect(partRef.value.$el).toBeInstanceOf(Node)
    expect(partRef.value.$el.nodeType).toBe(Node.COMMENT_NODE)
    // VueUse resolves to the placeholder, never to the component proxy.
    const resolved = unrefElement(partRef)
    expect(resolved).toBeInstanceOf(Node)
    expect(resolved).toBe(partRef.value.$el)
    wrapper.unmount()
  })

  it('resolves to null (not the placeholder) through a conforming wrapper', async () => {
    const Wrapper = defineComponent({
      setup(_, { expose, slots }) {
        const api = useForwardElement()
        expose(api.expose)
        return () => h(DialogContent, { ref: api.forwardRef }, slots)
      },
    })
    const { wrapper, partRef } = mountClosedDialog(Wrapper)
    await nextTick()
    expect(partRef.value.element).toBeNull()
    wrapper.unmount()
  })

  it('a legacy `useForwardExpose` wrapper around a closed DialogContent does not throw on update', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const LegacyWrapper = defineComponent({
      props: { text: String },
      setup(props) {
        const { forwardRef, currentElement } = useForwardExpose()
        return () => h(DialogContent, { 'ref': forwardRef, 'data-el': String(!!currentElement.value) }, () => props.text)
      },
    })
    const text = ref('a')
    const wrapper = mount(defineComponent(() => () =>
      h(DialogRoot, { open: false }, () => h(DialogPortal, { disabled: true }, () =>
        h(LegacyWrapper, { text: text.value })))), { attachTo: document.body })
    await nextTick()
    text.value = 'b'
    await nextTick()
    text.value = 'c'
    await nextTick()
    wrapper.unmount()
  })
})

describe('useForwardElement — internal refs link parts without an expose proxy', () => {
  /** A part whose root swaps between button and anchor; records its instance. */
  function defineInner(asButton: { value: boolean }, instances: any[]) {
    return defineComponent({
      setup(_, { expose }) {
        instances.push(getCurrentInstance())
        const { forwardRef, expose: elementExpose } = useForwardElement()
        expose(elementExpose)
        return () => h(asButton.value ? 'button' : 'a', { ref: forwardRef, key: String(asButton.value) })
      },
    })
  }

  it('an owner\'s own `forwardRef` on a child part resolves the element with no expose proxy', async () => {
    const asButton = ref(true)
    const instances: any[] = []
    const Inner = defineInner(asButton, instances)
    const Outer = definePart(`<Inner :ref="forwardRef" />`, {}, { Inner })

    const partRef = ref<any>()
    mount(defineComponent(() => () => h(Outer, { ref: partRef })))
    await flushPromises()

    const [inner] = instances
    // The linked child hands its owner its plain public proxy.
    expect(inner.exposeProxy).toBe(inner.proxy)
    const nodeName = computed(() => partRef.value?.element?.nodeName)
    expect(nodeName.value).toBe('BUTTON')
    expect(partRef.value.$el.nodeName).toBe('BUTTON')

    asButton.value = false
    await flushPromises()
    expect(nodeName.value).toBe('A')
  })

  it('a consumer ref on a part still gets the element-first expose', async () => {
    const instances: any[] = []
    const Inner = defineInner(ref(true), instances)

    const innerRef = ref<any>()
    mount(defineComponent(() => () => h(Inner, { ref: innerRef })))
    await flushPromises()

    const [inner] = instances
    expect(inner.exposeProxy).not.toBe(inner.proxy)
    expect(Object.keys(innerRef.value)).toEqual(['element', '$el'])
    expect(innerRef.value.element.nodeName).toBe('BUTTON')
  })

  it('a merged `asChild` ref (consumer + Slot) is not linked', async () => {
    const instances: any[] = []
    const Inner = defineInner(ref(true), instances)

    const innerRef = ref<any>()
    const outerRef = ref<any>()
    mount(defineComponent(() => () => h(Primitive, { asChild: true, ref: outerRef }, () => h(Inner, { ref: innerRef }))))
    await flushPromises()

    const [inner] = instances
    expect(inner.exposeProxy).not.toBe(inner.proxy)
    expect(innerRef.value.element.nodeName).toBe('BUTTON')
    expect(outerRef.value.element.nodeName).toBe('BUTTON')
  })
})

describe('useForwardElement — public `currentRef` over a linked reka part', () => {
  function makeWrapper(child: Component) {
    let api!: ReturnType<typeof useForwardElement>
    const Wrapper = defineComponent({
      setup(_, { expose }) {
        api = useForwardElement()
        expose(api.expose)
        return () => h(child, { ref: api.forwardRef }, () => 'x')
      },
    })
    return { Wrapper, get api() { return api } }
  }

  for (const [name, child] of [['Primitive', Primitive], ['Label', Label]] as const) {
    it(`${name}: currentRef holds the child's expose proxy (element-first, unwrapped)`, async () => {
      const w = makeWrapper(child)
      const wrapper = mount(w.Wrapper, { attachTo: document.body })
      await nextTick()
      const raw = w.api.currentRef.value as any
      expect(w.api.element.value).toBeInstanceOf(HTMLElement)
      expect(raw.$el).toBeInstanceOf(HTMLElement)
      expect(raw.element).toBeInstanceOf(HTMLElement)
      expect(unrefElement(w.api.currentRef as any)).toBeInstanceOf(HTMLElement)
      wrapper.unmount()
    })
  }

  it('currentRef read in setup: the child is never linked', async () => {
    let api!: ReturnType<typeof useForwardElement>
    const Wrapper = defineComponent({
      setup(_, { expose }) {
        api = useForwardElement()
        const currentRef = api.currentRef
        expose(api.expose)
        return () => h(Primitive, { ref: api.forwardRef }, () => String(isRef(currentRef)))
      },
    })
    const wrapper = mount(Wrapper, { attachTo: document.body })
    await nextTick()
    expect((api.currentRef.value as any).element).toBeInstanceOf(HTMLElement)
    expect(api.element.value).toBe(wrapper.element)
    wrapper.unmount()
  })
})

describe('useForwardElement — an asChild component that is not a part', () => {
  /** An asChild part around `slot`, whose own render never runs again. */
  function mountOwner(slot: () => any, ...refs: ((el: Element | null) => void)[]) {
    let element!: ReturnType<typeof useForwardElement>['element']
    const render = vi.fn((forwardRef: any) => h(Primitive, { ref: forwardRef, asChild: true }, { default: () => [slot()] }))
    const wrapper = mount(defineComponent({
      setup() {
        const api = useForwardElement(...refs)
        element = api.element
        return () => render(api.forwardRef)
      },
    }))
    return { wrapper, render, id: () => element.value?.id }
  }

  function defineSwapped(swapped: { value: boolean }, name = '') {
    return defineComponent({ setup: () => () => swapped.value ? h('a', { id: `${name}b` }) : h('button', { id: `${name}a` }) })
  }

  it('follows the component when it replaces its own root', async () => {
    const swapped = ref(false)
    const Child = defineSwapped(swapped)
    const { id, render } = mountOwner(() => h(Child))
    expect(id()).toBe('a')

    swapped.value = true
    await nextTick()
    expect(id()).toBe('b')
    swapped.value = false
    await nextTick()
    expect(id()).toBe('a')
    // The new element must not render the owner, which would run an unstable slot in a loop.
    expect(render).toHaveBeenCalledTimes(1)
  })

  it('passes the new root on to extra refs', async () => {
    const swapped = ref(false)
    const log: (string | undefined)[] = []
    const Child = defineSwapped(swapped)
    const { wrapper } = mountOwner(() => h(Child), el => log.push(el?.id))

    swapped.value = true
    await nextTick()
    wrapper.unmount()
    expect(log).toEqual(['a', 'b', undefined])
  })

  it('follows a component at the root of the component, also one that replaced the first', async () => {
    const useSecond = ref(false)
    const swapped = ref(false)
    const First = defineComponent({ setup: () => () => h('button', { id: 'first' }) })
    const Second = defineSwapped(swapped, 'second-')
    const Outer = defineComponent({ setup: () => () => h(useSecond.value ? Second : First) })
    const { id } = mountOwner(() => h(Outer))
    expect(id()).toBe('first')

    useSecond.value = true
    await nextTick()
    expect(id()).toBe('second-a')
    swapped.value = true
    await nextTick()
    expect(id()).toBe('second-b')
  })

  it('adds one hook to a kept-alive component that comes back', async () => {
    const swapped = ref(false)
    const instances = new Set<ComponentInternalInstance>()
    function define(id: string) {
      return defineComponent({
        setup() {
          instances.add(getCurrentInstance()!)
          return () => h('button', { id })
        },
      })
    }
    const First = define('first')
    const Second = define('second')
    const Outer = defineComponent({ setup: () => () => h(KeepAlive, null, { default: () => h(swapped.value ? Second : First) }) })
    const { id } = mountOwner(() => h(Outer))

    for (let i = 0; i < 6; i++) {
      swapped.value = !swapped.value
      await flushPromises()
      expect(id()).toBe(swapped.value ? 'second' : 'first')
    }
    // `u`: the `updated` hooks of an instance.
    expect(Array.from(instances, instance => (instance as any).u.length)).toEqual([1, 1])
  })
})
