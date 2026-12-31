import type { DOMWrapper, VueWrapper } from '@vue/test-utils'
import { mount } from '@vue/test-utils'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { defineComponent, h, nextTick, ref } from 'vue'
import { useKbd } from '@/shared'
import { TreeItem, TreeRoot, TreeVirtualizer } from '.'
import Tree from './story/_Tree.vue'

const kbd = useKbd()

describe('given default Tree', () => {
  // const kbd = useKbd()
  let wrapper: VueWrapper<InstanceType<typeof Tree>>
  let content: DOMWrapper<Element>
  let items: DOMWrapper<Element>[]

  const updateItems = () => {
    items = wrapper.findAll('[role=treeitem]')
  }

  beforeEach(() => {
    document.body.innerHTML = ''
    wrapper = mount(Tree, { attachTo: document.body, props: { selectionBehavior: 'toggle' } })
    content = wrapper.find('[role=tree]')
    updateItems()
  })

  it('should pass axe accessibility tests', async () => {
    expect(await axe(wrapper.element)).toHaveNoViolations()
  })

  it('should render snapshot', () => {
    expect(wrapper.html()).toMatchSnapshot()
  })

  it('should select and deselect item', async () => {
    const item = items[0]
    await item.trigger('click')
    expect(item.attributes('aria-selected')).toBe('true')
    await item.trigger('click')
    expect(item.attributes('aria-selected')).toBe('false')
  })

  describe('when expand item by press ArrowRight', async () => {
    beforeEach(async () => {
      await items[1].trigger('keydown', { key: kbd.ARROW_RIGHT });
      (items[1].element as HTMLElement).focus()
      updateItems()
    })

    it('should pass axe accessibility tests', async () => {
      expect(await axe(wrapper.element)).toHaveNoViolations()
    })

    it('should expand the item, revealing it\'s item', () => {
      expect(items[2].text()).toBe('tree')
    })

    it('should close when press ArrowLeft', async () => {
      await items[1].trigger('keydown', { key: kbd.ARROW_LEFT })
      updateItems()
      expect(items[2].text()).toBe('routes')
      expect(items[2].text()).not.toBe('tree')
    })

    it('should focus on parent when press ArrowLeft on child item', async () => {
      await items[2].trigger('keydown', { key: kbd.ARROW_DOWN })
      await items[3].trigger('keydown', { key: kbd.ARROW_LEFT })
      expect(document.activeElement).toBe(items[1].element)
    })

    it('should focus on child item when press ArriwRight', async () => {
      await items[1].trigger('keydown', { key: kbd.ARROW_RIGHT })
      expect(document.activeElement).toBe(items[2].element)
    })

    describe('when expand nested item', async () => {
      beforeEach(async () => {
        await items[2].trigger('keydown', { key: kbd.ARROW_RIGHT })
        updateItems()
      })

      it('should pass axe accessibility tests', async () => {
        expect(await axe(wrapper.element)).toHaveNoViolations()
      })

      it('should expand the nested item, revealing it\'s item ', () => {
        expect(items[3].text()).toBe('Tree.vue')
      })
    })
  })

  // Test: useTypeAhead
  describe('when typing letter', async () => {
    it('should highlight text starting with l', async () => {
      await content.trigger('keydown', { key: 'l' })
      const item = items.find(i => i.text().startsWith('l'))
      expect(document.activeElement).toBe(item?.element)
    })
  })

  describe('when holding `Shift` before typing a letter', async () => {
    it('should ignore the named key and highlight text starting with r', async () => {
      await content.trigger('keydown', { key: 'Shift', shiftKey: true })
      await content.trigger('keydown', { key: 'R', shiftKey: true })
      const item = items.find(i => i.text().startsWith('routes'))
      expect(document.activeElement).toBe(item?.element)
    })
  })

  describe('when pressing a letter with a modifier key', () => {
    it.each(['ctrlKey', 'altKey', 'metaKey'] as const)('should keep focus on the current item with %s held', async (modifier) => {
      const item = items.find(i => i.text().startsWith('routes'))!
      ;(item.element as HTMLElement).focus()
      await item.trigger('keydown', { key: 'l', [modifier]: true })
      expect(document.activeElement).toBe(item.element)
    })
  })

  describe('when selection behavior `replace`', () => {
    beforeEach(async () => {
      await wrapper.setProps({ selectionBehavior: 'replace' })
      await nextTick()
    })

    it('should not toggle off the selected value', async () => {
      const item = items[0]
      await item.trigger('click')
      await item.trigger('click')
      expect(item.attributes('aria-selected')).toBe('true')
    })

    it('should select and replace another item', async () => {
      const item = items[0]
      const newItem = items[1]
      await item.trigger('click')
      expect(item.attributes('aria-selected')).toBe('true')
      await newItem.trigger('click')
      expect(item.attributes('aria-selected')).toBe('false')
      expect(newItem.attributes('aria-selected')).toBe('true')
    })
  })
})

