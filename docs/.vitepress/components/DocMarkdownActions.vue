<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { useClipboard } from '@vueuse/core'
import { TooltipContent, TooltipPortal, TooltipRoot, TooltipTrigger } from 'reka-ui'
import { useData } from 'vitepress'
import { computed, ref } from 'vue'

const { page, frontmatter } = useData()

// `vitepress-plugin-llms` serves the Markdown of each page next to it.
const link = computed(() => `/${page.value.relativePath}`)
const fileName = computed(() => link.value.split('/').pop())
// The examples are left out of that (`ignoreFiles` in the config), and a gallery has no text to copy.
const hasMarkdown = computed(() => !frontmatter.value.gallery && !link.value.startsWith('/examples'))

const { copy, copied } = useClipboard({ copiedDuring: 2000 })
const isFailed = ref(false)

async function copyMarkdown() {
  isFailed.value = false
  try {
    const response = await fetch(link.value)
    if (!response.ok)
      throw new Error(`${response.status} ${response.statusText}`)
    await copy(await response.text())
  }
  catch (error) {
    isFailed.value = true
    console.error('Could not copy the page as Markdown:', error)
  }
}
</script>

<template>
  <div
    v-if="hasMarkdown"
    class="markdown-actions not-prose flex items-center gap-1.5"
  >
    <button
      type="button"
      class="inline-flex h-9 items-center gap-2 rounded-xl bg-card px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      @click="copyMarkdown"
    >
      <Icon
        :icon="copied ? 'lucide:check' : 'lucide:copy'"
        class="text-base"
        :class="{ 'text-primary': copied }"
      />
      {{ isFailed ? 'Copy failed, try again' : 'Copy as Markdown' }}
      <span
        class="sr-only"
        role="status"
      >{{ copied ? 'Copied' : '' }}</span>
    </button>

    <TooltipRoot>
      <TooltipTrigger as-child>
        <a
          :href="link"
          :download="fileName"
          target="_self"
          aria-label="Download as Markdown"
          class="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Icon
            icon="lucide:download"
            class="text-base"
          />
        </a>
      </TooltipTrigger>
      <TooltipPortal>
        <TooltipContent
          :side-offset="6"
          class="z-50 select-none rounded-lg border border-muted bg-background px-3 py-2 text-xs leading-none text-foreground data-[state=open]:animate-fadeIn"
        >
          Download as Markdown
        </TooltipContent>
      </TooltipPortal>
    </TooltipRoot>
  </div>
</template>

<style scoped>
.markdown-actions {
  margin-block: 1.25rem;
}

/* Beside the title, which the Markdown renderer puts right before it. */
@media (min-width: 640px) {
  .markdown-actions {
    position: absolute;
    top: 0;
    right: 0;
    margin-block: 0.375rem 0;
  }

  :global(h1:has(+ .markdown-actions)) {
    padding-right: 14rem;
  }
}
</style>
