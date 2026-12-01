import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import * as shared from '@/shared'
import { TooltipContent, TooltipProvider, TooltipRoot, TooltipTrigger } from '.'

// Count every part surface built, through the real builder. The counter lives
// on the mocked module (a module-level variable would be read before the
// hoisted factory initialises it).
vi.mock('@/shared', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/shared')>()
  const surfaceCalls = { count: 0 }
  return {
    ...actual,
    surfaceCalls,
    createPartSurface: ((...args: Parameters<typeof actual.createPartSurface>) => {
      surfaceCalls.count++
      return actual.createPartSurface(...args)
    }) as typeof actual.createPartSurface,
  }
})

const surfaceCalls = (shared as unknown as { surfaceCalls: { count: number } }).surfaceCalls

enableAutoUnmount(afterEach)

describe('tooltip surfaces', () => {
  it('builds no content or label surface while closed, and each once on open', async () => {
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
    const open = ref(false)
    surfaceCalls.count = 0
    mount(() => h(TooltipProvider, null, () => h(TooltipRoot, { open: open.value }, () => [
      h(TooltipTrigger, null, () => 'Trigger'),
      h(TooltipContent, null, () => 'Content'),
    ])), { attachTo: document.body })

    // Only the rendered trigger's own surface.
    expect(surfaceCalls.count).toBe(1)

    open.value = true
    await nextTick()
    await flushPromises()
    // The rendered content builds its content and label surfaces, once each.
    expect(surfaceCalls.count).toBe(3)
    expect(document.querySelector('[role="tooltip"]')).not.toBeNull()
  })
})
