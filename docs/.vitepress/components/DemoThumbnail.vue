<script setup lang="ts">
import type { Component } from 'vue'
import { useElementSize, useIntersectionObserver } from '@vueuse/core'
import { computed, shallowRef, useTemplateRef } from 'vue'

const props = defineProps<{
  name: string
  type: 'demo' | 'example'
}>()

const demos = import.meta.glob<{ default: Component }>('../../components/demo/*/tailwind/index.vue')
const examples = import.meta.glob<{ default: Component }>('../../components/examples/*/index.vue')

// The real demo, scaled down. It is loaded once its card is about to be seen,
// and is `inert`: the card around it is a single link.
const demo = shallowRef<Component>()
const box = useTemplateRef<HTMLElement>('box')
const { stop } = useIntersectionObserver(box, async ([entry]) => {
  if (!entry.isIntersecting)
    return
  stop()
  const load = props.type === 'demo'
    ? demos[`../../components/demo/${props.name}/tailwind/index.vue`]
    : examples[`../../components/examples/${props.name}/index.vue`]
  demo.value = (await load?.())?.default
}, { rootMargin: '300px' })

const width = computed(() => props.type === 'demo' ? 400 : 620)
const stage = useTemplateRef<HTMLElement>('stage')
const { width: boxWidth, height: boxHeight } = useElementSize(box)
const { height } = useElementSize(stage)
// Fits the width, and shrinks further for a tall demo until it would be too small to read.
const scale = computed(() => {
  const fitWidth = Math.min(1, (boxWidth.value - 24) / width.value)
  return Math.max(Math.min(fitWidth, (boxHeight.value - 24) / (height.value || 1)), Math.min(fitWidth, 0.45))
})
const isCropped = computed(() => height.value * scale.value > boxHeight.value)
</script>

<template>
  <div
    ref="box"
    inert
    aria-hidden="true"
    class="relative flex justify-center overflow-hidden"
    :class="isCropped ? 'items-start pt-4 [mask-image:linear-gradient(to_bottom,black_70%,transparent)]' : 'items-center'"
  >
    <div
      ref="stage"
      class="flex shrink-0 justify-center text-sm text-black transition-opacity duration-300"
      :class="[isCropped ? 'origin-top' : 'origin-center', demo && boxWidth ? 'opacity-100' : 'opacity-0']"
      :style="{ width: `${width}px`, transform: `scale(${scale})` }"
    >
      <component
        :is="demo"
        v-if="demo"
      />
    </div>
  </div>
</template>
