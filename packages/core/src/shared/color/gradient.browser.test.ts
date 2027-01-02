import type { Color, OKLCHColor } from './types'
import { describe, expect, it } from 'vitest'
import { page, server } from 'vitest/browser'
import { getChannelRange, setChannelValues } from './channel'
import { convertToOklch, convertToRgb } from './convert'
import { getAreaBackgroundStyle, getSliderBackgroundStyle } from './gradient'

const SIZE = 320

/** Paints `style` on a square and reads the pixels back. */
async function paint(style: Record<string, string>) {
  const element = document.createElement('div')
  Object.assign(element.style, { position: 'fixed', inset: '0', width: `${SIZE}px`, height: `${SIZE}px` }, style)
  document.body.append(element)
  const base64 = await page.screenshot({ element, save: false })
  element.remove()
  const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob())
  // Not an `OffscreenCanvas`, which Playwright's WebKit lacks on Windows.
  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  const context = canvas.getContext('2d')!
  context.drawImage(image, 0, 0, SIZE, SIZE)
  return (x: number, y: number) => [...context.getImageData(x, y, 1, 1).data].slice(0, 3)
}

/** The largest channel difference between a painted pixel and the color it stands for, inside sRGB. */
function difference(pixel: number[], color: OKLCHColor) {
  const { r, g, b } = convertToRgb(color)
  if (Math.abs(convertToOklch({ space: 'rgb', r, g, b, alpha: 1 }).c - color.c) > 1e-6)
    return 0
  return Math.max(Math.abs(pixel[0] - r), Math.abs(pixel[1] - g), Math.abs(pixel[2] - b))
}

describe('area gradients with an alpha axis, in a real browser', () => {
  const hsl: Color = { space: 'hsl', h: 200, s: 60, l: 30, alpha: 0.5 }
  const hsb: Color = { space: 'hsb', h: 200, s: 60, b: 50, alpha: 0.5 }
  const rgb: Color = { space: 'rgb', r: 20, g: 90, b: 200, alpha: 0.5 }

  it.each([
    ['hue', 'alpha', 'ltr', hsl],
    ['saturation', 'alpha', 'ltr', hsl],
    ['lightness', 'alpha', 'ltr', hsl],
    ['hue', 'alpha', 'ltr', hsb],
    ['saturation', 'alpha', 'ltr', hsb],
    ['brightness', 'alpha', 'ltr', hsb],
    ['red', 'alpha', 'ltr', rgb],
    ['green', 'alpha', 'ltr', rgb],
    ['blue', 'alpha', 'ltr', rgb],
    ['alpha', 'hue', 'ltr', hsl],
    ['alpha', 'brightness', 'ltr', hsb],
    ['alpha', 'red', 'ltr', rgb],
    ['lightness', 'alpha', 'rtl', hsl],
    ['alpha', 'hue', 'rtl', hsb],
  ] as const)('paints the %s and %s area in the colors it selects over white, in %s (%o)', async (xChannel, yChannel, dir, color) => {
    const pixelAt = await paint(getAreaBackgroundStyle(color, xChannel, yChannel, color.space, dir))
    for (let y = 5; y < SIZE; y += 30) {
      for (let x = 5; x < SIZE; x += 30) {
        const horizontal = (x + 0.5) / SIZE
        const selected = setChannelValues(color, [
          { channel: xChannel, value: getChannelRange(xChannel).max * (dir === 'rtl' ? 1 - horizontal : horizontal) },
          { channel: yChannel, value: getChannelRange(yChannel).max * (1 - (y + 0.5) / SIZE) },
        ])
        const { r, g, b } = convertToRgb(selected)
        const overWhite = [r, g, b].map(value => value * selected.alpha + 255 * (1 - selected.alpha))
        expect(Math.max(...pixelAt(x, y).map((value, i) => Math.abs(value - overWhite[i])))).toBeLessThan(4)
      }
    }
  })
})

// Chromium only: the hue loss was measured there.
describe.runIf(server.browser === 'chromium')('oklch gradients, in a real browser', () => {
  it.each([30, 100, 170, 250, 320])('paints the chroma track at hue %s in the colors it selects', async (h) => {
    const color: OKLCHColor = { space: 'oklch', l: 60, c: 0.1, h, alpha: 1 }
    const pixelAt = await paint(getSliderBackgroundStyle(color, 'chroma', 'oklch'))
    for (let x = 0; x < SIZE; x += 8)
      expect(difference(pixelAt(x, 10), { ...color, c: 0.4 * (x + 0.5) / SIZE })).toBeLessThan(8)
  })

  it('paints the chroma and lightness area in the colors it selects', async () => {
    const color: OKLCHColor = { space: 'oklch', l: 60, c: 0.1, h: 250, alpha: 1 }
    const pixelAt = await paint(getAreaBackgroundStyle(color, 'chroma', 'lightness', 'oklch'))
    // The middle of a row, which is 10px high.
    for (let y = 5; y < SIZE; y += 30) {
      for (let x = 0; x < SIZE; x += 16)
        expect(difference(pixelAt(x, y), { ...color, l: 100 * (1 - y / SIZE), c: 0.4 * (x + 0.5) / SIZE })).toBeLessThan(8)
    }
  })

  it.each([['lightness', 'alpha'], ['alpha', 'lightness']] as const)('paints the %s and %s area in the colors it selects, over white', async (xChannel, yChannel) => {
    const color: OKLCHColor = { space: 'oklch', l: 60, c: 0, h: 0, alpha: 1 }
    const pixelAt = await paint(getAreaBackgroundStyle(color, xChannel, yChannel, 'oklch'))
    for (let y = 5; y < SIZE; y += 30) {
      for (let x = 5; x < SIZE; x += 30) {
        const [horizontal, vertical] = [(x + 0.5) / SIZE, 1 - (y + 0.5) / SIZE]
        const [l, alpha] = xChannel === 'alpha' ? [vertical, horizontal] : [horizontal, vertical]
        const { r } = convertToRgb({ ...color, l: 100 * l })
        expect(Math.abs(pixelAt(x, y)[0] - (r * alpha + 255 * (1 - alpha)))).toBeLessThan(4)
      }
    }
  })
})
