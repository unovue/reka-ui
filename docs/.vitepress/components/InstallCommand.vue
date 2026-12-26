<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { useClipboard } from '@vueuse/core'
import { distTag } from '../plugins/InstallationTabs'

const command = `npm install reka-ui${distTag ? `@${distTag}` : ''}`
const { copy, copied } = useClipboard({ source: command })
</script>

<template>
  <button
    type="button"
    class="inline-flex h-11 items-center gap-3 rounded-xl bg-card px-4 font-mono text-sm text-muted-foreground transition-colors hover:text-foreground"
    :aria-label="`Copy the install command: ${command}`"
    @click="copy()"
  >
    {{ command }}
    <Icon
      :icon="copied ? 'lucide:check' : 'lucide:copy'"
      :class="{ 'text-primary': copied }"
    />
    <span
      class="sr-only"
      role="status"
    >{{ copied ? 'Copied' : '' }}</span>
  </button>
</template>
