<script setup lang="ts">
import { isClient, useTimeout, useTimeoutFn } from '@vueuse/shared'
import { onScopeDispose, ref } from 'vue'
import { VisuallyHidden } from '@/VisuallyHidden'
import { injectToastProviderContext } from './ToastProvider.vue'

const providerContext = injectToastProviderContext()

const isAnnounced = useTimeout(1000)
const renderAnnounceText = ref(false)
const isRemoved = ref(false)
const { start: startRemoval } = useTimeoutFn(() => isRemoved.value = true, 1000, { immediate: false })

// Render text content in the next frame to ensure toast is announced in NVDA.
// Double rAF mirrors Radix UI's `useNextFrame` behavior.
let raf1 = 0
let raf2 = 0
if (isClient) {
  raf1 = requestAnimationFrame(() => {
    raf2 = requestAnimationFrame(() => {
      renderAnnounceText.value = true
      startRemoval()
    })
  })
  onScopeDispose(() => {
    cancelAnimationFrame(raf1)
    cancelAnimationFrame(raf2)
  })
}
</script>

<template>
  <!--
    A `status` region is only announced for changes made after it exists, so it
    starts empty and is removed once read. An `alert` is announced on insertion.
  -->
  <VisuallyHidden v-if="$attrs.role === 'status' ? !isRemoved : isAnnounced || renderAnnounceText">
    <template v-if="$attrs.role !== 'status' || renderAnnounceText">
      {{ providerContext.label.value }}
      <slot />
    </template>
  </VisuallyHidden>
</template>
