<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { ref } from 'vue'
import { countryList } from '@/shared/constant'
import { TreeItem, TreeRoot, TreeVirtualizer } from '..'

function groupCountriesByFirstLetter(countries: string[]) {
  const grouped = countries.reduce((acc, country) => {
    const firstLetter = country[0].toUpperCase()
    if (!acc[firstLetter])
      acc[firstLetter] = { title: firstLetter, children: [] }

    acc[firstLetter].children.push({ title: country })
    return acc
  }, {} as { [key: string]: { title: string, children: { title: string }[] } })

  return Object.values(grouped)
}

const items = groupCountriesByFirstLetter(countryList)
const folderItems = Array.from({ length: 100 }, (_, folderIndex) => {
  const folder = String(folderIndex + 1).padStart(2, '0')
  return {
    title: `Folder ${folder}`,
    children: Array.from({ length: 12 }, (_, itemIndex) => ({
      title: `Item ${folder}-${String(itemIndex + 1).padStart(2, '0')}`,
    })),
  }
})
const loadMoreChunkSize = 25
const pagedItems = ref(folderItems.slice(0, loadMoreChunkSize))
const hasMore = ref(true)
const isLoading = ref(false)

async function loadMore(chunkSize: number) {
  if (isLoading.value || !hasMore.value)
    return

  isLoading.value = true
  try {
    await new Promise(resolve => setTimeout(resolve, 600))
    const start = pagedItems.value.length
    pagedItems.value.push(...folderItems.slice(start, start + chunkSize))
    hasMore.value = pagedItems.value.length < folderItems.length
  }
  finally {
    isLoading.value = false
  }
}
</script>

<template>
  <Story
    title="Tree/Virtual"
    :layout="{ type: 'single', iframe: false }"
  >
    <Variant title="default">
      <TreeRoot
        :items="items"
        :get-key="(item) => item.title"
        multiple
        selection-behavior="replace"
        propagate-select
        class="list-none select-none w-64 h-80 overflow-y-auto bg-white text-blackA11 rounded-lg p-2 text-sm font-medium"
      >
        <TreeVirtualizer
          v-slot="{ item }"
          :text-content="(item) => item.title"
        >
          <TreeItem
            class="flex items-center py-1 px-2 my-0.5 rounded w-max outline-none focus:ring-grass9 focus:ring-2 data-[selected]:bg-grass4"
            :style="{ 'margin-left': `${item.level - 1}rem` }"
            v-bind="item.bind"
          >
            <Icon
              v-if="item.hasChildren"
              icon="radix-icons:chevron-down"
              class="h-4 w-4"
            />
            <div class="pl-2">
              {{ item.value.title }}
            </div>
          </TreeItem>
        </TreeVirtualizer>
      </TreeRoot>
    </Variant>

    <Variant title="Infinite Scroll">
      <TreeRoot
        :items="folderItems"
        :get-key="item => item.title"
        aria-label="Folders and items"
        multiple
        selection-behavior="replace"
        propagate-select
        class="mx-auto list-none select-none w-64 h-80 overflow-x-hidden overflow-y-auto bg-white text-blackA11 rounded-lg p-2 text-sm font-medium"
      >
        <TreeVirtualizer
          :text-content="item => item.title"
          :estimate-size="32"
          :overscan="2"
          :infinite-scroll="true"
        >
          <template #default="{ item }">
            <TreeItem
              class="flex w-full min-w-0 items-center py-1 px-2 my-0.5 rounded outline-none focus:ring-grass9 focus:ring-2 data-[selected]:bg-grass4"
              :style="{ 'margin-left': `${item.level - 1}rem` }"
              v-bind="item.bind"
            >
              <Icon
                v-if="item.hasChildren"
                icon="radix-icons:chevron-down"
                class="h-4 w-4"
                aria-hidden="true"
              />
              <div class="truncate pl-2">
                {{ item.value.title }}
              </div>
            </TreeItem>
          </template>
        </TreeVirtualizer>
      </TreeRoot>
    </Variant>

    <Variant title="Load More">
      <TreeRoot
        :items="pagedItems"
        :get-key="item => item.title"
        aria-label="Folders and items"
        multiple
        selection-behavior="replace"
        propagate-select
        class="mx-auto list-none select-none w-64 h-80 overflow-x-hidden overflow-y-auto bg-white text-blackA11 rounded-lg p-2 text-sm font-medium"
      >
        <TreeVirtualizer
          :text-content="item => item.title"
          :estimate-size="32"
          :overscan="2"
          :has-more="hasMore"
          :load-more-chunk-size="loadMoreChunkSize"
          @load-more="loadMore"
        >
          <template #default="{ item }">
            <TreeItem
              class="flex w-full min-w-0 items-center py-1 px-2 my-0.5 rounded outline-none focus:ring-grass9 focus:ring-2 data-[selected]:bg-grass4"
              :style="{ 'margin-left': `${item.level - 1}rem` }"
              v-bind="item.bind"
            >
              <Icon
                v-if="item.hasChildren"
                icon="radix-icons:chevron-down"
                class="h-4 w-4"
                aria-hidden="true"
              />
              <div class="truncate pl-2">
                {{ item.value.title }}
              </div>
            </TreeItem>
          </template>
          <template #loading>
            <div
              class="flex h-8 w-full items-center justify-center text-center text-xs text-gray-500"
              role="status"
            >
              {{ isLoading ? 'Loading more...' : 'Scroll to load more' }}
            </div>
          </template>
        </TreeVirtualizer>
      </TreeRoot>
    </Variant>
  </Story>
</template>
