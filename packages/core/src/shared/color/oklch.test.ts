import type { OKLCHColor } from './types'
import { describe, expect, it } from 'vitest'
import { getChannelColorSpace, getChannelRange, getChannelValue, roundChannelValue, setChannelValue, setChannelValues } from './channel'
import { colorToHex, colorToString, convertToHsb, convertToHsl, convertToOklch, convertToRgb } from './convert'
import { getAreaBackgroundStyle, getSliderGradient } from './gradient'
import { isEqualColor } from './isEqualColor'
import { isValidColor, parseColor } from './parse'

const color: OKLCHColor = { space: 'oklch', l: 62.5, c: 0.18, h: 250, alpha: 0.5 }

describe('oklch() strings', () => {
  it.each([
    'oklch(62.5% 0.18 250 / 50%)',
    ' OKLCH( .625 45% 250deg/.5 ) ',
    'oklch(6.25e-1 1.8e-1 -110 / 5e-1)',
  ])('parses %s', (css) => {
    expect(parseColor(css)).toEqual(color)
  })

  it.each([
    ['0.5turn', 180],
    ['200grad', 180],
    [`${Math.PI}rad`, 180],
    ['-30deg', 330],
    ['720', 0],
  ])('reads the hue %s', (hue, degrees) => {
    expect((parseColor(`oklch(50% 0.2 ${hue})`) as OKLCHColor).h).toBeCloseTo(degrees, 10)
  })

  it('reads `none` as 0', () => {
    expect(parseColor('oklch(none none none / none)')).toEqual({ space: 'oklch', l: 0, c: 0, h: 0, alpha: 0 })
  })

  it('clamps lightness, alpha and a negative chroma, and keeps a chroma above 100%', () => {
    expect(parseColor('oklch(120% -1 0 / 200%)')).toEqual({ space: 'oklch', l: 100, c: 0, h: 0, alpha: 1 })
    expect((parseColor('oklch(50% 150% 0)') as OKLCHColor).c).toBeCloseTo(0.6)
  })

  it.each([
    'oklch(0.5 0.2 10) garbage',
    'oklch(0.5, 0.2, 10)',
    'oklch(0.5 0.2)',
    'oklch(0.5 0.2 10 /)',
    'oklch(0.5 0.2 10%)',
    'oklch(0.5deg 0.2 10)',
    'oklch(0.5 0.2 10constructor)',
    'oklch(none% 0.2 10)',
    'oklch(50.% 0.2 10)',
    'oklch(0.5 1e999 10)',
    'oklch(0.5 0.2 1e999)',
  ])('rejects %s', (css) => {
    expect(isValidColor(css)).toBe(false)
  })

  it('serializes without going through RGB', () => {
    expect(colorToString(color, 'oklch')).toBe('oklch(62.5% 0.18 250 / 0.5)')
    expect(colorToString({ space: 'rgb', r: 255, g: 0, b: 0, alpha: 1 }, 'oklch')).toBe('oklch(62.7955% 0.25768 29.2339)')
  })
})

