---

title: Tree
description: A tree view widget displays a hierarchical list of items that can be expanded or collapsed to show or hide their child items, such as in a file system navigator.
name: tree
aria: https://www.w3.org/WAI/ARIA/apg/patterns/treeview/
---

# Tree

<Description>
A tree view widget displays a hierarchical list of items that can be expanded or collapsed to show or hide their child items, such as in a file system navigator.
</Description>

<ComponentPreview name="Tree" />

## Features

<Highlights
  :features="[
    'Can be controlled or uncontrolled.',
    'Focus is fully managed.',
    'Full keyboard navigation.',
    'Supports Right to Left direction.',
    'Supports multiple selection.',
    'Different selection behavior.',
  ]"
/>

## Installation

Install the component from your command line.

<InstallationTabs value="reka-ui" />

## Anatomy

Import all parts and piece them together.

```vue
<script setup>
import { TreeItem, TreeRoot, TreeVirtualizer } from 'reka-ui'
</script>

<template>
  <TreeRoot>
    <TreeItem />

    <!-- or with virtual -->
    <TreeVirtualizer>
      <TreeItem />
    </TreeVirtualizer>
  </TreeRoot>
</template>
```

## API Reference

### Root

Contains all the parts of a tree.

<!-- @include: @/meta/TreeRoot.md -->

### Item

The item component.

<!-- @include: @/meta/TreeItem.md -->

<DataAttributesTable
  :data="[
    {
      attribute: '[data-indent]',
      values: 'Number',
    },
    {
      attribute: '[data-expanded]',
      values: 'Present when expanded',
    },
    {
      attribute: '[data-selected]',
      values: 'Present when selected',
    },
    {
      attribute: '[data-disabled]',
      values: 'Present when disabled',
    },
  ]"
/>

### Virtualizer

Virtual container to achieve list virtualization.

<!-- @include: @/meta/TreeVirtualizer.md -->

## Examples

### Selecting multiple items

The `Tree` component allows you to select multiple items. You can enable this by providing an array of values instead of a single value and set `multiple="true"`.

```vue line=12,17-18
<script setup lang="ts">
import { TreeRoot } from 'reka-ui'
import { ref } from 'vue'

const people = [
  { id: 1, name: 'Durward Reynolds' },
  { id: 2, name: 'Kenton Towne' },
  { id: 3, name: 'Therese Wunsch' },
  { id: 4, name: 'Benedict Kessler' },
  { id: 5, name: 'Katelyn Rohan' },
]
const selectedPeople = ref([people[0], people[1]])
</script>

<template>
  <TreeRoot
    v-model="selectedPeople"
    multiple
  >
    ...
  </TreeRoot>
</template>
```

### Virtual List

Rendering a long list of item can slow down the app, thus using virtualization would significantly improve the performance.

See the [virtualization guide](../guides/virtualization.md) for more general info on virtualization.

```vue line=8-15
<script setup lang="ts">
import { TreeItem, TreeRoot, TreeVirtualizer } from 'reka-ui'
import { ref } from 'vue'
</script>

<template>
  <TreeRoot :items>
    <TreeVirtualizer
      v-slot="{ item }"
      :text-content="(opt) => opt.name"
    >
      <TreeItem v-bind="item.bind">
        {{ person.name }}
      </TreeItem>
    </TreeVirtualizer>
  </TreeRoot>
</template>
```

### With Checkbox

Some `Tree` component might want to show `toggled/indeterminate` checkbox. We can change the behavior of the `Tree` component by using a few props and `preventDefault` event.

We set `propagateSelect` to `true` because we want the parent checkbox to select/deselect it's descendants. Then, we add a checkbox that calls `handleSelect` from the slot of `TreeItem`. It selects the item directly, without the `select` event, so the `@select` listener below only handles clicks on the rest of the item.