describe('given multiple `true` Tree', () => {
  let wrapper: VueWrapper<InstanceType<typeof Tree>>
  // let content: DOMWrapper<Element>
  let items: DOMWrapper<Element>[]

  beforeEach(async () => {
    document.body.innerHTML = ''
    wrapper = mount(Tree, { props: { multiple: true, selectionBehavior: 'toggle' }, attachTo: document.body })
    await nextTick()
    // content = wrapper.find('[role=tree]')
    items = wrapper.findAll('[role=treeitem]')
  })

  it('should select multiple items', async () => {
    await items[0].trigger('keydown', { key: kbd.ENTER })
    await items[0].trigger('keydown', { key: kbd.ARROW_DOWN })
    await items[1].trigger('keydown', { key: kbd.ARROW_DOWN })
    await items[2].trigger('keydown', { key: kbd.ENTER })

    expect(items[0].attributes('aria-selected')).toBe('true')
    expect(items[1].attributes('aria-selected')).toBe('false')
    expect(items[2].attributes('aria-selected')).toBe('true')
  })

  describe('when selection behavior `replace`', () => {
    beforeEach(async () => {
      wrapper.setProps({ selectionBehavior: 'replace' })
      await nextTick()
      await items[0].trigger('click');
      (items[0].element as HTMLElement).focus()
    })

    it('should not toggle off the selected value', async () => {
      const item = items[0]
      await item.trigger('click')
      await item.trigger('click')
      expect(item.attributes('aria-selected')).toBe('true')
    })

    it('should select and replace another item', async () => {
      const item = items[0]
      const newItem = items[1]
      expect(item.attributes('aria-selected')).toBe('true')
      await newItem.trigger('click')
      expect(item.attributes('aria-selected')).toBe('false')
      expect(newItem.attributes('aria-selected')).toBe('true')
    })

    describe('when keypress Shift + ArrowDown', () => {
      it('should select the next item', async () => {
        await items[0].trigger('keydown.shift', { key: kbd.ARROW_DOWN })
        expect(items[0].attributes('aria-selected')).toBe('true')
        expect(items[1].attributes('aria-selected')).toBe('true')
        expect(items[2].attributes('aria-selected')).toBe('false')

        await items[1].trigger('keydown.shift', { key: kbd.ARROW_DOWN })
        expect(items[0].attributes('aria-selected')).toBe('true')
        expect(items[1].attributes('aria-selected')).toBe('true')
        expect(items[2].attributes('aria-selected')).toBe('true')
      })
    })
  })
})

