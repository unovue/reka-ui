<script lang="ts">
import type { Ref } from 'vue'
import type { Direction, Sizes } from './types'
import { createRekaContext, useForwardExpose } from '@/shared'

export interface ScrollAreaScrollbarVisibleContext {
  sizes: Ref<Sizes>
  hasThumb: Ref<boolean>
  handleWheelScroll: (event: WheelEvent, payload: number) => void
  setThumbPointerOffset: (event: PointerEvent) => void
  handleSizeChange: (payload: Sizes) => void
  onThumbPositionChange: () => void
  onDragScroll: (payload: number) => void
  onThumbChange: (element: HTMLElement) => void
}

export const [injectScrollAreaScrollbarVisibleContext, provideScrollAreaScrollbarVisibleContext]
  = createRekaContext<ScrollAreaScrollbarVisibleContext>('ScrollAreaScrollbarVisible')
</script>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { injectScrollAreaRootContext } from './ScrollAreaRoot.vue'
import { injectScrollAreaScrollbarContext } from './ScrollAreaScrollbar.vue'
import ScrollAreaScrollbarX from './ScrollAreaScrollbarX.vue'
import ScrollAreaScrollbarY from './ScrollAreaScrollbarY.vue'
import {
  getScrollPositionFromPointer,
  getThumbOffsetFromScroll,
  getThumbRatio,
  isScrollingWithinScrollbarBounds,
} from './utils'

const rootContext = injectScrollAreaRootContext()
const scrollbarContext = injectScrollAreaScrollbarContext()
const { forwardRef } = useForwardExpose()

const measuredSizes = ref<Sizes>({
  content: 0,
  viewport: 0,
  scrollbar: { size: 0, paddingStart: 0, paddingEnd: 0 },
})

const sizes = computed(() => ({
  ...measuredSizes.value,
  minThumbSize: scrollbarContext.minThumbSize.value,
}))

const hasThumb = computed(() => {
  const thumbRatio = getThumbRatio(sizes.value.viewport, sizes.value.content)
  return Boolean(thumbRatio > 0 && thumbRatio < 1)
})

const thumbRef = ref<HTMLElement>()
const pointerOffset = ref(0)
let dragStart: { pointer: number, scroll: number } | undefined

function handleWheelScroll(event: WheelEvent, payload: number) {
  if (isShowingScrollbarX.value) {
    // A horizontal swipe reports its movement on `deltaX`, so prefer the
    // dominant axis and fall back to `deltaY` for a plain vertical wheel.
    const delta
      = Math.abs(event.deltaX) > Math.abs(event.deltaY)
        ? event.deltaX
        : event.deltaY
    const scrollPos = rootContext.viewport.value!.scrollLeft + delta

    rootContext.viewport.value!.scrollLeft = scrollPos
    // prevent window scroll when wheeling on scrollbar
    // (in RTL `scrollLeft` runs from 0 down to -max)
    if (isScrollingWithinScrollbarBounds(rootContext.dir.value === 'rtl' ? -scrollPos : scrollPos, payload))
      event.preventDefault()
  }
  else {
    const scrollPos = rootContext.viewport.value!.scrollTop + event.deltaY

    rootContext.viewport.value!.scrollTop = scrollPos
    // prevent window scroll when wheeling on scrollbar
    if (isScrollingWithinScrollbarBounds(scrollPos, payload))
      event.preventDefault()
  }
}

function setThumbPointerOffset(event: PointerEvent) {
  dragStart = undefined
  const thumb = thumbRef.value
  if (thumb?.contains(event.target as Node)) {
    const rect = thumb.getBoundingClientRect()
    pointerOffset.value = isShowingScrollbarX.value ? event.clientX - rect.left : event.clientY - rect.top
  }
  else {
    pointerOffset.value = 0
  }
}

function handleSizeChange(payload: Sizes) {
  measuredSizes.value = payload
}

function getScrollPosition(pointerPos: number, dir?: Direction) {
  const viewport = rootContext.viewport.value!
  dragStart ??= {
    pointer: pointerPos,
    scroll: isShowingScrollbarX.value ? viewport.scrollLeft : viewport.scrollTop,
  }
  return getScrollPositionFromPointer(
    pointerPos,
    pointerOffset.value,
    sizes.value,
    dir,
    dragStart,
  )
}

const isShowingScrollbarX = computed(
  () => scrollbarContext.isHorizontal.value,
)

function onDragScroll(payload: number) {
  if (isShowingScrollbarX.value) {
    rootContext.viewport.value!.scrollLeft = getScrollPosition(
      payload,
      rootContext.dir.value,
    )
  }
  else {
    rootContext.viewport.value!.scrollTop = getScrollPosition(payload)
  }
}

function onThumbPositionChange() {
  if (!hasThumb.value)
    return
  if (isShowingScrollbarX.value) {
    if (rootContext.viewport.value && thumbRef.value) {
      const scrollPos = rootContext.viewport.value.scrollLeft
      const offset = getThumbOffsetFromScroll(
        scrollPos,
        sizes.value,
        rootContext.dir.value,
      )
      thumbRef.value.style.transform = `translate3d(${offset}px, 0, 0)`
    }
  }
  else {
    if (rootContext.viewport.value && thumbRef.value) {
      const scrollPos = rootContext.viewport.value.scrollTop
      const offset = getThumbOffsetFromScroll(scrollPos, sizes.value)
      thumbRef.value.style.transform = `translate3d(0, ${offset}px, 0)`
    }
  }
}
function onThumbChange(element: HTMLElement) {
  thumbRef.value = element
}

provideScrollAreaScrollbarVisibleContext({
  sizes,
  hasThumb,
  handleWheelScroll,
  setThumbPointerOffset,
  handleSizeChange,
  onThumbPositionChange,
  onThumbChange,
  onDragScroll,
})
</script>

<template>
  <ScrollAreaScrollbarX
    v-if="isShowingScrollbarX"
    v-bind="$attrs"
    :ref="forwardRef"
  >
    <slot />
  </ScrollAreaScrollbarX>
  <ScrollAreaScrollbarY
    v-else
    v-bind="$attrs"
    :ref="forwardRef"
  >
    <slot />
  </ScrollAreaScrollbarY>
</template>
