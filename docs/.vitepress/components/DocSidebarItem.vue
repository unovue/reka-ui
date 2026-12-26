<script setup lang="ts">
import type { SidebarItem } from '../composables/sidebar'
import { useCurrentElement } from '@vueuse/core'
import { computed, watch } from 'vue'
import { useSidebarControl } from '../composables/sidebar'

const props = defineProps<{
  item: SidebarItem
}>()
const { isActiveLink } = useSidebarControl(computed(() => props.item))

const elRef = useCurrentElement()

watch(isActiveLink, () => {
  if (isActiveLink.value && elRef.value instanceof HTMLElement)
    elRef.value.scrollIntoView({ block: 'nearest' })
}, { immediate: true })
</script>

<template>
  <a
    :href="item.link"
    :aria-current="isActiveLink ? 'page' : undefined"
    class="flex h-8 scroll-my-16 items-center gap-2 rounded-lg px-3 text-sm transition-colors"
    :class="isActiveLink ? 'bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-background hover:text-foreground'"
  >
    <span class="truncate">{{ item.text }}</span>
    <span
      v-if="item.badge"
      class="ml-auto rounded-md px-1.5 py-0.5 text-[11px] font-medium leading-none"
      :class="item.badge === 'New' ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'"
    >{{ item.badge }}</span>
  </a>
</template>
