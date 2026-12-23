import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, nextTick, ref } from 'vue'
import { SplitterGroup, SplitterPanel, SplitterResizeHandle } from '.'
import Splitter from './story/_Splitter.vue'

// Simple a11y test for now
describe('test splitter functionalities', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('should pass axe accessibility tests', async () => {
    const wrapper = mount(Splitter)
    await nextTick()
    expect(await axe(wrapper.element, {
      rules: {
        'label': { enabled: false },
        'nested-interactive': { enabled: false },
      },
    })).toHaveNoViolations()
  })
})

// Regression test for https://github.com/unovue/reka-ui/issues/2509
// Bug 1: nested sizeUnit="px" group ignores defaultSize due to a ResizeObserver
// timing issue where the inner group is measured before the outer group's flex
// layout completes, producing a near-zero container size at initialization.
describe('nested px SplitterGroup layout re-initialization (issue #2509)', () => {
  const resizeCallbacks: ResizeObserverCallback[] = []

  beforeEach(() => {
    resizeCallbacks.length = 0
    vi.stubGlobal('ResizeObserver', class MockResizeObserver {
      private callback: ResizeObserverCallback
      constructor(callback: ResizeObserverCallback) {
        this.callback = callback
        resizeCallbacks.push(callback)
      }

      observe() {}
      unobserve() {}
      disconnect() {
        const idx = resizeCallbacks.indexOf(this.callback)
        if (idx !== -1)
          resizeCallbacks.splice(idx, 1)
      }
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  function fireResize(width: number) {
    resizeCallbacks.forEach(cb =>
      cb(
        [{ contentRect: { width, height: 600 } } as ResizeObserverEntry],
        {} as ResizeObserver,
      ),
    )
  }

  it('should re-initialize layout when container grows from a tiny initial size', async () => {
    // This component starts with no panels so we can fire a ResizeObserver callback
    // with a tiny size BEFORE the panels register — replicating the exact timing
    // that occurs with nested SplitterGroups in a browser.
    const showPanels = ref(false)

    const TestComponent = defineComponent({
      components: { SplitterGroup, SplitterPanel, SplitterResizeHandle },
      setup() {
        return { showPanels }
      },
      template: `
        <SplitterGroup direction="horizontal">
          <template v-if="showPanels">
            <SplitterPanel id="sidebar" size-unit="px" :default-size="200" :min-size="100" />
            <SplitterResizeHandle />
            <SplitterPanel id="content" />
          </template>
        </SplitterGroup>
      `,
    })

    const wrapper = mount(TestComponent)
    const splitterGroup = wrapper.findComponent(SplitterGroup)

    // Simulate the inner group being measured while the outer group is still
    // laying out: container reports only 3.45px.
    fireResize(3.45)
    await nextTick()

    // Now panels mount — they register with groupSizeInPixels already = 3.45.
    // The panelDataArrayChanged watcher will initialize a wrong layout.
    showPanels.value = true
    await nextTick() // re-render + registerPanel calls
    await nextTick() // panelDataArrayChanged watcher fires (wrong layout)

    // Outer group finishes layout: container jumps to its real size.
    fireResize(923)
    await nextTick() // groupSizeInPixels watcher detects tiny initSize → triggers re-init
    await nextTick() // panelDataArrayChanged watcher fires with correct 923px size

    // The most recent 'layout' event should contain the sidebar at ~200px
    // (i.e. 200 / 923 * 100 ≈ 21.67% converted back to px) and the content
    // panel absorbing the remainder as a percentage.
    // emitted() wraps each call as [args], so emitted()[n][0] is the layout array.
    const events = splitterGroup.emitted('layout') as [number[]][]
    expect(events).toBeDefined()
    expect(events!.length).toBeGreaterThan(0)

    const lastLayout = events!.at(-1)![0]
    // Sidebar panel (px): should be close to its 200px defaultSize
    expect(lastLayout[0]).toBeCloseTo(200, 0)
    // Content panel (%): should occupy the bulk of the remaining space
    expect(lastLayout[1]).toBeGreaterThan(50)
  })

  // Regression test: with sizeUnit="px" the panel is visually collapsed but
  // data-state stays "expanded". px constraints are converted px→% and the
  // layout renormalized to sum to 100, so panelSize drifts from collapsedSize
  // by a float epsilon and the old strict `===` comparison failed.
  it('should set data-state="collapsed" for a collapsed px panel', async () => {
    const showPanels = ref(false)

    const TestComponent = defineComponent({
      components: { SplitterGroup, SplitterPanel, SplitterResizeHandle },
      setup() {
        return { showPanels }
      },
      // Group width 923px is intentionally indivisible by the px constraints so
      // the px→% conversion produces non-terminating decimals.
      template: `
        <SplitterGroup direction="horizontal">
          <template v-if="showPanels">
            <SplitterPanel
              id="sidebar"
              ref="sidebar"
              size-unit="px"
              collapsible
              :collapsed-size="80"
              :default-size="300"
              :min-size="150"
            />
            <SplitterResizeHandle />
            <SplitterPanel id="content" />
          </template>
        </SplitterGroup>
      `,
    })

    const wrapper = mount(TestComponent)
    await nextTick()

    // Establish a real group size before the panels register, so px constraints
    // can be converted and the layout initialized with a defined panel size.
    fireResize(923)
    await nextTick()

    showPanels.value = true
    await nextTick() // registerPanel
    await nextTick() // panelDataArrayChanged → layout init

    const sidebar = wrapper.find('#sidebar')
    expect(sidebar.attributes('data-state')).toBe('expanded')

    // Collapse via the public API; the panel reaches collapsedSize through
    // adjustLayoutByDelta, leaving panelSize a float-epsilon off collapsedSize.
    ;(wrapper.vm.$refs.sidebar as { collapse: () => void }).collapse()
    await nextTick()

    expect(sidebar.attributes('data-state')).toBe('collapsed')
  })

  // Regression test for https://github.com/unovue/reka-ui/issues/3131
  // Enter on the handle only updated the drawn layout, so data-state kept
  // reporting the pre-Enter state and collapse()/expand() acted on it.
  it('should update data-state when a panel is collapsed with Enter on the handle', async () => {
    const TestComponent = defineComponent({
      components: { SplitterGroup, SplitterPanel, SplitterResizeHandle },
      template: `
        <SplitterGroup direction="horizontal">
          <SplitterPanel id="sidebar" collapsible :collapsed-size="0" :default-size="40" :min-size="20" />
          <SplitterResizeHandle id="handle" />
          <SplitterPanel id="content" />
        </SplitterGroup>
      `,
    })

    const wrapper = mount(TestComponent)
    await nextTick()
    fireResize(923)
    await nextTick()
    await nextTick()

    const sidebar = wrapper.find('#sidebar')
    expect(sidebar.attributes('data-state')).toBe('expanded')

    await wrapper.find('#handle').trigger('keydown', { key: 'Enter' })
    expect(sidebar.attributes('data-state')).toBe('collapsed')

    await wrapper.find('#handle').trigger('keydown', { key: 'Enter' })
    expect(sidebar.attributes('data-state')).toBe('expanded')
  })
})

// Layout init converts px constraints to percentages, which needs a measured
// group. If panels register while the group is 0px wide (a hidden tab, a
// collapsed container), that init bails out; once the group gets a real size
// the layout must be initialized, otherwise every drag asserts.
describe('px SplitterGroup mounted at 0px', () => {
  const observers: { callback: ResizeObserverCallback, target: Element | null }[] = []
  let groupWidth = 0

  beforeEach(() => {
    observers.length = 0
    groupWidth = 0
    vi.stubGlobal('ResizeObserver', class MockResizeObserver {
      private entry: { callback: ResizeObserverCallback, target: Element | null }
      constructor(callback: ResizeObserverCallback) {
        this.entry = { callback, target: null }
        observers.push(this.entry)
      }

      observe(target: Element) {
        this.entry.target = target
      }

      unobserve() {}
      disconnect() {
        const idx = observers.indexOf(this.entry)
        if (idx !== -1)
          observers.splice(idx, 1)
      }
    })
    // jsdom has no layout: report the simulated width for the group element.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const width = this.hasAttribute('data-panel-group') ? groupWidth : 0
      return new DOMRect(0, 0, width, 400)
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  function resizeGroup(width: number) {
    groupWidth = width
    observers
      .filter(({ target }) => target?.hasAttribute('data-panel-group'))
      .forEach(({ callback }) => callback(
        [{ contentRect: { width, height: 400 } } as ResizeObserverEntry],
        {} as ResizeObserver,
      ))
  }

  const showSecond = ref(true)
  const TestComponent = defineComponent({
    components: { SplitterGroup, SplitterPanel, SplitterResizeHandle },
    setup() {
      return { showSecond }
    },
    template: `
      <SplitterGroup direction="horizontal">
        <SplitterPanel id="first" size-unit="px" :default-size="170" :min-size="140" />
        <template v-if="showSecond">
          <SplitterResizeHandle />
          <SplitterPanel id="second" size-unit="px" :min-size="220" />
        </template>
      </SplitterGroup>
    `,
  })

  function flexGrow(wrapper: ReturnType<typeof mount>, id: string) {
    return Number((wrapper.find(`#${id}`).element as HTMLElement).style.flexGrow)
  }

  it('should initialize the layout once the group is measured', async () => {
    showSecond.value = true
    const wrapper = mount(TestComponent, { attachTo: document.body })
    await nextTick()

    resizeGroup(600)
    await nextTick() // groupSizeInPixels watcher
    await nextTick() // panelDataArrayChanged watcher → layout init

    expect(flexGrow(wrapper, 'first')).toBeCloseTo(170 / 600 * 100, 1)
    expect(flexGrow(wrapper, 'first') + flexGrow(wrapper, 'second')).toBeCloseTo(100, 1)
    wrapper.unmount()
  })

  it('should include a panel added while the group was 0px wide', async () => {
    showSecond.value = false
    groupWidth = 600
    const wrapper = mount(TestComponent, { attachTo: document.body })
    await nextTick()
    resizeGroup(600)
    await nextTick()

    resizeGroup(0)
    await nextTick()
    showSecond.value = true
    await nextTick() // registerPanel
    await nextTick() // panelDataArrayChanged watcher bails out at 0px

    resizeGroup(600)
    await nextTick()
    await nextTick()

    expect(flexGrow(wrapper, 'first') + flexGrow(wrapper, 'second')).toBeCloseTo(100, 1)
    wrapper.unmount()
  })
})
