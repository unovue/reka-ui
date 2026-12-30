import { fireEvent } from '@testing-library/vue'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuRoot, DropdownMenuTrigger } from '@/DropdownMenu'
import { TagGroupItem, TagGroupItemText, TagGroupRoot } from '@/TagGroup'
import { TagsInputInput, TagsInputItem, TagsInputItemText, TagsInputRoot } from '@/TagsInput'
import { ToggleGroupItem, ToggleGroupRoot } from '@/ToggleGroup'
import { ToolbarButton, ToolbarLink, ToolbarRoot } from '@/Toolbar'

// Item parts bind their own attrs and the consumer's fallthrough attrs on one
// element. An item rendered without attrs skips the merge; these pin that the
// element is the same either way, and that a merge keeps its precedence.

function normalize(html: string) {
  return html.replace(/reka-[\w-]*?-?v-\d+(-\d+)?/g, 'reka-id').replace(/v-\d+(-\d+)?/g, 'v-id')
}

function consumerAttrs() {
  return {
    'class': 'x',
    'style': 'color: red',
    'data-test': 't',
    'data-state': 'consumer',
    'tabindex': '7',
    'onClick': vi.fn(),
    'onKeydown': vi.fn(),
  }
}

let wrapper: ReturnType<typeof mount> | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
})

// The part under test is found by its DOM, so the no-attrs case passes it none at all.
let find: () => HTMLElement

async function mountWith(template: string, components: Record<string, any>, attrs: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  wrapper = mount(defineComponent({
    components,
    setup: () => ({ attrs, ...extra }),
    template,
  }), { attachTo: document.body })
  for (let i = 0; i < 3; i++)
    await nextTick()
  return find()
}

describe('menuItem (MenuItemImpl)', () => {
  beforeEach(() => {
    find = () => document.querySelector<HTMLElement>('[role=menuitem]')!
  })

  const template = `<DropdownMenuRoot :default-open="true">
    <DropdownMenuTrigger>Open</DropdownMenuTrigger>
    <DropdownMenuContent>
      <DropdownMenuItem v-bind="attrs" @select="onSelect">One</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenuRoot>`
  const components = { DropdownMenuRoot, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem }

  it('renders the same element without attrs', async () => {
    const el = await mountWith(template, components, {}, { onSelect: () => {} })
    expect(normalize(el.outerHTML)).toMatchInlineSnapshot(`"<div id="reka-id" data-reka-collection-item="" role="menuitem" tabindex="-1">One</div>"`)
  })

  it('merges consumer attrs, runs both handlers, and lets attrs win', async () => {
    const attrs = consumerAttrs()
    const onSelect = vi.fn((event: Event) => event.preventDefault())
    const el = await mountWith(template, components, attrs, { onSelect })
    expect(el.classList.contains('x')).toBe(true)
    expect(el.style.color).toBe('red')
    expect(el.getAttribute('data-test')).toBe('t')
    // MenuItemImpl binds attrs over its own: the consumer's value wins.
    expect(el.getAttribute('data-state')).toBe('consumer')
    expect(el.getAttribute('tabindex')).toBe('7')
    await fireEvent.click(el)
    expect(attrs.onClick).toHaveBeenCalledTimes(1)
    expect(onSelect).toHaveBeenCalledTimes(1)
    await fireEvent.keyDown(el, { key: 'a' })
    expect(attrs.onKeydown).toHaveBeenCalledTimes(1)
  })
})