```vue line=10-11,17-21,28-30
<script setup lang="ts">
import { TreeItem, TreeRoot } from 'reka-ui'
import { ref } from 'vue'
</script>

<template>
  <TreeRoot
    v-slot="{ flattenItems }"
    :items
    multiple
    propagate-select
  >
    <TreeItem
      v-for="item in flattenItems"
      :key="item._id"
      v-bind="item.bind"
      v-slot="{ handleSelect, isSelected, isIndeterminate }"
      @select="(event) => {
        if (event.detail.originalEvent.type === 'click')
          event.preventDefault()
      }"
    >
      <Icon
        v-if="item.hasChildren"
        icon="radix-icons:chevron-down"
      />

      <button
        tabindex="-1"
        @click.stop="handleSelect"
      >
        <Icon
          v-if="isSelected"
          icon="radix-icons:check"
        />
        <Icon
          v-else-if="isIndeterminate"
          icon="radix-icons:dash"
        />
        <Icon
          v-else
          icon="radix-icons:box"
        />
      </button>

      <div class="pl-2">
        {{ item.value.title }}
      </div>
    </TreeItem>
  </TreeRoot>
</template>
```

### Nested Tree Node

The default example shows flatten tree items and nodes, this enables [Virtualization](/docs/components/tree.html#virtual-list) and custom feature such as Drag & Drop easier. However, you can also build it to have nested DOM node.

In `Tree.vue`,

```vue
<script setup lang="ts">
import { TreeItem } from 'reka-ui'

interface TreeNode {
  title: string
  icon: string
  children?: TreeNode[]
}

withDefaults(defineProps<{
  treeItems: TreeNode[]
  level?: number
}>(), { level: 0 })
</script>

<template>
  <li
    v-for=" tree in treeItems"
    :key="tree.title"
  >
    <TreeItem
      v-slot="{ isExpanded }"
      as-child
      :level="level"
      :value="tree"
    >
      <button>…</button>

      <ul v-if="isExpanded && tree.children">
        <Tree
          :tree-items="tree.children"
          :level="level + 1"
        />
      </ul>
    </TreeItem>
  </li>
</template>
```

In `CustomTree.vue`

```vue
<template>
  <TreeRoot
    :items="items"
    :get-key="(item) => item.title"
  >
    <Tree :tree-items="items" />
  </TreeRoot>
</template>
```

### Custom children schema

By default, `<TreeRoot />` expects you to provide the list of node's children by passing a list of `children` for every node. You can override that by providing the `getChildren` prop.

<Callout type="info">

`getChildren` decides which nodes can be expanded. Return `undefined` for a leaf. Any array, including an empty one, marks a branch: the item gets `aria-expanded`, `hasChildren` is `true`, and it can be expanded. Use `[]` only for a branch whose children are [loaded on expand](#loading-children-on-expand).

</Callout>

```vue line=22
<script setup lang="ts">
import { TreeRoot } from 'reka-ui'
import { ref } from 'vue'

interface FileNode {
  title: string
  icon: string
}

interface DirectoryNode {
  title: string
  icon: string
  directories?: DirectoryNode[]
  files?: FileNode[]
}
</script>

<template>
  <TreeRoot
    :items="items"
    :get-key="(item) => item.title"
    :get-children="(item) => (!item.files) ? item.directories : (!item.directories) ? item.files : [...item.directories, ...item.files]"
  >
    ...
  </TreeRoot>
</template>
```

### Loading children on expand

`Tree` renders the items you pass and has no loading state of its own. To load a branch's children when it is first expanded, give the branch an empty `children` array, so it can be expanded, and fetch in the item's `toggle` event. Mutate or replace `items` once the children arrive.

```vue
<script setup lang="ts">
import type { TreeItemToggleEvent } from 'reka-ui'
import { TreeItem, TreeRoot } from 'reka-ui'
import { ref } from 'vue'

interface Node { id: string, name: string, children?: Node[] }

const items = ref<Node[]>([
  { id: 'src', name: 'src', children: [] }, // a branch, children not loaded yet
  { id: 'readme', name: 'README.md' }, // a leaf
])
const loading = ref(new Set<string>())

async function loadChildren(event: TreeItemToggleEvent<Node>) {
  const node = event.detail.value
  if (!node || event.detail.isExpanded || !node.children || node.children.length > 0)
    return
  if (loading.value.has(node.id)) // already loading
    return
  loading.value.add(node.id)
  try {
    const children = await fetchChildren(node.id) // your API
    // No children: drop the empty array so the item becomes a leaf
    node.children = children.length ? children : undefined
  }
  finally {
    loading.value.delete(node.id)
  }
}
</script>

<template>
  <TreeRoot
    v-slot="{ flattenItems }"
    :items="items"
    :get-key="(item) => item.id"
  >
    <TreeItem
      v-for="item in flattenItems"
      :key="item._id"
      v-bind="item.bind"
      :aria-busy="loading.has(item.value.id) || undefined"
      @toggle="loadChildren"
    >
      {{ item.value.name }}
    </TreeItem>
  </TreeRoot>
</template>
```

With `propagateSelect`, selection propagates to the children that exist when the parent is selected. Children loaded later under an already selected parent stay unselected, and the parent then shows as indeterminate. To keep them selected, add the loaded children to your `v-model` when their parent is in it.

### Keys

`getKey` must return a string. Keys identify items in the selection comparison and in `expanded`, which is a `string[]`, so convert numeric ids with `String(item.id)`. Keys must be unique across the whole tree, not only among siblings.

### Draggable/Sortable Tree

For more complex draggable `Tree` component, in this example we will be using [pragmatic-drag-and-drop](https://github.com/atlassian/pragmatic-drag-and-drop), as the core package for handling dnd.

[Stackblitz Demo](https://stackblitz.com/edit/github-8f3fzs?file=src%2FTreeDND.vue)

## Real-world examples

- [Tree Multi Select](/examples/tree-multi-select): Tri-state folder selection driven by Tree's `propagate-select` and `bubble-select`, with both toggleable so you can see what each one does.

## Accessibility

Adheres to the [Tree WAI-ARIA design pattern](https://www.w3.org/WAI/ARIA/apg/patterns/treeview/).

### Keyboard Interactions

<KeyboardTable
  :data="[
    {
      keys: ['Enter', 'Space'],
      description: 'When highlight on <code>TreeItem</code>, selects the focused item.',
    },
    {
      keys: ['ArrowDown'],
      description: 'When focus is on <code>TreeItem</code>, moves focus to the next item.',
    },
    {
      keys: ['ArrowUp'],
      description: 'When focus is on <code>TreeItem</code>, moves focus to the previous item.',
    },
    {
      keys: ['ArrowRight'],
      description: 'When focus is on a closed <code>TreeItem</code> (node), it opens the node without moving focus. When on an open node, it moves focus to the first child node. When on an end node, it does nothing.',
    },
    {
      keys: ['ArrowLeft'],
      description: 'When focus is on an open <code>TreeItem</code> (node), closes the node. When focus is on a child node that is also either an end node or a closed node, moves focus to its parent node. When focus is on a root node that is also either an end node or a closed node, does nothing.',
    },
    {
      keys: ['Home', 'PageUp'],
      description: '<span>Moves focus first <code>TreeItem</code></span>',
    },
    {
      keys: ['End', 'PageDown'],
      description: '<span>Moves focus last <code>TreeItem</code></span>',
    },
  ]"
/>

In a right-to-left layout (`dir="rtl"` on `TreeRoot`, or on a [`ConfigProvider`](/docs/utilities/config-provider)), `ArrowLeft` expands an item or moves to its first child, and `ArrowRight` collapses it or moves to its parent. See [Internationalization](/docs/guides/i18n#what-changes-in-rtl).

## Headless composable

`useTree` flattens the `items` into `flattenItems` (with `getKey`, `getChildren`, the expanded keys), and holds the selection and expansion models (`modelValue`, `expanded`, `select()`, `toggle()`, `setExpanded()`, `propagateSelect`, `bubbleSelect`), with `getItemSurface()` and `getItemStatus()` for each item. Expansion changes have their own `onBeforeUpdateExpanded` / `onUpdateExpanded` and `lastExpandedChangeDetails`. It is pure, so it can be called outside `setup()`. The composable is experimental; see [Headless composables](/docs/guides/composables).