describe('given a Tree with a custom children structure', () => {
  const customItems = [
    { title: 'index.vue', icon: 'vue' },
    {
      title: 'lib',
      icon: 'folder',
      directories: [
        {
          title: 'tree',
          icon: 'folder',
          files: [
            {
              title: 'Tree.vue',
              icon: 'vue',
            },
            {
              title: 'TreeView.vue',
              icon: 'vue',
            },
          ],
        },
        {
          title: 'icons',
          icon: 'folder',
          files: [
            { title: 'JS.vue', icon: 'vue' },
            { title: 'vue.vue', icon: 'vue' },
          ],
        },
      ],
      files: [
        {
          title: 'index.js',
          icon: 'js',
        },
      ],
    },
    {
      title: 'routes',
      icon: 'folder',
      directories: [
        {
          title: 'contents',
          icon: 'folder',
          files: [
            {
              title: '+layout.vue',
              icon: 'vue',
            },
            {
              title: '+page.vue',
              icon: 'vue',
            },
          ],
        },
      ],
    },
  ]

  let wrapper: VueWrapper<InstanceType<typeof Tree>>
  // let content: DOMWrapper<Element>
  let items: DOMWrapper<Element>[]

  beforeEach(async () => {
    document.body.innerHTML = ''
    wrapper = mount(Tree, { props: { items: customItems, multiple: true, selectionBehavior: 'toggle', getChildren: val => (!val.files) ? val.directories : (!val.directories) ? val.files : [...val.directories, ...val.files] }, attachTo: document.body })
    await nextTick()
    // content = wrapper.find('[role=tree]')
    items = wrapper.findAll('[role=treeitem]')
  })

  const updateItems = () => {
    items = wrapper.findAll('[role=treeitem]')
  }

  describe('when expand item', async () => {
    beforeEach(async () => {
      await items[1].trigger('keydown', { key: kbd.ARROW_RIGHT });
      (items[1].element as HTMLElement).focus()
      updateItems()
    })

    it('should expand the item, revealing it\'s item', () => {
      expect(items[2].text()).toBe('tree')
    })

    describe('when expand nested item', async () => {
      beforeEach(async () => {
        await items[2].trigger('keydown', { key: kbd.ARROW_RIGHT })
        updateItems()
      })

      it('should expand the nested item, revealing it\'s item ', () => {
        expect(items[3].text()).toBe('Tree.vue')
      })
    })
  })
})

describe('selection with a custom child accessor', () => {
  const leaf = { title: 'leaf' }
  const branch = { title: 'branch', nodes: [leaf] }
  const root = { title: 'root', nodes: [branch] }

  function mountTree(props: { propagateSelect?: boolean, bubbleSelect?: boolean, selectionBehavior?: 'toggle' | 'replace', defaultValue?: Array<typeof leaf> }) {
    return mount(Tree, {
      props: {
        items: [root],
        getChildren: item => item.nodes,
        multiple: true,
        expanded: ['root', 'branch'],
        ...props,
      },
    })
  }

  it('selects and deselects all descendants of the parent', async () => {
    const wrapper = mountTree({ propagateSelect: true })
    const [parent, child, grandchild] = wrapper.findAll('[role=treeitem]')
    await parent.trigger('click')
    expect([child, grandchild].map(item => item.attributes('aria-selected'))).toEqual(['true', 'true'])
    await parent.trigger('click')
    expect([child, grandchild].map(item => item.attributes('aria-selected'))).toEqual(['false', 'false'])
  })

  it('keeps all descendants selected when clicking a selected parent with selectionBehavior="replace"', async () => {
    const wrapper = mountTree({ propagateSelect: true, selectionBehavior: 'replace' })
    const [parent, child, grandchild] = wrapper.findAll('[role=treeitem]')
    await parent.trigger('click')
    expect([parent, child, grandchild].map(item => item.attributes('aria-selected'))).toEqual(['true', 'true', 'true'])
    await parent.trigger('click')
    expect([parent, child, grandchild].map(item => item.attributes('aria-selected'))).toEqual(['true', 'true', 'true'])
  })

  it('selects each descendant once when some were selected before the parent', async () => {
    const wrapper = mountTree({ propagateSelect: true })
    const [parent, , grandchild] = wrapper.findAll('[role=treeitem]')
    await grandchild.trigger('click')
    await parent.trigger('click')
    expect(wrapper.getComponent(TreeRoot).emitted('update:modelValue')?.at(-1)).toEqual([[leaf, root, branch]])

    await grandchild.trigger('click')
    expect(grandchild.attributes('aria-selected')).toBe('false')
  })

  it('selects the parent once when it was selected before its only child', async () => {
    const wrapper = mountTree({ bubbleSelect: true })
    const [, parent, child] = wrapper.findAll('[role=treeitem]')
    await parent.trigger('click')
    await child.trigger('click')
    expect(wrapper.getComponent(TreeRoot).emitted('update:modelValue')?.at(-1)).toEqual([[branch, root, leaf]])

    await parent.trigger('click')
    expect(parent.attributes('aria-selected')).toBe('false')
  })

  it.each([
    { bubbleSelect: true, defaultValue: [leaf] },
    { propagateSelect: true, defaultValue: [root, branch] },
  ])('reports a partially selected subtree for %o', (props) => {
    const wrapper = mountTree(props)
    expect(wrapper.getComponent(TreeItem).vm.isIndeterminate).toBe(true)
  })
})

