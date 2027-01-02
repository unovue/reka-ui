import type { Color, ColorChannel, ColorSpace, RGBColor } from './types'
import { getChannelColorSpace, getChannelRange, setChannelValue } from './channel'
import { colorToString, convertToHsb, convertToHsl, convertToOklch, convertToRgb, convertToSpace } from './convert'

/**
 * Layout of a slider track. The gradient runs from the track's minimum edge to its
 * maximum edge, the same way `SliderRoot` lays out its value.
 */
export interface SliderGradientLayout {
  /** @default 'horizontal' */
  orientation?: 'horizontal' | 'vertical'
  /** @default 'ltr' */
  dir?: 'ltr' | 'rtl'
  /** @default false */
  inverted?: boolean
}

/**
 * The CSS `linear-gradient` direction that runs from a slider's minimum to its maximum.
 * Mirrors `SliderRoot`: a horizontal slider starts on the left unless exactly one of
 * `dir: 'rtl'` and `inverted` is set; a vertical slider starts at the bottom unless inverted.
 */
export function getSliderGradientDirection({ orientation = 'horizontal', dir = 'ltr', inverted = false }: SliderGradientLayout = {}): string {
  if (orientation === 'vertical')
    return inverted ? 'to bottom' : 'to top'
  return (dir === 'rtl') === inverted ? 'to right' : 'to left'
}

/**
 * Generates a CSS gradient for a color slider track. Pass the slider's `layout`
 * so the gradient follows a vertical, inverted or right-to-left track.
 */
export function getSliderGradient(
  color: Color,
  channel: ColorChannel,
  colorSpace: ColorSpace = color.space as ColorSpace,
  layout: SliderGradientLayout = {},
): string {
  const direction = getSliderGradientDirection(layout)
  // The space the channel belongs to: `colorSpace` unless the channel is outside it.
  const space = getChannelColorSpace(channel, colorSpace)
  if (channel !== 'alpha' && space === 'oklch')
    return getOklchGradient(color, channel, direction)

  const hsl = convertToHsl(color)
  const hsb = convertToHsb(color)

  switch (channel) {
    case 'hue':
      return getHueGradient(direction)
    case 'saturation':
      // A gray HSL color loses its hue on the way through RGB.
      if (space === 'hsb')
        return getHsbSaturationGradient(color.space === 'hsl' ? { ...hsb, h: color.h } : hsb, direction)
      return getSaturationGradient(hsl, direction)
    case 'lightness':
      return getLightnessGradient(hsl, direction)
    case 'brightness':
      return getBrightnessGradient(hsb, direction)
    case 'red':
      return getRedGradient(color, direction)
    case 'green':
      return getGreenGradient(color, direction)
    case 'blue':
      return getBlueGradient(color, direction)
    case 'alpha':
      return getAlphaGradient(color, direction)
    default:
      return ''
  }
}

/**
 * Generates a CSS gradient for a color area (2D picker).
 */
export function getAreaGradient(
  color: Color,
  xChannel: ColorChannel,
  yChannel: ColorChannel,
  colorSpace: ColorSpace = color.space as ColorSpace,
  dir: 'ltr' | 'rtl' = 'ltr',
): { background: string, gradientX: string, gradientY: string } {
  const hsl = convertToHsl(color)
  const hsb = convertToHsb(color)

  // Determine which gradient layers to apply based on channels
  const gradientX = getChannelGradientForArea(color, xChannel, colorSpace, dir === 'rtl' ? 'to left' : 'to right')
  const gradientY = getChannelGradientForArea(color, yChannel, colorSpace, 'to top')

  // Background is the color with both channels at max
  const bgColor = getAreaBackgroundColor(color, xChannel, yChannel, colorSpace)

  return {
    background: bgColor,
    gradientX,
    gradientY,
  }
}

/** Sweeps one channel over its range, interpolated by the browser in OKLCH. */
function getOklchGradient(color: Color, channel: ColorChannel, direction: string): string {
  const { min, max } = getChannelRange(channel)
  const colorAt = (value: number) => colorToString({ ...setChannelValue(convertToOklch(color), channel, value), alpha: 1 }, 'oklch')
  let stops = [colorAt(min), colorAt(max)]
  // Hue takes the shorter arc between two stops, so the full circle needs more of them.
  if (channel === 'hue')
    stops = [0, 120, 240, 360].map(colorAt)
  // A grey stop has no hue, and Chromium loses the hue of one that is almost grey. Either
  // bends the hue of the whole gradient, so it starts at 1%, with the chroma of that point.
  else if (channel === 'chroma')
    stops = [`${colorAt(max / 100)} 1%`, colorAt(max)]
  return `linear-gradient(${direction} in oklch, ${stops.join(', ')})`
}

