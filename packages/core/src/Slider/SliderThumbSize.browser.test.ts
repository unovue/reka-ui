import { afterEach, describe, expect, it } from 'vitest'
import { createApp, h } from 'vue'
import { SliderRoot, SliderThumb } from '@/Slider'
import { SliderAreaRoot, SliderAreaThumb } from '@/SliderArea'

let cleanup: (() => void) | undefined

afterEach(() => {
  cleanup?.()
  cleanup = undefined
})

function mountInto(render: () => ReturnType<typeof h>) {
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp({ render })
  app.mount(host)
  cleanup = () => {
    app.unmount()
    host.remove()
  }
  return host
}

function frames(count: number) {
  return new Promise<void>((resolve) => {
    const tick = (left: number) => left ? requestAnimationFrame(() => tick(left - 1)) : resolve()
    tick(count)
  })
}

// The thumb is sized from a custom property on the host: its own `style` is re-patched
// from the vnode on every render, so a direct write would be undone by the re-render.
describe('in-bounds thumb offset follows the thumb size', () => {
  it('sliderThumb', async () => {
    const host = mountInto(() => h(SliderRoot, {
      defaultValue: [0],
      style: 'position: relative; display: block; width: 200px; height: 20px;',
    }, () => h(SliderThumb, { 'aria-label': 'Value', 'style': 'display: block; width: var(--thumb-size, 20px); height: var(--thumb-size, 20px);' })))
    const thumb = host.querySelector<HTMLElement>('[role="slider"]')!
    await frames(2)
    expect(thumb.style.left).toBe('calc(0% + 10px)')

    host.style.setProperty('--thumb-size', '40px')
    await frames(2)
    expect(thumb.style.left).toBe('calc(0% + 20px)')
  })

  it('sliderAreaThumb', async () => {
    const host = mountInto(() => h(SliderAreaRoot, {
      defaultValue: [[0, 0]],
      thumbAlignment: 'contain',
      style: 'position: relative; display: block; width: 200px; height: 200px;',
    }, () => h(SliderAreaThumb, { 'aria-label': 'Position', 'style': 'display: block; width: var(--thumb-size, 20px); height: var(--thumb-size, 20px);' })))
    const thumb = host.querySelector<HTMLElement>('[role="slider"]')!
    await frames(2)
    expect(thumb.style.left).toBe('calc(0% + 10px)')
    expect(thumb.style.top).toBe('calc(0% + 10px)')

    host.style.setProperty('--thumb-size', '40px')
    await frames(2)
    expect(thumb.style.left).toBe('calc(0% + 20px)')
    expect(thumb.style.top).toBe('calc(0% + 20px)')
  })
})