describe('given a Tree with bubbleSelect and propagateSelect', () => {
  const customItems = [
    {
      title: 'components',
      children: [
        {
          title: 'Home',
          children: [
            { title: 'Card.vue' },
            { title: 'Button.vue' },
          ],
        },
      ],
    },
  ]

  let wrapper: VueWrapper<InstanceType<typeof Tree>>
  let items: DOMWrapper<Element>[]

  beforeEach(async () => {
    document.body.innerHTML = ''
    wrapper = mount(Tree, { props: { items: customItems, expanded: ['components', 'Home'], multiple: true, propagateSelect: true, bubbleSelect: true } })
    await nextTick()
    items = wrapper.findAll('[role=treeitem]')
  })

  it('propagates changes down the tree', async () => {
    expect(items.map(i => i.attributes('aria-selected'))).toStrictEqual(['false', 'false', 'false', 'false'])
    await items[0].trigger('click')
    expect(items.map(i => i.attributes('aria-selected'))).toStrictEqual(['true', 'true', 'true', 'true'])
    await items[0].trigger('click')
    expect(items.map(i => i.attributes('aria-selected'))).toStrictEqual(['false', 'false', 'false', 'false'])
  })

  it('bubbles change up the tree', async () => {
    expect(items.map(i => i.attributes('aria-selected'))).toStrictEqual(['false', 'false', 'false', 'false'])
    await items[2].trigger('click')
    expect(items.map(i => i.attributes('aria-selected'))).toStrictEqual(['false', 'false', 'true', 'false'])
    await items[3].trigger('click')
    expect(items.map(i => i.attributes('aria-selected'))).toStrictEqual(['true', 'true', 'true', 'true'])
    await items[2].trigger('click')
    expect(items.map(i => i.attributes('aria-selected'))).toStrictEqual(['false', 'false', 'false', 'true'])
    await items[3].trigger('click')
    expect(items.map(i => i.attributes('aria-selected'))).toStrictEqual(['false', 'false', 'false', 'false'])
  })
})

describe('given a Tree with disabled items', () => {
  const treeItems = [
    { title: 'apple' },
    { title: 'banana' },
    { title: 'cherry' },
    { title: 'fruits', children: [{ title: 'grape' }, { title: 'kiwi' }] },
  ]

  function mountTree(disabledKeys: string[] = ['banana'], rootDisabled = false) {
    const wrapper = mount(defineComponent({
      setup() {
        return () => h(TreeRoot as any, {
          items: treeItems,
          getKey: (item: any) => item.title,
          selectionBehavior: 'toggle',
          disabled: rootDisabled,
          expanded: ['fruits'],
        }, {
          default: ({ flattenItems }: any) => flattenItems.map((item: any) =>
            h(TreeItem as any, {
              key: item._id,
              ...item.bind,
              disabled: disabledKeys.includes(item._id),
            }, { default: () => item.value.title }),
          ),
        })
      },
    }), { attachTo: document.body })
    return { wrapper, items: () => wrapper.findAll('[role=treeitem]') }
  }

  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('should set aria-disabled and data-disabled attributes', () => {
    const { items } = mountTree()
    expect(items()[1].attributes('aria-disabled')).toBe('true')
    expect(items()[1].attributes('data-disabled')).toBe('')
    expect(items()[0].attributes('aria-disabled')).toBeUndefined()
    expect(items()[0].attributes('data-disabled')).toBeUndefined()
  })

  it('should not select a disabled item on click or keydown', async () => {
    const { items } = mountTree()
    await items()[1].trigger('click')
    expect(items()[1].attributes('aria-selected')).toBe('false')
    await items()[1].trigger('keydown', { key: kbd.ENTER })
    expect(items()[1].attributes('aria-selected')).toBe('false')
  })

  it('should not toggle a disabled item', async () => {
    const { items } = mountTree(['fruits'])
    expect(items().length).toBe(6)

    await items()[3].trigger('click')
    expect(items().length).toBe(6)

    await items()[3].trigger('keydown', { key: kbd.ARROW_LEFT })
    expect(items().length).toBe(6)
  })

  it('should disable all items when root is disabled', async () => {
    const { items } = mountTree([], true)
    for (const item of items()) {
      expect(item.attributes('aria-disabled')).toBe('true')
    }
    await items()[0].trigger('click')
    expect(items()[0].attributes('aria-selected')).toBe('false')
  })
})

