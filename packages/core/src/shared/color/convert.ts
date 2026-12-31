import type { Color, ColorFormat, ColorSpace, HSBColor, HSLColor, OKLCHColor, RGBColor } from './types'
import { clamp } from '../clamp'

/**
 * Converts a Color object to a string representation.
 */
export function colorToString(color: Color, format: ColorFormat = 'hex'): string {
  switch (format) {
    case 'hex':
      return colorToHex(color)
    case 'rgb':
      return colorToRgb(color)
    case 'hsl':
      return colorToHsl(color)
    case 'hsb':
      return colorToHsb(color)
    case 'oklch':
      return colorToOklch(color)
    default:
      throw new Error(`Unknown format: ${format}`)
  }
}

/**
 * Converts any color to hex string.
 */
export function colorToHex(color: Color): string {
  const rgb = color.space === 'rgb' ? color : convertToRgb(color)
  const toHex = (n: number) => Math.min(255, Math.max(0, Math.round(n))).toString(16).padStart(2, '0')

  if (rgb.alpha < 1) {
    const alpha = toHex(rgb.alpha * 255)
    return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}${alpha}`
  }

  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`
}

/**
 * Converts any color to rgb() string.
 */
export function colorToRgb(color: Color): string {
  const rgb = color.space === 'rgb' ? color : convertToRgb(color)
  const { r, g, b, alpha } = rgb

  if (alpha < 1) {
    return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha})`
  }
  return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`
}

/**
 * Converts any color to hsl() string.
 */
export function colorToHsl(color: Color): string {
  const hsl = color.space === 'hsl' ? color : convertToHsl(color)
  const { h, s, l, alpha } = hsl

  if (alpha < 1) {
    return `hsla(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(l)}%, ${alpha})`
  }
  return `hsl(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(l)}%)`
}

/**
 * Converts any color to hsb() string.
 */
export function colorToHsb(color: Color): string {
  const hsb = color.space === 'hsb' ? color : convertToHsb(color)
  const { h, s, b, alpha } = hsb

  if (alpha < 1) {
    return `hsba(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(b)}%, ${alpha})`
  }
  return `hsb(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(b)}%)`
}

/**
 * Converts any color to a CSS oklch() string. A chroma outside the sRGB gamut is kept.
 * Chroma has the smallest scale: with fewer than five decimals, some 8-bit colors change.
 */
export function colorToOklch(color: Color): string {
  const { l, c, h, alpha } = convertToOklch(color)
  const format = (value: number, digits = 4) => Number(value.toFixed(digits))
  return `oklch(${format(l)}% ${format(c, 5)} ${format(h)}${alpha < 1 ? ` / ${format(alpha)}` : ''})`
}

/**
 * Converts any color to RGB color space. An OKLCH color outside the sRGB gamut is
 * mapped into it by reducing its chroma.
 */
export function convertToRgb(color: Color): RGBColor {
  if (color.space === 'rgb') {
    return color
  }
  if (color.space === 'hsl') {
    return hslToRgb(color)
  }
  if (color.space === 'hsb') {
    return hsbToRgb(color)
  }
  if (color.space === 'oklch') {
    return oklchToRgb(color)
  }
  throw new Error(`Unknown color space: ${(color as Color).space}`)
}

/**
 * Converts any color to HSL color space.
 */
export function convertToHsl(color: Color): HSLColor {
  if (color.space === 'hsl') {
    return color
  }
  // HSB and HSL share the hue axis: convert directly so a grey keeps its hue.
  if (color.space === 'hsb') {
    return hsbToHsl(color)
  }
  return rgbToHsl(convertToRgb(color))
}

/**
 * Converts any color to HSB color space.
 */
export function convertToHsb(color: Color): HSBColor {
  if (color.space === 'hsb') {
    return color
  }
  if (color.space === 'hsl') {
    return hslToHsb(color)
  }
  return rgbToHsb(convertToRgb(color))
}

/**
 * Converts any color to OKLCH color space. OKLCH measures hue on its own axis, so the
 * hue of an HSL/HSB grey is not carried over.
 */
export function convertToOklch(color: Color): OKLCHColor {
  return color.space === 'oklch' ? color : rgbToOklch(convertToRgb(color))
}

/**
 * Converts HSL to HSB, keeping the hue.
 */
function hslToHsb(hsl: HSLColor): HSBColor {
  const s = hsl.s / 100
  const l = hsl.l / 100
  const v = l + s * Math.min(l, 1 - l)
  return {
    space: 'hsb',
    h: hsl.h,
    s: v === 0 ? 0 : 2 * (1 - l / v) * 100,
    b: v * 100,
    alpha: hsl.alpha,
  }
}

