<script setup lang="ts">
import type { Sponsor } from '../functions/sponsors.data'
import { data } from '../functions/sponsors.data'

const PAST = 'Past Sponsors'
const current = data.tiers.filter(tier => tier.title !== PAST)
const past = data.tiers.find(tier => tier.title === PAST)

/** The avatars are all in one image: show the part of it that holds this one. */
function getAvatarStyle(sponsor: Sponsor, size: number) {
  const scale = size / sponsor.size
  return {
    width: `${size}px`,
    height: `${size}px`,
    backgroundImage: 'url(/sponsors.svg)',
    backgroundSize: `${data.width * scale}px auto`,
    backgroundPosition: `${-sponsor.x * scale}px ${-sponsor.y * scale}px`,
  }
}
</script>

<template>
  <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
    <section
      v-for="tier in current"
      :key="tier.title"
      class="rounded-3xl bg-card p-6"
      :class="{ 'sm:col-span-2': tier.sponsors.length > 2 }"
    >
      <h3 class="text-sm font-medium text-muted-foreground">
        {{ tier.title }}
      </h3>
      <ul class="mt-4 flex min-h-12 flex-wrap items-center gap-3">
        <li
          v-for="sponsor in tier.sponsors"
          :key="sponsor.link"
        >
          <a
            :href="sponsor.link"
            :aria-label="sponsor.name"
            :title="sponsor.name"
            target="_blank"
            rel="noopener noreferrer"
            class="flex items-center gap-3 rounded-full font-medium transition-opacity hover:opacity-80"
          >
            <span
              class="block shrink-0 bg-no-repeat"
              :style="getAvatarStyle(sponsor, tier.sponsors.length > 2 ? 44 : 48)"
            />
            <template v-if="tier.sponsors.length <= 2">{{ sponsor.name }}</template>
          </a>
        </li>
      </ul>
    </section>

    <section
      v-if="past"
      class="rounded-3xl bg-card p-6 sm:col-span-2 lg:col-span-4"
    >
      <h3 class="text-sm font-medium text-muted-foreground">
        {{ past.title }}
      </h3>
      <ul class="mt-4 flex flex-wrap gap-2.5">
        <li
          v-for="sponsor in past.sponsors"
          :key="sponsor.link"
        >
          <a
            :href="sponsor.link"
            :aria-label="sponsor.name"
            :title="sponsor.name"
            target="_blank"
            rel="noopener noreferrer"
            class="block transition-opacity hover:opacity-80"
          >
            <span
              class="block bg-no-repeat"
              :style="getAvatarStyle(sponsor, 32)"
            />
          </a>
        </li>
      </ul>
    </section>
  </div>
</template>