describe('given a Tree with a text field inside an item', () => {
  let wrapper: VueWrapper<any>
  let input: DOMWrapper<HTMLInputElement>

  // An inline rename is the common shape: the row stays a tree item, but while
  // it is being edited the keys belong to the input.
  const Fixture = defineComponent({
    setup() {
      const items = [
        { title: 'components', children: [{ title: 'Card.vue' }, { title: 'Button.vue' }] },
        { title: 'app.vue' },
      ]

      return () => h(
        TreeRoot,
        { items, getKey: (item: any) => item.title, defaultExpanded: ['components'] },
        {
          default: ({ flattenItems }: any) => flattenItems.map((item: any) =>
            h(
              TreeItem,
              { key: item._id, ...item.bind },
              () => {
                if (item.value.title === 'app.vue')
                  return h('input', { 'data-testid': 'rename' })
                if (item.value.title === 'Card.vue')
                  return h('select', { 'data-testid': 'picker' }, [h('option', 'components'), h('option', 'other')])
                return h('span', item.value.title)
              },
            ),
          ),
        },
      )
    },
  })

  function pressIn(target: HTMLElement, key: string) {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
    target.dispatchEvent(event)
    return event
  }

  beforeEach(async () => {
    document.body.innerHTML = ''
    wrapper = mount(Fixture, { attachTo: document.body })
    input = wrapper.find('[data-testid=rename]') as DOMWrapper<HTMLInputElement>
    input.element.focus()
    await nextTick()
  })

  it('leaves ArrowRight to the caret instead of walking the tree', async () => {
    const rowsBefore = wrapper.findAll('[role=treeitem]').length
    const event = pressIn(input.element, kbd.ARROW_RIGHT)
    await nextTick()

    expect(event.defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(input.element)
    expect(wrapper.findAll('[role=treeitem]')).toHaveLength(rowsBefore)
  })

  it('leaves ArrowLeft to the caret instead of jumping to the parent row', async () => {
    const rowsBefore = wrapper.findAll('[role=treeitem]').length
    const event = pressIn(input.element, kbd.ARROW_LEFT)
    await nextTick()

    expect(event.defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(input.element)
    expect(wrapper.findAll('[role=treeitem]')).toHaveLength(rowsBefore)
  })

  it('does not run typeahead while typing', async () => {
    // 'c' matches both "components" and "Card.vue"; typeahead would focus one.
    pressIn(input.element, 'c')
    await nextTick()

    expect(document.activeElement).toBe(input.element)
  })

  it('does not run typeahead while a select inside an item is focused', async () => {
    // A native select owns character keys for its own option typeahead.
    const picker = wrapper.find('[data-testid=picker]').element as HTMLSelectElement
    picker.focus()
    await nextTick()

    pressIn(picker, 'c')
    await nextTick()

    expect(document.activeElement).toBe(picker)
  })

  it('still walks the tree when the key lands on the item itself', async () => {
    const items = wrapper.findAll('[role=treeitem]')
    const folder = items[0]
    await folder.trigger('keydown', { key: kbd.ARROW_LEFT })

    // "components" was expanded, so ArrowLeft on the row collapses it.
    expect(wrapper.findAll('[role=treeitem]').length).toBeLessThan(items.length)
  })
})

describe('given a Tree with `loop`', () => {
  const treeItems = [
    { title: 'apple' },
    { title: 'banana' },
    { title: 'fruits', children: [{ title: 'grape' }, { title: 'kiwi' }] },
  ]

  async function mountTree(loop: boolean) {
    const wrapper = mount(defineComponent({
      setup() {
        return () => h(TreeRoot as any, {
          items: treeItems,
          getKey: (item: any) => item.title,
          defaultExpanded: ['fruits'],
          loop,
        }, {
          default: ({ flattenItems }: any) => flattenItems.map((item: any) =>
            h(TreeItem as any, { key: item._id, ...item.bind }, { default: () => item.value.title }),
          ),
        })
      },
    }), { attachTo: document.body })
    // items register with the collection after mount
    await nextTick()
    return wrapper.findAll('[role=treeitem]')
  }

  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('should wrap around the boundary items', async () => {
    const items = await mountTree(true)
    ;(items[0].element as HTMLElement).focus()

    await items[0].trigger('keydown', { key: kbd.ARROW_UP })
    await nextTick()
    expect(document.activeElement).toBe(items.at(-1)!.element)

    await items.at(-1)!.trigger('keydown', { key: kbd.ARROW_DOWN })
    await nextTick()
    expect(document.activeElement).toBe(items[0].element)
  })

  it('should stay on the boundary items without `loop`', async () => {
    const items = await mountTree(false)
    ;(items[0].element as HTMLElement).focus()

    await items[0].trigger('keydown', { key: kbd.ARROW_UP })
    await nextTick()
    expect(document.activeElement).toBe(items[0].element)
  })

  describe('when virtualized', () => {
    // jsdom reports zero-sized rects, so give the virtualizer a viewport to render into.
    const originalGetBoundingClientRect = window.HTMLElement.prototype.getBoundingClientRect
    beforeAll(() => {
      window.HTMLElement.prototype.scrollTo = vi.fn()
      globalThis.ResizeObserver ??= class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
      window.HTMLElement.prototype.getBoundingClientRect = function () {
        return { width: 200, height: 200, top: 0, left: 0, right: 200, bottom: 200, x: 0, y: 0, toJSON() {} }
      }
    })
    afterAll(() => {
      window.HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect
    })

    async function press(key: string, init: KeyboardEventInit = {}) {
      const target = document.activeElement as HTMLElement
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }))
      await nextTick()
      await new Promise(resolve => requestAnimationFrame(() => resolve(null)))
      await nextTick()
    }

    function mountVirtualTree(count: number, disabled: number[] = []) {
      const items = Array.from({ length: count }, (_, i) => ({ title: `item ${i}` }))
      const wrapper = mount(defineComponent({
        setup() {
          return () => h('div', { style: 'height: 200px; overflow: auto' }, h(TreeRoot as any, {
            items,
            getKey: (item: any) => item.title,
            loop: true,
          }, () => h(TreeVirtualizer as any, { textContent: (item: any) => item.title }, {
            default: ({ item }: any) => h(TreeItem as any, { ...item.bind, disabled: disabled.includes(item.index) }, { default: () => item.value.title }),
          })))
        },
      }), { attachTo: document.body })
      return wrapper
    }

    it('should wrap around the boundary items', async () => {
      const wrapper = mountVirtualTree(5)
      await nextTick()
      ;(wrapper.find('[data-index="0"]').element as HTMLElement).focus()

      await press(kbd.ARROW_UP)
      expect(document.activeElement?.getAttribute('data-index')).toBe('4')

      await press(kbd.ARROW_DOWN)
      expect(document.activeElement?.getAttribute('data-index')).toBe('0')
    })

    it('should wrap past disabled boundary items', async () => {
      const wrapper = mountVirtualTree(5, [0, 4])
      await nextTick()
      ;(wrapper.find('[data-index="1"]').element as HTMLElement).focus()

      await press(kbd.ARROW_UP)
      expect(document.activeElement?.getAttribute('data-index')).toBe('3')

      await press(kbd.ARROW_DOWN)
      expect(document.activeElement?.getAttribute('data-index')).toBe('1')
    })

    it.each(['ctrlKey', 'altKey', 'metaKey'] as const)('should not wrap with %s held', async (modifier) => {
      const wrapper = mountVirtualTree(5)
      await nextTick()
      ;(wrapper.find('[data-index="0"]').element as HTMLElement).focus()

      await press(kbd.ARROW_UP, { [modifier]: true })
      expect(document.activeElement?.getAttribute('data-index')).toBe('0')
    })

    it('should ignore named keys in typeahead', async () => {
      const wrapper = mountVirtualTree(5)
      await nextTick()
      ;(wrapper.find('[data-index="0"]').element as HTMLElement).focus()

      await press('Shift', { shiftKey: true })
      await press('I', { shiftKey: true })
      expect(document.activeElement?.getAttribute('data-index')).toBe('1')
    })

    it('should not wrap at the end of the rendered window', async () => {
      // jsdom never scrolls, so only the first window of the 100 items is rendered.
      const wrapper = mountVirtualTree(100)
      await nextTick()
      const lastRendered = wrapper.findAll('[role=treeitem]').at(-1)!
      expect(Number(lastRendered.attributes('data-index'))).toBeLessThan(99)
      ;(lastRendered.element as HTMLElement).focus()

      await press(kbd.ARROW_DOWN)
      expect(document.activeElement).toBe(lastRendered.element)
    })
  })
})

