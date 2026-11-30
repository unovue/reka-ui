<script lang="ts">
import type {
  Middleware,
  Placement,
  ReferenceElement,
} from '@floating-ui/vue'
import type {
  Align,
  Side,
} from './utils'
import type { PrimitiveProps } from '@/Primitive'
import type { Direction } from '@/shared/types'
import { useDirection, useForwardElement } from '@/shared'

export const PopperContentPropsDefaultValue = {
  side: 'bottom' as Side,
  sideOffset: 0,
  sideFlip: true,
  fallbackAxisSideDirection: 'none' as 'none' | 'start' | 'end',
  align: 'center' as Align,
  alignOffset: 0,
  alignFlip: true,
  arrowPadding: 0,
  hideShiftedArrow: true,
  avoidCollisions: true,
  collisionBoundary: () => [],
  collisionPadding: 0,
  sticky: 'partial' as 'partial' | 'always',
  hideWhenDetached: false,
  positionStrategy: 'fixed' as 'absolute' | 'fixed',
  updatePositionStrategy: 'optimized' as 'optimized' | 'always',
  prioritizePosition: false,
}

export interface PopperContentProps extends PrimitiveProps {
  /**
   * Reactive dependencies that should invalidate the memoized content subtree.
   */
  memoDependencies?: unknown[]

  /**
   * The preferred side of the trigger to render against when open.
   * Will be reversed when collisions occur and `avoidCollisions`
   * is enabled. If the opposite side collides as well, the content
   * stays on this axis unless `fallbackAxisSideDirection` is set.
   *
   * @defaultValue "bottom"
   */
  side?: Side

  /**
   * The distance in pixels from the trigger.
   *
   * @defaultValue 0
   */
  sideOffset?: number

  /**
   * Flip to the opposite side when colliding with boundary.
   * Only the opposite side is tried, unless `fallbackAxisSideDirection` is set.
   *
   * @defaultValue true
   */
  sideFlip?: boolean

  /**
   * Whether to also try the perpendicular sides when neither the preferred
   * side nor its opposite fits within the boundary, and which of them to try first.
   * For `side="left"` or `"right"`, `start` tries top then bottom and `end` tries
   * bottom then top. For `side="top"` or `"bottom"`, `start` tries left then right
   * and `end` tries right then left (mirrored in RTL).
   * `none` keeps the content on the axis of the preferred side.
   *
   * Only applies when `avoidCollisions` and `sideFlip` are enabled.
   *
   * @defaultValue "none"
   */
  fallbackAxisSideDirection?: 'none' | 'start' | 'end'

  /**
   * The preferred alignment against the trigger.
   * May change when collisions occur.
   *
   * @defaultValue "center"
   */
  align?: Align

  /**
   * An offset in pixels from the `start` or `end` alignment options.
   *
   * @defaultValue 0
   */
  alignOffset?: number

  /**
   * Flip alignment when colliding with boundary.
   * May only occur when `prioritizePosition` is true.
   *
   * @defaultValue true
   */
  alignFlip?: boolean

  /**
   * When `true`, overrides the side and align preferences
   * to prevent collisions with boundary edges.
   *
   * @defaultValue true
   */
  avoidCollisions?: boolean

  /**
   * The element used as the collision boundary. By default
   * this is the viewport, though you can provide additional
   * element(s) to be included in this check.
   *
   * @defaultValue []
   */
  collisionBoundary?: Element | null | Array<Element | null>

  /**
   * The distance in pixels from the boundary edges where collision
   * detection should occur. Accepts a number (same for all sides),
   * or a partial padding object, for example: { top: 20, left: 20 }.
   *
   * @defaultValue 0
   */
  collisionPadding?: number | Partial<Record<Side, number>>

  /**
   * The padding between the arrow and the edges of the content.
   * If your content has border-radius, this will prevent it from
   * overflowing the corners.
   *
   * @defaultValue 0
   */
  arrowPadding?: number

  /**
   * When `true`, hides the arrow when it cannot be centered
   * to the reference element.
   *
   * @defaultValue true
   */
  hideShiftedArrow?: boolean

