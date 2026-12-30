import { describe, expect, it } from 'vitest'
import { isValidColor, normalizeColor, parseColor } from './parse'

describe('parseColor', () => {
  it.each([
    ['#ff8000', { space: 'rgb', r: 255, g: 128, b: 0, alpha: 1 }],
    ['#F80', { space: 'rgb', r: 255, g: 136, b: 0, alpha: 1 }],
    ['  #00ff0080 ', { space: 'rgb', r: 0, g: 255, b: 0, alpha: 128 / 255 }],
    ['rgb(1, 2, 3)', { space: 'rgb', r: 1, g: 2, b: 3, alpha: 1 }],
    ['rgba(1.5, 2, 3, 0.25)', { space: 'rgb', r: 1.5, g: 2, b: 3, alpha: 0.25 }],
    ['hsl(200, 0%, 50%)', { space: 'hsl', h: 200, s: 0, l: 50, alpha: 1 }],
    ['HSLA(10.5, 20%, 30%, 0.5)', { space: 'hsl', h: 10.5, s: 20, l: 30, alpha: 0.5 }],
    ['hsb(120, 50%, 75%)', { space: 'hsb', h: 120, s: 50, b: 75, alpha: 1 }],
    ['hsv(120, 50, 75)', { space: 'hsb', h: 120, s: 50, b: 75, alpha: 1 }],
  ])('parses %s into its own space', (input, expected) => {
    expect(parseColor(input)).toEqual(expected)
  })

  it.each(['', 'red', '#12', '#12345', '#ggg', 'rgb(1, 2)', 'hsl(1, 2, 3)', 'hsb()'])('rejects %j', (input) => {
    expect(() => parseColor(input)).toThrow()
    expect(isValidColor(input)).toBe(false)
  })

  it('keeps the hue of a grey given in a hue space', () => {
    expect(parseColor('hsl(200, 0%, 50%)')).toMatchObject({ h: 200, s: 0 })
  })
})

describe('normalizeColor', () => {
  it('parses strings and returns Color objects as-is', () => {
    const color = { space: 'hsl', h: 200, s: 0, l: 50, alpha: 1 } as const
    expect(normalizeColor(color)).toBe(color)
    expect(normalizeColor('#000')).toEqual({ space: 'rgb', r: 0, g: 0, b: 0, alpha: 1 })
  })

  it('clamps out-of-range channels', () => {
    expect(parseColor('rgb(300, 0, 0)')).toEqual({ space: 'rgb', r: 255, g: 0, b: 0, alpha: 1 })
    expect(parseColor('rgba(10, 20, 30, 5)')).toMatchObject({ alpha: 1 })
    expect(parseColor('hsl(400, 150%, 50%)')).toMatchObject({ h: 40, s: 100, l: 50 })
    expect(parseColor('hsl(360, 100%, 50%)')).toMatchObject({ h: 360 })
    expect(parseColor('hsb(725, 50%, 50%)')).toMatchObject({ h: 5 })
    expect(parseColor('hsb(10, 200%, 300%)')).toMatchObject({ s: 100, b: 100 })
  })

  it('clamps negative channels and wraps a negative hue instead of throwing', () => {
    expect(parseColor('rgb(-5, 20, 30)')).toEqual({ space: 'rgb', r: 0, g: 20, b: 30, alpha: 1 })
    expect(parseColor('rgba(1, 2, 3, -1)')).toMatchObject({ alpha: 0 })
    expect(parseColor('hsl(-30, 100%, 50%)')).toMatchObject({ h: 330 })
    expect(parseColor('hsl(-360, -10%, 50%)')).toMatchObject({ h: 0, s: 0 })
    expect(parseColor('hsb(-120, 50%, 50%)')).toMatchObject({ h: 240 })
    expect(isValidColor('hsl(-30, 100%, 50%)')).toBe(true)
  })

  it('parses hsv() and hsva() like hsb() and hsba()', () => {
    expect(parseColor('hsv(120, 50%, 50%)')).toEqual({ space: 'hsb', h: 120, s: 50, b: 50, alpha: 1 })
    expect(parseColor('hsva(120, 50%, 50%, 0.5)')).toEqual({ space: 'hsb', h: 120, s: 50, b: 50, alpha: 0.5 })
    expect(parseColor('HSV(120, 50%, 50%)')).toEqual(parseColor('hsb(120, 50%, 50%)'))
    expect(isValidColor('hsv(120, 50%, 50%)')).toBe(true)
  })

  it.each([
    'hsv(., 50%, 50%)',
    'hsv(120, ., 50%)',
    'hsv(120, 50%, .)',
    'hsva(120, 50%, 50%, .)',
    'hsb(120, ., 50%)',
    'hsba(120, 50%, 50%, .)',
    'hsv(120, 1.2.3, 50%)',
    'hsba(0, 1.2.3%, 50%, 1)',
  ])('rejects %s, as one of the channels is not a number', (color) => {
    expect(() => parseColor(color)).toThrow('Invalid HSB color')
    expect(isValidColor(color)).toBe(false)
  })

  it.each([
    'rgb(-., 20, 30)',
    'rgba(1, 2, 3, .)',
    'hsl(-., 100%, 50%)',
    'hsla(120, 100%, 50%, .)',
  ])('rejects %s, as one of the channels has no digits', (color) => {
    expect(isValidColor(color)).toBe(false)
  })

  it('rejects trailing or leading junk around functional notation', () => {
    expect(isValidColor('rgb(1, 2, 3) junk')).toBe(false)
    expect(isValidColor('xrgb(1, 2, 3)')).toBe(false)
    expect(isValidColor('rgb(1, 2, 3)')).toBe(true)
    expect(isValidColor('  RGB(1,2,3)  ')).toBe(true)
  })
})

it.each(['rgb(0, 1.2.3, 0)', 'rgba(0, 0, 0, 0.1.2)', 'hsl(1.2.3, 50%, 50%)', 'hsl(120, 50%, 1.2.3%)'])('rejects %s, which has a malformed number', (color) => {
  expect(isValidColor(color)).toBe(false)
})
