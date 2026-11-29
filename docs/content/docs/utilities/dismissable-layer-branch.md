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

```vue line=2
<template>
  <DismissableLayerBranch as-child>
    <div class="drag-strip" />
  </DismissableLayerBranch>
</template>
```
