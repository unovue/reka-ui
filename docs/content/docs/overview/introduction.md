---
title: Introduction
description: An open-source UI component library for building high-quality, accessible design systems and web apps using Vue.
---

<script setup>
import Contributors from '../../../.vitepress/components/Contributors.vue'
</script>

# Introduction

<Description>

An open-source UI component library for building high-quality, accessible
design systems and web apps using <a href="https://vuejs.org" target="_blank" rel="noopener noreferrer">Vue.js</a>.

</Description>

<Callout type="warning" title="You are reading the v3 docs">

Reka UI v3 is in alpha: APIs can still change before the stable release. For production, stay on v2 (`npm install reka-ui`), documented in the [v2 docs](https://github.com/unovue/reka-ui/tree/v2/docs/content/docs).

</Callout>

## What's new in v3

- **[Headless composables](../guides/composables)**: every stateful component is also a public `useX()` you can render yourself.
- **[Forms](../guides/forms)**: `Field` and `Form` connect labels, descriptions, errors and submission to every form control.
- **[Change details](../guides/controlled-state#change-details)**: updates say why they happened, and can be cancelled.
- **[One calendar](../components/calendar)**: days, months and years in the same component, built on Temporal.
- **[Per-component imports](./installation#importing-components)**: load `reka-ui/dialog` alone, or keep importing from the root.
- **[Vapor Mode](../guides/vapor)** and **[custom elements](../guides/custom-elements)**: early support for both.

Read the [release notes](./releases#v3-0-alpha), or follow the [migration guide](../guides/migration-v3) to move from v2.

## About the name

**Reka** (pronounced `/ree·kuh/`) means "design" in [Malay](https://translate.google.com/?hl=en&sl=ms&tl=en&text=reka&op=translate), and also evokes "Eureka." The project was called [Radix Vue](https://www.radix-vue.com/) until v2. If you are still on it, see [Migration from Radix Vue](../guides/migration).

## Our Principles

### Accessibility-First

Accessibility is at the heart of Reka UI. Our components align with [WAI-ARIA design patterns](https://www.w3.org/TR/wai-aria-practices-1.2) to ensure that all users, regardless of abilities, can interact with your UI effectively. We handle intricate accessibility details like aria attributes, keyboard navigation, and focus management to simplify the developer's work.

### Customizable & Unstyled

Reka UI components come unstyled, providing developers the freedom to style them however they choose, using any CSS solution (vanilla CSS, preprocessors, or CSS-in-JS libraries). Our open component architecture allows you to wrap, extend, or modify each component as needed. Explore more in our [styling guide](../guides/styling).

### Open & Modular

Our components are designed to be open and adaptable, allowing you to customize each element to fit your needs. Whether adding event listeners, props, or refs, Reka UI provides granular access to each component's inner workings.

### Flexible State Management

Reka UI components are, by default, uncontrolled but can also be fully controlled when needed. This approach allows developers to decide on the level of state management required, offering a balance between flexibility and ease of use.

### Developer-Centric Experience

We prioritize developer experience by maintaining a consistent and predictable API. Reka UI is fully-typed and structured with simplicity in mind, ensuring that components are easy to use and integrate. Our `asChild` prop allows full control over rendered elements, enhancing flexibility.

### Performance & Tree-Shaking

Our library is designed with performance in mind. All components ship in a single ESM package, so installation is straightforward and unused components are tree-shaken out of your bundle.

<Callout type="tip">

Reka UI is inspired by the principles and goals of [Radix UI](https://www.radix-ui.com/), sharing a commitment to accessibility, customization, and developer-friendly design.

</Callout>

---

## Built by Vue lovers 💚

<Contributors />

## Credits

All credits go to these open-source works and resources

- Radix UI - https://radix-ui.com
- React Aria - https://react-spectrum.adobe.com/react-aria
- Floating UI - https://floating-ui.com
- VueUse - https://vueuse.org
- HeadlessUI - https://headlessui.com
- Ariakit - https://ariakit.org/
