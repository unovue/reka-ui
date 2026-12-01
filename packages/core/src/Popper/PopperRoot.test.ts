import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { h } from 'vue'
import { DropdownMenuRoot, DropdownMenuTrigger } from '@/DropdownMenu'
import { HoverCardRoot, HoverCardTrigger } from '@/HoverCard'
import { PopoverRoot, PopoverTrigger } from '@/Popover'
import { TooltipProvider, TooltipRoot, TooltipTrigger } from '@/Tooltip'

enableAutoUnmount(afterEach)

describe('popper family roots', () => {
  it('provide the popper root without rendering a PopperRoot component', () => {
    const wrapper = mount(() => h(TooltipProvider, null, () => [1, 2, 3].map(n =>
      h(TooltipRoot, { key: n }, () => h(TooltipTrigger, null, () => `Trigger ${n}`)),
    )))

    expect(wrapper.findAll('button')).toHaveLength(3)
    expect(wrapper.findAllComponents({ name: 'PopperRoot' })).toHaveLength(0)
  })

  it.each([
    ['HoverCard', () => h(HoverCardRoot, null, () => h(HoverCardTrigger, null, () => 'Trigger'))],
    ['Popover', () => h(PopoverRoot, null, () => h(PopoverTrigger, null, () => 'Trigger'))],
    ['DropdownMenu', () => h(DropdownMenuRoot, null, () => h(DropdownMenuTrigger, null, () => 'Trigger'))],
  ])('%s renders no PopperRoot component', (_, render) => {
    const wrapper = mount(render)
    expect(wrapper.findAllComponents({ name: 'PopperRoot' })).toHaveLength(0)
  })
})