const OKLCH_AREA_ROWS = 32

/**
 * Two OKLCH gradients cannot be blended into a plane without changing hue and chroma, so
 * the y axis is sampled in rows. Each row reaches down to the bottom edge, under the rows
 * below it, which leaves no seam between them.
 */
function getOklchAreaStyle(color: Color, xChannel: ColorChannel, yChannel: ColorChannel, toX: string): Record<string, string> {
  // Alpha fades the gradient of the other channel to white. Translucent rows would show the rows under them.
  if (xChannel === 'alpha' || yChannel === 'alpha') {
    const [channel, direction, toOpaque] = xChannel === 'alpha' ? [yChannel, 'to top', toX] : [xChannel, toX, 'to top']
    return { backgroundImage: `linear-gradient(${toOpaque}, #ffffff, transparent), ${getOklchGradient(color, channel, direction)}` }
  }

  const { min, max } = getChannelRange(yChannel)
  const images: string[] = []
  const sizes: string[] = []
  for (let row = 1; row <= OKLCH_AREA_ROWS; row++) {
    const y = min + (max - min) * (row - 0.5) / OKLCH_AREA_ROWS
    images.push(getOklchGradient(setChannelValue(convertToOklch(color), yChannel, y), xChannel, toX))
    sizes.push(`100% ${100 * row / OKLCH_AREA_ROWS}%`)
  }
  return {
    backgroundImage: images.join(', '),
    backgroundSize: sizes.join(', '),
    backgroundPosition: 'bottom',
    backgroundRepeat: 'no-repeat',
  }
}

/**
 * An HSL, HSB or RGB area with alpha on one axis: the gradient of the other channel, faded
 * to white. Between its stops, every channel changes red, green and blue evenly.
 */
function getAlphaAreaStyle(color: Color, xChannel: ColorChannel, yChannel: ColorChannel, toX: string): Record<string, string> {
  const [channel, direction, toOpaque] = xChannel === 'alpha' ? [yChannel, 'to top', toX] : [xChannel, toX, 'to top']
  const { min, max } = getChannelRange(channel)
  const values = channel === 'hue' ? [0, 60, 120, 180, 240, 300, 360] : channel === 'lightness' ? [0, 50, 100] : [min, max]
  const stops = values.map(value => colorToString({ ...setChannelValue(color, channel, value), alpha: 1 }, 'rgb'))
  return { backgroundImage: `linear-gradient(${toOpaque}, #ffffff, transparent), linear-gradient(${direction}, ${stops.join(', ')})` }
}

function getHueGradient(direction: string): string {
  return `linear-gradient(${direction}, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)`
}

function getSaturationGradient(hsl: { h: number, s: number, l: number, alpha: number }, direction: string): string {
  const start = colorToString({ space: 'hsl', h: hsl.h, s: 0, l: hsl.l, alpha: 1 }, 'hsl')
  const end = colorToString({ space: 'hsl', h: hsl.h, s: 100, l: hsl.l, alpha: 1 }, 'hsl')
  return `linear-gradient(${direction}, ${start}, ${end})`
}

function getHsbSaturationGradient(hsb: { h: number, s: number, b: number, alpha: number }, direction: string): string {
  const start = colorToString({ space: 'hsb', h: hsb.h, s: 0, b: hsb.b, alpha: 1 }, 'rgb')
  const end = colorToString({ space: 'hsb', h: hsb.h, s: 100, b: hsb.b, alpha: 1 }, 'rgb')
  return `linear-gradient(${direction}, ${start}, ${end})`
}

function getLightnessGradient(hsl: { h: number, s: number, l: number, alpha: number }, direction: string): string {
  const start = colorToString({ space: 'hsl', h: hsl.h, s: hsl.s, l: 0, alpha: 1 }, 'hsl')
  const mid = colorToString({ space: 'hsl', h: hsl.h, s: hsl.s, l: 50, alpha: 1 }, 'hsl')
  const end = colorToString({ space: 'hsl', h: hsl.h, s: hsl.s, l: 100, alpha: 1 }, 'hsl')
  return `linear-gradient(${direction}, ${start}, ${mid}, ${end})`
}