  /**
   * The sticky behavior on the align axis. `partial` will keep the
   * content in the boundary as long as the trigger is at least partially
   * in the boundary whilst "always" will keep the content in the boundary
   * regardless.
   *
   * @defaultValue "partial"
   */
  sticky?: 'partial' | 'always'

  /**
   * Whether to hide the content when the trigger becomes fully occluded.
   *
   * @defaultValue false
   */
  hideWhenDetached?: boolean

  /**
   *  The type of CSS position property to use.
   */
  positionStrategy?: 'absolute' | 'fixed'

  /**
   * Strategy to update the position of the floating element on every animation frame.
   *
   * @defaultValue 'optimized'
   */
  updatePositionStrategy?: 'optimized' | 'always'

  /**
   * Whether to disable the update position for the content when the layout shifted.
   *
   * @defaultValue false
   */
  disableUpdateOnLayoutShift?: boolean

  /**
   * Force content to be position within the viewport.
   *
   * Might overlap the reference element, which may not be desired.
   *
   * @defaultValue false
   */
  prioritizePosition?: boolean

  /**
   *  The custom element or virtual element that will be set as the reference
   *  to position the floating element.
   *
   *  If provided, it will replace the default anchor element.
   */
  reference?: ReferenceElement

  /**
   * The reading direction of the popper content when applicable. <br> If omitted, inherits globally from `ConfigProvider` or assumes LTR (left-to-right) reading mode.
   */
  dir?: Direction
}
</script>

<script setup lang="ts">
import type { PopperScope } from './PopperRootContext'
import {
  autoUpdate,
  flip,
  arrow as floatingUIarrow,
  hide,
  limitShift,
  offset,
  shift,
  size,
  useFloating,
} from '@floating-ui/vue'
import { computed, onActivated, onDeactivated, ref, watch, watchEffect, watchPostEffect } from 'vue'
import { renderAs } from '@/Primitive/renderAs'
import { providePopperContentContext } from './PopperContentContext'
import { injectPopperRootContext } from './PopperRootContext'
import {
  getSideAndAlignFromPlacement,
  isNotNull,
  transformOrigin,
} from './utils'

defineOptions({
  inheritAttrs: false,
})

const props = withDefaults(defineProps<PopperContentProps & {
  /** Internal: the component family whose root positions this content. */
  scope?: PopperScope
  /** Internal: kept-mounted content that is hidden should not track position. */
  present?: boolean
}>(), {
  present: true,
  ...PopperContentPropsDefaultValue,
})
const emits = defineEmits<{
  placed: []
}>()

const rootContext = injectPopperRootContext(props.scope)
const { forwardRef, currentElement: contentElement, expose } = useForwardElement()
defineExpose(expose)
const dir = useDirection(computed(() => props.dir))

const floatingRef = ref<HTMLElement>()

const arrow = ref<HTMLElement>()
// Read while the position is computed, when the page is already laid out, so the read costs no
// extra layout and always sees the current arrow, also one added or removed after opening.
let positionedArrowSize = { width: 0, height: 0 }
function arrowSize() {
  positionedArrowSize = {
    width: arrow.value?.offsetWidth ?? 0,
    height: arrow.value?.offsetHeight ?? 0,
  }
  return positionedArrowSize
}

const desiredPlacement = computed(
  () =>
    (props.side
      + (props.align !== 'center' ? `-${props.align}` : '')) as Placement,
)

const collisionPadding = computed(() => {
  return typeof props.collisionPadding === 'number'
    ? props.collisionPadding
    : { top: 0, right: 0, bottom: 0, left: 0, ...props.collisionPadding }
})

const boundary = computed(() => {
  return Array.isArray(props.collisionBoundary)
    ? props.collisionBoundary
    : [props.collisionBoundary]
})

const detectOverflowOptions = computed(() => {
  return {
    padding: collisionPadding.value,
    boundary: boundary.value.filter(isNotNull),
    // with `strategy: 'fixed'`, this is the only way to get it to respect boundaries
    altBoundary: boundary.value.length > 0,
  }
})

