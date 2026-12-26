<script setup lang="ts">
import type { DefaultTheme } from 'vitepress'
import { Icon } from '@iconify/vue'
import { ConfigProvider } from 'reka-ui'
import { useData } from 'vitepress'
import { computed } from 'vue'
import AccordionDemo from '../../components/demo/Accordion/tailwind/index.vue'
import CalendarDemo from '../../components/demo/Calendar/tailwind/index.vue'
import CheckboxDemo from '../../components/demo/Checkbox/tailwind/index.vue'
import ColorAreaDemo from '../../components/demo/ColorArea/tailwind/index.vue'
import ColorFieldDemo from '../../components/demo/ColorField/tailwind/index.vue'
import NumberFieldDemo from '../../components/demo/NumberField/tailwind/index.vue'
import PinInputDemo from '../../components/demo/PinInput/tailwind/index.vue'
import ProgressDemo from '../../components/demo/Progress/tailwind/index.vue'
import RadioGroupDemo from '../../components/demo/RadioGroup/tailwind/index.vue'
import RangeCalendarDemo from '../../components/demo/RangeCalendar/tailwind/index.vue'
import SelectDemo from '../../components/demo/Select/tailwind/index.vue'
import SliderDemo from '../../components/demo/Slider/tailwind/index.vue'
import SwitchDemo from '../../components/demo/Switch/tailwind/index.vue'
import TimeRangeFieldDemo from '../../components/demo/TimeRangeField/tailwind/index.vue'
import TreeDemo from '../../components/demo/Tree/tailwind/index.vue'
import { useDocSections } from '../composables/sections'
import { discord, github, openCollective, releases, sponsor } from '../meta'
import HomeTile from './HomeTile.vue'
import InstallCommand from './InstallCommand.vue'
import Sponsors from './Sponsors.vue'

const { theme } = useData<DefaultTheme.Config>()
const { sections } = useDocSections()
const componentCount = computed(() => sections.value.find(section => section.text === 'Components')?.items.reduce((sum, group) => sum + (group.items?.length ?? 0), 0))

const selectKeys = [
  { keys: ['Space', 'Enter'], action: 'Opens the list' },
  { keys: ['↑', '↓'], action: 'Moves between items' },
  { keys: ['A–Z'], action: 'Jumps to the item you type' },
  { keys: ['Esc'], action: 'Closes and returns focus to the trigger' },
]

const news = [
  { title: 'Headless composables', text: 'Every stateful component is a public useX() you can render yourself.', href: '/docs/guides/composables', icon: 'lucide:blocks' },
  { title: 'Forms and validation', text: 'Field and Form wire labels, errors and submission to any control.', href: '/docs/guides/forms', icon: 'lucide:text-cursor-input' },
  { title: 'Change details', text: 'Each update says why it happened, and can be cancelled.', href: '/docs/guides/controlled-state#change-details', icon: 'lucide:undo-2' },
  { title: 'One calendar', text: 'Days, months and years in the same component, on native Temporal dates.', href: '/docs/components/calendar', icon: 'lucide:calendar-days' },
  { title: 'Per-component imports', text: 'Load only reka-ui/dialog, or keep importing from the root.', href: '/docs/overview/installation#importing-components', icon: 'lucide:package' },
  { title: 'Vapor Mode', text: 'The same parts without the virtual DOM. Experimental.', href: '/docs/guides/vapor', icon: 'lucide:wind' },
]

const stats = [
  { value: '15M+', label: 'npm downloads a month' },
  { value: '7k', label: 'GitHub stars' },
  { value: '320+', label: 'contributors' },
]

const footer = [
  { title: 'Docs', links: [
    { text: 'Getting started', href: '/docs/overview/getting-started' },
    { text: 'Guides', href: '/docs/guides/styling' },
    { text: 'Migration to v3', href: '/docs/guides/migration-v3' },
  ] },
  { title: 'Explore', links: [
    { text: 'Components', href: '/docs/components/' },
    { text: 'Examples', href: '/examples' },
    { text: 'Showcase', href: '/showcase' },
  ] },
  { title: 'Project', links: [
    { text: 'GitHub', href: github },
    { text: 'Releases', href: releases },
    { text: 'Discord', href: discord },
  ] },
]
</script>

