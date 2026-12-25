import type { Ref } from 'vue'
import type { Side } from '@/Popper/utils'
import { createEventHook, tryOnScopeDispose } from '@vueuse/shared'
import { ref, watchEffect } from 'vue'
import { closestComposed, containsComposed, getEventTarget } from './getRootNode'
import { autoResetRef } from './timeout'

export function useGraceArea(triggerElement: Ref<HTMLElement | undefined>, containerElement: Ref<HTMLElement | undefined>) {
// Reset the inTransit state if idle/scrolled.
  const isPointerInTransit = autoResetRef(false, 300)
  // `autoResetRef` will clear timeout-based resets on scope dispose (e.g., component unmount),
  // thus leaving the state as-is without resetting it.
  // So we need to manually reset it in such cases.
  tryOnScopeDispose(() => {
    isPointerInTransit.value = false
  })

  const pointerGraceArea = ref<Polygon | null>(null)
  const pointerExit = createEventHook<void>()

  function handleRemoveGraceArea() {
    pointerGraceArea.value = null
    isPointerInTransit.value = false
  }

  function handleCreateGraceArea(event: PointerEvent, hoverTarget: HTMLElement | undefined) {
    if (!hoverTarget)
      return
    const currentTarget = event.currentTarget as HTMLElement
    const exitPoint = { x: event.clientX, y: event.clientY }
    const exitSide = getExitSideFromRect(exitPoint, currentTarget.getBoundingClientRect())
    const paddedExitPoints = getPaddedExitPoints(exitPoint, exitSide, 1)
    const hoverTargetPoints = getPointsFromRect(hoverTarget.getBoundingClientRect())
    const graceArea = getHull([...paddedExitPoints, ...hoverTargetPoints])
    pointerGraceArea.value = graceArea
    isPointerInTransit.value = true
  }

  watchEffect((cleanupFn) => {
    if (triggerElement.value && containerElement.value) {
      const trigger = triggerElement.value
      const container = containerElement.value
      const handleTriggerLeave = (event: PointerEvent) => handleCreateGraceArea(event, container)
      const handleContentLeave = (event: PointerEvent) => handleCreateGraceArea(event, trigger)

      trigger.addEventListener('pointerleave', handleTriggerLeave)
      container.addEventListener('pointerleave', handleContentLeave)

      cleanupFn(() => {
        trigger.removeEventListener('pointerleave', handleTriggerLeave)
        container.removeEventListener('pointerleave', handleContentLeave)
      })
    }
  })

  watchEffect((cleanupFn) => {
    if (pointerGraceArea.value) {
      const handleTrackPointerGrace = (event: PointerEvent) => {
        // The listener sits on the document, where `event.target` is retargeted
        // to the shadow host for a menu rendered in a shadow root.
        const target = getEventTarget<Element>(event)
        // `nodeType`, not `instanceof Element`: the document can be an iframe's,
        // whose elements come from another realm.
        if (!pointerGraceArea.value || target?.nodeType !== Node.ELEMENT_NODE)
          return

        const pointerPosition = { x: event.clientX, y: event.clientY }
        // Composed: the target can sit inside a shadow root nested in the content.
        const hasEnteredTarget = (!!triggerElement.value && containsComposed(triggerElement.value, target))
          || (!!containerElement.value && containsComposed(containerElement.value, target))
        const isPointerOutsideGraceArea = !isPointInPolygon(pointerPosition, pointerGraceArea.value)
        const isAnotherGraceAreaTrigger = !!closestComposed(target, '[data-grace-area-trigger]')

        if (hasEnteredTarget) {
          handleRemoveGraceArea()
        }
        else if (isPointerOutsideGraceArea || isAnotherGraceAreaTrigger) {
          handleRemoveGraceArea()
          pointerExit.trigger()
        }
      }
      const ownerDocument = triggerElement.value?.ownerDocument
      // Capture phase: the transit state must be settled before the trigger the pointer
      // just reached handles the same move. A trigger ignores the move while the state
      // says "in transit", and a pointer that comes to rest on it sends no further move.
      ownerDocument?.addEventListener('pointermove', handleTrackPointerGrace, true)

      cleanupFn(() => ownerDocument?.removeEventListener('pointermove', handleTrackPointerGrace, true))
    }
    // The listener has to exist before the next event is dispatched, so the effect that
    // installs it cannot wait for the render queue.
  }, { flush: 'sync' })

  return {
    isPointerInTransit,
    onPointerExit: pointerExit.on,
  }
}

