import type { VNode } from 'vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it, onTestFinished } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import {
  DialogContent,
  DialogPortal,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
  PopoverTrigger,
  RadioGroupItem,
  RadioGroupRoot,
  SelectContent,
  SelectItem,
  SelectItemText,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectViewport,
  TabsContent,
  TabsList,
  TabsRoot,
  TabsTrigger,
  ToggleGroupItem,
  ToggleGroupRoot,
} from '@/index'

const parts: Record<string, () => VNode> = {
  DropdownMenu: () => h(DropdownMenuRoot, { defaultOpen: true }, () => [
    h(DropdownMenuTrigger, () => 'Open'),
    h(DropdownMenuPortal, () => h(DropdownMenuContent, () => h(DropdownMenuItem, () => 'Item'))),
  ]),
  Popover: () => h(PopoverRoot, { defaultOpen: true }, () => [
    h(PopoverTrigger, () => 'Open'),
    h(PopoverPortal, () => h(PopoverContent, () => h('button', 'Inside'))),
  ]),
  Dialog: () => h(DialogRoot, { defaultOpen: true }, () => [
    h(DialogTrigger, () => 'Open'),
    h(DialogPortal, () => h(DialogContent, () => [h(DialogTitle, () => 'Title'), h('button', 'Inside')])),
  ]),
  Select: () => h(SelectRoot, { defaultOpen: true }, () => [
    h(SelectTrigger, () => h(SelectValue)),
    h(SelectPortal, () => h(SelectContent, () => h(SelectViewport, () => h(SelectItem, { value: 'a' }, () => h(SelectItemText, () => 'A'))))),
  ]),
  Tabs: () => h(TabsRoot, { defaultValue: 'a' }, () => [
    h(TabsList, () => h(TabsTrigger, { value: 'a' }, () => 'A')),
    h(TabsContent, { value: 'a' }, () => 'Content'),
  ]),
  ToggleGroup: () => h(ToggleGroupRoot, { type: 'single' }, () => h(ToggleGroupItem, { value: 'a' }, () => 'A')),
  RadioGroup: () => h(RadioGroupRoot, { defaultValue: 'a' }, () => h(RadioGroupItem, { value: 'a' })),
}

// A second render cuts off the moves a `TransitionGroup` just started (#613).
describe('a list that removes a row', () => {
  it.each(Object.keys(parts))('renders once when the row held an open or mounted %s', async (name) => {
    const rows = ref(['a', 'b'])
    let renders = 0
    const wrapper = mount(defineComponent({
      setup: () => () => {
        renders++
        return h('div', rows.value.map(row => h('div', { key: row }, row === 'a' ? [parts[name]()] : row)))
      },
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())
    // An open popup takes the focus a few ticks after it mounted.
    await new Promise(resolve => setTimeout(resolve, 100))
    renders = 0

    rows.value = ['b']
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 50))
    expect(renders).toBe(1)
  })
})
