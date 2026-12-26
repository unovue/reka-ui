<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger } from 'reka-ui'
import { Content, useData, useRoute } from 'vitepress'
import { computed, toRefs } from 'vue'
import DocCarbonAds from '../components/DocCarbonAds.vue'
import DocCommunity from '../components/DocCommunity.vue'
import DocFooter from '../components/DocFooter.vue'
import DocOutline from '../components/DocOutline.vue'
import DocSidebar from '../components/DocSidebar.vue'
import { useDocSections } from '../composables/sections'

const { frontmatter } = useData()
const { path } = toRefs(useRoute())

// Galleries and examples use the full width: no outline, community links or pager.
const isWide = computed(() => path.value.startsWith('/examples') || !!frontmatter.value.gallery)

// The section the page is in, unless the page is that section's own index.
const { activeSection } = useDocSections()
const label = computed(() => activeSection.value?.text === frontmatter.value.title ? undefined : activeSection.value?.text)
</script>

<template>
  <div class="mx-auto flex w-full max-w-[108rem] gap-8 px-4 md:px-6 xl:gap-10">
    <aside class="enter-left sticky top-32 hidden h-[calc(100vh-9rem)] w-64 shrink-0 self-start mt-4 lg:block">
      <DocSidebar />
    </aside>

    <div class="min-w-0 flex-1 pb-16 pt-6 lg:pt-8">
      <CollapsibleRoot
        v-if="!isWide"
        :key="path"
        class="group mb-8 rounded-xl bg-card xl:hidden"
      >
        <CollapsibleTrigger class="flex h-10 w-full items-center justify-between px-4 text-sm text-muted-foreground hover:text-foreground">
          On this page
          <Icon
            icon="lucide:chevron-down"
            class="transition-transform group-data-[state=open]:rotate-180"
          />
        </CollapsibleTrigger>
        <CollapsibleContent class="overflow-hidden data-[state=closed]:animate-slideUp data-[state=open]:animate-slideDown">
          <DocOutline
            collapsible
            class="mx-4 mb-4"
          />
        </CollapsibleContent>
      </CollapsibleRoot>

      <div
        v-if="label"
        class="mb-2 text-sm font-semibold text-primary"
      >
        {{ label }}
      </div>

      <article
        :key="path"
        class="enter-up prose relative prose-stone w-full max-w-none dark:prose-invert"
      >
        <Content />
      </article>

      <DocFooter v-if="!isWide" />
    </div>

    <aside
      v-if="!isWide"
      class="enter-fade no-scrollbar sticky top-28 hidden h-[calc(100vh-7rem)] w-52 shrink-0 flex-col gap-8 overflow-y-auto pb-4 pt-8 xl:flex"
    >
      <DocOutline />
      <DocCommunity />
      <div class="grow" />
      <DocCarbonAds />
    </aside>
  </div>
</template>
