<script setup lang="ts">
import type { DocSection } from '../composables/sections'
import { Icon } from '@iconify/vue'
import { computed } from 'vue'
import { useDocSections } from '../composables/sections'
import DocMobileMenu from './DocMobileMenu.vue'

defineProps<{
  /** Whether the page is scrolled to the top, where the backdrop shows through. */
  top: boolean
}>()

const { sections, activeSection } = useDocSections()

// Examples sit apart, at the end of the bar.
const groups = computed<DocSection[][]>(() => [
  sections.value.filter(section => section.text !== 'Examples'),
  sections.value.filter(section => section.text === 'Examples'),
])
</script>

<template>
  <div
    class="enter-down sticky top-16 z-10 h-12 w-full border-b border-muted-foreground/10 transition-colors duration-300"
    :class="top ? 'bg-transparent' : 'bg-background/85 backdrop-blur-md'"
  >
    <nav
      aria-label="Sections"
      class="mx-auto flex h-full max-w-[108rem] items-center justify-between px-4 md:px-6"
    >
      <DocMobileMenu />
      <div
        v-for="(group, index) in groups"
        :key="index"
        class="h-full items-center gap-8"
        :class="index === 0 ? 'hidden lg:flex' : 'flex'"
      >
        <a
          v-for="section in group"
          :key="section.text"
          :href="section.link"
          :aria-current="section === activeSection ? 'true' : undefined"
          class="-mb-px inline-flex h-[calc(100%+1px)] items-center gap-2 border-b text-sm font-medium transition-colors"
          :class="section === activeSection ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:border-muted-foreground/40 hover:text-foreground'"
        >
          <Icon
            v-if="section.icon"
            :icon="section.icon"
            class="text-lg"
          />
          {{ section.text }}
        </a>
      </div>
    </nav>
  </div>
</template>