function getBrightnessGradient(hsb: { h: number, s: number, b: number, alpha: number }, direction: string): string {
  const start = colorToString({ space: 'hsb', h: hsb.h, s: hsb.s, b: 0, alpha: 1 }, 'rgb')
  const end = colorToString({ space: 'hsb', h: hsb.h, s: hsb.s, b: 100, alpha: 1 }, 'rgb')
  return `linear-gradient(${direction}, ${start}, ${end})`
}

function getRedGradient(color: Color, direction: string): string {
  const { g, b } = convertToRgb(color)
  const start = colorToString({ space: 'rgb', r: 0, g, b, alpha: 1 }, 'rgb')
  const end = colorToString({ space: 'rgb', r: 255, g, b, alpha: 1 }, 'rgb')
  return `linear-gradient(${direction}, ${start}, ${end})`
}

function getGreenGradient(color: Color, direction: string): string {
  const { r, b } = convertToRgb(color)
  const start = colorToString({ space: 'rgb', r, g: 0, b, alpha: 1 }, 'rgb')
  const end = colorToString({ space: 'rgb', r, g: 255, b, alpha: 1 }, 'rgb')
  return `linear-gradient(${direction}, ${start}, ${end})`
}

function getBlueGradient(color: Color, direction: string): string {
  const { r, g } = convertToRgb(color)
  const start = colorToString({ space: 'rgb', r, g, b: 0, alpha: 1 }, 'rgb')
  const end = colorToString({ space: 'rgb', r, g, b: 255, alpha: 1 }, 'rgb')
  return `linear-gradient(${direction}, ${start}, ${end})`
}

// Checkerboard pattern used behind alpha gradients to visualize transparency
// One string, not a joined array: a bundler keeps an unused `.join()` call.
const CHECKERBOARD_LAYERS
  = 'linear-gradient(45deg, #ccc 25%, transparent 25%), '
    + 'linear-gradient(-45deg, #ccc 25%, transparent 25%), '
    + 'linear-gradient(45deg, transparent 75%, #ccc 75%), '
    + 'linear-gradient(-45deg, transparent 75%, #ccc 75%)'

function getAlphaGradient(color: Color, direction: string): string {
  const { r, g, b } = color.space === 'rgb' ? color : convertToRgb(color)
  const solidRgb = `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`
  return `linear-gradient(${direction}, transparent, ${solidRgb}), ${CHECKERBOARD_LAYERS}`
}

function getChannelGradientForArea(
  color: Color,
  channel: ColorChannel,
  colorSpace: ColorSpace,
  direction: string,
): string {
  const hsl = convertToHsl(color)
  const hsb = convertToHsb(color)

  switch (channel) {
    case 'saturation': {
      if (colorSpace === 'hsb') {
        // For HSB: White to transparent (overlay on pure hue)
        // Left side (0% sat) = white, Right side (100% sat) = transparent (shows pure hue)
        return `linear-gradient(${direction}, rgba(255, 255, 255, 1), rgba(255, 255, 255, 0))`
      }
      // For HSL: White to full color
      const fullColor = colorToString({ space: 'hsl', h: hsl.h, s: 100, l: 50, alpha: 1 }, 'rgb')
      return `linear-gradient(${direction}, #ffffff, ${fullColor})`
    }
    case 'lightness': {
      // White -> color -> black
      const mid = colorToString({ space: 'hsl', h: hsl.h, s: hsl.s, l: 50, alpha: 1 }, 'rgb')
      return `linear-gradient(${direction}, #000000, ${mid}, #ffffff)`
    }
    case 'brightness': {
      // For HSB: Transparent to black (overlay on pure hue)
      // Top (100% brightness) = transparent (shows pure hue), Bottom (0% brightness) = black
      return `linear-gradient(${direction}, rgba(0, 0, 0, 0), rgba(0, 0, 0, 1))`
    }
    default:
      return ''
  }
}

function getAreaBackgroundColor(
  color: Color,
  xChannel: ColorChannel,
  yChannel: ColorChannel,
  colorSpace: ColorSpace,
): string {
  const hsl = convertToHsl(color)
  const hsb = convertToHsb(color)

  // For HSL saturation/lightness area, show pure hue
  if (colorSpace === 'hsl' && xChannel === 'saturation' && yChannel === 'lightness') {
    return colorToString({ space: 'hsl', h: hsl.h, s: 100, l: 50, alpha: 1 }, 'rgb')
  }

  // For HSB saturation/brightness area, show pure hue
  if (colorSpace === 'hsb' && xChannel === 'saturation' && yChannel === 'brightness') {
    return colorToString({ space: 'hsb', h: hsb.h, s: 100, b: 100, alpha: 1 }, 'rgb')
  }

  // Default to white
  return '#ffffff'
}

