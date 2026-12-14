<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'
import { useForwardExpose } from '@/shared'

export interface ScrollAreaThumbProps extends PrimitiveProps {}
</script>

<script setup lang="ts">
import { watchOnce } from '@vueuse/core'
import { computed, watch } from 'vue'
import { Primitive } from '@/Primitive'
import { injectScrollAreaRootContext } from './ScrollAreaRoot.vue'
import { injectScrollAreaScrollbarVisibleContext } from './ScrollAreaScrollbarVisible.vue'
import { addUnlinkedScrollListener } from './utils'

const props = defineProps<ScrollAreaThumbProps>()

const rootContext = injectScrollAreaRootContext()
const scrollbarContextVisible = injectScrollAreaScrollbarVisibleContext()

const { forwardRef, currentElement: thumbElement } = useForwardExpose()
const viewport = computed(() => rootContext.viewport.value)

watch(viewport, (element, _, onCleanup) => {
  if (!element)
    return

  // Native events start the loop; position changes keep it alive during momentum scrolling.
  const cleanup = addUnlinkedScrollListener(element, scrollbarContextVisible.onThumbPositionChange)
  scrollbarContextVisible.onThumbPositionChange()
  onCleanup(cleanup)
}, { immediate: true, flush: 'post' })

watch(thumbElement, (thumb) => {
  if (thumb) {
    scrollbarContextVisible.onThumbChange(thumb)
    // The sizes are already known when a thumb mounts late.
    scrollbarContextVisible.onThumbPositionChange()
  }
}, { flush: 'post' })

watchOnce(scrollbarContextVisible.sizes, scrollbarContextVisible.onThumbPositionChange)
</script>

<template>
  <Primitive
    :ref="forwardRef"
    :data-state="scrollbarContextVisible.hasThumb.value ? 'visible' : 'hidden'"
    :style="{
      width: 'var(--reka-scroll-area-thumb-width)',
      height: 'var(--reka-scroll-area-thumb-height)',
    }"
    :as-child="props.asChild"
    :as="as"
  >
    <slot />
  </Primitive>
</template>
