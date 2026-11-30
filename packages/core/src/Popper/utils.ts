import type { Middleware, Placement } from '@floating-ui/vue'
import type { Direction } from '@/shared/types'

const SIDE_OPTIONS = ['top', 'right', 'bottom', 'left'] as const
const ALIGN_OPTIONS = ['start', 'center', 'end'] as const

export type Side = (typeof SIDE_OPTIONS)[number]
export type Align = (typeof ALIGN_OPTIONS)[number]

export function isNotNull<T>(value: T | null): value is T {
  return value !== null
}

export function transformOrigin(options: {
  arrowWidth?: number
  arrowHeight?: number
  /** Reads the arrow size when the middleware runs; wins over `arrowWidth`/`arrowHeight`. */
  arrowSize?: () => { width: number, height: number }
  dir?: Direction
}): Middleware {
  return {
    name: 'transformOrigin',
    options,
    fn(data) {
      const { placement, rects, middlewareData } = data

      const cannotCenterArrow = middlewareData.arrow?.centerOffset !== 0
      const isArrowHidden = cannotCenterArrow
      const size = isArrowHidden
        ? undefined
        : options.arrowSize?.() ?? { width: options.arrowWidth ?? 0, height: options.arrowHeight ?? 0 }
      const arrowWidth = size?.width ?? 0
      const arrowHeight = size?.height ?? 0

      const [placedSide, placedAlign] = getSideAndAlignFromPlacement(placement)
      const noArrowAlignX = {
        start: options.dir === 'rtl' ? '100%' : '0%',
        center: '50%',
        end: options.dir === 'rtl' ? '0%' : '100%',
      }[placedAlign]

      const noArrowAlignY = {
        start: '0%',
        center: '50%',
        end: '100%',
      }[placedAlign]

      const arrowXCenter = (middlewareData.arrow?.x ?? 0) + arrowWidth / 2
      const arrowYCenter = (middlewareData.arrow?.y ?? 0) + arrowHeight / 2

      let x = ''
      let y = ''

      if (placedSide === 'bottom') {
        x = isArrowHidden ? noArrowAlignX : `${arrowXCenter}px`
        y = `${-arrowHeight}px`
      }
      else if (placedSide === 'top') {
        x = isArrowHidden ? noArrowAlignX : `${arrowXCenter}px`
        y = `${rects.floating.height + arrowHeight}px`
      }
      else if (placedSide === 'right') {
        x = `${-arrowHeight}px`
        y = isArrowHidden ? noArrowAlignY : `${arrowYCenter}px`
      }
      else if (placedSide === 'left') {
        x = `${rects.floating.width + arrowHeight}px`
        y = isArrowHidden ? noArrowAlignY : `${arrowYCenter}px`
      }
      return { data: { x, y } }
    },
  }
}

export function getSideAndAlignFromPlacement(placement: Placement) {
  const [side, align = 'center'] = placement.split('-')
  return [side as Side, align as Align] as const
}
