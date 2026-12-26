<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle, DialogTrigger } from 'reka-ui'
import { useRoute } from 'vitepress'
import { ref, toRefs, watch } from 'vue'
import DocSidebar from './DocSidebar.vue'

const { path } = toRefs(useRoute())
const isOpen = ref(false)

watch(path, () => {
  isOpen.value = false
})
</script>

<template>
  <DialogRoot v-model:open="isOpen">
    <DialogTrigger
      class="flex h-9 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground lg:hidden"
    >
      <Icon
        icon="lucide:menu"
        class="text-lg"
      />
      Menu
    </DialogTrigger>

    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-50 bg-black/60 data-[state=closed]:animate-fadeOut data-[state=open]:animate-fadeIn" />
      <DialogContent class="fixed inset-y-2 left-2 z-50 w-[calc(100%-4rem)] max-w-[20rem] focus:outline-none data-[state=closed]:animate-exitToLeft data-[state=open]:animate-enterFromLeft">
        <DialogTitle class="sr-only">
          Browse the docs
        </DialogTitle>
        <DialogDescription class="sr-only">
          Sections and pages of the documentation
        </DialogDescription>
        <DocSidebar show-sections />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
