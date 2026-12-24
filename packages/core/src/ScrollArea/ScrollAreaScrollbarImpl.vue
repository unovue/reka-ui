<script lang="ts">
type ScrollbarAreaScrollbarImplEmits = {
  onDragScroll: [payload: { x: number, y: number }]
  onWheelScroll: [payload: { x: number, y: number }]
  onThumbPointerDown: [payload: { x: number, y: number }]
}

export interface ScrollAreaScrollbarImplProps {
  isHorizontal: boolean
}

// Two scrollbars can be dragged at once, sharing the same body or viewport.
function dragStyle(property: string, value: string) {
  const owners = new WeakMap<HTMLElement, { count: number, previous: string, priority: string }>()
  return (element: HTMLElement) => {
    let state = owners.get(element)
    if (!state) {
      const { style } = element
      state = { count: 0, previous: style.getPropertyValue(property), priority: style.getPropertyPriority(property) }
      owners.set(element, state)
      style.setProperty(property, value)
    }
    state.count++
    return () => {
      if (--state.count === 0) {
        element.style.setProperty(property, state.previous, state.priority)
        owners.delete(element)
      }
    }
  }
}

const disableTextSelection = dragStyle('-webkit-user-select', 'none')
const disableSmoothScrolling = dragStyle('scroll-behavior', 'auto')
</script>

<script setup lang="ts">
import { useEventListener, useResizeObserver } from '@vueuse/core'
import { onBeforeUnmount, onDeactivated } from 'vue'
import { Primitive } from '@/Primitive'
import { useForwardElement } from '@/shared'
import { injectScrollAreaRootContext } from './ScrollAreaRoot.vue'
import { injectScrollAreaScrollbarContext } from './ScrollAreaScrollbar.vue'
import { injectScrollAreaScrollbarVisibleContext } from './ScrollAreaScrollbarVisible.vue'
import { toInt } from './utils'

const props = defineProps<ScrollAreaScrollbarImplProps>()
const emit = defineEmits<ScrollbarAreaScrollbarImplEmits>()
const rootContext = injectScrollAreaRootContext()
const scrollbarVisibleContext = injectScrollAreaScrollbarVisibleContext()
const scrollbarContext = injectScrollAreaScrollbarContext()

const { forwardRef, currentElement: scrollbar, expose } = useForwardElement()
defineExpose(expose)
let drag: { pointerId: number, element: HTMLElement, rect: DOMRect, restoreStyles: () => void } | undefined

function handlePointerMove(event: PointerEvent) {
  if (drag?.pointerId === event.pointerId)
    emit('onDragScroll', { x: event.clientX - drag.rect.left, y: event.clientY - drag.rect.top })
}

function handlePointerDown(event: PointerEvent) {
  const element = scrollbar.value
  if (event.button !== 0 || drag || !element)
    return

  element.setPointerCapture(event.pointerId)
  scrollbarVisibleContext.setThumbPointerOffset(event)
  // Pointer capture doesn't prevent text selection in Safari.
  const restoreSelection = disableTextSelection(element.ownerDocument.body)
  const viewport = rootContext.viewport.value
  const restoreScrolling = viewport && disableSmoothScrolling(viewport)
  drag = {
    element,
    pointerId: event.pointerId,
    rect: element.getBoundingClientRect(),
    restoreStyles() {
      restoreSelection()
      restoreScrolling?.()
    },
  }
  handlePointerMove(event)
}

function endDrag(event?: PointerEvent) {
  if (!drag || (event && event.pointerId !== drag.pointerId))
    return
  const { element, pointerId, restoreStyles } = drag
  drag = undefined
  restoreStyles()
  if (element.hasPointerCapture(pointerId))
    element.releasePointerCapture(pointerId)
}

onBeforeUnmount(endDrag)
onDeactivated(endDrag)

function handleWheel(event: WheelEvent) {
  const maxScrollPos
    = scrollbarVisibleContext.sizes.value.content
      - scrollbarVisibleContext.sizes.value.viewport
  scrollbarVisibleContext.handleWheelScroll(event, maxScrollPos)
}

// Listen on the scrollbar itself rather than on the document: in WebKit, a
// non-passive wheel listener on the document makes every wheel scroll on the
// page wait for the main thread. Non-passive, so `handleWheelScroll` can keep
// the page from scrolling while the wheel moves this scroll area. A listener on
// the element also sees wheels from a shadow tree or web component inside it.
useEventListener(scrollbar, 'wheel', handleWheel, { passive: false })

function handleSizeChange() {
  if (!scrollbar.value)
    return
  if (props.isHorizontal) {
    scrollbarVisibleContext.handleSizeChange({
      content: rootContext.viewport.value?.scrollWidth ?? 0,
      viewport: rootContext.viewport.value?.offsetWidth ?? 0,
      scrollbar: {
        size: scrollbar.value.clientWidth ?? 0,
        paddingStart: toInt(getComputedStyle(scrollbar.value).paddingLeft),
        paddingEnd: toInt(getComputedStyle(scrollbar.value).paddingRight),
      },
    })
  }
  else {
    scrollbarVisibleContext.handleSizeChange({
      content: rootContext.viewport.value?.scrollHeight ?? 0,
      viewport: rootContext.viewport.value?.offsetHeight ?? 0,
      scrollbar: {
        size: scrollbar.value?.clientHeight ?? 0,
        paddingStart: toInt(getComputedStyle(scrollbar.value!).paddingTop),
        paddingEnd: toInt(getComputedStyle(scrollbar.value!).paddingBottom),
      },
    })
  }

  scrollbarVisibleContext.onThumbPositionChange()
}

useResizeObserver(scrollbar, handleSizeChange)
useResizeObserver(rootContext.content, handleSizeChange)
</script>

<template>
  <Primitive
    :ref="forwardRef"
    style="position: absolute"
    data-scrollbarimpl
    :as="scrollbarContext.as.value"
    :as-child="scrollbarContext.asChild.value"
    @pointerdown="handlePointerDown"
    @pointermove="handlePointerMove"
    @pointerup="endDrag"
    @pointercancel="endDrag"
    @lostpointercapture="endDrag"
  >
    <slot />
  </Primitive>
</template>
