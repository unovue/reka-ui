<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { useMagicKeys, whenever } from '@vueuse/core'
import { DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle, DialogTrigger } from 'reka-ui'
import { defineAsyncComponent, ref } from 'vue'

const SearchCommandBox = defineAsyncComponent(() => import('./SearchCommandBox.vue'))

const open = ref(false)
const { meta_k } = useMagicKeys()

whenever(meta_k, (n) => {
  if (n)
    open.value = true
})

function handleClose() {
  requestAnimationFrame(() => {
    open.value = false
  })
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogTrigger class="flex h-9 items-center gap-2 rounded-xl px-3 text-sm text-muted-foreground transition-colors hover:text-foreground md:bg-card">
      <Icon icon="lucide:search" />
      <span class="hidden w-24 text-left md:inline-flex lg:w-36">Search</span>
      <span class="hidden md:inline-flex text-xs">
        <kbd class="bg-background">⌘ K</kbd>
      </span>
      <!-- Names the button while its visible label is hidden; from `md` up the visible text is the name. -->
      <span class="sr-only md:hidden">Search documentation</span>
    </DialogTrigger>

    <DialogPortal>
      <DialogOverlay
        class="bg-background/50 fixed inset-0 z-30 backdrop-blur"
      />
      <DialogContent
        class="fixed top-[10%] left-[50%] max-h-[85vh] w-[90vw] max-w-[750px] translate-x-[-50%] rounded-2xl bg-card shadow-xl overflow-hidden focus:outline-none z-[100] border border-muted"
      >
        <DialogTitle class="sr-only">
          Search documentation
        </DialogTitle>
        <DialogDescription class="sr-only">
          Show related results based on search term
        </DialogDescription>

        <SearchCommandBox
          @close="handleClose"
        />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