describe('oklch conversion', () => {
  it.each([
    ['#ff0000', 62.7955, 0.257683, 29.2339],
    ['#00ff00', 86.644, 0.294827, 142.4953],
    ['#0000ff', 45.2014, 0.313214, 264.052],
    ['#336699', 49.9314, 0.098664, 250.4331],
  ])('converts %s', (hex, l, c, h) => {
    const oklch = convertToOklch(parseColor(hex))
    expect(oklch.l).toBeCloseTo(l, 3)
    expect(oklch.c).toBeCloseTo(c, 5)
    expect(oklch.h).toBeCloseTo(h, 2)
  })

  it('gives a grey no chroma and no hue', () => {
    for (let value = 0; value <= 255; value++)
      expect(convertToOklch({ space: 'rgb', r: value, g: value, b: value, alpha: 1 })).toMatchObject({ c: 0, h: 0 })
  })

  it('round-trips sRGB colors, also as a rounded string', () => {
    const steps = [0, 1, 32, 64, 128, 192, 254, 255] // #01fec0 needs five decimals of chroma
    for (const r of steps) {
      for (const g of steps) {
        for (const b of steps) {
          const hex = colorToHex({ space: 'rgb', r, g, b, alpha: 1 })
          const oklch = convertToOklch(parseColor(hex))
          expect(colorToHex(oklch)).toBe(hex)
          expect(colorToHex(parseColor(colorToString(oklch, 'oklch')))).toBe(hex)
        }
      }
    }
  })

  it('does not shift a color that is only outside the gamut by rounding', () => {
    expect(colorToHex(parseColor('oklch(45.2% 0.313 264.05)'))).toBe('#0000ff')
  })

  it.each([0, 30, 120, 240, 300])('reduces the chroma of an out-of-gamut color at hue %s', (h) => {
    const source: OKLCHColor = { space: 'oklch', l: 60, c: 0.5, h, alpha: 0.5 }
    const rgb = convertToRgb(source)
    for (const value of [rgb.r, rgb.g, rgb.b]) {
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThanOrEqual(255)
    }
    const mapped = convertToOklch(rgb)
    // Closer than the just noticeable difference of 0.02, or 2% lightness.
    expect(Math.abs(mapped.l - source.l)).toBeLessThan(2)
    expect(mapped.c).toBeLessThan(source.c)
    expect(rgb.alpha).toBe(0.5)
  })

  it('maps the lightness bounds to black and white', () => {
    expect(colorToHex({ space: 'oklch', l: 0, c: 0.4, h: 30, alpha: 1 })).toBe('#000000')
    expect(colorToHex({ space: 'oklch', l: 100, c: 0.4, h: 30, alpha: 1 })).toBe('#ffffff')
  })

  it('maps any chroma, however large', () => {
    expect(colorToHex({ space: 'oklch', l: 60, c: Number.POSITIVE_INFINITY, h: 30, alpha: 1 }))
      .toBe(colorToHex({ space: 'oklch', l: 60, c: 1, h: 30, alpha: 1 }))
  })

  it('equals the hex it was converted from', () => {
    for (const hex of ['#ff0000', '#0000ff', '#010000', '#336699', '#01fec0', '#808080', '#000000', '#ffffff'])
      expect(isEqualColor(hex, convertToOklch(parseColor(hex)))).toBe(true)
  })

  it('gives a grey no hue and no saturation in HSL and HSB', () => {
    for (let l = 0; l <= 100; l += 0.25) {
      const grey: OKLCHColor = { space: 'oklch', l, c: 0, h: 250, alpha: 1 }
      expect(convertToHsl(grey)).toMatchObject({ h: 0, s: 0 })
      expect(convertToHsb(grey)).toMatchObject({ h: 0, s: 0 })
    }
    expect(isEqualColor('oklch(100% 0 0)', 'hsl(0, 0%, 100%)')).toBe(true)
  })

  it('converts to HSL and HSB through RGB', () => {
    const red = convertToOklch(parseColor('#ff0000'))
    expect(convertToHsl(red).s).toBeCloseTo(100, 6)
    expect(convertToHsb(red).b).toBeCloseTo(100, 6)
    expect(isEqualColor(color, { ...color })).toBe(true)
    expect(isEqualColor(color, { ...color, c: 0.181 })).toBe(false)
  })
})

