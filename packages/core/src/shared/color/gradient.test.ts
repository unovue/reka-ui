import { describe, expect, it } from 'vitest'
import { getAreaBackgroundStyle, getSliderBackgroundStyle, getSliderGradient, getSliderGradientDirection } from './gradient'
import { parseColor } from './parse'

// ─────────────────────────────────────────────────────────────────────────────
// getSliderGradient
// ─────────────────────────────────────────────────────────────────────────────

describe('getSliderGradient', () => {
  describe('hue channel', () => {
    it('should return full rainbow spectrum', () => {
      const red = parseColor('#ff0000')
      const gradient = getSliderGradient(red, 'hue', 'hsl')
      expect(gradient).toContain('#ff0000') // red
      expect(gradient).toContain('#ffff00') // yellow
      expect(gradient).toContain('#00ff00') // green
      expect(gradient).toContain('#00ffff') // cyan
      expect(gradient).toContain('#0000ff') // blue
      expect(gradient).toContain('#ff00ff') // magenta
    })

    it('should use linear-gradient', () => {
      const red = parseColor('#ff0000')
      expect(getSliderGradient(red, 'hue', 'hsl')).toContain('linear-gradient')
    })
  })

  describe('saturation channel', () => {
    it('should return gray-to-color gradient for HSL', () => {
      const red = parseColor('hsl(0, 100%, 50%)')
      const gradient = getSliderGradient(red, 'saturation', 'hsl')
      expect(gradient).toContain('linear-gradient')
      expect(gradient).toContain('hsl(0, 0%, 50%)') // desaturated = gray
      expect(gradient).toContain('hsl(0, 100%, 50%)') // full red
    })

    it.each([
      ['hsb(0, 40%, 100%)', 'rgb(255, 255, 255)', 'rgb(255, 0, 0)'],
      ['hsb(0, 40%, 20%)', 'rgb(51, 51, 51)', 'rgb(51, 0, 0)'],
      ['hsl(120, 0%, 100%)', 'rgb(255, 255, 255)', 'rgb(0, 255, 0)'],
    ])('should keep the brightness and hue of %s for HSB', (color, start, end) => {
      expect(getSliderGradient(parseColor(color), 'saturation', 'hsb'))
        .toBe(`linear-gradient(to right, ${start}, ${end})`)
    })
  })

  describe('lightness channel', () => {
    it('should span from black through color to white', () => {
      const red = parseColor('hsl(0, 100%, 50%)')
      const gradient = getSliderGradient(red, 'lightness', 'hsl')
      expect(gradient).toContain('hsl(0, 100%, 0%)') // black
      expect(gradient).toContain('hsl(0, 100%, 50%)') // pure red
      expect(gradient).toContain('hsl(0, 100%, 100%)') // white
    })
  })

  describe('brightness channel', () => {
    it('should span from black to full-brightness color', () => {
      const red = parseColor('hsb(0, 100%, 100%)')
      const gradient = getSliderGradient(red, 'brightness', 'hsb')
      expect(gradient).toContain('rgb(0, 0, 0)') // black at B=0
      expect(gradient).toContain('rgb(255, 0, 0)') // pure red at B=100
    })
  })

  describe('rGB channels', () => {
    it('should return red gradient holding g/b constant', () => {
      const color = parseColor('#808080') // rgb(128, 128, 128)
      const gradient = getSliderGradient(color, 'red', 'rgb')
      expect(gradient).toContain('rgb(0, 128, 128)') // r=0
      expect(gradient).toContain('rgb(255, 128, 128)') // r=255
    })

    it('should return green gradient holding r/b constant', () => {
      const color = parseColor('#808080')
      const gradient = getSliderGradient(color, 'green', 'rgb')
      expect(gradient).toContain('rgb(128, 0, 128)') // g=0
      expect(gradient).toContain('rgb(128, 255, 128)') // g=255
    })

    it('should return blue gradient holding r/g constant', () => {
      const color = parseColor('#808080')
      const gradient = getSliderGradient(color, 'blue', 'rgb')
      expect(gradient).toContain('rgb(128, 128, 0)') // b=0
      expect(gradient).toContain('rgb(128, 128, 255)') // b=255
    })
  })
})

