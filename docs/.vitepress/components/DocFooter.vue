<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { useData } from 'vitepress'
import { computed } from 'vue'
import { useEditLink } from '../composables/edit-link'
import { usePrevNext } from '../composables/prev-next'
import DocFooterLastUpdated from './DocFooterLastUpdated.vue'

const { theme, page, frontmatter } = useData()

const editLink = useEditLink()
const control = usePrevNext()

const hasEditLink = computed(
  () => theme.value.editLink && frontmatter.value.editLink !== false,
)
const hasLastUpdated = computed(() => page.value.lastUpdated)
const showFooter = computed(
  () =>
    hasEditLink.value
    || hasLastUpdated.value
    || control.value.prev
    || control.value.next,
)
</script>

<template>
  <footer
    v-if="showFooter"
    class="mb-16 mt-24"
  >
    <div
      v-if="hasEditLink || hasLastUpdated"
      class="flex justify-between text-muted-foreground"
    >
      <div
        v-if="hasEditLink"
        class="text-sm text-muted-foreground hover:text-foreground"
      >
        <a
          :href="editLink.url"
          target="_blank"
          class="inline-flex gap-2 items-center"
        >
          <Icon icon="lucide:pencil-line" />
          {{ editLink.text }}
        </a>
      </div>

      <div
        v-if="hasLastUpdated"
        class="text-sm"
      >
        <DocFooterLastUpdated />
      </div>
    </div>

    <nav
      v-if="control.prev?.link || control.next?.link"
      class="flex flex-col md:flex-row items-center justify-between gap-3 mt-8"
      aria-labelledby="doc-footer-aria-label"
    >
      <span
        id="doc-footer-aria-label"
        class="sr-only"
      >
        Pager
      </span>

      <div class="w-full group">
        <a
          v-if="control.prev?.link"
          class="flex w-full flex-col rounded-2xl bg-card px-5 py-4 transition-colors hover:bg-muted"
          :href="control.prev.link"
        >
          <span
            class="text-xs text-muted-foreground group-hover:text-foreground"
            v-html="theme.docFooter?.prev || 'Previous page'"
          />
          <p class="inline-flex items-center gap-1 mt-1">
            <Icon icon="lucide:arrow-left" />
            <span
              class="text-sm font-semibold"
            >{{ control.prev.text }}</span>
          </p>
        </a>
      </div>
      <div class="w-full group">
        <a
          v-if="control.next?.link"
          class="flex w-full flex-col items-end rounded-2xl bg-card px-5 py-4 transition-colors hover:bg-muted"
          :href="control.next.link"
        >
          <span
            class="text-xs text-muted-foreground group-hover:text-foreground"
            v-html="theme.docFooter?.next || 'Next page'"
          />

          <p class="inline-flex items-center gap-1 mt-1">
            <span
              class="text-sm font-semibold"
            >{{ control.next.text }}</span>
            <Icon icon="lucide:arrow-right" />
          </p>
        </a>
      </div>
    </nav>
  </footer>
</template>
