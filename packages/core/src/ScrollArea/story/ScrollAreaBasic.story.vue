<script setup lang="ts">
import { reactive, ref } from 'vue'
import { ScrollAreaRoot, ScrollAreaScrollbar, ScrollAreaThumb, ScrollAreaViewport, ScrollAreaVirtualizer } from '..'
import ScrollAreaCopy from './_ScrollAreaCopy.vue'
import ScrollAreaStory from './_ScrollAreaStory.vue'

type Type = 'auto' | 'always' | 'scroll' | 'hover'

const state = reactive({
  type: 'hover' as Type,
})

const contentChangeState = reactive({
  verticalCount: 1,
  horizontalCount: 1,
})

const virtualItems = Array.from({ length: 10_000 }, (_, index) => `Item ${index + 1}`)
const infiniteTextBlocks = Array.from({ length: 100 }, (_, index) => index)
const loadMorePageSize = 8
const allLoadMoreSections = createTextSections(0, 100)
const textSections = ref(allLoadMoreSections.slice(0, 12))
const isLoadingMore = ref(false)
const hasMoreText = ref(true)

function createTextSections(start: number, count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: start + index,
    title: `Section ${start + index + 1}`,
    text: `This section is part of the scroll area content. Continue scrolling to reach the next chunk. Section ${start + index + 1} keeps the reading flow continuous.`,
  }))
}

async function loadMoreText() {
  if (isLoadingMore.value || !hasMoreText.value)
    return

  isLoadingMore.value = true
  try {
    await new Promise(resolve => setTimeout(resolve, 600))
    const start = textSections.value.length
    textSections.value.push(...allLoadMoreSections.slice(start, start + loadMorePageSize))
    hasMoreText.value = textSections.value.length < allLoadMoreSections.length
  }
  finally {
    isLoadingMore.value = false
  }
}

function handleLoadMoreScroll(event: Event) {
  const viewport = event.currentTarget
  if (!(viewport instanceof HTMLElement))
    return

  if (viewport.scrollTop + viewport.clientHeight >= viewport.scrollHeight - 80)
    void loadMoreText()
}
</script>