describe('given a Tree with a controlled `expanded`', () => {
  const treeItems = [
    { title: 'fruits', children: [{ title: 'grape' }, { title: 'kiwi' }] },
    { title: 'vegetables', children: [{ title: 'leek' }] },
  ]

  function mountTree(expanded: string[]) {
    return mount(defineComponent({
      props: { expanded: { type: Array, required: true } },
      setup(props) {
        return () => h(TreeRoot as any, {
          items: treeItems,
          getKey: (item: any) => item.title,
          expanded: props.expanded,
        }, {
          default: ({ flattenItems }: any) => flattenItems.map((item: any) =>
            h(TreeItem as any, { key: item._id, ...item.bind }, { default: () => item.value.title }),
          ),
        })
      },
    }), { attachTo: document.body, props: { expanded } })
  }

  const titles = (wrapper: VueWrapper) => wrapper.findAll('[role=treeitem]').map(item => item.text())

  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('should render the children of the expanded items only', () => {
    const wrapper = mountTree(['fruits'])
    expect(titles(wrapper)).toEqual(['fruits', 'grape', 'kiwi', 'vegetables'])
  })

  it('should render again when `expanded` changes', async () => {
    const wrapper = mountTree(['fruits'])
    await wrapper.setProps({ expanded: ['vegetables'] })
    expect(titles(wrapper)).toEqual(['fruits', 'vegetables', 'leek'])
    expect(wrapper.findAll('[role=treeitem]').map(item => item.attributes('aria-expanded')))
      .toEqual(['false', 'true', undefined])
  })
})