<template>
  <div class="mx-auto max-w-[1440px] px-4 md:px-6">
    <section class="flex flex-col items-center pb-14 pt-14 text-center md:pb-20 md:pt-20">
      <a
        href="/docs/overview/releases#v3-0-alpha"
        class="group inline-flex items-center gap-2.5 rounded-xl bg-card py-1 pl-1 pr-3 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <span class="rounded-lg bg-primary px-2 py-1 leading-none text-primary-foreground">v3 alpha</span>
        See what’s new
        <Icon
          icon="lucide:arrow-right"
          class="transition-transform group-hover:translate-x-0.5"
        />
      </a>
      <h1 class="mt-6 max-w-[13ch] text-balance text-5xl font-semibold leading-[1.02] tracking-[-0.045em] sm:text-6xl md:text-7xl">
        Craft accessible web apps with Vue
      </h1>
      <p class="mt-6 max-w-[34rem] text-pretty text-lg text-muted-foreground">
        {{ componentCount }} unstyled components that handle focus, keyboard and ARIA, so your design system only has to handle design.
      </p>
      <div class="mt-8 flex flex-wrap items-center justify-center gap-2">
        <a
          href="/docs/components/"
          class="group inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Browse components
          <Icon
            icon="lucide:arrow-right"
            class="transition-transform group-hover:translate-x-0.5"
          />
        </a>
        <InstallCommand />
      </div>
    </section>

    <section
      aria-label="Live components"
      class="relative overflow-hidden rounded-3xl border border-muted p-3"
    >
      <img
        class="pointer-events-none absolute left-1/2 top-0 h-full w-[90rem] max-w-none -translate-x-1/2 object-cover opacity-80"
        src="/new-bg.png"
        alt=""
      >
      <div class="relative grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div class="flex flex-col gap-3">
          <HomeTile
            title="Calendar"
            href="/docs/components/calendar"
          >
            <CalendarDemo />
          </HomeTile>
          <HomeTile
            title="Switch"
            href="/docs/components/switch"
          >
            <SwitchDemo />
          </HomeTile>
          <HomeTile
            title="Slider"
            href="/docs/components/slider"
          >
            <SliderDemo />
          </HomeTile>
        </div>
        <div class="flex flex-col gap-3">
          <HomeTile
            title="Color Area"
            href="/docs/components/color-area"
          >
            <ColorAreaDemo />
          </HomeTile>
          <HomeTile
            title="Number Field"
            href="/docs/components/number-field"
          >
            <NumberFieldDemo />
          </HomeTile>
          <HomeTile
            title="Progress"
            href="/docs/components/progress"
          >
            <ProgressDemo />
          </HomeTile>
        </div>
        <div class="flex flex-col gap-3 max-sm:hidden">
          <HomeTile
            title="Accordion"
            href="/docs/components/accordion"
          >
            <AccordionDemo />
          </HomeTile>
          <HomeTile
            title="Pin Input"
            href="/docs/components/pin-input"
          >
            <PinInputDemo />
          </HomeTile>
          <HomeTile
            title="Checkbox"
            href="/docs/components/checkbox"
          >
            <CheckboxDemo />
          </HomeTile>
          <HomeTile
            title="Radio Group"
            href="/docs/components/radio-group"
          >
            <RadioGroupDemo />
          </HomeTile>
        </div>
        <div class="flex flex-col gap-3 max-sm:hidden">
          <HomeTile
            title="Tree"
            href="/docs/components/tree"
          >
            <TreeDemo />
          </HomeTile>
          <HomeTile
            title="Color Field"
            href="/docs/components/color-field"
          >
            <ColorFieldDemo />
          </HomeTile>
          <HomeTile
            title="Time Range Field"
            href="/docs/components/time-range-field"
          >
            <TimeRangeFieldDemo />
          </HomeTile>
        </div>
      </div>
    </section>

    <section class="pt-24 md:pt-32">
      <h2 class="max-w-[18ch] text-balance text-3xl font-semibold tracking-[-0.035em] md:text-5xl">
        The hard parts are already done
      </h2>

      <div class="mt-10 grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div class="grid gap-8 min-w-0 rounded-3xl bg-card p-6 md:grid-cols-2 md:p-8 lg:col-span-7">
          <div class="flex flex-col">
            <h3 class="text-lg font-semibold tracking-tight">
              Accessible by default
            </h3>
            <p class="mt-2 text-sm leading-6 text-muted-foreground">
              Components follow the WAI-ARIA patterns. Try this Select with only your keyboard.
            </p>
            <dl class="mt-6 space-y-3 text-sm">
              <div
                v-for="row in selectKeys"
                :key="row.action"
                class="flex items-baseline gap-3"
              >
                <dt class="flex w-28 shrink-0 gap-1">
                  <kbd
                    v-for="key in row.keys"
                    :key="key"
                    class="bg-background text-xs leading-5"
                  >{{ key }}</kbd>
                </dt>
                <dd class="text-muted-foreground">
                  {{ row.action }}
                </dd>
              </div>
            </dl>
          </div>
          <div class="flex min-h-56 items-center justify-center rounded-2xl bg-background text-sm text-black">
            <SelectDemo />
          </div>
        </div>

        <div class="flex flex-col min-w-0 rounded-3xl bg-card p-6 md:p-8 lg:col-span-5">
          <h3 class="text-lg font-semibold tracking-tight">
            Styled by you
          </h3>
          <p class="mt-2 text-sm leading-6 text-muted-foreground">
            No CSS ships with the parts. State is exposed as data attributes, so Tailwind, plain CSS or anything else can target it.
          </p>
          <pre class="mt-6 grow overflow-x-auto rounded-2xl bg-[hsl(150_9%_5.5%)] p-5 font-mono text-[13px] leading-6 text-[#e1e4e8]"><code><span class="text-[#85e89d]">&lt;SwitchRoot</span>
  <span class="text-[#b392f0]">v-model</span>=<span class="text-[#9ecbff]">"enabled"</span>
  <span class="text-[#b392f0]">class</span>=<span class="text-[#9ecbff]">"h-6 w-10 rounded-full
    data-[state=checked]:bg-green-500"</span>