const flipOptions = computed(() => {
  return {
    mainAxis: props.sideFlip,
    crossAxis: props.alignFlip,
    fallbackAxisSideDirection: props.sideFlip ? props.fallbackAxisSideDirection : 'none',
  }
})

const computedMiddleware = computed(() => {
  // Read here, so that a new offset makes a new pipeline and the content is positioned again
  const { sideOffset, alignOffset } = props
  return [
    offset(() => ({
      mainAxis: sideOffset + arrowSize().height,
      alignmentAxis: alignOffset,
    })),
    props.prioritizePosition
    && props.avoidCollisions
    && flip({
      ...detectOverflowOptions.value,
      ...flipOptions.value,
    }),
    props.avoidCollisions
    && shift({
      mainAxis: true,
      crossAxis: !!props.prioritizePosition,
      limiter: props.sticky === 'partial' ? limitShift() : undefined,
      ...detectOverflowOptions.value,
    }),
    !props.prioritizePosition
    && props.avoidCollisions
    && flip({
      ...detectOverflowOptions.value,
      ...flipOptions.value,
    }),
    size({
      ...detectOverflowOptions.value,
      apply: ({ elements, rects, availableWidth, availableHeight }) => {
        const { width: anchorWidth, height: anchorHeight } = rects.reference
        const contentStyle = elements.floating.style
        contentStyle.setProperty(
          '--reka-popper-available-width',
          `${availableWidth}px`,
        )
        contentStyle.setProperty(
          '--reka-popper-available-height',
          `${availableHeight}px`,
        )
        contentStyle.setProperty(
          '--reka-popper-anchor-width',
          `${anchorWidth}px`,
        )
        contentStyle.setProperty(
          '--reka-popper-anchor-height',
          `${anchorHeight}px`,
        )
      },
    }),
    arrow.value
    && floatingUIarrow({ element: arrow.value, padding: props.arrowPadding }),
    // The size the offset of this pass used, so the origin matches it and the arrow's
    // ResizeObserver compares later sizes with it
    transformOrigin({
      arrowSize: () => positionedArrowSize,
      dir: dir.value,
    }),
    props.hideWhenDetached
    && hide({ strategy: 'referenceHidden', ...detectOverflowOptions.value }),
  ] as Middleware[]
})

// `KeepAlive` takes a deactivated page out of the document, anchor included.
const isDeactivated = ref(false)
onDeactivated(() => isDeactivated.value = true)
onActivated(() => isDeactivated.value = false)

// If provided custom reference, it will overwrite the default anchor element.
// Content kept mounted while closed, or whose page is deactivated, drops it, which stops tracking
// the position but keeps the last one, so that a leave transition (e.g. `v-show`) ends in place.
const reference = computed(() => props.present && !isDeactivated.value ? (props.reference ?? rootContext.anchor.value) : undefined)

const { floatingStyles, placement, isPositioned, middlewareData, update } = useFloating(
  reference,
  floatingRef,
  {
    strategy: props.positionStrategy,
    placement: desiredPlacement,
    whileElementsMounted: (...args) => {
      const cleanup = autoUpdate(...args, {
        layoutShift: !props.disableUpdateOnLayoutShift,
        animationFrame: props.updatePositionStrategy === 'always',
      })
      return cleanup
    },
    middleware: computedMiddleware,
  },
)

// The arrow size is read during positioning, so a resized arrow only needs a new position. A size
// the last position already used, such as the first notification after observing, is skipped.
watch(arrow, (element, _, onCleanup) => {
  if (!element || typeof ResizeObserver === 'undefined')
    return
  const observer = new ResizeObserver(([entry]) => {
    // Physical sizes, also in vertical writing modes: the wrapper has no padding or border, so its
    // content box is its border box. `offsetWidth`/`offsetHeight` are rounded, the observed box is not.
    const box = entry?.contentRect
    if (box && Math.round(box.width) === positionedArrowSize.width && Math.round(box.height) === positionedArrowSize.height)
      return
    update()
  })
  observer.observe(element)
  onCleanup(() => observer.disconnect())
}, { immediate: true })