describe('given a multiple Tree with many selected keys', () => {
  interface Node { id: string, children?: Node[] }

  function build(depth: number, prefix: string): Node[] {
    return Array.from({ length: 4 }, (_, i) => {
      const id = `${prefix}-${i}`
      return depth > 0 ? { id, children: build(depth - 1, id) } : { id }
    })
  }
  const items = build(3, 'n')
  const all: Node[] = []
  const collect = (nodes: Node[]) => nodes.forEach((n) => {
    all.push(n)
    collect(n.children ?? [])
  })
  collect(items)
  const descendants = (n: Node): Node[] => (n.children ?? []).flatMap(c => [c, ...descendants(c)])
  // Every third node, plus a duplicate and an unknown key
  const selected = [...all.filter((_, i) => i % 3 === 0), all[0], { id: 'unknown' }]
  const selectedIds = selected.map(n => n.id)

  function render(props: Record<string, any>) {
    const states: Record<string, { selected: boolean, indeterminate: boolean | undefined }> = {}
    mount(defineComponent({
      setup: () => () => h(TreeRoot as any, {
        items,
        getKey: (n: Node) => n.id,
        multiple: true,
        modelValue: selected,
        expanded: all.map(n => n.id),
        ...props,
      }, {
        default: ({ flattenItems }: any) => flattenItems.map((item: any) => h(TreeItem as any, { key: item._id, ...item.bind }, {
          default: ({ isSelected, isIndeterminate }: any) => {
            states[item._id] = { selected: isSelected, indeterminate: isIndeterminate }
            return item._id
          },
        })),
      }),
    }))
    return states
  }

  it.each(['bubbleSelect', 'propagateSelect'])('matches a direct search of the model value with %s', (mode) => {
    const states = render({ [mode]: true })
    expect(Object.keys(states)).toHaveLength(all.length)
    for (const node of all) {
      const isSelected = selectedIds.includes(node.id)
      const kids = descendants(node)
      let indeterminate: boolean | undefined
      if (kids.length && mode === 'bubbleSelect')
        indeterminate = kids.some(k => selectedIds.includes(k.id)) && !kids.every(k => selectedIds.includes(k.id))
      else if (kids.length && isSelected)
        indeterminate = !kids.every(k => selectedIds.includes(k.id))
      expect(states[node.id], node.id).toEqual({ selected: isSelected, indeterminate })
    }
  })
})

