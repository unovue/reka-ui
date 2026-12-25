import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref } from 'vue'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from '.'

function mountPopover(contentProps: Record<string, unknown> = {}, rootProps: Record<string, unknown> = {}, content: () => unknown = () => 'Content') {
  const Fixture = defineComponent({
    setup() {
      return () => h('div', { style: 'padding: 200px;' }, [
        h(PopoverRoot, rootProps, () => [
          h(PopoverTrigger, { 'data-testid': 'trigger', 'style': 'width: 100px; height: 30px;' }, () => 'Open'),
          h(PopoverPortal, null, () => h(PopoverContent, {
            'data-testid': 'content',
            'style': 'width: 150px; height: 50px;',
            ...contentProps,
          }, content)),
        ]),
        h('button', { 'data-testid': 'outside', 'style': 'position: fixed; top: 0; left: 0;' }, 'Outside'),
      ])
    },
  })
  mount(Fixture, { attachTo: document.body })
  const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
  return { get }
}

describe('given a Popover, in a real browser', () => {
  // jsdom has no layout, so positioning can only be asserted here.
  it.each([
    ['bottom', 8],
    ['top', 0],
  ] as const)('positions the content on the %s side with sideOffset %s', async (side, sideOffset) => {
    const { get } = mountPopover({ side, sideOffset })

    await userEvent.click(get('trigger')!)
    await expect.poll(() => get('content')?.getAttribute('data-side')).toBe(side)

    await expect.poll(() => {
      const trigger = get('trigger')!.getBoundingClientRect()
      const content = get('content')!.getBoundingClientRect()
      return Math.round(side === 'bottom' ? content.top - trigger.bottom : trigger.top - content.bottom)
    }).toBe(sideOffset)

    const trigger = get('trigger')!.getBoundingClientRect()
    const content = get('content')!.getBoundingClientRect()
    // Centre-aligned by default.
    expect(Math.round(content.left + content.width / 2)).toBe(Math.round(trigger.left + trigger.width / 2))
  })

  it('moves the content to the new element when the asChild trigger is swapped', async () => {
    const swapped = ref(false)
    mount(() => h(PopoverRoot, { defaultOpen: true }, () => [
      h(PopoverTrigger, { asChild: true }, () => swapped.value
        ? h('button', { 'key': 'b', 'data-testid': 'b', 'style': 'position: fixed; left: 300px; top: 200px;' }, 'B')
        : h('button', { 'key': 'a', 'data-testid': 'a', 'style': 'position: fixed; left: 200px; top: 100px;' }, 'A')),
      h(PopoverPortal, null, () => h(PopoverContent, { 'data-testid': 'content', 'align': 'start' }, () => 'Content')),
    ]), { attachTo: document.body })
    const rect = (id: string) => document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect()
    await expect.poll(() => [rect('content')?.left, rect('content')?.top]).toEqual([rect('a')!.left, rect('a')!.bottom])

    swapped.value = true
    await nextTick()
    await expect.poll(() => [rect('content')?.left, rect('content')?.top]).toEqual([300, rect('b')!.bottom])
  })

  it('moves the content when the component in the asChild trigger replaces its element', async () => {
    const swapped = ref(false)
    const Swapped = defineComponent(() => () => swapped.value
      ? h('button', { 'key': 'b', 'data-testid': 'b', 'style': 'position: fixed; left: 300px; top: 200px;' }, 'B')
      : h('button', { 'key': 'a', 'data-testid': 'a', 'style': 'position: fixed; left: 200px; top: 100px;' }, 'A'))
    mount(() => h(PopoverRoot, { defaultOpen: true }, () => [
      h(PopoverTrigger, { asChild: true }, () => h(Swapped)),
      h(PopoverPortal, null, () => h(PopoverContent, { 'data-testid': 'content', 'align': 'start' }, () => 'Content')),
    ]), { attachTo: document.body })
    const rect = (id: string) => document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect()
    await expect.poll(() => rect('content')?.left).toBe(200)

    swapped.value = true
    await nextTick()
    await expect.poll(() => [rect('content')?.left, rect('content')?.top]).toEqual([300, rect('b')!.bottom])
  })

  it('closes on an outside click and on Escape', async () => {
    const { get } = mountPopover()

    await userEvent.click(get('trigger')!)
    await expect.poll(() => get('content')).not.toBeNull()
    await userEvent.click(get('outside')!)
    await expect.poll(() => get('content')).toBeNull()

    await userEvent.click(get('trigger')!)
    await expect.poll(() => get('content')).not.toBeNull()
    await userEvent.keyboard('{Escape}')
    await expect.poll(() => get('content')).toBeNull()
    expect(document.activeElement).toBe(get('trigger'))
  })

  it.each([true, false])('leaves focus alone when closeAutoFocus is only prevented with modal=%s', async (modal) => {
    const { get } = mountPopover(
      { onCloseAutoFocus: (event: Event) => event.preventDefault() },
      { modal },
      () => h('input', { 'data-testid': 'inside' }),
    )

    await userEvent.click(get('trigger')!)
    await expect.poll(() => get('content')).not.toBeNull()
    await expect.poll(() => document.activeElement).toBe(get('inside'))
    await userEvent.keyboard('{Escape}')
    await expect.poll(() => get('content')).toBeNull()
    // The focus scope would restore focus on the next macrotask
    await new Promise(resolve => setTimeout(resolve))
    // Nothing restores focus, so it falls back to the body once the content is removed
    expect(document.activeElement).toBe(document.body)
  })
})
