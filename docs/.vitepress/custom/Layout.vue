<script setup lang="ts">
import { useWindowScroll } from '@vueuse/core'
import { TooltipProvider } from 'reka-ui'
import { useData, useRoute } from 'vitepress'
import { computed, ref, watch } from 'vue'
import DocTopbar from '../components/DocTopbar.vue'
import Home from '../components/Home.vue'
import Navbar from '../components/Navbar.vue'
import Docs from './Docs.vue'
import Showcase from './Showcase.vue'

const { theme, frontmatter } = useData()
const isDocs = computed(() => !['home', 'showcase'].includes(frontmatter.value.layout))

// The page parts animate in when moving between pages, not on the first load.
const route = useRoute()
const hasNavigated = ref(false)
watch(() => route.path, () => {
  hasNavigated.value = true
})

const { y } = useWindowScroll()
const isTop = computed(() => y.value <= 0)
</script>

<template>
  <TooltipProvider>
    <a
      href="#main"
      class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
    >
      Skip to content
    </a>
    <div
      class="relative flex min-h-screen flex-col"
      :class="{ 'has-navigated': hasNavigated }"
    >
      <div
        v-if="isDocs"
        class="enter-fade pointer-events-none absolute inset-x-0 top-0 flex justify-center overflow-hidden"
      >
        <div class="flex w-[108rem] flex-none justify-end">
          <img
            class="w-[90rem] max-w-none flex-none"
            decoding="async"
            src="/new-bg.png"
            alt=""
          >
        </div>
      </div>

      <header
        class="sticky top-0 z-20 h-16 w-full transition-colors duration-300"
        :class="isTop ? 'bg-transparent' : 'bg-background/85 backdrop-blur-md'"
      >
        <div
          class="mx-auto flex h-full items-center gap-2 px-4 transition-[max-width] duration-500 ease-out md:px-6 lg:gap-6"
          :class="isDocs ? 'max-w-[108rem]' : 'max-w-[1440px]'"
        >
          <a
            href="/"
            class="flex shrink-0 items-center gap-2"
          >
            <img
              class="w-7"
              alt=""
              :src="theme.logo"
            >
            <span class="text-lg font-semibold tracking-tight">Reka UI</span>
          </a>
          <Navbar />
        </div>
      </header>
      <DocTopbar
        v-if="isDocs"
        :top="isTop"
      />

      <main
        id="main"
        class="relative w-full grow"
      >
        <Home
          v-if="frontmatter.layout === 'home'"
          class="enter-up"
        />
        <Showcase
          v-else-if="frontmatter.layout === 'showcase'"
          class="enter-up"
        />
        <Docs v-else />
      </main>
    </div>
  </TooltipProvider>
</template>
