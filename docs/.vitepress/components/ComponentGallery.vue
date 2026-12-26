<script setup lang="ts">
import type { SidebarItem } from '../composables/sidebar'
import { Icon } from '@iconify/vue'
import { computed, ref } from 'vue'
import { useDocSections } from '../composables/sections'
import DemoThumbnail from './DemoThumbnail.vue'

const props = withDefaults(defineProps<{
  /** Sidebar section to list. */
  section?: string
  type?: 'demo' | 'example'
}>(), { section: 'Components', type: 'demo' })

const { sections } = useDocSections()
const groups = computed(() => (sections.value.find(section => section.text === props.section)?.items ?? []) as SidebarItem[])
const total = computed(() => groups.value.reduce((sum, group) => sum + (group.items?.length ?? 0), 0))

const query = ref('')
const activeGroup = ref('All')
// The examples have about one item per group, so only the components get group filters.
const filters = computed(() => props.type === 'demo' ? ['All', ...groups.value.map(group => group.text!)] : [])

const items = computed(() => {
  const term = query.value.trim().toLowerCase()
  return groups.value.flatMap(group => (group.items ?? []).map(item => ({ ...item, group: group.text! })))
    .filter(item => activeGroup.value === 'All' || item.group === activeGroup.value)
    .filter(item => !term || `${item.text} ${item.group}`.toLowerCase().includes(term))
    .sort((a, b) => a.text!.localeCompare(b.text!))
})

const SEPARATOR_RE = /(?:^|-)(\w)/g

/** `/docs/components/pin-input` → `PinInput`, the folder of its demo. */
function getDemoName(link: string) {
  return link.split('/').pop()!.replace(SEPARATOR_RE, (_, letter: string) => letter.toUpperCase())
}
</script>

<template>
  <div class="not-prose mt-8">
    <div class="flex flex-wrap items-center gap-2">
      <div class="flex h-10 min-w-56 grow items-center gap-2 rounded-xl bg-card px-3 focus-within:ring-1 focus-within:ring-primary">
        <Icon
          icon="lucide:search"
          class="shrink-0 text-sm text-muted-foreground"
        />
        <input
          v-model="query"
          type="text"
          :aria-label="`Filter ${section.toLowerCase()}`"
          :placeholder="`Filter ${total} ${section.toLowerCase()}`"
          class="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        >
      </div>
      <div
        v-if="filters.length"
        role="group"
        aria-label="Group"
        class="flex gap-0.5 rounded-xl bg-card p-1"
      >
        <button
          v-for="filter in filters"
          :key="filter"
          type="button"
          :aria-pressed="filter === activeGroup"
          class="h-8 rounded-lg px-3 text-[13px] font-medium transition-colors"
          :class="filter === activeGroup ? 'bg-background text-foreground' : 'text-muted-foreground hover:text-foreground'"
          @click="activeGroup = filter"
        >
          {{ filter }}
        </button>
      </div>
    </div>

    <ul class="mt-3 grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-3">
      <li
        v-for="item in items"
        :key="item.link"
      >
        <a
          :href="item.link"
          class="group block rounded-2xl bg-card p-1.5 transition-colors hover:bg-muted"
        >
          <DemoThumbnail
            :name="getDemoName(item.link!)"
            :type="type"
            class="h-48 rounded-xl bg-muted/40 dark:bg-background"
          />
          <span class="flex items-center gap-2 px-2.5 py-2.5 text-sm">
            <span class="font-medium text-foreground">{{ item.text }}</span>
            <span
              v-if="item.badge"
              class="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium leading-none text-muted-foreground group-hover:bg-background"
            >{{ item.badge }}</span>
            <span class="ml-auto text-xs text-muted-foreground">{{ item.group }}</span>
          </span>
        </a>
      </li>
    </ul>

    <p
      v-if="!items.length"
      class="mt-3 rounded-2xl bg-card px-6 py-16 text-center text-sm text-muted-foreground"
    >
      Nothing matches “{{ query.trim() }}”.
    </p>
  </div>
</template>
