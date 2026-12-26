<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from 'reka-ui'
import { ref, watch } from 'vue'
import CodeSandbox from '../../components/CodeSandbox.vue'
import Stackblitz from '../../components/Stackblitz.vue'

const props = withDefaults(
  defineProps<{
    overflow?: boolean
    folder?: string
    files?: string[]
    cssFramework?: string
    type?: 'demo' | 'example'
  }>(),
  { folder: '', files: () => [] },
)

const view = ref('preview')
const views = [
  { value: 'preview', label: 'Preview', icon: 'lucide:eye' },
  { value: 'code', label: 'Code', icon: 'lucide:code' },
]
const sources = ref<Record<string, string>>({})

watch(() => props.cssFramework, () => {
  sources.value = {} // reset sources everytime the value changes
  props.files?.forEach((file) => {
    const [folder, fileName] = file.split('/')
    const extension = file.split('.').pop()

    if (props.type === 'demo') {
      import(`../../components/demo/${props.folder}/${folder}/${fileName.replace(`.${extension}`, '')}.${extension}?raw`).then(
        res => (sources.value[fileName] = res.default),
      )
    }
    else {
      import(`../../components/examples/${props.folder}/${file.replace(`.${extension}`, '')}.${extension}?raw`).then(
        res => (sources.value[file] = res.default),
      )
    }
  })
}, { immediate: true })
</script>

<template>
  <TabsRoot
    v-model="view"
    class="relative my-6 text-sm"
  >
    <div class="not-prose mb-2 flex items-center justify-between gap-2">
      <TabsList
        aria-label="Demo"
        class="flex gap-0.5 rounded-xl bg-card p-1"
      >
        <TabsTrigger
          v-for="tab in views"
          :key="tab.value"
          :value="tab.value"
          class="flex h-8 items-center gap-2 rounded-lg px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground data-[state=checked]:bg-background data-[state=checked]:text-foreground"
        >
          <Icon :icon="tab.icon" />
          {{ tab.label }}
        </TabsTrigger>
      </TabsList>

      <div
        v-if="folder"
        class="hidden items-center gap-0.5 rounded-xl bg-card p-0.5 sm:flex"
      >
        <Stackblitz
          :name="folder"
          :files="files"
          :sources="sources"
        />
        <CodeSandbox
          :name="folder"
          :files="files"
          :sources="sources"
        />
      </div>
    </div>

    <TabsContent
      value="preview"
      class="not-prose flex min-h-[400px] w-full items-center justify-center rounded-2xl border border-muted bg-card p-4 text-black"
      :class="{ 'overflow-x-auto': overflow }"
    >
      <div class="custom-justify-center flex w-full max-w-[700px] items-center py-12 sm:py-20">
        <slot />
      </div>
    </TabsContent>

    <TabsContent value="code">
      <slot name="codeSlot" />
    </TabsContent>
  </TabsRoot>
</template>

<style scoped>
:deep(li) {
  margin-top: 0 !important;
}

:deep(h3) {
  margin: 0px !important;
  font-weight: unset !important;
}

:deep(pre) {
  z-index: 0 !important;
}
</style>
