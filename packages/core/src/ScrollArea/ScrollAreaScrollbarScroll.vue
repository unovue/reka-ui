<script lang="ts">
export interface ScrollAreaScrollbarScrollProps {
  forceMount?: boolean
}
</script>

<script setup lang="ts">
import { useDebounceFn, useResizeObserver } from '@vueuse/core'
import { computed, onMounted, ref, watch, watchEffect } from 'vue'
import { Presence } from '@/Presence'
import { disclosureState, useForwardElement } from '@/shared'
import { useStateMachine } from '../shared/useStateMachine'
import { injectScrollAreaRootContext } from './ScrollAreaRoot.vue'
import { injectScrollAreaScrollbarContext } from './ScrollAreaScrollbar.vue'
import ScrollAreaScrollbarVisible from './ScrollAreaScrollbarVisible.vue'

defineOptions({
  inheritAttrs: false,
})

defineProps<ScrollAreaScrollbarScrollProps>()

const rootContext = injectScrollAreaRootContext()
const scrollbarContext = injectScrollAreaScrollbarContext()

const { forwardRef, currentElement, expose } = useForwardElement()
defineExpose(expose)

const { state, dispatch } = useStateMachine('hidden', {
  hidden: {
    SCROLL: 'scrolling',
  },
  scrolling: {
    SCROLL_END: 'idle',
    POINTER_ENTER: 'interacting',
  },
  interacting: {
    SCROLL: 'interacting',
    POINTER_LEAVE: 'idle',
  },
  idle: {
    HIDE: 'hidden',
    SCROLL: 'scrolling',
    POINTER_ENTER: 'interacting',
  },
})

const visible = computed(() => state.value !== 'hidden')
const hasOverflow = ref(false)
const isPointerPressed = ref(false)
let activePointerId: number | undefined

const handleResize = useDebounceFn(() => {
  const viewport = rootContext.viewport.value
  if (viewport) {
    hasOverflow.value = scrollbarContext.isHorizontal.value
      ? viewport.offsetWidth < viewport.scrollWidth
      : viewport.offsetHeight < viewport.scrollHeight
  }
}, 10)

// Focus alone only shows a scrollbar that has something to scroll, and a press
// keeps it mounted even once the focus leaves, so its `pointerup` is not lost.
const shouldShow = computed(() =>
  visible.value
  || isPointerPressed.value
  || (rootContext.focused.value && hasOverflow.value),
)

onMounted(() => handleResize())

watch(scrollbarContext.isHorizontal, () => {
  activePointerId = undefined
  isPointerPressed.value = false
  handleResize()
})

useResizeObserver(rootContext.viewport, handleResize)
useResizeObserver(rootContext.content, handleResize)

// Keep the scrollbar mounted while the pointer is over it: a thumb drag that
// pauses for longer than scrollHideDelay would otherwise hide the scrollbar
// and drop the pointerup that ends the drag.
// The pointer can reach the scrollbar while it is `hidden` (force-mounted, or
// still playing its exit animation), where POINTER_ENTER has no transition, so
// remember it and enter `interacting` as soon as a scroll shows the scrollbar.
let isPointerInside = false

function handlePointerEnter() {
  isPointerInside = true
  dispatch('POINTER_ENTER')
}

function handlePointerDown(event: PointerEvent) {
  if (event.button !== 0 || activePointerId !== undefined)
    return
  activePointerId = event.pointerId
  isPointerPressed.value = true
  handlePointerEnter()
}

function handlePointerUp(event: PointerEvent) {
  if (activePointerId !== event.pointerId)
    return
  activePointerId = undefined
  isPointerPressed.value = false
}

function handlePointerLeave() {
  isPointerInside = false
  dispatch('POINTER_LEAVE')
}

// A scrollbar removed under the pointer gets no pointerleave.
watch(currentElement, (element) => {
  if (!element)
    isPointerInside = false
})

watchEffect((onCleanup) => {
  if (state.value === 'idle') {
    const timeId = window.setTimeout(dispatch, rootContext.scrollHideDelay.value, 'HIDE')

    onCleanup(() => {
      window.clearTimeout(timeId)
    })
  }
})

const debounceScrollEnd = useDebounceFn(() => dispatch('SCROLL_END'), 100)

watchEffect((onCleanup) => {
  const viewport = rootContext.viewport.value
  const scrollDirection = scrollbarContext.isHorizontal.value
    ? 'scrollLeft'
    : 'scrollTop'

  if (viewport) {
    let prevScrollPos = viewport[scrollDirection]
    const handleScroll = () => {
      const scrollPos = viewport[scrollDirection]
      const hasScrollInDirectionChanged = prevScrollPos !== scrollPos
      if (hasScrollInDirectionChanged) {
        dispatch('SCROLL')
        if (isPointerInside)
          dispatch('POINTER_ENTER')
        debounceScrollEnd()
      }
      prevScrollPos = scrollPos
    }
    viewport.addEventListener('scroll', handleScroll)

    onCleanup(() => {
      viewport.removeEventListener('scroll', handleScroll)
    })
  }
})
</script>

<template>
  <Presence :present="forceMount || shouldShow">
    <ScrollAreaScrollbarVisible
      v-bind="$attrs"
      :ref="forwardRef"
      :data-state="disclosureState(shouldShow)"
      @pointerenter="handlePointerEnter"
      @pointerdown="handlePointerDown"
      @pointerup="handlePointerUp"
      @pointercancel="handlePointerUp"
      @lostpointercapture="handlePointerUp"
      @pointerleave="handlePointerLeave"
    >
      <slot />
    </ScrollAreaScrollbarVisible>
  </Presence>
</template>
