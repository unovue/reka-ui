<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { computed } from 'vue'
import { useEditLink } from '../composables/edit-link'
import { discord, github, sponsor } from '../meta'

const editLink = useEditLink()

const links = computed(() => [
  { label: editLink.value.text, url: editLink.value.url, icon: 'lucide:pencil-line' },
  { label: 'Star on GitHub', url: github, icon: 'lucide:star' },
  { label: 'Chat on Discord', url: discord, icon: 'lucide:messages-square' },
  { label: 'Support the project', url: sponsor, icon: 'lucide:hand-heart' },
])
</script>

<template>
  <div>
    <div>
      <div class="text-xs font-medium text-muted-foreground">
        Community
      </div>

      <div class="mt-2 flex flex-col gap-1">
        <a
          v-for="link in links"
          :key="link.label"
          :href="link.url"
          target="_blank"
          class="inline-flex h-7 items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <Icon
            class="text-base"
            :icon="link.icon"
          />
          <span>{{ link.label }}</span>
        </a>
      </div>
    </div>
  </div>
</template>
