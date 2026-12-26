<script setup lang="ts">
import type { SidebarItem } from '../composables/sidebar'
import { Icon } from '@iconify/vue'
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger } from 'reka-ui'
import { useRouter } from 'vitepress'
import { computed, ref } from 'vue'
import { useDocSections } from '../composables/sections'
import { flatten } from '../functions/flatten'
import DocSidebarItem from './DocSidebarItem.vue'

defineProps<{
  /** Shows the section tabs, where the top bar does not. */
  showSections?: boolean
}>()

const router = useRouter()
const { sections, activeSection } = useDocSections()

const query = ref('')

// Typing searches the titles of every section, not only the open one.
const matches = computed(() => {
  const term = query.value.trim().toLowerCase()
  if (!term)
    return []
  return sections.value
    .map(section => ({
      text: section.text,
      items: (flatten(section.items, 'items') as SidebarItem[]).filter(item => item.link && item.text?.toLowerCase().includes(term)),
    }))
    .filter(section => section.items.length)
})

function openFirstMatch(event: KeyboardEvent) {
  // This Enter accepts the text of an input method.
  if (event.isComposing)
    return
  const link = matches.value[0]?.items[0]?.link
  if (!link)
    return
  query.value = ''
  // The router only loads pages, not a text file such as `llms.txt`.
  if (link.endsWith('.txt'))
    window.location.assign(link)
  else
    router.go(link)
}
</script>

<template>
  <div class="flex h-full flex-col gap-2 rounded-2xl bg-card p-2">
    <nav
      v-if="showSections"
      aria-label="Sections"
      class="flex shrink-0 gap-0.5 rounded-xl bg-background p-1"
    >
      <a
        v-for="section in sections"
        :key="section.text"
        :href="section.link"
        :aria-label="section.text"
        :aria-current="section === activeSection ? 'true' : undefined"
        class="flex h-8 items-center justify-center gap-2 rounded-lg text-sm transition-colors"
        :class="section === activeSection ? 'grow bg-card px-3 font-medium text-foreground' : 'w-9 text-muted-foreground hover:text-foreground'"
      >
        <Icon
          v-if="section.icon"
          :icon="section.icon"
          class="text-base"
        />
        <span v-if="section === activeSection">{{ section.text }}</span>
      </a>
    </nav>

    <div class="flex h-9 shrink-0 items-center gap-2 rounded-xl bg-background px-3 focus-within:ring-1 focus-within:ring-primary">
      <Icon
        icon="lucide:list-filter"
        class="shrink-0 text-sm text-muted-foreground"
      />
      <input
        v-model="query"
        type="text"
        aria-label="Filter pages by title"
        placeholder="Filter pages"
        class="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        @keydown.enter="openFirstMatch"
        @keydown.esc="query = ''"
      >
    </div>

    <nav
      aria-label="Pages"
      class="no-scrollbar min-h-0 grow overflow-y-auto pb-6 [mask-image:linear-gradient(to_bottom,black_calc(100%-2rem),transparent)]"
    >
      <template v-if="query.trim()">
        <div
          v-for="group in matches"
          :key="group.text"
          class="mb-4"
        >
          <div class="px-3 py-2 text-xs font-medium text-muted-foreground">
            {{ group.text }}
          </div>
          <DocSidebarItem
            v-for="item in group.items"
            :key="item.link"
            :item="item"
          />
        </div>
        <p
          v-if="!matches.length"
          class="px-3 py-2 text-sm text-muted-foreground"
        >
          No page title contains “{{ query.trim() }}”.
        </p>
      </template>

      <template
        v-for="item in activeSection?.items"
        v-else
        :key="item.text"
      >
        <CollapsibleRoot
          v-if="item.items?.length"
          default-open
          class="group/section mb-4"
        >
          <CollapsibleTrigger class="group flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground">
            <span>{{ item.text }}</span>
            <Icon
              icon="lucide:chevron-down"
              class="text-sm transition-transform group-data-[state=closed]/section:-rotate-90"
            />
          </CollapsibleTrigger>
          <CollapsibleContent class="overflow-hidden data-[state=closed]:animate-slideUp data-[state=open]:animate-slideDown">
            <DocSidebarItem
              v-for="subitem in item.items"
              :key="subitem.text"
              :item="subitem"
            />
          </CollapsibleContent>
        </CollapsibleRoot>
        <DocSidebarItem
          v-else
          :item="item"
        />
      </template>
    </nav>
  </div>
</template>
