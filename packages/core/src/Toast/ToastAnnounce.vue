<script setup lang="ts">
import { isClient, useTimeoutFn } from '@vueuse/shared'
import { onScopeDispose, ref } from 'vue'
import { VisuallyHidden } from '@/VisuallyHidden'
import { injectToastProviderContext } from './ToastProvider.vue'

const providerContext = injectToastProviderContext()

// Remove the region 1s after its text renders, not after mount, so the text
// still lands in it when animation frames are delayed (e.g. a background tab).
const isAnnounced = ref(false)
const { start: startAnnounceTimeout } = useTimeoutFn(() => {
  isAnnounced.value = true
}, 1000, { immediate: false })
const renderAnnounceText = ref(false)

// Render text content in the next frame to ensure toast is announced in NVDA.
// Double rAF mirrors Radix UI's `useNextFrame` behavior.
let raf1 = 0
let raf2 = 0
if (isClient) {
  raf1 = requestAnimationFrame(() => {
    raf2 = requestAnimationFrame(() => {
      renderAnnounceText.value = true
      startAnnounceTimeout()
    })
  })
  onScopeDispose(() => {
    cancelAnimationFrame(raf1)
    cancelAnimationFrame(raf2)
  })
}
</script>

<template>
  <VisuallyHidden v-if="!isAnnounced">
    <template v-if="renderAnnounceText">
      {{ providerContext.label.value }}
      <slot />
    </template>
  </VisuallyHidden>
</template>
