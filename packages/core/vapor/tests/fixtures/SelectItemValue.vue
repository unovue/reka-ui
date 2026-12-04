<script setup vapor lang="ts">
import { SelectContent, SelectItem, SelectItemText, SelectPortal, SelectRoot, SelectTrigger, SelectValue, SelectViewport } from '#reka'
import { ref } from 'vue'

// An open item whose `value` and `disabled` change: its text registers again.
const model = ref('z')
const itemValue = ref('y')
const itemDisabled = ref(false)
defineExpose({
  setValue: (value: string) => itemValue.value = value,
  setDisabled: (disabled: boolean) => itemDisabled.value = disabled,
})
</script>

<template>
  <form
    id="form"
    @submit.prevent
  >
    <SelectRoot
      v-model="model"
      name="pick"
      :default-open="true"
    >
      <SelectTrigger id="trigger">
        <SelectValue
          id="value"
          placeholder="Pick"
        />
      </SelectTrigger>
      <SelectPortal>
        <SelectContent id="content">
          <SelectViewport>
            <SelectItem value="a">
              <SelectItemText>Alpha</SelectItemText>
            </SelectItem>
            <SelectItem
              :value="itemValue"
              :disabled="itemDisabled"
            >
              <SelectItemText>Zed</SelectItemText>
            </SelectItem>
          </SelectViewport>
        </SelectContent>
      </SelectPortal>
    </SelectRoot>
  </form>
</template>