describe('oklch channels', () => {
  it('uses oklch for chroma, and for hue and lightness when asked to', () => {
    expect(getChannelColorSpace('chroma', 'hsl')).toBe('oklch')
    expect(getChannelColorSpace(['chroma', 'lightness'])).toBe('oklch')
    expect(getChannelColorSpace(['hue', 'lightness'], 'oklch')).toBe('oklch')
    expect(getChannelColorSpace('saturation', 'oklch')).toBe('hsl')
  })

  it('reads and writes channels of the color itself', () => {
    expect(getChannelRange('chroma')).toEqual({ min: 0, max: 0.4, step: 0.001 })
    expect(getChannelValue(color, 'chroma')).toBe(0.18)
    expect(getChannelValue(color, 'lightness')).toBe(62.5)
    expect(setChannelValue(color, 'chroma', 0.3)).toEqual({ ...color, c: 0.3 })
    expect(setChannelValues({ ...color, c: 0 }, [{ channel: 'chroma', value: 0.2 }, { channel: 'lightness', value: 50 }]))
      .toEqual({ ...color, l: 50, c: 0.2 })
  })

  it('rounds chroma to its step and other channels to an integer', () => {
    expect(roundChannelValue('chroma', 0.10200000000000001)).toBe(0.102)
    expect(roundChannelValue('hue', 120.6)).toBe(121)
  })
})

describe('oklch gradients', () => {
  it('interpolates the slider track in OKLCH', () => {
    expect(getSliderGradient(color, 'hue', 'oklch')).toBe('linear-gradient(to right in oklch, oklch(62.5% 0.18 0), oklch(62.5% 0.18 120), oklch(62.5% 0.18 240), oklch(62.5% 0.18 360))')
    expect(getSliderGradient(color, 'lightness', 'oklch', { orientation: 'vertical' })).toBe('linear-gradient(to top in oklch, oklch(0% 0.18 250), oklch(100% 0.18 250))')
    expect(getSliderGradient(color, 'chroma', 'hsl')).toBe('linear-gradient(to right in oklch, oklch(62.5% 0.004 250) 1%, oklch(62.5% 0.4 250))')
  })

  it('leaves the hue and lightness tracks of the other spaces alone', () => {
    expect(getSliderGradient(color, 'hue', 'hsl')).not.toContain('oklch')
    expect(getSliderGradient(color, 'lightness', 'hsl')).not.toContain('oklch')
  })

  it('samples the area in rows along y, mirrored in RTL', () => {
    const style = getAreaBackgroundStyle(color, 'chroma', 'lightness', 'oklch')
    expect(style.backgroundImage.match(/linear-gradient\(to right in oklch/g)).toHaveLength(32)
    // The first image is on top: the row of the lowest values, at the bottom edge.
    expect(style.backgroundImage).toMatch(/^linear-gradient\(to right in oklch, oklch\(1\.5625% /)
    expect(style.backgroundPosition).toBe('bottom')
    const sizes = style.backgroundSize.split(', ')
    expect(sizes).toHaveLength(32)
    expect(sizes[0]).toBe('100% 3.125%')
    expect(sizes[31]).toBe('100% 100%')
    expect(getAreaBackgroundStyle(color, 'chroma', 'lightness', 'oklch', 'rtl').backgroundImage).toContain('to left in oklch')
    // The default `colorSpace` prop does not hold chroma.
    expect(getAreaBackgroundStyle(color, 'chroma', 'lightness', 'hsl')).toEqual(style)
  })

  it('fades an area with alpha to white along the alpha axis', () => {
    const chroma = 'oklch(62.5% 0.004 250) 1%, oklch(62.5% 0.4 250))'
    expect(getAreaBackgroundStyle(color, 'chroma', 'alpha', 'oklch').backgroundImage)
      .toBe(`linear-gradient(to top, #ffffff, transparent), linear-gradient(to right in oklch, ${chroma}`)
    expect(getAreaBackgroundStyle(color, 'alpha', 'chroma', 'oklch').backgroundImage)
      .toBe(`linear-gradient(to right, #ffffff, transparent), linear-gradient(to top in oklch, ${chroma}`)
    expect(getAreaBackgroundStyle(color, 'alpha', 'chroma', 'oklch', 'rtl').backgroundImage)
      .toBe(`linear-gradient(to left, #ffffff, transparent), linear-gradient(to top in oklch, ${chroma}`)
  })
})
