import type { Color, HSBColor, HSLColor, OKLCHColor, RGBColor } from './types'
import { clamp } from '../clamp'

const HEX3_RE = /^[0-9A-F]{3}$/i
const HEX6_RE = /^[0-9A-F]{6}$/i
const HEX8_RE = /^[0-9A-F]{8}$/i
// A leading sign is allowed: out-of-range channels are clamped and the hue wrapped, as for values above the range
const RGB_RE = /^rgba?\(\s*([+-]?[\d.]+)\s*,\s*([+-]?[\d.]+)\s*,\s*([+-]?[\d.]+)\s*(?:,\s*([+-]?[\d.]+)\s*)?\)$/
const HSL_RE = /^hsla?\(\s*([+-]?[\d.]+)\s*,\s*([+-]?[\d.]+)%\s*,\s*([+-]?[\d.]+)%\s*(?:,\s*([+-]?[\d.]+)\s*)?\)$/
const HSB_RE = /^hs[bv]a?\(\s*([+-]?[\d.]+)\s*,\s*([+-]?[\d.]+)%?\s*,\s*([+-]?[\d.]+)%?\s*(?:,\s*([+-]?[\d.]+)\s*)?\)$/
const OKLCH_RE = /^oklch\(\s*([^\s/]+)\s+([^\s/]+)\s+([^\s/]+)\s*(?:\/\s*([^\s/]+)\s*)?\)$/
const CSS_NUMBER_RE = /^([+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?)([a-z%]*)$/

/** Hue is an angle: 400 is 40 and -30 is 330. 360 itself is kept, as the hue channel's range allows it. */
function wrapHue(hue: number): number {
  if (hue < 0)
    return ((hue % 360) + 360) % 360
  return hue > 360 ? hue % 360 : hue
}

/** The patterns also match channels that are not a number, like `.`, `-.` and `1.2.3`. */
function assertChannels(channels: number[], message: string) {
  if (!channels.every(Number.isFinite))
    throw new Error(message)
}

/**
 * Parses a color string into a Color object.
 * Supports hex (#rrggbb, #rgb), rgb(), hsl(), hsb()/hsv(), and oklch() formats.
 */
export function parseColor(value: string): Color {
  const trimmed = value.trim().toLowerCase()

  // Hex format
  if (trimmed.startsWith('#')) {
    return parseHex(trimmed)
  }

  // rgb() format
  if (trimmed.startsWith('rgb')) {
    return parseRgb(trimmed)
  }

  // hsl() format
  if (trimmed.startsWith('hsl')) {
    return parseHsl(trimmed)
  }

  // hsb() or hsv() format
  if (trimmed.startsWith('hsb') || trimmed.startsWith('hsv')) {
    return parseHsb(trimmed)
  }

  // oklch() format
  if (trimmed.startsWith('oklch')) {
    return parseOklch(trimmed)
  }

  throw new Error(`Unable to parse color: ${value}`)
}

function parseHex(hex: string): RGBColor {
  let normalized = hex.slice(1)

  // Validate hex format (3, 6, or 8 hex digits)
  if (!HEX3_RE.test(normalized) && !HEX6_RE.test(normalized) && !HEX8_RE.test(normalized)) {
    throw new Error(`Invalid hex color: ${hex}. Expected format: #RGB, #RRGGBB, or #RRGGBBAA`)
  }

  // Expand shorthand (e.g., #f00 -> #ff0000)
  if (normalized.length === 3) {
    normalized = normalized.split('').map(c => c + c).join('')
  }

  // Handle 6-digit hex
  if (normalized.length === 6) {
    const bigint = parseInt(normalized, 16)
    return {
      space: 'rgb',
      r: (bigint >> 16) & 255,
      g: (bigint >> 8) & 255,
      b: bigint & 255,
      alpha: 1,
    }
  }

  // Handle 8-digit hex (with alpha)
  if (normalized.length === 8) {
    const bigint = parseInt(normalized, 16)
    return {
      space: 'rgb',
      r: (bigint >> 24) & 255,
      g: (bigint >> 16) & 255,
      b: (bigint >> 8) & 255,
      alpha: (bigint & 255) / 255,
    }
  }

  throw new Error(`Invalid hex color: ${hex}`)
}

function parseRgb(rgb: string): RGBColor {
  const match = rgb.match(RGB_RE)
  if (!match) {
    throw new Error(`Invalid RGB color: ${rgb}`)
  }

  const color: RGBColor = {
    space: 'rgb',
    r: clamp(Number(match[1]), 0, 255),
    g: clamp(Number(match[2]), 0, 255),
    b: clamp(Number(match[3]), 0, 255),
    alpha: match[4] ? clamp(Number(match[4]), 0, 1) : 1,
  }
  assertChannels([color.r, color.g, color.b, color.alpha], `Invalid RGB color: ${rgb}`)
  return color
}

function parseHsl(hsl: string): HSLColor {
  const match = hsl.match(HSL_RE)
  if (!match) {
    throw new Error(`Invalid HSL color: ${hsl}`)
  }

  const color: HSLColor = {
    space: 'hsl',
    h: wrapHue(Number(match[1])),
    s: clamp(Number(match[2]), 0, 100),
    l: clamp(Number(match[3]), 0, 100),
    alpha: match[4] ? clamp(Number(match[4]), 0, 1) : 1,
  }
  assertChannels([color.h, color.s, color.l, color.alpha], `Invalid HSL color: ${hsl}`)
  return color
}

function parseHsb(hsb: string): HSBColor {
  const match = hsb.match(HSB_RE)
  if (!match) {
    throw new Error(`Invalid HSB color: ${hsb}`)
  }

  const color: HSBColor = {
    space: 'hsb',
    h: wrapHue(Number(match[1])),
    s: clamp(Number(match[2]), 0, 100),
    b: clamp(Number(match[3]), 0, 100),
    alpha: match[4] ? clamp(Number(match[4]), 0, 1) : 1,
  }
  assertChannels([color.h, color.s, color.b, color.alpha], `Invalid HSB color: ${hsb}`)
  return color
}

/** Reads one CSS value with the factor of its unit. `none` is 0; anything else that is not a number is NaN. */
function parseCssNumber(value: string, units: Record<string, number>): number {
  if (value === 'none')
    return 0
  const match = value.match(CSS_NUMBER_RE)
  return match ? Number(match[1]) * units[match[2]] : Number.NaN
}

/** CSS syntax: lightness as 0 to 1 or a percentage, chroma as a number or a percentage of 0.4. */
function parseOklch(oklch: string): OKLCHColor {
  const match = oklch.match(OKLCH_RE)
  if (!match) {
    throw new Error(`Invalid OKLCH color: ${oklch}`)
  }

  const color: OKLCHColor = {
    space: 'oklch',
    l: clamp(parseCssNumber(match[1], { '': 100, '%': 1 }), 0, 100),
    c: Math.max(0, parseCssNumber(match[2], { '': 1, '%': 0.004 })),
    h: wrapHue(parseCssNumber(match[3], { '': 1, 'deg': 1, 'grad': 0.9, 'rad': 180 / Math.PI, 'turn': 360 })),
    alpha: match[4] ? clamp(parseCssNumber(match[4], { '': 1, '%': 0.01 }), 0, 1) : 1,
  }
  assertChannels([color.l, color.c, color.h, color.alpha], `Invalid OKLCH color: ${oklch}`)
  return color
}

/**
 * Normalizes a value to a Color object.
 * If already a Color, returns it. If a string, parses it.
 */
export function normalizeColor(value: string | Color): Color {
  if (typeof value === 'string') {
    return parseColor(value)
  }
  return value
}

/**
 * Checks if a string is a valid color.
 */
export function isValidColor(value: string): boolean {
  try {
    parseColor(value)
    return true
  }
  catch {
    return false
  }
}