const placedSide = computed(
  () => getSideAndAlignFromPlacement(placement.value)[0],
)
const placedAlign = computed(
  () => getSideAndAlignFromPlacement(placement.value)[1],
)

watchPostEffect(() => {
  if (isPositioned.value)
    emits('placed')
})

const shouldHideArrow = computed(() => {
  const cannotCenterArrow = middlewareData.value.arrow?.centerOffset !== 0
  return props.hideShiftedArrow && cannotCenterArrow
})

// The wrapper takes the z-index of the content. It is written to the element, like the size
// variables above, and not bound in the template: the template never sets `zIndex`, so Vue leaves it
// alone, and no render of the whole content is spent on it.
watchEffect(() => {
  if (contentElement.value && floatingRef.value)
    floatingRef.value.style.zIndex = window.getComputedStyle(contentElement.value).zIndex
})

// The wrapper style is read value by value. `floatingStyles` is a new object once the wrapper is
// mounted, and `useFloating` replaces `middlewareData` on every position update, also when nothing
// the wrapper shows changed. A computed only notifies the template of a new value, so those
// updates no longer render the wrapper, and with it the whole content, again.
const wrapperPosition = computed(() => floatingStyles.value.position)
const wrapperLeft = computed(() => floatingStyles.value.left)
const wrapperTop = computed(() => floatingStyles.value.top)
// keep off the page when measuring
const wrapperTransform = computed(() => isPositioned.value ? floatingStyles.value.transform : 'translate(0, -200%)')
const wrapperWillChange = computed(() => floatingStyles.value.willChange)
const wrapperTransformOrigin = computed(() => [
  middlewareData.value.transformOrigin?.x,
  middlewareData.value.transformOrigin?.y,
].join(' '))
const isReferenceHidden = computed(() => !!middlewareData.value.hide?.referenceHidden)

const arrowX = computed(() => middlewareData.value.arrow?.x ?? 0)
const arrowY = computed(() => middlewareData.value.arrow?.y ?? 0)

providePopperContentContext({
  placedSide,
  onArrowChange: element => arrow.value = element,
  arrowX,
  arrowY,
  shouldHideArrow,
})
</script>

<template>
  <div
    ref="floatingRef"
    data-reka-popper-content-wrapper=""
    :dir="dir"
    :style="{
      position: wrapperPosition,
      left: wrapperLeft,
      top: wrapperTop,
      transform: wrapperTransform,
      ...(wrapperWillChange && { willChange: wrapperWillChange }),
      minWidth: 'max-content',
      ['--reka-popper-transform-origin' as any]: wrapperTransformOrigin,

      // hide the content if using the hide middleware and should be hidden
      // set visibility to hidden and disable pointer events so the UI behaves
      // as if the PopperContent isn't there at all
      ...(isReferenceHidden && {
        visibility: 'hidden',
        pointerEvents: 'none',
      }),
    }"
  >
    <component
      :is="renderAs(props.as, props.asChild)"
      v-if="props.memoDependencies"
      :ref="forwardRef"
      v-memo="[
        props.asChild,
        props.as,
        placedSide,
        placedAlign,
        dir,
        isPositioned,
        ...Object.values($attrs),
        ...props.memoDependencies,
      ]"
      v-bind="$attrs"
      :data-side="placedSide"
      :data-align="placedAlign"
      :dir="dir"
      :style="{
        // if the PopperContent hasn't been placed yet (not all measurements done)
        // we prevent animations so that users's animation don't kick in too early referring wrong sides
        animation: !isPositioned ? 'none' : undefined,
      }"
    >
      <slot />
    </component>

    <component
      :is="renderAs(props.as, props.asChild)"
      v-else
      :ref="forwardRef"
      v-bind="$attrs"
      :data-side="placedSide"
      :data-align="placedAlign"
      :dir="dir"
      :style="{
        // if the PopperContent hasn't been placed yet (not all measurements done)
        // we prevent animations so that users's animation don't kick in too early referring wrong sides
        animation: !isPositioned ? 'none' : undefined,
      }"
    >
      <slot />
    </component>
  </div>
</template>
