<script lang="ts">
import type { DateValue } from '@/date'
import type { DateRangeFieldChangeReason, DateRangeType } from '@/DateRangeField'
import type { PrimitiveHTMLAttributes } from '@/Primitive'
import type { ChangeEventDetails } from '@/shared'
import type { DateRange, SegmentPart } from '@/shared/date'
import { DateRangeFieldRoot } from '@/DateRangeField'
import { injectDateRangePickerRootContext } from './DateRangePickerRoot.vue'

/** Type-only: the attributes fall through to the root it renders. */
interface DateRangePickerFieldProps extends /* @vue-ignore */ PrimitiveHTMLAttributes {}
</script>

<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import { useForwardElement } from '@/shared'
import { injectFormResetDefault } from '@/shared/formReset'

defineProps<DateRangePickerFieldProps>()

defineSlots<{
  default?: (props: {
    /** The current date range of the field */
    modelValue: DateRange
    /** The date field segment contents */
    segments: Record<DateRangeType, { part: SegmentPart, value: string }[]>
  }) => any
}>()

const rootContext = injectDateRangePickerRootContext()
const defaultValue = injectFormResetDefault<DateRange>()

const { forwardRef, expose } = useForwardElement()
defineExpose(expose)

function setFieldRef(el: Element | ComponentPublicInstance | null) {
  rootContext.dateFieldRef.value = (el ?? undefined) as typeof rootContext.dateFieldRef.value
  forwardRef(el)
}

// The field is controlled by the picker. Its `beforeUpdate:modelValue` runs
// the picker's change, so the picker emits once with the field's reason. A
// cancel on the picker keeps the last committed range; the typed segments
// stay as they are. It also takes the picker's `defaultValue`: a native form
// reset puts the field back to it, which reaches the picker the same way.
</script>

<template>
  <DateRangeFieldRoot
    v-slot="{ segments, modelValue }"
    :ref="setFieldRef"
    :model-value="rootContext.modelValue.value"
    :default-value="defaultValue"
    :placeholder="rootContext.placeholder.value"
    v-bind="{
      id: rootContext.id.value,
      name: rootContext.name.value,
      form: rootContext.form.value,
      disabled: rootContext.disabled.value,
      minValue: rootContext.minValue.value,
      maxValue: rootContext.maxValue.value,
      readonly: rootContext.readonly.value,
      hourCycle: rootContext.hourCycle.value,
      granularity: rootContext.granularity.value,
      hideTimeZone: rootContext.hideTimeZone.value,
      locale: rootContext.locale.value,
      isDateUnavailable: rootContext.isDateUnavailable,
      required: rootContext.required.value,
      dir: rootContext.dir.value,
      step: rootContext.step.value,
      stepSnapping: rootContext.stepSnapping.value,
    }"
    @before-update:model-value="rootContext.onFieldBeforeUpdate"
    @update:placeholder="(date: DateValue, details: ChangeEventDetails<DateRangeFieldChangeReason>) => rootContext.setPlaceholder(date, details.reason, details.event)"
  >
    <slot
      :segments="segments"
      :model-value="modelValue"
    />
  </DateRangeFieldRoot>
</template>
