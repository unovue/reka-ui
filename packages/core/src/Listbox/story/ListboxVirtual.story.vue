<script setup lang="ts">
import { computed, ref } from 'vue'
import { countryList } from '@/shared/constant'
import { ListboxContent, ListboxFilter, ListboxItem, ListboxRoot, ListboxVirtualizer } from '..'

const filterText = ref('')
const allOptions = countryList.map(a => ({ label: a, value: a }))
const filteredOptions = computed(() => {
  const options = allOptions
  return filterText.value ? options.filter(item => item.label.toLowerCase().includes(filterText.value.toLowerCase())) : options
})

const loadMoreChunkSize = 25
const pagedOptions = ref(allOptions.slice(0, loadMoreChunkSize))
const hasMore = ref(true)
const isLoading = ref(false)

async function loadMore(chunkSize: number) {
  if (isLoading.value || !hasMore.value)
    return

  isLoading.value = true
  try {
    await new Promise(resolve => setTimeout(resolve, 600))
    const start = pagedOptions.value.length
    pagedOptions.value.push(...allOptions.slice(start, start + chunkSize))
    hasMore.value = pagedOptions.value.length < allOptions.length
  }
  finally {
    isLoading.value = false
  }
}
</script>

<template>
  <Story
    title="Listbox/Virtual"
    :layout="{ type: 'grid', iframe: false, width: '50%' }"
  >
    <Variant title="Basic">
      <ListboxRoot class="w-48 p-1 rounded-lg border bg-white text-green9 mx-auto">
        <ListboxContent
          aria-label="Countries"
          class="h-72 overflow-auto"
        >
          <ListboxVirtualizer
            v-slot="{ option }"
            :options="filteredOptions"
            :text-content="(opt) => opt.label"
          >
            <ListboxItem
              :value="option"
              class="w-full py-1 px-2 text-green9 select-none text-sm focus:ring-0 data-[highlighted]:outline-green9 data-[highlighted]:outline-1 data-[highlighted]:outline focus:outline-green9 data-[state=checked]:bg-green9 data-[state=checked]:text-white rounded"
            >
              {{ option.label }}
            </ListboxItem>
          </ListboxVirtualizer>
        </ListboxContent>
      </ListboxRoot>
    </Variant>

    <Variant title="Infinite Scroll">
      <ListboxRoot class="w-48 p-1 rounded-lg border bg-white text-green9 mx-auto">
        <ListboxContent
          aria-label="Countries"
          class="h-72 overflow-auto"
        >
          <ListboxVirtualizer
            :options="allOptions"
            :text-content="opt => opt.label"
            :infinite-scroll="true"
          >
            <template #default="{ option }">
              <ListboxItem
                :value="option"
                class="w-full py-1 px-2 text-green9 select-none text-sm focus:ring-0 data-[highlighted]:outline-green9 data-[highlighted]:outline-1 data-[highlighted]:outline focus:outline-green9 data-[state=checked]:bg-green9 data-[state=checked]:text-white rounded"
              >
                {{ option.label }}
              </ListboxItem>
            </template>
          </ListboxVirtualizer>
        </ListboxContent>
      </ListboxRoot>
    </Variant>

    <Variant title="Load More">
      <ListboxRoot class="w-48 p-1 rounded-lg border bg-white text-green9 mx-auto">
        <ListboxContent class="h-72 overflow-auto">
          <ListboxVirtualizer
            :options="pagedOptions"
            :text-content="opt => opt.label"
            :estimate-size="32"
            :overscan="2"
            :has-more="hasMore"
            :load-more-chunk-size="loadMoreChunkSize"
            @load-more="loadMore"
          >
            <template #default="{ option }">
              <ListboxItem
                :value="option"
                class="w-full py-1 px-2 text-green9 select-none text-sm focus:ring-0 data-[highlighted]:outline-green9 data-[highlighted]:outline-1 data-[highlighted]:outline focus:outline-green9 data-[state=checked]:bg-green9 data-[state=checked]:text-white rounded"
              >
                {{ option.label }}
              </ListboxItem>
            </template>
            <template #loading>
              <div
                class="flex h-8 w-full items-center justify-center text-center text-xs text-gray-500"
                role="status"
              >
                {{ isLoading ? 'Loading more...' : 'Scroll to load more' }}
              </div>
            </template>
          </ListboxVirtualizer>
        </ListboxContent>
      </ListboxRoot>
    </Variant>

    <Variant title="Filter">
      <div class="w-48 p-1 rounded-lg border bg-white text-green9 mx-auto">
        <ListboxRoot>
          <ListboxFilter
            v-model="filterText"
            type="text"
            class="border rounded w-full bg-white"
          />
          <ListboxContent class="w-full h-64 overflow-auto">
            <ListboxVirtualizer
              v-slot="{ option }"
              :text-content="(option) => option.value"
              :options="filteredOptions"
            >
              <ListboxItem
                :value="option"
                class="w-full py-1 px-2 text-green9 select-none text-sm focus:ring-0 data-[highlighted]:outline-green9 data-[highlighted]:outline-1 data-[highlighted]:outline focus:outline-green9 data-[state=checked]:bg-green9 data-[state=checked]:text-white rounded"
              >
                {{ option.label }}
              </ListboxItem>
            </ListboxVirtualizer>
          </ListboxContent>
        </ListboxRoot>
      </div>
    </Variant>

    <Variant title="Single">
      <div class="w-48 p-1 rounded-lg border bg-white text-green9 mx-auto">
        <ListboxRoot>
          <ListboxContent class="w-full h-64 overflow-auto">
            <ListboxVirtualizer
              v-slot="{ option }"
              :text-content="(option) => option.value"
              :options="filteredOptions"
            >
              <ListboxItem
                :value="option"
                class="w-full py-1 px-2 text-green9 select-none text-sm focus:ring-0 data-[highlighted]:outline-green9 data-[highlighted]:outline-1 data-[highlighted]:outline focus:outline-green9 data-[state=checked]:bg-green9 data-[state=checked]:text-white rounded"
              >
                {{ option.label }}
              </ListboxItem>
            </ListboxVirtualizer>
          </ListboxContent>
        </ListboxRoot>
      </div>
    </Variant>

    <Variant title="Multiple">
      <div class="w-48 p-1 rounded-lg border bg-white text-green9 mx-auto">
        <ListboxRoot multiple>
          <ListboxContent class="w-full h-64 overflow-auto">
            <ListboxVirtualizer
              v-slot="{ option }"
              :text-content="(option) => option.value"
              :options="filteredOptions"
            >
              <ListboxItem
                :value="option"
                class="w-full py-1 px-2 text-green9 select-none text-sm focus:ring-0 data-[highlighted]:outline-green9 data-[highlighted]:outline-1 data-[highlighted]:outline focus:outline-green9 data-[state=checked]:bg-green9 data-[state=checked]:text-white rounded"
              >
                {{ option.label }}
              </ListboxItem>
            </ListboxVirtualizer>
          </ListboxContent>
        </ListboxRoot>
      </div>
    </Variant>

    <Variant title="Replace behavior (Single)">
      <div class="w-48 p-1 rounded-lg border bg-white text-green9 mx-auto">
        <ListboxRoot selection-behavior="replace">
          <ListboxContent class="w-full h-64 overflow-auto">
            <ListboxVirtualizer
              v-slot="{ option }"
              :text-content="(option) => option.value"
              :options="filteredOptions"
            >
              <ListboxItem
                :value="option"
                class="w-full py-1 px-2 text-green9 select-none text-sm focus:ring-0 data-[highlighted]:outline-green9 data-[highlighted]:outline-1 data-[highlighted]:outline focus:outline-green9 data-[state=checked]:bg-green9 data-[state=checked]:text-white rounded"
              >
                {{ option.label }}
              </ListboxItem>
            </ListboxVirtualizer>
          </ListboxContent>
        </ListboxRoot>
      </div>
    </Variant>

    <Variant title="Replace behavior (Multiple)">
      <div class="w-48 p-1 rounded-lg border bg-white text-green9 mx-auto">
        <ListboxRoot
          multiple
          selection-behavior="replace"
        >
          <ListboxContent class="w-full h-64 overflow-auto">
            <ListboxVirtualizer
              v-slot="{ option }"
              :text-content="(option) => option.value"
              :options="filteredOptions"
            >
              <ListboxItem
                :value="option"
                class="w-full py-1 px-2 text-green9 select-none text-sm focus:ring-0 data-[highlighted]:outline-green9 data-[highlighted]:outline-1 data-[highlighted]:outline focus:outline-green9 data-[state=checked]:bg-green9 data-[state=checked]:text-white rounded"
              >
                {{ option.label }}
              </ListboxItem>
            </ListboxVirtualizer>
          </ListboxContent>
        </ListboxRoot>
      </div>
    </Variant>
  </Story>
</template>
