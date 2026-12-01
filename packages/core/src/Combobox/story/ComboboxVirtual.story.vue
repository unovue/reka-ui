<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { computed, ref } from 'vue'
import { useFilter } from '@/shared'
import { countryList } from '@/shared/constant'
import { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxItemIndicator, ComboboxRoot, ComboboxTrigger, ComboboxViewport, ComboboxVirtualizer } from '..'

const { startsWith } = useFilter({ sensitivity: 'base' })

const filterText = ref('')
const allOptions = countryList.map(label => ({ label, value: label }))
const loadMoreChunkSize = 25
const filteredOptions = computed(() => {
  return filterText.value ? allOptions.filter(opt => startsWith(opt.label, filterText.value)) : allOptions
})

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
    title="Combobox/Virtual"
    :layout="{ type: 'single', iframe: false }"
  >
    <Variant
      title="default"
      auto-props-disabled
    >
      <div class="flex justify-center">
        <ComboboxRoot
          name="test"
          multiple
        >
          <ComboboxAnchor class="w-[200px] relative inline-flex items-center justify-between rounded px-[15px] text-[13px] leading-none h-[35px] gap-[5px] bg-white text-grass11 shadow-[0_2px_10px] shadow-black/10 hover:bg-mauve3 focus:shadow-[0_0_0_2px] focus:shadow-black data-[placeholder]:text-grass9 outline-none">
            <ComboboxInput
              v-model="filterText"
              class="bg-transparent outline-none text-grass11 placeholder-gray-400"
              placeholder="Test"
            />
            <ComboboxTrigger>
              <Icon
                icon="radix-icons:chevron-down"
                class="h-4 w-4 text-grass11"
              />
            </ComboboxTrigger>
          </ComboboxAnchor>
          <ComboboxContent class="absolute mt-2 p-[5px] w-[200px] bg-white rounded shadow-[0px_10px_38px_-10px_rgba(22,_23,_24,_0.35),_0px_10px_20px_-15px_rgba(22,_23,_24,_0.2)] will-change-[opacity,transform] data-[side=top]:animate-slideDownAndFade data-[side=right]:animate-slideLeftAndFade data-[side=bottom]:animate-slideUpAndFade data-[side=left]:animate-slideRightAndFade">
            <ComboboxViewport class="max-h-80 overflow-y-auto">
              <ComboboxVirtualizer
                v-slot="{ option }"
                :options="filteredOptions"
                :estimate-size="25"
                :text-content="(opt) => opt.label"
              >
                <ComboboxItem
                  class="text-[13px] w-full leading-none text-grass11 rounded-[3px] flex items-center h-[25px] pr-[35px] pl-[25px] relative select-none data-[disabled]:text-mauve8 data-[disabled]:pointer-events-none data-[highlighted]:outline-none data-[highlighted]:bg-grass9 data-[highlighted]:text-grass1"
                  :value="option"
                >
                  <ComboboxItemIndicator
                    class="absolute left-0 w-[25px] inline-flex items-center justify-center"
                  >
                    <Icon icon="radix-icons:check" />
                  </ComboboxItemIndicator>
                  <span class="truncate">
                    {{ option.label }}
                  </span>
                </ComboboxItem>
              </ComboboxVirtualizer>
            </ComboboxViewport>
          </ComboboxContent>
        </ComboboxRoot>
      </div>
    </Variant>

    <Variant
      title="Infinite Scroll"
      auto-props-disabled
    >
      <div class="flex justify-center">
        <ComboboxRoot ignore-filter>
          <ComboboxAnchor class="relative inline-flex h-[35px] w-[200px] items-center justify-between gap-[5px] rounded bg-white px-[15px] text-[13px] leading-none text-grass11 shadow-[0_2px_10px] shadow-black/10 outline-none hover:bg-mauve3 focus:shadow-[0_0_0_2px] focus:shadow-black">
            <ComboboxInput
              class="bg-transparent outline-none"
              placeholder="Scroll through all options"
              aria-label="Countries"
            />
            <ComboboxTrigger>
              <Icon
                icon="radix-icons:chevron-down"
                class="h-4 w-4 text-grass11"
                aria-hidden="true"
              />
            </ComboboxTrigger>
          </ComboboxAnchor>
          <ComboboxContent
            position="popper"
            align="start"
            :side-offset="4"
            class="z-50 w-[200px] overflow-hidden rounded bg-white p-[5px] shadow-lg"
          >
            <ComboboxViewport class="max-h-80 overflow-y-auto">
              <ComboboxVirtualizer
                :options="allOptions"
                :estimate-size="25"
                :overscan="2"
                :infinite-scroll="true"
                :text-content="opt => opt.label"
              >
                <template #default="{ option }">
                  <ComboboxItem
                    :value="option"
                    class="text-[13px] flex h-[25px] w-full items-center rounded-[3px] px-[25px] text-grass11 data-[highlighted]:bg-grass9 data-[highlighted]:text-grass1"
                  >
                    {{ option.label }}
                  </ComboboxItem>
                </template>
              </ComboboxVirtualizer>
            </ComboboxViewport>
          </ComboboxContent>
        </ComboboxRoot>
      </div>
    </Variant>

    <Variant
      title="Load More"
      auto-props-disabled
    >
      <div class="flex justify-center">
        <ComboboxRoot ignore-filter>
          <ComboboxAnchor class="relative inline-flex h-[35px] w-[200px] items-center justify-between gap-[5px] rounded bg-white px-[15px] text-[13px] leading-none text-grass11 shadow-[0_2px_10px] shadow-black/10 outline-none hover:bg-mauve3 focus:shadow-[0_0_0_2px] focus:shadow-black">
            <ComboboxInput
              class="bg-transparent outline-none"
              placeholder="Scroll to load the next chunk"
              aria-label="Countries"
            />
            <ComboboxTrigger>
              <Icon
                icon="radix-icons:chevron-down"
                class="h-4 w-4 text-grass11"
                aria-hidden="true"
              />
            </ComboboxTrigger>
          </ComboboxAnchor>
          <ComboboxContent
            position="popper"
            align="start"
            :side-offset="4"
            class="z-50 w-[200px] overflow-hidden rounded bg-white p-[5px] shadow-lg"
          >
            <ComboboxViewport class="max-h-80 overflow-y-auto">
              <ComboboxVirtualizer
                :options="pagedOptions"
                :estimate-size="25"
                :overscan="2"
                :has-more="hasMore"
                :load-more-chunk-size="loadMoreChunkSize"
                :text-content="opt => opt.label"
                @load-more="loadMore"
              >
                <template #default="{ option }">
                  <ComboboxItem
                    :value="option"
                    class="text-[13px] flex h-[25px] w-full items-center rounded-[3px] px-[25px] text-grass11 data-[highlighted]:bg-grass9 data-[highlighted]:text-grass1"
                  >
                    {{ option.label }}
                  </ComboboxItem>
                </template>
                <template #loading>
                  <div
                    class="flex h-[25px] w-full items-center justify-center text-center text-xs text-gray-500"
                    role="status"
                  >
                    {{ isLoading ? 'Loading more...' : 'Scroll to load more' }}
                  </div>
                </template>
              </ComboboxVirtualizer>
            </ComboboxViewport>
          </ComboboxContent>
        </ComboboxRoot>
      </div>
    </Variant>
  </Story>
</template>
