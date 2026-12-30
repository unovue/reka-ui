<script lang="ts">
import type { ScrollAreaScrollbarAutoProps } from './ScrollAreaScrollbarAuto.vue'

export interface ScrollAreaScrollbarHoverProps extends ScrollAreaScrollbarAutoProps {}
</script>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { Presence } from '@/Presence'
import { disclosureState, useForwardElement } from '@/shared'
import { injectScrollAreaRootContext } from './ScrollAreaRoot.vue'
import ScrollAreaScrollbarAuto from './ScrollAreaScrollbarAuto.vue'

defineOptions({
  inheritAttrs: false,
})

defineProps<ScrollAreaScrollbarHoverProps>()

const rootContext = injectScrollAreaRootContext()

const { forwardRef, expose } = useForwardElement()
defineExpose(expose)

let timeout: ReturnType<typeof setTimeout> | undefined | number
const visible = ref(false)
const shouldShow = computed(() => visible.value || rootContext.focused.value)

function handlePointerEnter() {
  window.clearTimeout(timeout)
  visible.value = true
}
function handlePointerLeave() {
  timeout = window.setTimeout(() => {
    visible.value = false
  }, rootContext.scrollHideDelay.value)
}

onMounted(() => {
  const scrollArea = rootContext.scrollArea.value

  if (scrollArea) {
    scrollArea.addEventListener('pointerenter', handlePointerEnter)
    scrollArea.addEventListener('pointerleave', handlePointerLeave)
  }
})

onUnmounted(() => {
  const scrollArea = rootContext.scrollArea.value
  if (scrollArea) {
    window.clearTimeout(timeout)
    scrollArea.removeEventListener('pointerenter', handlePointerEnter)
    scrollArea.removeEventListener('pointerleave', handlePointerLeave)
  }
})
</script>

<template>
  <Presence :present="forceMount || shouldShow">
    <ScrollAreaScrollbarAuto
      v-bind="$attrs"
      :ref="forwardRef"
      :data-state="disclosureState(shouldShow)"
    >
      <slot />
    </ScrollAreaScrollbarAuto>
  </Presence>
</template>