describe('getSliderGradient with a color space that has no saturation', () => {
  it.each(['rgb', 'oklch'] as const)('keeps the lightness of the color: %s', (colorSpace) => {
    const color = parseColor('hsl(200, 60%, 20%)')
    expect(getSliderGradient(color, 'saturation', colorSpace))
      .toBe(getSliderGradient(color, 'saturation', 'hsl'))
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// getAreaBackgroundStyle — Hue-based pickers (no blend mode, transparent stacking)
// ─────────────────────────────────────────────────────────────────────────────

describe('getAreaBackgroundStyle', () => {
  describe('hue(x) / Saturation(y) — HSL', () => {
    const color = parseColor('hsl(180, 100%, 50%)')

    it('includes the full hue rainbow as bottom layer', () => {
      const style = getAreaBackgroundStyle(color, 'hue', 'saturation', 'hsl')
      expect(style.backgroundImage).toContain(
        'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
      )
    })

    it('overlays transparent-to-gray fade (top=full sat, bottom=desaturated)', () => {
      const style = getAreaBackgroundStyle(color, 'hue', 'saturation', 'hsl')
      // gray = hsl(H, 0%, 50%) = rgb(128,128,128) — independent of hue
      expect(style.backgroundImage).toContain('linear-gradient(to bottom, transparent, rgb(128, 128, 128))')
    })

    it('does not use any CSS blend mode', () => {
      const style = getAreaBackgroundStyle(color, 'hue', 'saturation', 'hsl')
      expect(style.backgroundBlendMode).toBeUndefined()
    })

    it('does not set a solid background color', () => {
      const style = getAreaBackgroundStyle(color, 'hue', 'saturation', 'hsl')
      expect(style.backgroundColor).toBeUndefined()
    })

    it('gray stop is rgb(128,128,128) regardless of hue (S=0, L=50 is always neutral)', () => {
      const red = parseColor('hsl(0, 100%, 50%)')
      const green = parseColor('hsl(120, 100%, 50%)')
      expect(getAreaBackgroundStyle(red, 'hue', 'saturation', 'hsl').backgroundImage).toContain('rgb(128, 128, 128)')
      expect(getAreaBackgroundStyle(green, 'hue', 'saturation', 'hsl').backgroundImage).toContain('rgb(128, 128, 128)')
    })
  })

  it('desaturates to the current brightness in HSB mode', () => {
    const red = getAreaBackgroundStyle(parseColor('#ff0000'), 'hue', 'saturation', 'hsb')
    expect(red.backgroundImage).toContain('linear-gradient(to bottom, transparent, rgb(255, 255, 255))')
    const dark = getAreaBackgroundStyle(parseColor('#400000'), 'saturation', 'hue', 'hsb')
    expect(dark.backgroundImage).toContain('linear-gradient(to left, transparent, rgb(64, 64, 64))')
  })

  it('paints saturation and brightness in HSB even in the default HSL mode', () => {
    const color = parseColor('#ff0000')
    expect(getAreaBackgroundStyle(color, 'saturation', 'brightness', 'hsl'))
      .toEqual(getAreaBackgroundStyle(color, 'saturation', 'brightness', 'hsb'))
  })

  it.each(['hsl', 'hsb', 'oklch'] as const)('paints red and green in RGB when the color space is %s', (colorSpace) => {
    const color = parseColor('#800080')
    expect(getAreaBackgroundStyle(color, 'red', 'green', colorSpace))
      .toEqual(getAreaBackgroundStyle(color, 'red', 'green', 'rgb'))
  })

  describe('hue(x) / Lightness(y) — HSL', () => {
    const color = parseColor('hsl(180, 100%, 50%)')

    it('includes the full hue rainbow as bottom layer', () => {
      const style = getAreaBackgroundStyle(color, 'hue', 'lightness', 'hsl')
      expect(style.backgroundImage).toContain(
        'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
      )
    })

    it('overlays black → transparent → white for the lightness axis', () => {
      const style = getAreaBackgroundStyle(color, 'hue', 'lightness', 'hsl')
      // L=0 → black (bottom), L=50 → transparent (shows hue), L=100 → white (top)
      expect(style.backgroundImage).toContain('linear-gradient(to top, #000000, transparent, #ffffff)')
    })

    it('does not use any CSS blend mode', () => {
      const style = getAreaBackgroundStyle(color, 'hue', 'lightness', 'hsl')
      expect(style.backgroundBlendMode).toBeUndefined()
    })

    it('does not set a solid background color', () => {
      const style = getAreaBackgroundStyle(color, 'hue', 'lightness', 'hsl')
      expect(style.backgroundColor).toBeUndefined()
    })
  })

  describe('hue(x) / Brightness(y) — HSB', () => {
    const color = parseColor('hsb(180, 100%, 100%)')

    it('includes the full hue rainbow as bottom layer', () => {
      const style = getAreaBackgroundStyle(color, 'hue', 'brightness', 'hsb')
      expect(style.backgroundImage).toContain(
        'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
      )
    })

    it('overlays black → transparent for the brightness axis', () => {
      const style = getAreaBackgroundStyle(color, 'hue', 'brightness', 'hsb')
      // B=0 → black (bottom), B=100 → transparent (shows hue, top)
      expect(style.backgroundImage).toContain('linear-gradient(to top, #000000, transparent)')
    })

    it('does not use any CSS blend mode', () => {
      const style = getAreaBackgroundStyle(color, 'hue', 'brightness', 'hsb')
      expect(style.backgroundBlendMode).toBeUndefined()
    })

    it('does not set a solid background color', () => {
      const style = getAreaBackgroundStyle(color, 'hue', 'brightness', 'hsb')
      expect(style.backgroundColor).toBeUndefined()
    })
  })

  // ─────────────────────────────────────────────────────────────────────────
  // Saturation-based pickers
  // ─────────────────────────────────────────────────────────────────────────

  describe('saturation(x) / Lightness(y) — HSL', () => {
    it('uses pure hue (S=100, L=50) as the background color', () => {
      const red = parseColor('hsl(0, 100%, 50%)')
      const style = getAreaBackgroundStyle(red, 'saturation', 'lightness', 'hsl')
      expect(style.backgroundColor).toBe('rgb(255, 0, 0)')
    })

    it('saturation gradient starts at gray (#808080) — NOT white', () => {
      const red = parseColor('hsl(0, 100%, 50%)')
      const style = getAreaBackgroundStyle(red, 'saturation', 'lightness', 'hsl')
      // S=0 at L=50 is gray (rgb(128,128,128)), not white
      expect(style.backgroundImage).toContain('linear-gradient(to right, rgb(128, 128, 128), transparent)')
    })

    it('lightness gradient spans black → transparent → white', () => {
      const red = parseColor('hsl(0, 100%, 50%)')
      const style = getAreaBackgroundStyle(red, 'saturation', 'lightness', 'hsl')
      // L=0 → black, L=50 → transparent (pure hue), L=100 → white
      expect(style.backgroundImage).toContain('linear-gradient(to top, #000000, transparent, #ffffff)')
    })

    it('background color reflects the input hue', () => {
      const green = parseColor('hsl(120, 100%, 50%)')
      const style = getAreaBackgroundStyle(green, 'saturation', 'lightness', 'hsl')
      expect(style.backgroundColor).toBe('rgb(0, 255, 0)')
    })

    it('gray stop is always rgb(128,128,128) regardless of hue', () => {
      const blue = parseColor('hsl(240, 100%, 50%)')
      const style = getAreaBackgroundStyle(blue, 'saturation', 'lightness', 'hsl')
      expect(style.backgroundImage).toContain('rgb(128, 128, 128)')
    })
  })

  describe('saturation(x) / Brightness(y) — HSB', () => {
    it('uses pure hue (S=100, B=100) as the background color', () => {
      const red = parseColor('hsb(0, 100%, 100%)')
      const style = getAreaBackgroundStyle(red, 'saturation', 'brightness', 'hsb')
      expect(style.backgroundColor).toBe('rgb(255, 0, 0)')
    })

    it('saturation gradient starts at white (S=0 + B=100 = white in HSB)', () => {
      const red = parseColor('hsb(0, 100%, 100%)')
      const style = getAreaBackgroundStyle(red, 'saturation', 'brightness', 'hsb')
      expect(style.backgroundImage).toContain('linear-gradient(to right, #ffffff, transparent)')
    })

    it('brightness gradient fades black → transparent', () => {
      const red = parseColor('hsb(0, 100%, 100%)')
      const style = getAreaBackgroundStyle(red, 'saturation', 'brightness', 'hsb')
      expect(style.backgroundImage).toContain('linear-gradient(to top, #000000, transparent)')
    })

    it('background color reflects the input hue', () => {
      const cyan = parseColor('hsb(180, 100%, 100%)')
      const style = getAreaBackgroundStyle(cyan, 'saturation', 'brightness', 'hsb')
      expect(style.backgroundColor).toBe('rgb(0, 255, 255)')
    })
  })

  // ─────────────────────────────────────────────────────────────────────────
  // RGB 2-D pickers — screen blend mode, z-channel background
  // ─────────────────────────────────────────────────────────────────────────

  describe('rGB Red(x) / Green(y)', () => {
    const purple = parseColor('#7f007f') // rgb(127, 0, 127)

    it('uses screen blend mode', () => {
      expect(getAreaBackgroundStyle(purple, 'red', 'green', 'rgb').backgroundBlendMode).toBe('screen')
    })

    it('background is the constant blue z-channel value', () => {
      expect(getAreaBackgroundStyle(purple, 'red', 'green', 'rgb').backgroundColor).toBe('rgb(0, 0, 127)')
    })

    it('horizontal gradient: black → full red (x-axis)', () => {
      const style = getAreaBackgroundStyle(purple, 'red', 'green', 'rgb')
      expect(style.backgroundImage).toContain('linear-gradient(to right, rgb(0, 0, 0), rgb(255, 0, 0))')
    })

    it('vertical gradient: black at bottom → full green at top (y-axis, correct direction)', () => {
      const style = getAreaBackgroundStyle(purple, 'red', 'green', 'rgb')
      expect(style.backgroundImage).toContain('linear-gradient(to top, rgb(0, 0, 0), rgb(0, 255, 0))')
    })

    it('background is black when z-channel (blue) = 0', () => {
      const red = parseColor('#ff0000') // blue=0
      expect(getAreaBackgroundStyle(red, 'red', 'green', 'rgb').backgroundColor).toBe('rgb(0, 0, 0)')
    })
  })

  describe('rGB Red(x) / Blue(y)', () => {
    const purple = parseColor('#7f007f')

    it('uses screen blend mode', () => {
      expect(getAreaBackgroundStyle(purple, 'red', 'blue', 'rgb').backgroundBlendMode).toBe('screen')
    })

    it('background is the constant green z-channel (0 here)', () => {
      expect(getAreaBackgroundStyle(purple, 'red', 'blue', 'rgb').backgroundColor).toBe('rgb(0, 0, 0)')
    })

    it('horizontal gradient: black → full red', () => {
      const style = getAreaBackgroundStyle(purple, 'red', 'blue', 'rgb')
      expect(style.backgroundImage).toContain('linear-gradient(to right, rgb(0, 0, 0), rgb(255, 0, 0))')
    })

    it('vertical gradient: black at bottom → full blue at top', () => {
      const style = getAreaBackgroundStyle(purple, 'red', 'blue', 'rgb')
      expect(style.backgroundImage).toContain('linear-gradient(to top, rgb(0, 0, 0), rgb(0, 0, 255))')
    })
  })

  describe('rGB Green(x) / Blue(y)', () => {
    const purple = parseColor('#7f007f') // rgb(127, 0, 127) — red=127

    it('uses screen blend mode', () => {
      expect(getAreaBackgroundStyle(purple, 'green', 'blue', 'rgb').backgroundBlendMode).toBe('screen')
    })

    it('background is the constant red z-channel', () => {
      expect(getAreaBackgroundStyle(purple, 'green', 'blue', 'rgb').backgroundColor).toBe('rgb(127, 0, 0)')
    })

    it('horizontal gradient: black → full green', () => {
      const style = getAreaBackgroundStyle(purple, 'green', 'blue', 'rgb')
      expect(style.backgroundImage).toContain('linear-gradient(to right, rgb(0, 0, 0), rgb(0, 255, 0))')
    })

    it('vertical gradient: black at bottom → full blue at top', () => {
      const style = getAreaBackgroundStyle(purple, 'green', 'blue', 'rgb')
      expect(style.backgroundImage).toContain('linear-gradient(to top, rgb(0, 0, 0), rgb(0, 0, 255))')
    })
  })

  describe('rGB swapped axes — Green(x) / Red(y)', () => {
    it('assigns x-gradient horizontally and y-gradient vertically', () => {
      const purple = parseColor('#7f007f')
      const style = getAreaBackgroundStyle(purple, 'green', 'red', 'rgb')

      expect(style.backgroundColor).toBe('rgb(0, 0, 127)') // z=blue=127
      expect(style.backgroundImage).toContain('linear-gradient(to right, rgb(0, 0, 0), rgb(0, 255, 0))') // x=green
      expect(style.backgroundImage).toContain('linear-gradient(to top, rgb(0, 0, 0), rgb(255, 0, 0))') // y=red
    })
  })
})

describe('getAreaBackgroundStyle with swapped axes', () => {
  const hue = '#ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000'
  const gray = 'rgb(128, 128, 128)'

  it.each([
    ['hsl', 'saturation', 'hue', `linear-gradient(to left, transparent, ${gray}), linear-gradient(to top, ${hue})`],
    ['hsl', 'lightness', 'hue', `linear-gradient(to right, #000000, transparent, #ffffff), linear-gradient(to top, ${hue})`],
    ['hsl', 'lightness', 'saturation', `linear-gradient(to right, #000000, transparent, #ffffff), linear-gradient(to top, ${gray}, transparent)`],
    ['hsb', 'brightness', 'hue', `linear-gradient(to right, #000000, transparent), linear-gradient(to top, ${hue})`],
    ['hsb', 'brightness', 'saturation', 'linear-gradient(to right, #000000, transparent), linear-gradient(to top, #ffffff, transparent)'],
  ] as const)('%s: %s(x) / %s(y) turns each layer with its channel', (space, x, y, image) => {
    const color = parseColor('hsl(120, 100%, 50%)')
    expect(getAreaBackgroundStyle(color, x, y, space).backgroundImage).toBe(image)
    expect(getAreaBackgroundStyle(color, x, y, space).backgroundColor).toBe(getAreaBackgroundStyle(color, y, x, space).backgroundColor)
  })

  it('mirrors only the x axis in RTL', () => {
    const color = parseColor('hsl(120, 100%, 50%)')
    expect(getAreaBackgroundStyle(color, 'saturation', 'hue', 'hsl', 'rtl').backgroundImage)
      .toBe(`linear-gradient(to right, transparent, ${gray}), linear-gradient(to top, ${hue})`)
    expect(getAreaBackgroundStyle(color, 'brightness', 'saturation', 'hsb', 'rtl').backgroundImage)
      .toBe('linear-gradient(to left, #000000, transparent), linear-gradient(to top, #ffffff, transparent)')
  })

  it('paints brightness and saturation in HSB even in the default HSL mode', () => {
    const color = parseColor('hsl(120, 100%, 50%)')
    expect(getAreaBackgroundStyle(color, 'brightness', 'saturation', 'hsl'))
      .toEqual(getAreaBackgroundStyle(color, 'brightness', 'saturation', 'hsb'))
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// Slider track layout: orientation, inverted and direction
// ─────────────────────────────────────────────────────────────────────────────

describe('getSliderGradientDirection', () => {
  it.each([
    [{}, 'to right'],
    [{ orientation: 'horizontal', dir: 'ltr', inverted: false }, 'to right'],
    [{ orientation: 'horizontal', dir: 'ltr', inverted: true }, 'to left'],
    [{ orientation: 'horizontal', dir: 'rtl', inverted: false }, 'to left'],
    // RTL and inverted cancel out, as in SliderRoot
    [{ orientation: 'horizontal', dir: 'rtl', inverted: true }, 'to right'],
    [{ orientation: 'vertical' }, 'to top'],
    [{ orientation: 'vertical', inverted: true }, 'to bottom'],
    // Direction does not affect a vertical track
    [{ orientation: 'vertical', dir: 'rtl' }, 'to top'],
    [{ orientation: 'vertical', dir: 'rtl', inverted: true }, 'to bottom'],
  ] as const)('%o runs %s', (layout, expected) => {
    expect(getSliderGradientDirection(layout)).toBe(expected)
  })
})

describe('getSliderGradient layout', () => {
  const color = parseColor('hsl(200, 60%, 40%)')
  const channels = ['hue', 'saturation', 'lightness', 'brightness', 'red', 'green', 'blue', 'alpha'] as const

  it.each(channels)('%s defaults to a left-to-right gradient', (channel) => {
    expect(getSliderGradient(color, channel, 'hsl')).toMatch(/^linear-gradient\(to right, /)
  })

  it.each(channels)('%s follows a vertical track from the bottom', (channel) => {
    expect(getSliderGradient(color, channel, 'hsl', { orientation: 'vertical' })).toMatch(/^linear-gradient\(to top, /)
  })

  it.each(channels)('%s follows an inverted vertical track from the top', (channel) => {
    expect(getSliderGradient(color, channel, 'hsl', { orientation: 'vertical', inverted: true })).toMatch(/^linear-gradient\(to bottom, /)
  })

  it.each(channels)('%s runs right to left in RTL', (channel) => {
    expect(getSliderGradient(color, channel, 'hsl', { dir: 'rtl' })).toMatch(/^linear-gradient\(to left, /)
  })

  it.each(channels)('%s runs right to left when inverted', (channel) => {
    expect(getSliderGradient(color, channel, 'hsl', { inverted: true })).toMatch(/^linear-gradient\(to left, /)
  })

  it('keeps the color stops; only the direction changes', () => {
    const ltr = getSliderGradient(color, 'lightness', 'hsl')
    const rtl = getSliderGradient(color, 'lightness', 'hsl', { dir: 'rtl' })
    expect(rtl).toBe(ltr.replace('to right', 'to left'))
  })

  it('getSliderBackgroundStyle passes the layout through, keeping the alpha checkerboard', () => {
    const style = getSliderBackgroundStyle(color, 'alpha', 'hsl', { orientation: 'vertical' })
    expect(style.background).toMatch(/^linear-gradient\(to top, transparent, /)
    // The checkerboard tiles do not depend on the direction
    expect(style.background).toContain('linear-gradient(45deg, #ccc 25%, transparent 25%)')
    expect(style.backgroundSize).toBe('100% 100%, 8px 8px, 8px 8px, 8px 8px, 8px 8px')
  })
})