describe('tagsInputItem', () => {
  beforeEach(() => {
    find = () => document.querySelector<HTMLElement>('[data-reka-collection-item]')!
  })

  const template = `<TagsInputRoot :default-value="['a']">
    <TagsInputItem value="a" v-bind="attrs"><TagsInputItemText /></TagsInputItem>
    <TagsInputInput />
  </TagsInputRoot>`
  const components = { TagsInputRoot, TagsInputItem, TagsInputItemText, TagsInputInput }

  it('renders the same element without attrs', async () => {
    const el = await mountWith(template, components, {})
    expect(normalize(el.outerHTML)).toMatchInlineSnapshot(`"<div data-reka-collection-item="" data-state="unchecked" aria-labelledby="reka-id" aria-current="false"><span id="reka-id">a</span></div>"`)
  })

  it('merges consumer attrs, runs the consumer handlers, and keeps its own values', async () => {
    const attrs = consumerAttrs()
    const el = await mountWith(template, components, attrs)
    expect(el.classList.contains('x')).toBe(true)
    expect(el.style.color).toBe('red')
    expect(el.getAttribute('data-test')).toBe('t')
    // The item's own `data-state` wins over the consumer's.
    expect(el.getAttribute('data-state')).toBe('unchecked')
    expect(el.getAttribute('aria-labelledby')).toBe(el.querySelector('span')!.id)
    await fireEvent.click(el)
    expect(attrs.onClick).toHaveBeenCalledTimes(1)
    await fireEvent.keyDown(el, { key: 'a' })
    expect(attrs.onKeydown).toHaveBeenCalledTimes(1)
  })
})

describe('tagGroupItem', () => {
  beforeEach(() => {
    find = () => document.querySelector<HTMLElement>('[role=row]')!
  })

  const template = `<TagGroupRoot v-model="selected" aria-label="Tags" selection-mode="single">
    <TagGroupItem value="a" v-bind="attrs"><TagGroupItemText>A</TagGroupItemText></TagGroupItem>
    <TagGroupItem value="b"><TagGroupItemText>B</TagGroupItemText></TagGroupItem>
  </TagGroupRoot>`
  const components = { TagGroupRoot, TagGroupItem, TagGroupItemText }

  it('renders the same element without attrs', async () => {
    const el = await mountWith(template, components, {}, { selected: ref() })
    expect(normalize(el.outerHTML)).toMatchInlineSnapshot(`"<div data-reka-collection-item="" tabindex="-1" data-state="unchecked" id="reka-id" role="row" aria-selected="false"><div role="gridcell" style="display: contents;"><span>A</span></div></div>"`)
  })

  it('merges consumer attrs, runs both handlers, and keeps its own values', async () => {
    const attrs = consumerAttrs()
    const selected = ref<string>()
    const el = await mountWith(template, components, attrs, { selected })
    expect(el.classList.contains('x')).toBe(true)
    expect(el.style.color).toBe('red')
    expect(el.getAttribute('data-test')).toBe('t')
    // The roving tab stop wins over the consumer's `tabindex`.
    expect(el.getAttribute('tabindex')).not.toBe('7')
    expect(el.getAttribute('data-state')).not.toBe('consumer')
    await fireEvent.click(el)
    expect(attrs.onClick).toHaveBeenCalledTimes(1)
    expect(selected.value).toBe('a')
    await fireEvent.keyDown(el, { key: 'a' })
    expect(attrs.onKeydown).toHaveBeenCalledTimes(1)
  })
})

describe('toggleGroupItem', () => {
  beforeEach(() => {
    find = () => document.querySelectorAll<HTMLElement>('button')[0]
  })

  const template = `<ToggleGroupRoot v-model="selected" type="single">
    <ToggleGroupItem value="a" v-bind="attrs">A</ToggleGroupItem>
    <ToggleGroupItem value="b">B</ToggleGroupItem>
  </ToggleGroupRoot>`
  const components = { ToggleGroupRoot, ToggleGroupItem }

  it('renders the same element without attrs', async () => {
    const el = await mountWith(template, components, {}, { selected: ref() })
    expect(normalize(el.outerHTML)).toMatchInlineSnapshot(`"<button type="button" data-state="unchecked" aria-pressed="false" data-reka-collection-item="" tabindex="-1" value="a">A</button>"`)
  })

  it('renders the same element without attrs or roving focus', async () => {
    const el = await mountWith(template.replace('type="single"', 'type="single" :roving-focus="false"'), components, {}, { selected: ref() })
    expect(normalize(el.outerHTML)).toMatchInlineSnapshot(`"<button type="button" data-state="unchecked" aria-pressed="false" value="a">A</button>"`)
  })

  it('merges consumer attrs, runs both handlers, and keeps its own values', async () => {
    const attrs = consumerAttrs()
    const selected = ref<string>()
    const el = await mountWith(template, components, attrs, { selected })
    expect(el.classList.contains('x')).toBe(true)
    expect(el.style.color).toBe('red')
    expect(el.getAttribute('data-test')).toBe('t')
    expect(el.getAttribute('tabindex')).not.toBe('7')
    // Attrs pass on to the nested `Toggle`, which lets a consumer `data-state` win.
    expect(el.getAttribute('data-state')).toBe('consumer')
    expect(el.getAttribute('aria-pressed')).toBe('false')
    await fireEvent.click(el)
    expect(attrs.onClick).toHaveBeenCalledTimes(1)
    expect(selected.value).toBe('a')
    expect(el.getAttribute('aria-pressed')).toBe('true')
    await fireEvent.keyDown(el, { key: 'a' })
    expect(attrs.onKeydown).toHaveBeenCalledTimes(1)
  })
})

