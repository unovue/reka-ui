---
title: Dismissable Layer Branch
description: Marks an element as part of the layers so interacting with it does not dismiss them.
---

# Dismissable Layer Branch

<Description>
Marks an element as part of the layers so interacting with it does not dismiss them.
</Description>

Dialogs, popovers, menus and other layers close when you press or focus outside of them. Wrap an element that lives outside a layer in `DismissableLayerBranch` and interacting with it no longer counts as an outside interaction.

## API Reference

<!-- @include: @/meta/DismissableLayerBranch.md -->

## Example

Pressing the button below will not close an open dialog or popover. Branches apply to every open layer, so one is enough.

```vue line=6
<script setup lang="ts">
import { DismissableLayerBranch } from 'reka-ui'
</script>

<template>
  <DismissableLayerBranch as-child>
    <button type="button">
      Toolbar
    </button>
  </DismissableLayerBranch>
</template>
```

### With a modal layer

A modal layer, such as a modal `Dialog`, disables pointer events on everything outside of it, branches included. A branch that has to stay pressable while such a layer is open needs `pointer-events: auto` of its own. It also has to sit above anything that covers it, such as a full-screen `DialogOverlay`, which would otherwise receive the press.

```vue line=6
<script setup lang="ts">
import { DismissableLayerBranch } from 'reka-ui'
</script>

<template>
  <DismissableLayerBranch as-child style="pointer-events: auto">
    <button type="button">
      Toolbar
    </button>
  </DismissableLayerBranch>
</template>
```
