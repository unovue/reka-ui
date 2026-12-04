---
title: Stepper
description: A set of steps that are used to indicate progress through a multi-step process.
name: stepper
---

# Stepper

<Description>
A set of steps that are used to indicate progress through a multi-step process.
</Description>

<ComponentPreview name="Stepper" />

## Features

<Highlights
  :features="[
    'Can be controlled or uncontrolled.',
    'Supports horizontal/vertical orientation.',
    'Supports linear/non-linear activation.',
    'Full keyboard navigation.',
  ]"
/>

## Installation

Install the component from your command line.

<InstallationTabs value="reka-ui" />

## Anatomy

Import all parts and piece them together.

```vue
<script setup>
import { StepperDescription, StepperIndicator, StepperItem, StepperRoot, StepperSeparator, StepperTitle, StepperTrigger } from 'reka-ui'
</script>

<template>
  <StepperRoot>
    <StepperItem>
      <StepperTrigger />
      <StepperIndicator />

      <StepperTitle />
      <StepperDescription />

      <StepperSeparator />
    </StepperItem>
  </StepperRoot>
</template>
```

## API Reference

### Root

Contains all the stepper component parts.

<!-- @include: @/meta/StepperRoot.md -->

<DataAttributesTable
  :data="[
    {
      attribute: '[data-orientation]',
      values: ['vertical', 'horizontal'],
    },
    {
      attribute: '[data-linear]',
      values: 'Present when linear'
    },
  ]"
/>

### Item

The step item component.

<!-- @include: @/meta/StepperItem.md -->

<DataAttributesTable
  :data="[
    {
      attribute: '[data-state]',
      values: ['completed', 'current', 'upcoming'],
    },
    {
      attribute: '[data-disabled]',
      values: 'Present when disabled',
    },
    {
      attribute: '[data-orientation]',
      values: ['vertical', 'horizontal'],
    },
  ]"
/>

### Trigger

The trigger that toggles the step.

<!-- @include: @/meta/StepperTrigger.md -->

<DataAttributesTable
  :data="[
    {
      attribute: '[data-state]',
      values: ['completed', 'current', 'upcoming'],
    },
    {
      attribute: '[data-disabled]',
      values: 'Present when disabled',
    },
    {
      attribute: '[data-orientation]',
      values: ['vertical', 'horizontal'],
    },
  ]"
/>

### Indicator

The indicator for the step.

<!-- @include: @/meta/StepperIndicator.md -->

### Title

An accessible title to be announced when the stepper trigger is focused.

If you want to hide the title, wrap it inside our Visually Hidden utility like this `<VisuallyHidden asChild>`.

<!-- @include: @/meta/StepperTitle.md -->

### Description

An optional accessible description to be announced when the stepper trigger is focused.

If you want to hide the description, wrap it inside our Visually Hidden utility like this `<VisuallyHidden asChild>`. If you want to remove the description entirely, remove this part.

<!-- @include: @/meta/StepperDescription.md -->

### Separator

A visual divider between steps. It is purely decorative, follows the root's `orientation`, and reflects the state of the item it is placed in.

<!-- @include: @/meta/StepperSeparator.md -->

<DataAttributesTable
  :data="[
    {
      attribute: '[data-state]',
      values: ['active', 'inactive', 'completed'],
    },
    {
      attribute: '[data-orientation]',
      values: ['vertical', 'horizontal'],
    },
  ]"
/>

## Examples

### Vertical

You can create vertical steps by using the `orientation` prop.

```vue line=8
<script setup>
import { StepperDescription, StepperIndicator, StepperItem, StepperRoot, StepperTitle } from 'reka-ui'
</script>

<template>
  <StepperRoot
    :default-value="1"
    orientation="vertical"
  >
    <StepperItem>
      <StepperIndicator />
      <StepperTitle />
      <StepperDescription />
    </StepperItem>
    <StepperItem>
      <StepperIndicator />
      <StepperTitle />
      <StepperDescription />
    </StepperItem>
  </StepperRoot>
</template>
```

### With controls

You can add additional controls for the stepper using buttons and access the typed component instance using `useTemplateRef`.