/**
 * Converts HSB to HSL, keeping the hue.
 */
function hsbToHsl(hsb: HSBColor): HSLColor {
  const s = hsb.s / 100
  const v = hsb.b / 100
  const l = v * (1 - s / 2)
  return {
    space: 'hsl',
    h: hsb.h,
    s: l === 0 || l === 1 ? 0 : (v - l) / Math.min(l, 1 - l) * 100,
    l: l * 100,
    alpha: hsb.alpha,
  }
}

/**
 * Converts any color to the given color space. Returns the same object when the
 * color is already in that space, so a hue held by an HSL/HSB grey is kept.
 */
export function convertToSpace(color: Color, space: 'rgb'): RGBColor
export function convertToSpace(color: Color, space: 'hsl'): HSLColor
export function convertToSpace(color: Color, space: 'hsb'): HSBColor
export function convertToSpace(color: Color, space: 'oklch'): OKLCHColor
export function convertToSpace(color: Color, space: ColorSpace): Color
export function convertToSpace(color: Color, space: ColorSpace): Color {
  if (space === 'rgb')
    return convertToRgb(color)
  if (space === 'hsl')
    return convertToHsl(color)
  if (space === 'hsb')
    return convertToHsb(color)
  if (space === 'oklch')
    return convertToOklch(color)
  throw new Error(`Unknown color space: ${space}`)
}

/**
 * Converts RGB to HSL.
 */
function rgbToHsl(rgb: RGBColor): HSLColor {
  const r = rgb.r / 255
  const g = rgb.g / 255
  const b = rgb.b / 255

  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  let h = 0
  let s = 0
  const l = (max + min) / 2

  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0)
        break
      case g:
        h = (b - r) / d + 2
        break
      case b:
        h = (r - g) / d + 4
        break
    }
    h /= 6
  }

  return {
    space: 'hsl',
    h: h * 360,
    s: s * 100,
    l: l * 100,
    alpha: rgb.alpha,
  }
}

/**
 * Converts HSL to RGB.
 */
function hslToRgb(hsl: HSLColor): RGBColor {
  const h = hsl.h / 360
  const s = hsl.s / 100
  const l = hsl.l / 100

  let r: number, g: number, b: number

  if (s === 0) {
    r = g = b = l
  }
  else {
    const hue2rgb = (p: number, q: number, t: number) => {
      if (t < 0)
        t += 1
      if (t > 1)
        t -= 1
      if (t < 1 / 6)
        return p + (q - p) * 6 * t
      if (t < 1 / 2)
        return q
      if (t < 2 / 3)
        return p + (q - p) * (2 / 3 - t) * 6
      return p
    }

    const q = l < 0.5 ? l * (1 + s) : l + s - l * s
    const p = 2 * l - q
    r = hue2rgb(p, q, h + 1 / 3)
    g = hue2rgb(p, q, h)
    b = hue2rgb(p, q, h - 1 / 3)
  }

  return {
    space: 'rgb',
    r: r * 255,
    g: g * 255,
    b: b * 255,
    alpha: hsl.alpha,
  }
}

/**
 * Converts RGB to HSB.
 */
function rgbToHsb(rgb: RGBColor): HSBColor {
  const r = rgb.r / 255
  const g = rgb.g / 255
  const b = rgb.b / 255

  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min

  let h = 0
  const s = max === 0 ? 0 : d / max
  const v = max

  if (max !== min) {
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0)
        break
      case g:
        h = (b - r) / d + 2
        break
      case b:
        h = (r - g) / d + 4
        break
    }
    h /= 6
  }

  return {
    space: 'hsb',
    h: h * 360,
    s: s * 100,
    b: v * 100,
    alpha: rgb.alpha,
  }
}

/**
 * Converts HSB to RGB.
 */
function hsbToRgb(hsb: HSBColor): RGBColor {
  const h = hsb.h / 360
  const s = hsb.s / 100
  const v = hsb.b / 100

  let r = 0
  let g = 0
  let b = 0

  const i = Math.floor(h * 6)
  const f = h * 6 - i
  const p = v * (1 - s)
  const q = v * (1 - f * s)
  const t = v * (1 - (1 - f) * s)

  switch (i % 6) {
    case 0:
      r = v
      g = t
      b = p
      break
    case 1:
      r = q
      g = v
      b = p
      break
    case 2:
      r = p
      g = v
      b = t
      break
    case 3:
      r = p
      g = q
      b = v
      break
    case 4:
      r = t
      g = p
      b = v
      break
    case 5:
      r = v
      g = p
      b = q
      break
  }

  return {
    space: 'rgb',
    r: r * 255,
    g: g * 255,
    b: b * 255,
    alpha: hsb.alpha,
  }
}