describe('toolbarLink', () => {
  beforeEach(() => {
    find = () => document.querySelector<HTMLElement>('a')!
  })

  const template = `<ToolbarRoot aria-label="Tools">
    <ToolbarLink v-bind="attrs">Link</ToolbarLink>
    <ToolbarButton>B</ToolbarButton>
  </ToolbarRoot>`
  const components = { ToolbarRoot, ToolbarLink, ToolbarButton }

  it('renders the same element without attrs', async () => {
    const el = await mountWith(template, components, {})
    expect(normalize(el.outerHTML)).toMatchInlineSnapshot(`"<a data-reka-collection-item="" tabindex="-1" data-orientation="horizontal">Link</a>"`)
  })

  it('merges consumer attrs, runs both handlers, and keeps its own values', async () => {
    const attrs = consumerAttrs()
    const el = await mountWith(template, components, attrs)
    expect(el.classList.contains('x')).toBe(true)
    expect(el.style.color).toBe('red')
    expect(el.getAttribute('data-test')).toBe('t')
    expect(el.getAttribute('data-state')).toBe('consumer')
    expect(el.getAttribute('tabindex')).not.toBe('7')
    // Space runs the consumer's keydown and the link's own, which clicks it.
    await fireEvent.keyDown(el, { key: ' ' })
    expect(attrs.onKeydown).toHaveBeenCalledTimes(1)
    expect(attrs.onClick).toHaveBeenCalledTimes(1)
  })
})

describe('toolbarButton', () => {
  beforeEach(() => {
    find = () => document.querySelectorAll<HTMLElement>('button')[1]
  })

  const template = `<ToolbarRoot aria-label="Tools">
    <ToolbarButton>First</ToolbarButton>
    <ToolbarButton v-bind="attrs">B</ToolbarButton>
  </ToolbarRoot>`
  const components = { ToolbarRoot, ToolbarButton }

  it('renders the same element without attrs', async () => {
    const el = await mountWith(template, components, {})
    expect(normalize(el.outerHTML)).toMatchInlineSnapshot(`"<button data-reka-collection-item="" tabindex="-1" data-orientation="horizontal" type="button">B</button>"`)
  })

  it('merges consumer attrs, runs both handlers, and keeps its own values', async () => {
    const attrs = consumerAttrs()
    const el = await mountWith(template, components, attrs)
    expect(el.classList.contains('x')).toBe(true)
    expect(el.style.color).toBe('red')
    expect(el.getAttribute('data-test')).toBe('t')
    expect(el.getAttribute('type')).toBe('button')
    // Not the tab stop: the roving `tabindex` wins over the consumer's.
    expect(el.getAttribute('tabindex')).toBe('-1')
    await fireEvent.click(el)
    expect(attrs.onClick).toHaveBeenCalledTimes(1)
    // The roving focus handler makes the focused button the tab stop.
    el.focus()
    await fireEvent.focus(el)
    await nextTick()
    expect(el.getAttribute('tabindex')).toBe('0')
    await fireEvent.keyDown(el, { key: 'a' })
    expect(attrs.onKeydown).toHaveBeenCalledTimes(1)
  })
})
