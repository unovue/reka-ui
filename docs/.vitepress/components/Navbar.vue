<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger, Separator } from 'reka-ui'
import { useData, useRoute } from 'vitepress'
import { computed, ref, toRefs, watch } from 'vue'
import DropdownMenu from '../components/DropdownMenu.vue'
import ThemeToggle from '../components/ThemeToggle.vue'
import { discord, github, sponsor } from '../meta'
import SearchTrigger from './SearchTrigger.vue'

interface NavItem {
  text: string
  link?: string
  /** Pattern of the paths the item covers. */
  match?: string
  items?: { text: string, link?: string }[]
}

const { path } = toRefs(useRoute())
const { theme } = useData()

const isPopoverOpen = ref(false)

const links = computed(() => (theme.value.nav as NavItem[]).filter(nav => nav.link))
const menus = computed(() => (theme.value.nav as NavItem[]).filter(nav => nav.items) as { text: string, items: { text: string, link?: string }[] }[])

function isCurrent(nav: NavItem) {
  return !!nav.match && new RegExp(nav.match).test(path.value)
}

const iconLinks = [
  { label: 'Sponsor', icon: 'mdi:heart', link: sponsor, class: 'text-pink-500' },
  { label: 'Discord', icon: 'simple-icons:discord', link: discord, class: 'text-muted-foreground hover:text-foreground' },
  { label: 'GitHub', icon: 'simple-icons:github', link: github, class: 'text-muted-foreground hover:text-foreground' },
]

watch(path, () => {
  isPopoverOpen.value = false
})
</script>

<template>
  <nav
    aria-label="Main"
    class="hidden items-center gap-1 lg:flex"
  >
    <a
      v-for="nav in links"
      :key="nav.text"
      :href="nav.link"
      :aria-current="isCurrent(nav) ? 'true' : undefined"
      class="inline-flex h-9 items-center rounded-xl px-3 text-sm font-medium transition-colors"
      :class="isCurrent(nav) ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground'"
    >
      {{ nav.text }}
    </a>
  </nav>

  <div class="ml-auto flex items-center gap-1 lg:gap-2">
    <SearchTrigger />
    <div class="hidden items-center gap-1 lg:flex">
      <DropdownMenu
        v-for="nav in menus"
        :key="nav.text"
        :label="nav.text"
        :items="nav.items"
      />
      <ThemeToggle class="mx-2" />
      <a
        v-for="link in iconLinks"
        :key="link.link"
        :href="link.link"
        :aria-label="link.label"
        target="_blank"
        rel="noopener noreferrer"
        class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg transition-colors hover:bg-card"
        :class="link.class"
      >
        <Icon :icon="link.icon" />
      </a>
    </div>
  </div>

  <div class="lg:hidden">
    <DropdownMenuRoot v-model:open="isPopoverOpen">
      <DropdownMenuTrigger
        aria-label="Navigation menu"
        class="flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground"
      >
        <Icon
          icon="lucide:ellipsis"
          class="text-lg"
        />
      </DropdownMenuTrigger>

      <DropdownMenuPortal>
        <DropdownMenuContent
          side="bottom"
          :side-offset="5"
          align="end"
          class="rounded-xl z-10 p-2 w-[180px] bg-card border border-muted shadow-[0_10px_38px_-10px_hsla(206,22%,7%,.35),0_10px_20px_-15px_hsla(206,22%,7%,.2)] focus:shadow-[0_10px_38px_-10px_hsla(206,22%,7%,.35),0_10px_20px_-15px_hsla(206,22%,7%,.2),0_0_0_2px_theme(colors.green7)] will-change-[transform,opacity] data-[state=open]:data-[side=bottom]:animate-slideUpAndFade"
        >
          <nav class="flex flex-col">
            <template
              v-for="nav in theme.nav"
              :key="nav.text"
            >
              <DropdownMenuItem
                v-if="nav.link"
                as="a"
                :href="nav.link"
                class="p-2 text-sm font-semibold text-muted-foreground hover:text-primary hover:bg-primary/10 rounded h-full inline-flex items-center"
              >
                {{ nav.text }}
              </DropdownMenuItem>

              <DropdownMenuSub v-else-if="nav.items">
                <DropdownMenuSubTrigger class="w-full justify-between p-2 text-sm font-semibold text-muted-foreground hover:text-primary hover:bg-primary/10 rounded h-full inline-flex items-center">
                  <span>{{ nav.text }}</span>
                  <Icon
                    icon="lucide:chevron-down"
                    class="ml-1 text-lg"
                  />
                </DropdownMenuSubTrigger>

                <DropdownMenuPortal>
                  <DropdownMenuSubContent class="rounded-xl z-10 p-2 w-[180px] bg-card border border-muted shadow-[0_10px_38px_-10px_hsla(206,22%,7%,.35),0_10px_20px_-15px_hsla(206,22%,7%,.2)] focus:shadow-[0_10px_38px_-10px_hsla(206,22%,7%,.35),0_10px_20px_-15px_hsla(206,22%,7%,.2),0_0_0_2px_theme(colors.green7)] will-change-[transform,opacity] data-[state=open]:data-[side=bottom]:animate-slideUpAndFade">
                    <DropdownMenuItem
                      v-for="item in nav.items"
                      :key="item.text"
                      class="w-full p-2 text-sm font-semibold text-muted-foreground hover:text-primary hover:bg-primary/10 rounded h-full inline-flex items-center"
                    >
                      <a
                        v-if="item.link"
                        :href="item.link"
                        target="_blank"
                        class="w-full flex items-center justify-between"
                      >
                        <span>{{ item.text }}</span>
                        <Icon
                          icon="lucide:arrow-up-right"
                          class="ml-2 text-base"
                        />

                      </a>
                      <div v-else>
                        {{ item.text }}
                      </div>
                    </DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuPortal>
              </DropdownMenuSub>
            </template>

            <Separator
              class="bg-muted h-px w-full my-2"
              decorative
              orientation="horizontal"
            />

            <div class="flex items-center text-sm justify-between px-2">
              <label
                for="theme-toggle"
                class="font-semibold text-muted-foreground"
              >Appearance</label>
              <DropdownMenuItem
                as-child
                @select.prevent
              >
                <ThemeToggle />
              </DropdownMenuItem>
            </div>

            <Separator
              class="bg-muted h-px w-full my-2"
              decorative
              orientation="horizontal"
            />

            <DropdownMenuItem
              as="a"
              :href="sponsor"
              target="_blank"
              aria-label="Sponsor"
              class="w-9 h-9 text-white bg-pink-500 hover:bg-pink-600 rounded inline-flex items-center justify-center"
            >
              <Icon
                icon="lucide:heart"
                class="text-base"
              />
            </DropdownMenuItem>

            <Separator
              class="bg-muted h-px w-full my-2"
              decorative
              orientation="horizontal"
            />

            <div class="flex items-center gap-2 px-2">
              <DropdownMenuItem
                v-for="link in theme.socialLinks"
                :key="link.link"
                as="a"
                :href="link.link"
                :aria-label="link.icon"
                target="_blank"
                class="w-9 h-9 bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted flex items-center justify-center rounded-lg text-xl"
              >
                <Icon :icon="`simple-icons:${link.icon}`" />
              </DropdownMenuItem>
            </div>
          </nav>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>
  </div>
</template>