type Triplet = [number, number, number]

/** Below this chroma a color is a grey, whose hue is only rounding noise (CSS Color 4). */
const ACHROMATIC_CHROMA = 0.000004
/** The largest OKLab distance that is not noticeable, from the gamut mapping of CSS Color 4. */
const JUST_NOTICEABLE_DIFFERENCE = 0.02
const CHROMA_PRECISION = 0.0001

/** Decodes an sRGB channel (0 to 1) to linear light. */
function toLinear(value: number): number {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

/** Encodes a linear-light channel to sRGB (0 to 1). */
function toGamma(value: number): number {
  return value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055
}

// OKLab by Björn Ottosson, https://bottosson.github.io/posts/oklab/, with the
// 64-bit matrices of CSS Color 4 so that sRGB colors survive a round trip.
function linearToOklab([r, g, b]: Triplet): Triplet {
  const l = Math.cbrt(0.412221469470763 * r + 0.5363325372617348 * g + 0.0514459932675022 * b)
  const m = Math.cbrt(0.2119034958178252 * r + 0.6806995506452344 * g + 0.1073969535369406 * b)
  const s = Math.cbrt(0.0883024591900564 * r + 0.2817188391361215 * g + 0.6299787016738222 * b)
  return [
    0.210454268309314 * l + 0.7936177747023054 * m - 0.0040720430116193 * s,
    1.9779985324311684 * l - 2.42859224204858 * m + 0.450593709617411 * s,
    0.0259040424655478 * l + 0.7827717124575296 * m - 0.8086757549230774 * s,
  ]
}

function oklabToLinear([lightness, a, b]: Triplet): Triplet {
  const l = (lightness + 0.396337777376175 * a + 0.2158037573099136 * b) ** 3
  const m = (lightness - 0.1055613458156586 * a - 0.0638541728258133 * b) ** 3
  const s = (lightness - 0.0894841775298118 * a - 1.2914855480194094 * b) ** 3
  return [
    4.076741636075958 * l - 3.3077115392580625 * m + 0.2309699031821049 * s,
    -1.2684379732850317 * l + 2.609757349287689 * m - 0.3413193760026576 * s,
    -0.0041960761386754 * l - 0.7034186179359363 * m + 1.7076146940746113 * s,
  ]
}

/**
 * Converts RGB to OKLCH.
 */
function rgbToOklch(rgb: RGBColor): OKLCHColor {
  const [l, a, b] = linearToOklab([toLinear(rgb.r / 255), toLinear(rgb.g / 255), toLinear(rgb.b / 255)])
  const c = Math.hypot(a, b)
  const isGrey = c < ACHROMATIC_CHROMA
  return {
    space: 'oklch',
    l: l * 100,
    c: isGrey ? 0 : c,
    h: isGrey ? 0 : (Math.atan2(b, a) * 180 / Math.PI + 360) % 360,
    alpha: rgb.alpha,
  }
}

/**
 * Converts OKLCH to RGB. Outside the sRGB gamut, the chroma is reduced until clipping
 * the channels makes no noticeable difference, as CSS Color 4 maps colors into a gamut.
 */
function oklchToRgb({ l, c, h, alpha }: OKLCHColor): RGBColor {
  const lightness = clamp(l, 0, 100) / 100
  const hue = h * Math.PI / 180
  // Black and white have no chroma. Every color is far outside the gamut before a chroma of 1.
  let max = lightness === 0 || lightness === 1 ? 0 : clamp(c, 0, 1)
  // Through the matrices, the channels of a grey would differ by rounding noise, which HSL and HSB read as a hue.
  if (max < ACHROMATIC_CHROMA) {
    const value = toGamma(lightness ** 3) * 255
    return { space: 'rgb', r: value, g: value, b: value, alpha }
  }

  let min = 0
  let chroma = max
  let clipped: Triplet
  do {
    const oklab: Triplet = [lightness, chroma * Math.cos(hue), chroma * Math.sin(hue)]
    clipped = oklabToLinear(oklab).map(value => clamp(value, 0, 1)) as Triplet
    const shown = linearToOklab(clipped)
    // The first pass tries the color as it is, so one inside the gamut is done here.
    if (Math.hypot(oklab[0] - shown[0], oklab[1] - shown[1], oklab[2] - shown[2]) < JUST_NOTICEABLE_DIFFERENCE)
      min = chroma
    else
      max = chroma
    chroma = (min + max) / 2
  } while (max - min > CHROMA_PRECISION)

  const [r, g, b] = clipped.map(value => toGamma(value) * 255)
  return { space: 'rgb', r, g, b, alpha }
}