interface Point { x: number, y: number }
type Polygon = Point[]

function getExitSideFromRect(point: Point, rect: DOMRect): Side {
  const top = Math.abs(rect.top - point.y)
  const bottom = Math.abs(rect.bottom - point.y)
  const right = Math.abs(rect.right - point.x)
  const left = Math.abs(rect.left - point.x)

  switch (Math.min(top, bottom, right, left)) {
    case left:
      return 'left'
    case right:
      return 'right'
    case top:
      return 'top'
    case bottom:
      return 'bottom'
    default:
      throw new Error('unreachable')
  }
}

function getPaddedExitPoints(exitPoint: Point, exitSide: Side, padding = 5) {
  const paddedExitPoints: Point[] = []
  switch (exitSide) {
    case 'top':
      paddedExitPoints.push(
        { x: exitPoint.x - padding, y: exitPoint.y + padding },
        { x: exitPoint.x + padding, y: exitPoint.y + padding },
      )
      break
    case 'bottom':
      paddedExitPoints.push(
        { x: exitPoint.x - padding, y: exitPoint.y - padding },
        { x: exitPoint.x + padding, y: exitPoint.y - padding },
      )
      break
    case 'left':
      paddedExitPoints.push(
        { x: exitPoint.x + padding, y: exitPoint.y - padding },
        { x: exitPoint.x + padding, y: exitPoint.y + padding },
      )
      break
    case 'right':
      paddedExitPoints.push(
        { x: exitPoint.x - padding, y: exitPoint.y - padding },
        { x: exitPoint.x - padding, y: exitPoint.y + padding },
      )
      break
  }
  return paddedExitPoints
}

function getPointsFromRect(rect: DOMRect) {
  const { top, right, bottom, left } = rect
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
  ]
}

// Determine if a point is inside of a polygon.
// Based on https://github.com/substack/point-in-polygon
function isPointInPolygon(point: Point, polygon: Polygon) {
  const { x, y } = point
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x
    const yi = polygon[i].y
    const xj = polygon[j].x
    const yj = polygon[j].y

    // prettier-ignore
    const intersect = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)
    if (intersect)
      inside = !inside
  }

  return inside
}

// Returns a new array of points representing the convex hull of the given set of points.
// https://www.nayuki.io/page/convex-hull-algorithm
function getHull<P extends Point>(points: Readonly<Array<P>>): Array<P> {
  const newPoints: Array<P> = points.slice()
  newPoints.sort((a: Point, b: Point) => {
    if (a.x < b.x)
      return -1
    else if (a.x > b.x)
      return +1
    else if (a.y < b.y)
      return -1
    else if (a.y > b.y)
      return +1
    else return 0
  })
  return getHullPresorted(newPoints)
}

// Returns the convex hull, assuming that each points[i] <= points[i + 1]. Runs in O(n) time.
function getHullPresorted<P extends Point>(points: Readonly<Array<P>>): Array<P> {
  if (points.length <= 1)
    return points.slice()

  const upperHull: Array<P> = []
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    while (upperHull.length >= 2) {
      const q = upperHull.at(-1)!
      const r = upperHull[upperHull.length - 2]
      if ((q.x - r.x) * (p.y - r.y) >= (q.y - r.y) * (p.x - r.x))
        upperHull.pop()
      else break
    }
    upperHull.push(p)
  }
  upperHull.pop()

  const lowerHull: Array<P> = []
  for (let i = points.length - 1; i >= 0; i--) {
    const p = points[i]
    while (lowerHull.length >= 2) {
      const q = lowerHull.at(-1)!
      const r = lowerHull[lowerHull.length - 2]
      if ((q.x - r.x) * (p.y - r.y) >= (q.y - r.y) * (p.x - r.x))
        lowerHull.pop()
      else break
    }
    lowerHull.push(p)
  }
  lowerHull.pop()

  if (
    upperHull.length === 1
    && lowerHull.length === 1
    && upperHull[0].x === lowerHull[0].x
    && upperHull[0].y === lowerHull[0].y
  ) {
    return upperHull
  }

  else {
    return upperHull.concat(lowerHull)
  }
}