/**
 * Gets the CSS background style for a color area. With `dir: 'rtl'` the horizontal
 * gradients run right to left, matching a mirrored x axis.
 */
export function getAreaBackgroundStyle(
  color: Color,
  xChannel: ColorChannel,
  yChannel: ColorChannel,
  colorSpace: ColorSpace = color.space as ColorSpace,
  dir: 'ltr' | 'rtl' = 'ltr',
): Record<string, string> {
  const toX = dir === 'rtl' ? 'to left' : 'to right'
  // The space that holds both axes: `colorSpace` unless an axis is outside it.
  const space = getChannelColorSpace([xChannel, yChannel], colorSpace)
  if (space === 'oklch')
    return getOklchAreaStyle(color, xChannel, yChannel, toX)
  if (xChannel === 'alpha' || yChannel === 'alpha')
    return getAlphaAreaStyle(convertToSpace(color, space), xChannel, yChannel, toX)

  const hsl = convertToHsl(color)
  const hsb = convertToHsb(color)

  // HSB saturation fades to white at the current brightness, not to the gray of HSL.
  const axes = [xChannel, yChannel]
  if (space === 'hsb' && axes.includes('hue') && axes.includes('saturation')) {
    const isHueHorizontal = xChannel === 'hue'
    const stops = [0, 60, 120, 180, 240, 300, 360].map(h =>
      colorToString({ ...hsb, h, s: 100, alpha: 1 }, 'hex'))
    const neutral = colorToString({ ...hsb, s: 0, alpha: 1 }, 'rgb')
    const toLowSaturation = isHueHorizontal ? 'to bottom' : dir === 'rtl' ? 'to right' : 'to left'
    return {
      backgroundImage: `linear-gradient(${toLowSaturation}, transparent, ${neutral}), linear-gradient(${isHueHorizontal ? toX : 'to top'}, ${stops.join(', ')})`,
    }
  }

  // Hue-based color picker (Hue/Saturation, Hue/Lightness, Hue/Brightness)
  // Shows full rainbow spectrum horizontally
  if (xChannel === 'hue') {
    // Full hue gradient as background (rainbow spectrum)
    const hueGradient = `linear-gradient(${toX}, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)`

    if (yChannel === 'saturation') {
      // Vertical: gray at bottom (0% sat) fading to transparent at top (100% sat shows hue)
      // No blend mode needed — transparent stacking is correct
      const desatColor = colorToString({ space: 'hsl', h: hsl.h, s: 0, l: hsl.l, alpha: 1 }, 'rgb')
      return {
        backgroundImage: `linear-gradient(to bottom, transparent, ${desatColor}), ${hueGradient}`,
      }
    }

    if (yChannel === 'lightness') {
      // Vertical: black at bottom (L=0) → transparent at middle (L=50, shows hue) → white at top (L=100)
      return {
        backgroundImage: `linear-gradient(to top, #000000, transparent, #ffffff), ${hueGradient}`,
      }
    }

    if (yChannel === 'brightness') {
      // Vertical: black at bottom (B=0) → transparent at top (B=100, shows hue)
      return {
        backgroundImage: `linear-gradient(to top, #000000, transparent), ${hueGradient}`,
      }
    }
  }

  // Classic color picker gradients for saturation-based pickers
  if (xChannel === 'saturation' && (yChannel === 'lightness' || yChannel === 'brightness')) {
    if (space === 'hsl') {
      // HSL: Base is pure hue at 50% lightness
      // Saturation x-axis: gray (S=0) at left fading to transparent (shows pure hue at S=100)
      // Lightness y-axis: black at bottom (L=0), transparent at middle (L=50), white at top (L=100)
      const hueColor = colorToString({ space: 'hsl', h: hsl.h, s: 100, l: 50, alpha: 1 }, 'rgb')
      const grayColor = colorToString({ space: 'hsl', h: hsl.h, s: 0, l: 50, alpha: 1 }, 'rgb')
      const satGradient = `linear-gradient(${toX}, ${grayColor}, transparent)`
      const lightGradient = `linear-gradient(to top, #000000, transparent, #ffffff)`

      return {
        backgroundColor: hueColor,
        backgroundImage: `${lightGradient}, ${satGradient}`,
      }
    }

    if (space === 'hsb') {
      // HSB: Base is pure hue (full sat, full brightness)
      // Top edge: white (0% sat) → pure hue (100% sat)
      // Bottom edge: always black (0% brightness)
      const hueColor = colorToString({ space: 'hsb', h: hsb.h, s: 100, b: 100, alpha: 1 }, 'rgb')
      // White to transparent (left to right)
      const satGradient = `linear-gradient(${toX}, #ffffff, transparent)`
      // Black gradient from bottom up
      const brightGradient = `linear-gradient(to top, #000000, transparent)`

      return {
        backgroundColor: hueColor,
        backgroundImage: `${brightGradient}, ${satGradient}`,
      }
    }
  }

  // RGB color picker (Red/Green, Red/Blue, Green/Blue)
  // Uses screen blend mode to combine gradients additively (like React Spectrum)
  // Formula: 1 - (1 - a) * (1 - b), effectively adds RGB values
  if (space === 'rgb'
    && (xChannel === 'red' || xChannel === 'green' || xChannel === 'blue')
    && (yChannel === 'red' || yChannel === 'green' || yChannel === 'blue')) {
    const rgb = convertToRgb(color)

    // Get the constant channel (z-channel - the one NOT x or y)
    const allChannels = ['red', 'green', 'blue'] as const
    const varyingChannels = [xChannel, yChannel]
    const constantChannel = allChannels.find(c => !varyingChannels.includes(c))!
    const constantValue = rgb[constantChannel === 'red' ? 'r' : constantChannel === 'green' ? 'g' : 'b']

    // Create the three layers for screen blend mode:
    // 1. X gradient: black to full-X-color
    // 2. Y gradient: black to full-Y-color
    // 3. Background: black with Z channel set

    // X gradient: black (0,0,0) → full X (255,0,0) for red, etc.
    const xColorStart: RGBColor = { space: 'rgb', r: 0, g: 0, b: 0, alpha: 1 }
    const xColorEnd: RGBColor = {
      space: 'rgb',
      r: xChannel === 'red' ? 255 : 0,
      g: xChannel === 'green' ? 255 : 0,
      b: xChannel === 'blue' ? 255 : 0,
      alpha: 1,
    }
    const xGradient = `linear-gradient(${toX}, ${colorToString(xColorStart, 'rgb')}, ${colorToString(xColorEnd, 'rgb')})`

    // Y gradient: black (0,0,0) → full Y (0,255,0) for green, etc.
    const yColorEnd: RGBColor = {
      space: 'rgb',
      r: yChannel === 'red' ? 255 : 0,
      g: yChannel === 'green' ? 255 : 0,
      b: yChannel === 'blue' ? 255 : 0,
      alpha: 1,
    }
    const yGradient = `linear-gradient(to top, ${colorToString(xColorStart, 'rgb')}, ${colorToString(yColorEnd, 'rgb')})`

    // Background: black with constant Z channel value
    const bgColor: RGBColor = {
      space: 'rgb',
      r: constantChannel === 'red' ? constantValue : 0,
      g: constantChannel === 'green' ? constantValue : 0,
      b: constantChannel === 'blue' ? constantValue : 0,
      alpha: 1,
    }

    return {
      backgroundColor: colorToString(bgColor, 'rgb'),
      backgroundImage: `${yGradient}, ${xGradient}`,
      backgroundBlendMode: 'screen',
    }
  }

  // Fallback for other combinations
  const { background, gradientX, gradientY } = getAreaGradient(color, xChannel, yChannel, colorSpace, dir)
  const gradients: string[] = []
  if (gradientY)
    gradients.push(gradientY)
  if (gradientX)
    gradients.push(gradientX)

  return {
    backgroundColor: background,
    backgroundImage: gradients.join(', '),
  }
}

/**
 * Gets the CSS background for a slider track. Pass the slider's `layout` so the
 * gradient follows a vertical, inverted or right-to-left track.
 */
export function getSliderBackgroundStyle(
  color: Color,
  channel: ColorChannel,
  colorSpace: ColorSpace = color.space as ColorSpace,
  layout: SliderGradientLayout = {},
): Record<string, string> {
  const gradient = getSliderGradient(color, channel, colorSpace, layout)

  if (channel === 'alpha') {
    return {
      background: gradient,
      backgroundSize: '100% 100%, 8px 8px, 8px 8px, 8px 8px, 8px 8px',
      backgroundPosition: '0 0, 0 0, 0 4px, 4px -4px, -4px 0px',
    }
  }

  return {
    background: gradient,
  }
}
