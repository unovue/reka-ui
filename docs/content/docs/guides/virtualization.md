---
title: Virtualization
description: Learn how to efficiently render large datasets with Reka UI, powered by `@tanstack/virtual`.
---

# Virtualization

<Description>

Learn how to efficiently render large datasets with Reka UI, powered by `@tanstack/vue-virtual`.

</Description>

<Callout type="info" title="What is Virtualization?">

Virtualization is a technique used to efficiently render large lists or tree structures by only rendering the items currently visible in the viewport. This approach significantly improves performance and reduces memory usage, especially when dealing with thousands of items.

</Callout>

## Benefits of Using Virtualization

<Highlights
  :features="[
    'Improved Performance: Render thousands of items without lag',
    'Reduced Memory Usage: Only mount DOM nodes for visible items',
    'Better User Experience: Fast initial load times and responsive interactions',
  ]"
/>

## Customization Options

The [Combobox](/docs/components/combobox#virtualizer), [Listbox](/docs/components/listbox#virtualizer), [ScrollArea](/docs/components/scroll-area#virtualizer), and [Tree](/docs/components/tree#virtualizer) virtualizers share these behaviors; available props differ by component:

- Custom item rendering: Flexibility to render complex item structures
- `estimateSize`: Estimate item size for virtualization
- `overscan`: Control the number of items rendered outside the visible area
- `textContent`: Provide text for type-ahead in Combobox, Listbox, and Tree
- `hasMore`: Add a loader row while another page is available (defaults to `false`)
- `infiniteScroll`: Emit `infinite-scroll` at the end of the current data (defaults to `false`, independent of `hasMore`)
- `loadMoreChunkSize`: Chunk size passed with `load-more` in Combobox, Listbox, and Tree (defaults to `25`; not available in ScrollArea)
- `@load-more`: Emitted when the loader row enters the rendered range; includes the chunk size in Combobox, Listbox, and Tree
- `@infinite-scroll`: Emitted when the end of the current data enters the rendered range; has no payload
- `#loading`: Render the loader row (see [Load more on scroll](#load-more-on-scroll))

With both `hasMore` and `infiniteScroll` disabled, pass the full dataset to the virtualizer to scroll through it without a loader row or load event.

## Usage

For reliable virtualization:

1. Give the virtualizer's scroll container a fixed height or max-height.
2. A suitable `estimateSize` value for the items.
3. Set `textContent` when type-ahead needs text not available from the item value.

## Example

```vue
<script setup>
import { ComboboxContent, ComboboxItem, ComboboxRoot, ComboboxViewport, ComboboxVirtualizer } from 'reka-ui'

const items = [
  // … large array of items
]
</script>

<template>
  <ComboboxRoot>
    …
    <ComboboxContent>
      <!-- Make sure to set a height for Virtualizer's parent element -->
      <ComboboxViewport class="max-h-80 overflow-y-auto">
        <ComboboxVirtualizer
          v-slot="{ option }"
          :options="items"
          :estimate-size="25"
          :text-content="(opt) => opt.label"
        >
          <ComboboxItem :value="option">
            {{ option.label }}
          </ComboboxItem>
        </ComboboxVirtualizer>
      </ComboboxViewport>
    </ComboboxContent>
  </ComboboxRoot>
</template>
```

## Infinite scroll

Set `infiniteScroll` to emit `infinite-scroll` whenever the end of the currently available data enters the rendered range. By itself, it does not limit or slice the supplied data or add a loader row; the event has no chunk-size payload. The parent decides whether and how to fetch more data.

## Load more on scroll

To load bounded chunks, set `hasMore` while another page is available and leave `infiniteScroll` unset. The virtualizer adds one loader row after the current items and renders it with the `loading` slot. When that row enters the rendered range, `load-more` is emitted with the configured chunk size in Combobox, Listbox, and Tree. After each chunk is appended, the event can fire again when the new loader row enters the rendered range. Set `hasMore` to `false` when there are no more pages. There is no button; the consumer loads the requested number.

For regular ScrollArea content, listen to the viewport's scroll position and append content near the bottom instead.

```vue
<script setup>
import { ref } from 'vue'

const items = ref([
  // … first page of items
])
const hasMore = ref(true)
const isLoading = ref(false)

async function loadMore(chunkSize) {
  if (isLoading.value || !hasMore.value)
    return

  isLoading.value = true
  try {
    const page = await fetchNextPage(chunkSize)
    items.value.push(...page.items)
    hasMore.value = page.hasMore
  }
  finally {
    isLoading.value = false
  }
}
</script>

<template>
  <ComboboxVirtualizer
    :options="items"
    :has-more="hasMore"
    :load-more-chunk-size="25"
    :estimate-size="25"
    @load-more="loadMore"
  >
    <template #default="{ option }">
      <ComboboxItem :value="option">
        {{ option.label }}
      </ComboboxItem>
    </template>
    <template #loading>
      <div role="status">
        {{ isLoading ? 'Loading more...' : 'Scroll to load more' }}
      </div>
    </template>
  </ComboboxVirtualizer>
</template>
```

## Common issue

### Virtualization is not working

Do ensure that `<Virtualizer>`'s parent element has a defined height!

```vue line=6
<template>
  <ComboboxRoot>
    …
    <ComboboxContent>
      <!-- Height must be defined -->
      <ComboboxViewport class="max-h-80 overflow-y-auto">
        <ComboboxVirtualizer>
          …
        </ComboboxVirtualizer>
      </ComboboxViewport>
    </ComboboxContent>
  </ComboboxRoot>
</template>
```