<span class="text-[#85e89d]">&gt;</span>
  <span class="text-[#85e89d]">&lt;SwitchThumb</span> <span class="text-[#b392f0]">class</span>=<span class="text-[#9ecbff]">"thumb"</span> <span class="text-[#85e89d]">/&gt;</span>
<span class="text-[#85e89d]">&lt;/SwitchRoot&gt;</span></code></pre>
        </div>

        <div class="flex flex-col min-w-0 rounded-3xl bg-card p-6 md:p-8 lg:col-span-5">
          <h3 class="text-lg font-semibold tracking-tight">
            Ready for every locale
          </h3>
          <p class="mt-2 text-sm leading-6 text-muted-foreground">
            Right-to-left layout, numerals and week starts follow one <a
              href="/docs/guides/i18n"
              class="font-medium text-foreground underline decoration-primary underline-offset-4"
            >ConfigProvider</a>. This calendar is set to Arabic.
          </p>
          <div
            dir="rtl"
            lang="ar"
            class="mt-6 flex grow items-center justify-center rounded-2xl bg-background p-1 text-sm sm:p-4 text-black"
          >
            <ConfigProvider
              dir="rtl"
              locale="ar-EG"
            >
              <RangeCalendarDemo />
            </ConfigProvider>
          </div>
        </div>

        <div class="min-w-0 rounded-3xl bg-card p-6 md:p-8 lg:col-span-7">
          <div class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
            <h3 class="text-lg font-semibold tracking-tight">
              New in v3
            </h3>
            <a
              href="/docs/guides/migration-v3"
              class="text-sm font-medium text-primary hover:underline"
            >Migrate from v2</a>
          </div>
          <ul class="mt-4 grid gap-1 sm:grid-cols-2">
            <li
              v-for="item in news"
              :key="item.title"
            >
              <a
                :href="item.href"
                class="block h-full rounded-2xl p-4 transition-colors hover:bg-background"
              >
                <Icon
                  :icon="item.icon"
                  class="text-lg text-primary"
                />
                <span class="mt-3 block text-sm font-medium">{{ item.title }}</span>
                <span class="mt-1 block text-sm leading-6 text-muted-foreground">{{ item.text }}</span>
              </a>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <section class="pt-24 md:pt-32">
      <div class="flex flex-col justify-between gap-10 lg:flex-row lg:items-end">
        <div>
          <h2 class="max-w-[18ch] text-balance text-3xl font-semibold tracking-[-0.035em] md:text-5xl">
            Open source, funded by its users
          </h2>
          <div class="mt-6 flex flex-wrap gap-2">
            <a
              :href="openCollective"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex h-10 items-center gap-2 rounded-xl bg-card px-4 text-sm font-medium transition-colors hover:bg-muted"
            >
              <Icon icon="lucide:building-2" />
              Sponsor as a company
            </a>
            <a
              :href="sponsor"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex h-10 items-center gap-2 rounded-xl bg-card px-4 text-sm font-medium transition-colors hover:bg-muted"
            >
              <Icon
                icon="mdi:heart"
                class="text-pink-500"
              />
              Sponsor on GitHub
            </a>
          </div>
        </div>
        <dl class="flex flex-wrap gap-x-12 gap-y-6">
          <div
            v-for="stat in stats"
            :key="stat.label"
            class="flex flex-col-reverse"
          >
            <dt class="mt-1 text-sm text-muted-foreground">
              {{ stat.label }}
            </dt>
            <dd class="text-3xl font-semibold tracking-[-0.035em] md:text-4xl">
              {{ stat.value }}
            </dd>
          </div>
        </dl>
      </div>
      <Sponsors class="mt-12" />
    </section>

    <footer class="mt-24 border-t border-muted pb-10 pt-12 md:mt-32">
      <div class="grid grid-cols-2 gap-10 md:grid-cols-4">
        <div class="max-md:col-span-2">
          <a
            href="/"
            class="inline-flex items-center gap-2"
          >
            <img
              class="w-7"
              alt=""
              :src="theme.logo as string"
            >
            <span class="text-lg font-semibold tracking-tight">Reka UI</span>
          </a>
          <p class="mt-3 max-w-[16rem] text-sm leading-6 text-muted-foreground">
            Unstyled, accessible components for Vue.
          </p>
        </div>
        <div
          v-for="column in footer"
          :key="column.title"
          class="text-sm"
        >
          <h2 class="font-medium">
            {{ column.title }}
          </h2>
          <ul class="mt-3 space-y-2">
            <li
              v-for="link in column.links"
              :key="link.text"
            >
              <a
                :href="link.href"
                class="text-muted-foreground transition-colors hover:text-foreground"
              >{{ link.text }}</a>
            </li>
          </ul>
        </div>
      </div>
      <p class="mt-12 text-sm text-muted-foreground">
        MIT licensed. Made by <a
          href="https://github.com/unovue"
          class="text-foreground hover:underline"
        >unovue</a> and contributors.
      </p>
    </footer>
  </div>
</template>
