import type { ComponentInternalInstance } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, Fragment, getCurrentInstance, h, KeepAlive, nextTick, ref, watchPostEffect } from 'vue'

import { Primitive } from '../Primitive'
import { useForwardExpose } from './useForwardExpose'

describe('useForwardRef', async () => {
  it.each([null, undefined])('should fall back to the root when a forwarded $el becomes %s', async (emptyElement) => {
    let forwarded!: ReturnType<typeof useForwardExpose>
    const show = ref(true)
    const wrapper = mount(defineComponent({
      setup() {
        forwarded = useForwardExpose()
        return () => h('div', show.value
          ? [h('span', { ref: element => forwarded.forwardRef({ $el: element ?? emptyElement } as any) }, 'Child')]
          : [])
      },
    }))

    try {
      await nextTick()
      const root = wrapper.get('div').element
      const exposed = wrapper.vm.$.exposed!
      expect(exposed.$el).toBe(wrapper.get('span').element)
      expect(forwarded.currentElement.value).toBe(wrapper.get('span').element)

      show.value = false
      await nextTick()
      expect(exposed.$el).toBe(root)
      expect(forwarded.currentRef.value).toBeNull()
      expect(forwarded.currentElement.value).toBeNull()

      show.value = true
      await nextTick()
      expect(exposed.$el).toBe(wrapper.get('span').element)
      expect(forwarded.currentElement.value).toBe(wrapper.get('span').element)
    }
    finally {
      wrapper.unmount()
    }
  })

  it('should safely read cached child exposures after forwarding a $el-only ref', async () => {
    const showComponent = ref(true)
    const Child = defineComponent({
      setup(_, { expose }) {
        expose({ childValue: 'child' })
        return () => h('span', 'Child')
      },
    })
    const wrapper = mount(defineComponent({
      setup() {
        const { forwardRef } = useForwardExpose()
        return () => h('div', showComponent.value
          ? [h(Child, { ref: forwardRef })]
          : [h('button', { ref: element => forwardRef({ $el: element } as any) }, 'Replacement')])
      },
    }))

    try {
      await nextTick()
      const exposed = wrapper.vm.$.exposed!
      expect(exposed.childValue).toBe('child')

      showComponent.value = false
      await nextTick()
      expect(exposed.$el).toBe(wrapper.get('button').element)
      expect(() => exposed.childValue).not.toThrow()
      expect(exposed.childValue).toBeUndefined()

      showComponent.value = true
      await nextTick()
      expect(exposed.$el).toBe(wrapper.get('span').element)
      expect(exposed.childValue).toBe('child')
    }
    finally {
      wrapper.unmount()
    }
  })

  it.each(['element', 'component'])('should release a forwarded %s when its child unmounts', async (kind) => {
    const show = ref(true)
    let forwarded!: ReturnType<typeof useForwardExpose>
    const Child = defineComponent({
      setup(_, { expose }) {
        const element = ref<HTMLElement>()
        expose({ element })
        return () => h('span', { ref: element }, 'Child')
      },
    })
    const wrapper = mount(defineComponent({
      setup() {
        forwarded = useForwardExpose()
        return () => h('div', {}, show.value
          ? [kind === 'element' ? h('span', { ref: forwarded.forwardRef }) : h(Child, { ref: forwarded.forwardRef })]
          : [])
      },
    }))
    await nextTick()

    const element = wrapper.get('span').element
    const rootElement = wrapper.get('div').element
    const exposed = wrapper.vm.$.exposed!
    expect(forwarded.currentElement.value).toBe(element)
    expect(exposed.$el).toBe(element)

    show.value = false
    await nextTick()

    expect(wrapper.vm.$.exposed!.$el).toBe(rootElement)
    expect(exposed.$el).toBe(rootElement)
    expect(exposed.element).toBeUndefined()
    expect(forwarded.currentRef.value).toBeNull()
    expect(forwarded.currentElement.value).toBeNull()

    show.value = true
    await nextTick()

    expect(forwarded.currentElement.value).toBe(wrapper.get('span').element)
    expect(wrapper.vm.$.exposed!.$el).toBe(wrapper.get('span').element)
    expect(wrapper.get('span').element).not.toBe(element)
    wrapper.unmount()
  })

  it('should keep parent props reactive when merging a child expose', async () => {
    const Child = defineComponent({
      setup(_, { expose }) {
        expose({ childValue: 'child' })
        return () => h('span')
      },
    })
    const wrapper = mount(defineComponent({
      props: { label: String },
      setup() {
        const { forwardRef } = useForwardExpose()
        return () => h(Child, { ref: forwardRef })
      },
    }), { props: { label: 'before' } })
    await nextTick()

    const exposed = wrapper.vm.$.exposed!
    expect(exposed.label).toBe('before')
    await wrapper.setProps({ label: 'after' })
    expect(exposed.label).toBe('after')
    wrapper.unmount()
  })

  it('should forward plain DOM element ref', async () => {
    const comp = defineComponent({
      setup() {
        const { forwardRef } = useForwardExpose()
        return { forwardRef }
      },
      template: `
        <div>
          <span :ref="forwardRef"> inner element </span>
        </div>
      `,
    })
    const wrapper = mount(
      defineComponent(() => {
        const el = ref()
        const forwardedRef = computed(() => el.value?.$el)
        return () =>
          h('div', { test: forwardedRef.value }, [h(comp, { ref: el })])
      }),
    )
    await flushPromises()
    expect(wrapper.attributes('test')).toBe('[object HTMLSpanElement]')
  })
  it('should forward plain DOM element ref - 2', async () => {
    const comp = defineComponent({
      setup() {
        const { forwardRef } = useForwardExpose()
        return { forwardRef }
      },
      template: `
        <div>
          <span :ref="_=>forwardRef({$el: _})"> inner element </span>
        </div>
      `,
    })
    const wrapper = mount(
      defineComponent(() => {
        const el = ref()
        const forwardedRef = computed(() => el.value?.$el)
        return () =>
          h('div', { test: forwardedRef.value }, [h(comp, { ref: el })])
      }),
    )
    await flushPromises()
    expect(wrapper.attributes('test')).toBe('[object HTMLSpanElement]')
  })
  it('should forward plain DOM element ref - fragment', async () => {
    const comp = defineComponent({
      setup() {
        const { forwardRef } = useForwardExpose()
        return { forwardRef }
      },
      template: `
        <div>multiple node root</div>
        <div>
          <span :ref="forwardRef"> inner element </span>
        </div>
      `,
    })
    const wrapper = mount(
      defineComponent(() => {
        const el = ref()
        const forwardedRef = computed(() => el.value?.$el)
        return () =>
          h('div', { test: forwardedRef.value }, [h(comp, { ref: el })])
      }),
    )
    await flushPromises()
    expect(wrapper.attributes('test')).toBe('[object HTMLSpanElement]')
  })
  it('should forward plain DOM element ref - fragment - 2', async () => {
    const Frag = defineComponent(
      (props, { slots }) =>
        () =>
          h(Fragment, {}, [slots.default?.()]),
    )
    const comp = defineComponent({
      components: { Frag },
      setup() {
        const { forwardRef } = useForwardExpose()
        return { forwardRef }
      },
      template: `
        <Frag>
          <Frag>
            <div>
              <span :ref="forwardRef"> inner element </span>
            </div>
          </Frag>
        </Frag>
      `,
    })
    const wrapper = mount(
      defineComponent(() => {
        const el = ref()
        const forwardedRef = computed(() => el.value?.$el)
        return () =>
          h('div', { test: forwardedRef.value }, [h(comp, { ref: el })])
      }),
    )
    await flushPromises()
    expect(wrapper.attributes('test')).toBe('[object HTMLSpanElement]')
  })
  it('should forward plain DOM element ref - fragment - 3', async () => {
    const comp = defineComponent({
      setup() {
        const { forwardRef } = useForwardExpose()
        return { forwardRef }
      },
      template: `
        <div>
          <template>
            <div>
              <span :ref="forwardRef"> inner element </span>
            </div>
          </template>
        </div>
      `,
    })
    const wrapper = mount(
      defineComponent(() => {
        const el = ref()
        const forwardedRef = computed(() => el.value?.$el)
        return () =>
          h('div', { test: forwardedRef.value }, [h(comp, { ref: el })])
      }),
    )
    await flushPromises()
    expect(wrapper.attributes('test')).toBe('[object HTMLSpanElement]')
  })
  it('should forward component instance for component', async () => {
    const InnerComp = defineComponent(() => {
      return () => h('span', {}, 'inner component')
    })
    const comp = defineComponent({
      setup() {
        const { forwardRef } = useForwardExpose()
        return { forwardRef }
      },
      components: { InnerComp },
      template: `
        <div>
          <InnerComp :ref="forwardRef" />
        </div>
      `,
    })
    const wrapper = mount(
      defineComponent(() => {
        const el = ref()
        const forwardedRef = computed(() => el.value?.$el)
        return () =>
          h('div', { test: forwardedRef.value }, [h(comp, { ref: el })])
      }),
    )
    await flushPromises()
    expect(wrapper.attributes('test')).toBe('[object HTMLSpanElement]')
  })

  // PR #2339: Test that child component's expose properties are correctly merged into parent's expose
  it('should forward child component exposed properties to parent ref', async () => {
    // Define an inner component with expose
    const InnerComp = defineComponent({
      setup(_, { expose }) {
        const innerValue = ref('inner-value')
        const innerMethod = () => 'inner-method-result'
        // Child component exposes its properties and methods
        expose({ innerValue, innerMethod })
        return () => h('span', {}, 'inner component')
      },
    })

    // Middle component using useForwardExpose
    const comp = defineComponent({
      components: { InnerComp },
      setup() {
        const { forwardRef } = useForwardExpose()
        return { forwardRef }
      },
      template: `
        <div>
          <InnerComp :ref="forwardRef" />
        </div>
      `,
    })

    // Parent component accesses via ref
    const parentRef = ref<any>()
    const wrapper = mount(
      defineComponent(() => {
        return () => h('div', {}, [h(comp, { ref: parentRef })])
      }),
    )

    await flushPromises()
    // Verify child component's exposed properties are accessible through parent ref
    expect(parentRef.value?.innerValue).toBe('inner-value')
    expect(parentRef.value?.innerMethod()).toBe('inner-method-result')
  })

  it('should merge child component exposed properties with parent component props', async () => {
    // Define an inner component with expose
    const InnerComp = defineComponent({
      setup(_, { expose }) {
        const childExposedValue = ref('child-exposed')
        expose({ childExposedValue })
        return () => h('span', {}, 'inner component')
      },
    })

    // Middle component using useForwardExpose, also receiving props
    const comp = defineComponent({
      components: { InnerComp },
      props: {
        parentProp: {
          type: String,
          default: 'parent-prop-value',
        },
      },
      setup() {
        const { forwardRef } = useForwardExpose()
        return { forwardRef }
      },
      template: `
        <div>
          <InnerComp :ref="forwardRef" />
        </div>
      `,
    })

    const parentRef = ref<any>()
    const wrapper = mount(
      defineComponent(() => {
        return () =>
          h('div', {}, [h(comp, { ref: parentRef, parentProp: 'custom-value' })])
      }),
    )

    await flushPromises()
    // Verify both parent's props and child's expose are accessible
    expect(parentRef.value?.parentProp).toBe('custom-value')
    expect(parentRef.value?.childExposedValue).toBe('child-exposed')
    expect(parentRef.value?.$el).toBeInstanceOf(HTMLSpanElement)
  })

  it('should forward multiple exposed properties from child component', async () => {
    // Inner component exposing multiple properties and methods
    const InnerComp = defineComponent({
      setup(_, { expose }) {
        const count = ref(0)
        const message = ref('hello')
        const increment = () => count.value++
        const getMessage = () => message.value
        // Expose multiple properties and methods
        expose({ count, message, increment, getMessage })
        return () => h('button', {}, 'inner')
      },
    })

    // Component using useForwardExpose
    const comp = defineComponent({
      components: { InnerComp },
      setup() {
        const { forwardRef } = useForwardExpose()
        return { forwardRef }
      },
      template: `
        <div>
          <InnerComp :ref="forwardRef" />
        </div>
      `,
    })

    const parentRef = ref<any>()
    const wrapper = mount(
      defineComponent(() => {
        return () => h('div', {}, [h(comp, { ref: parentRef })])
      }),
    )

    await flushPromises()
    // Verify all exposed properties and methods are accessible
    expect(parentRef.value?.count).toBe(0)
    expect(parentRef.value?.message).toBe('hello')
    expect(parentRef.value?.getMessage()).toBe('hello')
    // Call method to modify state
    parentRef.value?.increment()
    expect(parentRef.value?.count).toBe(1)
    expect(parentRef.value?.$el).toBeInstanceOf(HTMLButtonElement)
  })

  describe('when the forwarded child clears', () => {
    // Parent and child both expose `message`; while a child is forwarded, it wins.
    const Child = defineComponent({
      setup(_, { expose }) {
        expose({ message: 'child' })
        return () => h('button', 'Child')
      },
    })
    const OtherChild = defineComponent({
      setup(_, { expose }) {
        expose({ other: 'other' })
        return () => h('button', 'Other')
      },
    })

    function mountForwarding(render: (forwardRef: ReturnType<typeof useForwardExpose>['forwardRef']) => ReturnType<typeof h>) {
      const instance = ref<any>()
      const Forwarding = defineComponent({
        setup(_, { expose }) {
          expose({ message: 'parent' })
          const { forwardRef } = useForwardExpose()
          return () => render(forwardRef)
        },
      })
      const wrapper = mount(defineComponent(() => () => h(Forwarding, { ref: instance })))
      return { instance, wrapper }
    }

    it('should restore the parent exposed value when the child unmounts', async () => {
      const show = ref(true)
      const { instance, wrapper } = mountForwarding(forwardRef =>
        show.value ? h(Child, { ref: forwardRef }) : h('div', 'Fallback'))

      try {
        // Read through the ref first: Vue caches the expose proxy on this first read.
        expect(instance.value.message).toBe('child')

        show.value = false
        await nextTick()
        expect(instance.value.$el.textContent).toBe('Fallback')
        expect(instance.value.message).toBe('parent')
      }
      finally {
        wrapper.unmount()
      }
    })

    it('should forward the child exposed value again when it remounts', async () => {
      const show = ref(true)
      const { instance, wrapper } = mountForwarding(forwardRef =>
        show.value ? h(Child, { ref: forwardRef }) : h('div', 'Fallback'))

      try {
        expect(instance.value.message).toBe('child')
        show.value = false
        await nextTick()
        expect(instance.value.message).toBe('parent')

        show.value = true
        await nextTick()
        expect(instance.value.$el.textContent).toBe('Child')
        expect(instance.value.message).toBe('child')
      }
      finally {
        wrapper.unmount()
      }
    })

    it('should restore the parent exposed value when the child is replaced by a DOM element', async () => {
      const showComponent = ref(true)
      const { instance, wrapper } = mountForwarding(forwardRef =>
        showComponent.value
          ? h(Child, { ref: forwardRef })
          : h('button', { ref: (element: any) => forwardRef(element) }, 'Replacement'))

      try {
        expect(instance.value.message).toBe('child')

        showComponent.value = false
        await nextTick()
        expect(instance.value.$el.textContent).toBe('Replacement')
        expect(instance.value.message).toBe('parent')
      }
      finally {
        wrapper.unmount()
      }
    })

    it('should restore the parent exposed value when the replacement child does not expose it', async () => {
      const showFirst = ref(true)
      const { instance, wrapper } = mountForwarding(forwardRef =>
        h(showFirst.value ? Child : OtherChild, { ref: forwardRef, key: showFirst.value ? 'first' : 'second' }))

      try {
        expect(instance.value.message).toBe('child')

        showFirst.value = false
        await nextTick()
        expect(instance.value.message).toBe('parent')
      }
      finally {
        wrapper.unmount()
      }
    })

    it('should keep a value only the child exposes undefined once the child is gone', async () => {
      const show = ref(true)
      const OnlyChild = defineComponent({
        setup(_, { expose }) {
          expose({ childOnly: 'child-only' })
          return () => h('button', 'Child')
        },
      })
      const { instance, wrapper } = mountForwarding(forwardRef =>
        show.value ? h(OnlyChild, { ref: forwardRef }) : h('div', 'Fallback'))

      try {
        expect(instance.value.childOnly).toBe('child-only')

        show.value = false
        await nextTick()
        expect(instance.value.childOnly).toBeUndefined()
        expect(instance.value.message).toBe('parent')
      }
      finally {
        wrapper.unmount()
      }
    })
  })

  it('should keep the merged expose while the forwarded component stays the same', async () => {
    const Child = defineComponent({
      setup(_, { expose }) {
        expose({ childValue: 'child' })
        return () => h('span', 'Child')
      },
    })
    const tick = ref(0)
    const wrapper = mount(defineComponent({
      props: { label: { type: String, default: 'parent' } },
      setup() {
        const { forwardRef } = useForwardExpose()
        // `data-tick` patches the child on every render, and Vue calls `forwardRef` with it again
        return () => h(Child, { 'ref': forwardRef, 'data-tick': tick.value })
      },
    }))

    try {
      await nextTick()
      const exposed = wrapper.vm.$.exposed!
      expect(Object.keys(exposed)).toEqual(['label', '$el', 'childValue'])

      const defineProperties = vi.spyOn(Object, 'defineProperties')
      for (let i = 0; i < 3; i++) {
        tick.value++
        await nextTick()
      }
      const rebuilds = defineProperties.mock.calls.length
      defineProperties.mockRestore()
      expect(rebuilds).toBe(0)
      expect(wrapper.get('span').attributes('data-tick')).toBe('3')

      expect(wrapper.vm.$.exposed).toBe(exposed)
      expect(exposed.childValue).toBe('child')
      expect(exposed.label).toBe('parent')
      expect(exposed.$el).toBe(wrapper.get('span').element)
    }
    finally {
      wrapper.unmount()
    }
  })

  it('should expose its own object when the forwarded component exposes nothing', async () => {
    const Child = defineComponent({ setup: () => () => h('span', 'Child') })
    let copies = 0
    const wrapper = mount(defineComponent({
      props: { label: { type: String, default: 'parent' } },
      setup() {
        const { forwardRef } = useForwardExpose()
        return () => h(Child, {
          ref: (instance) => {
            // A ref whose `$el` is inherited, as a component's public instance is in a production build
            const publicInstance = instance && Object.create({ get $el() { return (instance as any).$el } }, { $: { value: (instance as any).$ } })
            const defineProperties = vi.spyOn(Object, 'defineProperties')
            forwardRef(publicInstance)
            copies += defineProperties.mock.calls.length
            defineProperties.mockRestore()
          },
        })
      },
    }))

    try {
      await nextTick()
      expect(copies).toBe(0)

      const exposed = wrapper.vm.$.exposed!
      expect(Object.keys(exposed)).toEqual(['label', '$el'])
      expect(exposed.label).toBe('parent')
      expect(exposed.$el).toBe(wrapper.get('span').element)
    }
    finally {
      wrapper.unmount()
    }
  })

  it('should merge again when the forwarded component replaces its own expose', async () => {
    const tick = ref(0)
    let middle!: ComponentInternalInstance
    // A component that swaps its exposed object after setup, without an `$el` of its own
    const Middle = defineComponent({
      setup(_, { expose }) {
        expose({ first: 1 })
        middle = getCurrentInstance()!
        return () => h('i')
      },
    })
    const wrapper = mount(defineComponent({
      setup() {
        const { forwardRef } = useForwardExpose()
        return () => h(Middle, { 'ref': forwardRef, 'data-tick': tick.value })
      },
    }))

    try {
      await nextTick()
      expect(Object.keys(wrapper.vm.$.exposed!)).toEqual(['$el', 'first'])
      expect(wrapper.vm.$.exposed!.first).toBe(1)

      middle.exposed = { second: 2 }
      // The outer component is patched again, with the same `Middle` instance
      tick.value++
      await nextTick()
      expect(Object.keys(wrapper.vm.$.exposed!)).toEqual(['$el', 'second'])
      expect(wrapper.vm.$.exposed!.second).toBe(2)
      expect(wrapper.vm.$.exposed!.$el).toBe(wrapper.get('i').element)
    }
    finally {
      wrapper.unmount()
    }
  })

  it('should merge again when the forwarded component adds or removes a key of its own expose in place', async () => {
    const tick = ref(0)
    const api: Record<string, number> = { first: 1 }
    const Middle = defineComponent({
      setup(_, { expose }) {
        expose(api)
        return () => h('i')
      },
    })
    const wrapper = mount(defineComponent({
      setup() {
        const { forwardRef } = useForwardExpose()
        return () => h(Middle, { 'ref': forwardRef, 'data-tick': tick.value })
      },
    }))

    try {
      await nextTick()
      expect(Object.keys(wrapper.vm.$.exposed!)).toEqual(['$el', 'first'])

      api.second = 2
      tick.value++
      await nextTick()
      expect(Object.keys(wrapper.vm.$.exposed!)).toEqual(['$el', 'first', 'second'])
      expect(wrapper.vm.$.exposed!.second).toBe(2)

      delete api.first
      tick.value++
      await nextTick()
      expect(Object.keys(wrapper.vm.$.exposed!)).toEqual(['$el', 'second'])
    }
    finally {
      wrapper.unmount()
    }
  })

  it('should update currentElement when as-child conditional child swaps', async () => {
    const toggle = ref(true)
    let renderNode: string | undefined

    mount(defineComponent({
      setup() {
        const { forwardRef, currentElement } = useForwardExpose()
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

describe('given a forwarded component whose element is replaced without an update of this one', () => {
  /** Forward an as-child `Primitive` around `slot`, which only the `Primitive` runs. */
  function mountOwner(slot: () => any) {
    let forwarded!: ReturnType<typeof useForwardExpose>
    const render = vi.fn(() => h(Primitive, { ref: forwarded.forwardRef, asChild: true }, { default: () => [slot()] }))
    mount(defineComponent({
      setup() {
        forwarded = useForwardExpose()
        return render
      },
    }))
    return { render, id: () => forwarded.currentElement.value?.id }
  }

  it('should follow the as-child slot content', async () => {
    const swapped = ref(false)
    const { id, render } = mountOwner(() => swapped.value ? h('a', { id: 'b' }) : h('button', { id: 'a' }))
    expect(id()).toBe('a')

    swapped.value = true
    await flushPromises()
    expect(id()).toBe('b')

    swapped.value = false
    await flushPromises()
    expect(id()).toBe('a')
    // The new element must not render the owner, which would run an unstable slot in a loop
    expect(render).toHaveBeenCalledTimes(1)
  })

  it('should follow a component in the slot that replaces its own root', async () => {
    const swapped = ref(false)
    const Child = defineComponent({ setup: () => () => swapped.value ? h('a', { id: 'b' }) : h('button', { id: 'a' }) })
    const { id } = mountOwner(() => h(Child))
    expect(id()).toBe('a')

    swapped.value = true
    await flushPromises()
    expect(id()).toBe('b')
  })

  it('should follow a component that replaces the first one in the slot', async () => {
    const useSecond = ref(false)
    const swapped = ref(false)
    const First = defineComponent({ setup: () => () => h('button', { id: 'first' }) })
    const Second = defineComponent({ setup: () => () => swapped.value ? h('a', { id: 'second-b' }) : h('button', { id: 'second-a' }) })
    const { id } = mountOwner(() => useSecond.value ? h(Second) : h(First))
    expect(id()).toBe('first')

    useSecond.value = true
    await flushPromises()
    expect(id()).toBe('second-a')

    swapped.value = true
    await flushPromises()
    expect(id()).toBe('second-b')
  })

  it('should not add another hook when a kept-alive component comes back', async () => {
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
    const { id } = mountOwner(() => h(KeepAlive, null, { default: () => h(swapped.value ? Second : First) }))

    for (let i = 0; i < 6; i++) {
      swapped.value = !swapped.value
      await flushPromises()
      expect(id()).toBe(swapped.value ? 'second' : 'first')
    }

    // `u`: the `updated` hooks of an instance
    expect(Array.from(instances, instance => (instance as any).u.length)).toEqual([1, 1])
  })
})

describe('given a forwarded child without a single element root', () => {
  const COMMENT_ROOT = `<div v-if="false" />`
  const TEXT_ROOT = `just text`

  /** Forward `child` and render an unrelated element right after it, unless `alone`. */
  async function resolveCurrentElement(child: any, alone = false) {
    let forwarded!: ReturnType<typeof useForwardExpose>
    const wrapper = mount(defineComponent({
      setup() {
        forwarded = useForwardExpose()
        return () => [
          h(child, { ref: forwarded.forwardRef }),
          alone ? null : h('div', { id: 'outsider' }),
        ]
      },
    }))
    await flushPromises()
    if (!alone)
      expect(wrapper.find('#outsider').exists()).toBe(true)
    return forwarded.currentElement.value
  }

  it.each([
    ['text', TEXT_ROOT],
    ['comment', COMMENT_ROOT],
  ])('should resolve undefined for a %s root when nothing is forwarded', async (_, template) => {
    let forwarded!: ReturnType<typeof useForwardExpose>
    mount(defineComponent({
      setup() {
        forwarded = useForwardExpose()
        return {}
      },
      template,
    }))
    await flushPromises()
    expect(forwarded.currentElement.value).toBeUndefined()
  })

  it.each([
    ['comment root', COMMENT_ROOT],
    ['text root', TEXT_ROOT],
    ['fragment of comments', `<!-- a --><!-- b -->`],
  ])('should not resolve to an element outside a %s', async (_, template) => {
    expect(await resolveCurrentElement(defineComponent({ template }))).toBeUndefined()
  })

  it.each([
    ['comment root', COMMENT_ROOT],
    ['text root', TEXT_ROOT],
  ])('should resolve undefined for a %s with no following element', async (_, template) => {
    expect(await resolveCurrentElement(defineComponent({ template }), true)).toBeUndefined()
  })

  it('should resolve the first element of a fragment that starts with text', async () => {
    const Child = defineComponent({ template: `leading text <button id="own">ok</button>` })
    const element = await resolveCurrentElement(Child)
    expect(element).toBeInstanceOf(HTMLButtonElement)
    expect(element.id).toBe('own')
  })

  it('should resolve through a component that wraps a fragment', async () => {
    const Frag = defineComponent({ template: `leading <button id="own">ok</button>` })
    const Hoc = defineComponent({ components: { Frag }, template: `<Frag />` })
    expect((await resolveCurrentElement(Hoc))?.id).toBe('own')
  })

  it('should resolve Primitive as-child with a v-if comment before the element', async () => {
    const Inner = defineComponent({
      components: { Primitive },
      template: `<Primitive as-child><template v-if="false"><i /></template><button id="own">b</button></Primitive>`,
    })
    expect((await resolveCurrentElement(Inner))?.id).toBe('own')
  })

  it('should not resolve to an element outside a component that wraps a comment root', async () => {
    const Empty = defineComponent({ template: COMMENT_ROOT })
    const Hoc = defineComponent({ components: { Empty }, template: `<Empty />` })
    expect(await resolveCurrentElement(Hoc)).toBeUndefined()
  })
})