```vue line=8
<script setup lang="ts">
const stepper = useTemplateRef('stepper')
</script>

<template>
  <StepperRoot
    ref="stepper"
    :default-value="1"
  >
    <StepperItem>
      <StepperIndicator />
      <StepperTitle />
      <StepperDescription />
    </StepperItem>
    <StepperItem>
      <StepperIndicator />
      <StepperTitle />
      <StepperDescription />
    </StepperItem>
  </StepperRoot>

  <div class="flex gap-2 justify-between mt-4">
    <button
      :disabled="!stepper?.hasPrev()"
      @click="stepper?.prevStep()"
    >
      Prev
    </button>

    <button
      :disabled="!stepper?.hasNext()"
      @click="stepper?.nextStep()"
    >
      Next
    </button>
  </div>
</template>
```

## Real-world examples

- [Stepper Form Wizard](/examples/stepper-form-wizard): Gate each step of a multi-step form on its own validation, so Next and the step triggers stay in sync.

## Accessibility

### Trigger name and current step

`StepperTrigger` is named by the item's rendered `StepperTitle` and `StepperDescription`, in that order, through `aria-labelledby`. Only the parts that are rendered are referenced. Pass an `aria-label` or `aria-labelledby` to `StepperTrigger` to name it yourself; the description is then exposed through `aria-describedby`.

The current step is marked once, with `aria-current="step"`: on its `StepperTrigger`, or on the `StepperItem` itself when the item has no trigger.

To style the current item, use `data-state="current"`. A current step that is also `completed` reports `data-state="completed"`; reach it through the marker instead:

```css
.StepperItem:is([aria-current='step'], :has([aria-current='step'])) {
  /* the current step, completed or not */
}
```

### Title

`StepperTitle` renders a `div`, so it adds nothing to the heading outline of the page. When the steps are sections of the page, pass the heading level that fits where the stepper sits:

```vue
<StepperTitle as="h3">
  Address
</StepperTitle>
```

### Step announcements

The live region announces the active step's one-based position among the rendered steps, independently of its `step` value. Use `announce` to translate or replace the message:

```vue
<StepperRoot :announce="(step, total) => `Étape ${step} sur ${total}`">
  <!-- Stepper items -->
</StepperRoot>
```

Set `:announce="false"` when your application provides its own live announcement. No message is announced when the active value does not match a rendered step.

### Keyboard Interactions

<KeyboardTable
  :data="[
    {
      keys: ['Tab'],
      description: '<span> When focus moves onto the steps, focuses the first step .</span>',
    },
    {
      keys: ['ArrowDown'],
      description: '<span> Moves focus to the next step depending on <Code>orientation</Code>.</span>',
    },
    {
      keys: ['ArrowRight'],
      description: '<span> Moves focus to the next step depending on <Code>orientation</Code> .</span>',
    },
    {
      keys: ['ArrowUp'],
      description: '<span> Moves focus to the previous step depending on <Code>orientation</Code> .</span>',
    },
    {
      keys: ['ArrowLeft'],
      description: '<span> Moves focus to the previous step depending on <Code>orientation</Code> .</span>',
    },
    {
    keys: ['Enter', 'Space'],
    description: '<span>Selects the focused step.</span>',
    },
  ]"
/>

In a right-to-left layout (`dir="rtl"` on `StepperRoot`, or on a [`ConfigProvider`](/docs/utilities/config-provider)), a horizontal stepper's `ArrowLeft` moves to the next step trigger and `ArrowRight` to the previous one. A vertical stepper uses `ArrowUp` and `ArrowDown` in either direction. See [Internationalization](/docs/guides/i18n#what-changes-in-rtl).

## Headless composable

`useStepper` holds the current step (`modelValue`, `goToStep()`, `nextStep()`, `prevStep()`, `isNextDisabled`, `isPrevDisabled`) with `linear` gating, and the `root` [part surface](/docs/guides/composables#part-surfaces) with `getItem(step)` for each step's state (`completed`, `current` or `upcoming`). It registers watchers, so call it inside `setup()`. The composable is experimental; see [Headless composables](/docs/guides/composables).