describe('given a Tree whose items carry their subtree', () => {
  interface Node { id: string, label?: string, children?: Node[] }

  // Reading `visited` on a grandchild stands for walking the selected item's subtree.
  function build() {
    let visits = 0
    const leaf = (id: string): Node => Object.defineProperty({ id } as Node, 'visited', {
      enumerable: true,
      get: () => ++visits,
    })
    const items: Node[] = ['a', 'b'].map(id => ({
      id,
      label: id,
      children: [{ id: `${id}-0`, children: [leaf(`${id}-0-0`), leaf(`${id}-0-1`)] }],
    }))
    return { items, visits: () => visits }
  }

  function mountTree(props: Record<string, any>, items: Node[]) {
    const emitted: any[] = []
    const wrapper = mount(defineComponent({
      setup: () => () => h(TreeRoot as any, {
        items,
        'getKey': (n: Node) => n.id,
        'onUpdate:modelValue': (value: any) => emitted.push(value),
        ...props,
      }, {
        default: ({ flattenItems }: any) => flattenItems.map((item: any) => h(TreeItem as any, { key: item._id, ...item.bind }, () => item._id)),
      }),
    }), { attachTo: document.body })
    return { wrapper, emitted }
  }

  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('only calls getKey with an item when selecting and clearing a single value', async () => {
    const { wrapper } = mountTree({ getKey: (node: Node) => node.id.toUpperCase() }, [{ id: 'a' }])
    const item = wrapper.get('[role=treeitem]')

    expect(item.attributes('aria-selected')).toBe('false')
    await item.trigger('click')
    expect(item.attributes('aria-selected')).toBe('true')
    await item.trigger('click')
    expect(item.attributes('aria-selected')).toBe('false')
  })

  it.each([false, true])('should not walk the subtree of the selected item (multiple: %s)', async (multiple) => {
    const { items, visits } = build()
    const { wrapper, emitted } = mountTree({ multiple }, items)

    await wrapper.findAll('[role=treeitem]')[0].trigger('click')
    await nextTick()

    expect(emitted).toHaveLength(1)
    expect(wrapper.findAll('[role=treeitem]')[0].attributes('aria-selected')).toBe('true')
    expect(visits()).toBe(0)
  })

  // The children of a single selected item are not watched, so a change inside them is not a selection change.
  it('should not watch the children of a single selected item', async () => {
    const { items } = build()
    const selected = ref<Node>({ ...items[0] })
    const { emitted } = mountTree({ modelValue: selected.value }, items)

    selected.value.children!.push({ id: 'a-new' })
    await nextTick()

    expect(emitted).toHaveLength(0)
  })

  it('should emit when the parent pushes to or splices the selection in place', async () => {
    const { items } = build()
    const selected = ref<Node[]>([])
    const { wrapper, emitted } = mountTree({ multiple: true, modelValue: selected.value }, items)

    selected.value.push(items[0])
    await nextTick()
    expect(emitted).toHaveLength(1)
    expect(emitted[0].map((n: Node) => n.id)).toEqual(['a'])
    expect(wrapper.findAll('[role=treeitem]')[0].attributes('aria-selected')).toBe('true')

    selected.value.splice(0, 1, items[1])
    await nextTick()
    expect(emitted).toHaveLength(2)
    expect(emitted[1].map((n: Node) => n.id)).toEqual(['b'])
  })

  it('should emit when a field of an item in a multiple selection is changed in place', async () => {
    const { items } = build()
    const selected = ref<Node[]>([{ ...items[0] }])
    const { emitted } = mountTree({ multiple: true, modelValue: selected.value }, items)

    selected.value[0].label = 'renamed'
    await nextTick()

    expect(emitted).toHaveLength(1)
    expect(emitted[0][0].label).toBe('renamed')
  })

  it('should emit when a field of the selected item is changed in place', async () => {
    const { items } = build()
    const selected = ref<Node>({ ...items[0] })
    const { emitted } = mountTree({ modelValue: selected.value }, items)

    selected.value.label = 'renamed'
    await nextTick()

    expect(emitted).toHaveLength(1)
    expect(emitted[0].label).toBe('renamed')
  })
})
