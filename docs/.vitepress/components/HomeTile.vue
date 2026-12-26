<script setup lang="ts">
import { Icon } from '@iconify/vue'

defineProps<{
  title: string
  href: string
}>()
</script>

<template>
  <section class="flex flex-col rounded-2xl last:grow border border-muted/60 bg-card/90 p-1.5">
    <a
      :href="href"
      class="group flex h-8 items-center justify-between px-2.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      {{ title }}
      <Icon
        icon="lucide:arrow-up-right"
        class="opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
      />
    </a>
    <div class="flex min-h-24 grow items-center justify-center rounded-xl bg-muted/40 px-4 dark:bg-background py-6 text-sm text-black">
      <slot />
    </div>
  </section>
</template>
