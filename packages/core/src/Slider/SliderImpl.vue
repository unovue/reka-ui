<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'

export type SliderImplEmits = {
  slideStart: [event: PointerEvent]
  slideMove: [event: PointerEvent]
  slideEnd: [event: PointerEvent]
  homeKeyDown: [event: KeyboardEvent]
  endKeyDown: [event: KeyboardEvent]
  stepKeyDown: [event: KeyboardEvent]
}

export interface SliderImplProps extends PrimitiveProps {}
</script>

<script setup lang="ts">
import { Primitive } from '@/Primitive'
import { injectSliderRootContext } from './SliderRoot.vue'
import { ARROW_KEYS, isSecondaryMouseButton, PAGE_KEYS } from './utils'

const props = withDefaults(defineProps<SliderImplProps>(), {
  as: 'span',
})
const emits = defineEmits<SliderImplEmits>()
const rootContext = injectSliderRootContext()

// The browser can release capture before `pointerup` arrives, so either one ends a pointer's slide, once.
const slidingPointerIds = new Set<number>()
function endSlide(event: PointerEvent) {
  if (slidingPointerIds.delete(event.pointerId))
    emits('slideEnd', event)
}
</script>

<template>
  <Primitive
    data-slider-impl
    v-bind="props"
    @keydown="(event: KeyboardEvent) => {
      if (event.key === 'Home') {
        emits('homeKeyDown', event)
        // Prevent scrolling to page start
        event.preventDefault();
      }
      else if (event.key === 'End') {
        emits('endKeyDown', event)
        // Prevent scrolling to page end
        event.preventDefault();
      }
      else if (PAGE_KEYS.concat(ARROW_KEYS).includes(event.key)) {
        emits('stepKeyDown', event)
        // Prevent scrolling for directional key presses
        event.preventDefault();
      }
    }"
    @pointerdown="(event: PointerEvent) => {
      if (isSecondaryMouseButton(event)) return;
      const target = event.target as HTMLElement;
      target.setPointerCapture(event.pointerId);
      slidingPointerIds.add(event.pointerId);
      // Prevent browser focus behaviour because we focus a thumb manually when values change.
      event.preventDefault();
      // Touch devices have a delay before focusing so won't focus if touch immediately moves
      // away from target (sliding). We want thumb to focus regardless.
      if (rootContext.thumbElements.value.includes(target)) {
        target.focus();
      }
      else {
        emits('slideStart', event)
      }
    }"
    @pointermove="(event: PointerEvent) => {
      const target = event.target as HTMLElement;
      if (target.hasPointerCapture(event.pointerId)) emits('slideMove', event);
    }"
    @pointerup="(event: PointerEvent) => {
      const target = event.target as HTMLElement;
      if (target.hasPointerCapture(event.pointerId))
        target.releasePointerCapture(event.pointerId);
      endSlide(event)
    }"
    @lostpointercapture="endSlide"
  >
    <slot />
  </Primitive>
</template>
