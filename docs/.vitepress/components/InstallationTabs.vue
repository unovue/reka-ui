<script setup lang="ts">
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from 'reka-ui'
import { PACKAGE_MANAGERS } from '../plugins/InstallationTabs'
import { store } from '../store'
</script>

<template>
  <TabsRoot
    v-model="store.packageManager"
    class="bg-code border border-[hsl(150_5%_16%)] rounded-2xl overflow-hidden"
  >
    <div class="bg-code border-b border-[hsl(150_5%_16%)] flex pr-2">
      <div class="flex justify-between items-center w-full text-[13px]">
        <TabsList class="flex">
          <TabsTrigger
            v-for="(pkg, index) in PACKAGE_MANAGERS"
            :key="index"
            :value="pkg"
            tabindex="-1"
            class="text-white/70 py-2.5 px-4 data-[state=checked]:shadow-[0_1px_0_#10b981] data-[state=checked]:font-medium data-[state=checked]:text-white hover:text-white"
          >
            {{ pkg }}
          </TabsTrigger>
        </TabsList>
      </div>
    </div>

    <div
      class="[&_>div]:!m-0 custom [&_pre]:rounded-t-none [&_pre]:border-none"
    >
      <TabsContent
        v-for="pkg in PACKAGE_MANAGERS"
        :key="pkg"
        tabindex="-1"
        :value="pkg"
        as-child
      >
        <slot :name="pkg" />
      </TabsContent>
    </div>
  </TabsRoot>
</template>
