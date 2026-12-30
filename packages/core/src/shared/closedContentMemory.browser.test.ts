import type { VNode } from 'vue'
import { describe, expect, it, onTestFinished } from 'vitest'
import { commands, userEvent } from 'vitest/browser'
import { createApp, h } from 'vue'
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
  PopoverTrigger,
} from '@/index'

const overlays: Record<string, () => VNode> = {
  DropdownMenu: () => h(DropdownMenuRoot, null, () => [
    h(DropdownMenuTrigger, { 'data-trigger': '' }, () => 'Open'),
    h(DropdownMenuPortal, () => h(DropdownMenuContent, { 'data-content': '' }, () => h(DropdownMenuItem, () => 'Item'))),
  ]),
  Popover: () => h(PopoverRoot, null, () => [
    h(PopoverTrigger, { 'data-trigger': '' }, () => 'Open'),
    h(PopoverPortal, () => h(PopoverContent, { 'data-content': '' }, () => h('button', 'Inside'))),
  ]),
}

/** Opens the overlay and closes it with Escape. Only a `WeakRef` to its content leaves this function. */
async function openAndClose(): Promise<WeakRef<Element>> {
  await userEvent.click(document.querySelector('[data-trigger]')!)
  // Escape has to come from inside the content: that is the event that held it.
  await expect.poll(() => !!document.activeElement?.closest('[data-content]')).toBe(true)
  const content = new WeakRef(document.querySelector('[data-content]')!)
  await userEvent.keyboard('{Escape}')
  await expect.poll(() => document.querySelector('[data-content]') === null).toBe(true)
  return content
}

// #3726
describe('closed content of a mounted root', () => {
  it.each(Object.keys(overlays))('can be garbage collected: %s', async (name) => {
    // Not `mount()`: Vue Test Utils records every emit for `wrapper.emitted()`,
    // so it would hold the change's event, and the content with it.
    const host = document.body.appendChild(document.createElement('div'))
    const app = createApp({ render: overlays[name] })
    app.mount(host)
    onTestFinished(() => {
      app.unmount()
      host.remove()
    })
    const content = await openAndClose()

    // `deref()` keeps its result alive until the end of the job, so every
    // attempt collects in a job of its own. The matcher gets a boolean: a
    // failing one given the element would keep it. The first collection of a
    // page can take a few seconds.
    await expect.poll(async () => {
      await commands.requestGC()
      return content.deref() === undefined
    }, { interval: 100, timeout: 10000 }).toBe(true)

    // The root outlives the content.
    expect(host.querySelector('[data-trigger]')).not.toBeNull()
  })
})