<template>
  <Story
    title="Scroll Area/Basic"
    :layout="{ type: 'grid', width: '50%' }"
  >
    <Variant title="Basic">
      <ScrollAreaStory :type="state.type">
        <ScrollAreaCopy
          v-for="i in 30"
          :key="i"
        />
      </ScrollAreaStory>

      <template #controls>
        <HstSelect
          v-model="state.type"
          title="type"
          :options="['auto', 'always', 'scroll', 'hover']"
        />
      </template>
    </Variant>

    <Variant
      auto-props-disabled
      title="Resizable"
    >
      <div class="w-[400px] h-[400px] resize overflow-hidden">
        <ScrollAreaStory class="w-full h-full">
          <ScrollAreaCopy
            v-for="i in 30"
            :key="i"
          />
        </ScrollAreaStory>
      </div>
    </Variant>

    <Variant
      auto-props-disabled
      title="Content Change"
    >
      <div class="w-[400px] h-[400px]">
        <ScrollAreaStory
          type="always"
          class="w-full h-full"
        >
          <ScrollAreaCopy
            v-for="i in contentChangeState.verticalCount"
            :key="i"
            :style="{ width: `${300 * contentChangeState.horizontalCount}px` }"
          />
        </ScrollAreaStory>
      </div>

      <template #controls>
        <HstNumber
          v-model="contentChangeState.verticalCount"
          title="Vertical count"
          :step="1"
        />
        <HstNumber
          v-model="contentChangeState.horizontalCount"
          title="Horizontal count"
          :step="1"
        />
      </template>
    </Variant>

    <Variant
      auto-props-disabled
      title="Virtualized"
    >
      <ScrollAreaRoot class="w-[200px] h-[200px] overflow-hidden rounded bg-white shadow-lg">
        <ScrollAreaViewport class="w-full h-full">
          <ScrollAreaVirtualizer
            v-slot="{ option }"
            :options="virtualItems"
            :estimate-size="32"
          >
            <div class="h-8 px-4 flex items-center border-b border-gray-200">
              {{ option }}
            </div>
          </ScrollAreaVirtualizer>
        </ScrollAreaViewport>
        <ScrollAreaScrollbar
          class="flex select-none touch-none p-0.5 bg-black/10 w-2.5"
          orientation="vertical"
        >
          <ScrollAreaThumb class="flex-1 bg-gray-400 rounded" />
        </ScrollAreaScrollbar>
      </ScrollAreaRoot>
    </Variant>

    <Variant
      auto-props-disabled
      title="Infinite Scroll"
    >
      <ScrollAreaRoot class="h-[300px] w-[400px] overflow-hidden rounded bg-white text-gray-900 shadow-lg">
        <ScrollAreaViewport
          role="region"
          aria-label="Scrollable text content"
          class="h-full w-full"
        >
          <ScrollAreaVirtualizer
            :options="infiniteTextBlocks"
            :estimate-size="80"
            :infinite-scroll="true"
          >
            <template #default="{ option }">
              <div
                class="h-20 w-[4000px]"
                :aria-hidden="option > 0 ? 'true' : undefined"
              >
                <ScrollAreaCopy />
              </div>
            </template>
          </ScrollAreaVirtualizer>
        </ScrollAreaViewport>
        <ScrollAreaScrollbar
          class="flex w-2.5 select-none touch-none bg-black/10 p-0.5"
          aria-hidden="true"
          orientation="vertical"
        >
          <ScrollAreaThumb class="flex-1 rounded bg-gray-400" />
        </ScrollAreaScrollbar>
        <ScrollAreaScrollbar
          class="flex h-2.5 select-none touch-none bg-black/10 p-0.5"
          aria-hidden="true"
          orientation="horizontal"
        >
          <ScrollAreaThumb class="flex-1 rounded bg-gray-400" />
        </ScrollAreaScrollbar>
      </ScrollAreaRoot>
    </Variant>

    <Variant
      auto-props-disabled
      title="Load More"
    >
      <ScrollAreaRoot class="h-[300px] w-[360px] overflow-hidden rounded border bg-white">
        <ScrollAreaViewport
          role="region"
          aria-label="Scrollable sections that load more"
          class="h-full w-full"
          @scroll.passive="handleLoadMoreScroll"
        >
          <div class="w-[700px] space-y-4 p-4">
            <article
              v-for="section in textSections"
              :key="section.id"
            >
              <h3 class="font-medium text-gray-900">
                {{ section.title }}
              </h3>
              <p class="mt-1 text-sm leading-6 text-gray-600">
                {{ section.text }}
              </p>
            </article>
            <div
              v-if="isLoadingMore"
              class="w-full py-3 text-center text-sm text-gray-500"
              role="status"
            >
              Loading more...
            </div>
          </div>
        </ScrollAreaViewport>
        <ScrollAreaScrollbar
          class="flex w-2.5 select-none touch-none bg-black/10 p-0.5"
          aria-hidden="true"
          orientation="vertical"
        >
          <ScrollAreaThumb class="flex-1 rounded bg-gray-400" />
        </ScrollAreaScrollbar>
        <ScrollAreaScrollbar
          class="flex h-2.5 select-none touch-none bg-black/10 p-0.5"
          aria-hidden="true"
          orientation="horizontal"
        >
          <ScrollAreaThumb class="flex-1 rounded bg-gray-400" />
        </ScrollAreaScrollbar>
      </ScrollAreaRoot>
    </Variant>

    <Variant
      auto-props-disabled
      title="Animated"
    >
      <ScrollAreaStory
        animated
        :type="state.type"
      >
        <ScrollAreaCopy
          v-for="i in 30"
          :key="i"
        />
      </ScrollAreaStory>

      <template #controls>
        <HstSelect
          v-model="state.type"
          title="type"
          :options="['auto', 'always', 'scroll', 'hover']"
        />
      </template>
    </Variant>
  </Story>
</template>
