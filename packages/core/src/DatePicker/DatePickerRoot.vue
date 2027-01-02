<script lang="ts">
import type { ComputedRef, Ref } from 'vue'
import type { DatePickerChangeReason } from './useDatePicker'
import type { CalendarChangeReason, CalendarModelValue, CalendarRootProps } from '@/Calendar'
import type { CalendarUnit, DateValue, Matcher, WeekDayFormat, WeekStartsOn } from '@/date'
import type { DateFieldRoot, DateFieldRootProps } from '@/DateField'
import type { PopoverOpenChangeReason, PopoverRootProps } from '@/Popover'
import type { BaseChangeReason, ChangeEventDetails } from '@/shared'
import type { DateStep, Granularity, HourCycle } from '@/shared/date'
import type { Direction } from '@/shared/types'
import { createRekaContext, getElementByIdFrom, useDirection, useId, useLocale } from '@/shared'

export type DatePickerRootContext = {
  id: Ref<string | undefined>
  name: Ref<string | undefined>
  form: Ref<string | undefined>
  autocomplete: Ref<string | undefined>
  minValue: Ref<DateValue | undefined>
  maxValue: Ref<DateValue | undefined>
  hourCycle: Ref<HourCycle | undefined>
  granularity: Ref<Granularity | undefined>
  hideTimeZone: Ref<boolean>
  required: Ref<boolean>
  locale: Ref<string>
  dateFieldRef: Ref<InstanceType<typeof DateFieldRoot> | undefined>
  /** Assigning it requests a change with reason `imperative-action`; prefer `setModelValue`. */
  modelValue: Ref<DateValue | undefined>
  /** Assigning it requests a change with reason `imperative-action`; prefer `setPlaceholder`. */
  placeholder: Ref<DateValue>
  pagedNavigation: Ref<boolean>
  preventDeselect: Ref<boolean>
  weekStartsOn: Ref<WeekStartsOn>
  weekdayFormat: Ref<WeekDayFormat>
  fixedWeeks: Ref<boolean>
  numberOfMonths: Ref<number>
  disabled: Ref<boolean>
  readonly: Ref<boolean>
  isDateDisabled?: Matcher
  isDateUnavailable?: Matcher
  defaultOpen: Ref<boolean>
  open: ComputedRef<boolean>
  modal: Ref<boolean>
  /** Select `date`, or clear it when it is the current value (unless `preventDeselect`). */
  onDateChange: (date: DateValue | undefined, reason?: DatePickerChangeReason | BaseChangeReason, event?: Event) => boolean
  onPlaceholderChange: (date: DateValue, reason?: DatePickerChangeReason | BaseChangeReason, event?: Event) => boolean
  dir: Ref<Direction>
  step: Ref<DateStep | undefined>
  stepSnapping: Ref<boolean>
  closeOnSelect: Ref<boolean>
  /** The calendar view (`day` | `month` | `year`). */
  view: ComputedRef<CalendarUnit>
  maxView: Ref<CalendarUnit>
  yearsPerPage: Ref<number>
  columns: Ref<number>
  onViewChange: (view: CalendarUnit, details?: ChangeEventDetails<CalendarChangeReason>) => void
  /** Request a value change. Returns `false` when unchanged or cancelled. */
  setModelValue: (value: DateValue | undefined, reason?: DatePickerChangeReason | BaseChangeReason, event?: Event) => boolean
  setPlaceholder: (value: DateValue, reason?: DatePickerChangeReason | BaseChangeReason, event?: Event) => boolean
  /** Bound to the field's `beforeUpdate:modelValue`: runs the picker's change inside it, and cancels the field's when the picker's is cancelled. */
  onFieldBeforeUpdate: (value: DateValue | undefined, details: ChangeEventDetails<DatePickerChangeReason>) => void
  /** Bound to the calendar's `beforeUpdate:modelValue`. */
  onCalendarBeforeUpdate: (value: CalendarModelValue, details: ChangeEventDetails<CalendarChangeReason>) => void
  /** Bound to the calendar's `update:placeholder`. */
  onCalendarPlaceholderChange: (value: DateValue, details: ChangeEventDetails<CalendarChangeReason>) => void
}

/**
 * The calendar inside a DatePicker always commits days (the field edits full
 * dates), so the calendar's `granularity` is not exposed here; the drill-down
 * views are.
 */
export type DatePickerRootProps = Omit<DateFieldRootProps, 'as' | 'asChild' | 'isDateUnavailable'> & Omit<PopoverRootProps, 'handle' | 'triggerId' | 'defaultTriggerId' | 'unmountOnHide'> & Pick<CalendarRootProps, 'weekStartsOn' | 'weekdayFormat' | 'fixedWeeks' | 'numberOfMonths' | 'preventDeselect' | 'yearsPerPage' | 'columns'> & {
  /** A function that returns whether or not a date is disabled. The picker's calendar always commits days, so it is called only for day-view cells (with `'day'` as its second argument); the month and year views apply only `minValue`, `maxValue` and `disabled`. */
  isDateDisabled?: Matcher
  /** A function that returns whether or not a date is unavailable. The field marks an unavailable value invalid. The picker's calendar always commits days, so it is called there only for day-view cells (with `'day'` as its second argument); the month and year views apply only `minValue`, `maxValue` and `disabled`. */
  isDateUnavailable?: Matcher
  /** In the day view, makes the previous and next buttons move by the number of months displayed at once (`numberOfMonths`) rather than one month. The month view always pages by one year and the year view by `yearsPerPage` years. */
  pagedNavigation?: boolean
  /** The controlled view: the unit the calendar currently shows. Can be bound as `v-model:view`. */
  view?: CalendarUnit
  /** The calendar view shown when the picker opens. Defaults to `day`. */
  defaultView?: CalendarUnit
  /** The coarsest view `DatePickerViewTrigger` can switch to. */
  maxView?: CalendarUnit
  /** Whether or not to close the popover on date select */
  closeOnSelect?: boolean
}

/**
 * Why the picker's `open` state changed (#2828): the popover's reasons, plus
 * `date-select` when `closeOnSelect` closes it because the model value changed
 * (a calendar pick, or the parent writing the model while the picker is open).
 */
export type DatePickerOpenChangeReason = PopoverOpenChangeReason | 'date-select'

export type DatePickerRootEmits = {
  /** Called before the open state changes; `details.cancel()` keeps the current state. */
  'beforeUpdate:open': [value: boolean, details: ChangeEventDetails<DatePickerOpenChangeReason>]
  /** Event handler called when the open state of the popover changes. */
  'update:open': [value: boolean, details: ChangeEventDetails<DatePickerOpenChangeReason>]
  /** Event handler called after the open or close animations of the content have finished. */
  'update:openComplete': [value: boolean]
  /** Called before the value changes, from the field or the calendar; `details.cancel()` keeps the current value. */
  'beforeUpdate:modelValue': [date: DateValue | undefined, details: ChangeEventDetails<DatePickerChangeReason>]
  /** Event handler called whenever the model value changes */
  'update:modelValue': [date: DateValue | undefined, details: ChangeEventDetails<DatePickerChangeReason>]
  /** Called before the placeholder changes; `details.cancel()` keeps the current placeholder. */
  'beforeUpdate:placeholder': [date: DateValue, details: ChangeEventDetails<DatePickerChangeReason>]
  /** Event handler called whenever the placeholder value changes */
  'update:placeholder': [date: DateValue, details: ChangeEventDetails<DatePickerChangeReason>]
  /** Called before the calendar view changes; `details.cancel()` keeps the current view. */
  'beforeUpdate:view': [view: CalendarUnit, details: ChangeEventDetails<CalendarChangeReason>]
  /** Event handler called whenever the calendar view changes */
  'update:view': [view: CalendarUnit, details: ChangeEventDetails<CalendarChangeReason>]
}

export const [injectDatePickerRootContext, provideDatePickerRootContext]
  = createRekaContext<DatePickerRootContext>('DatePickerRoot')
</script>

<script setup lang="ts">
import { computed, toRefs, watch } from 'vue'
import { createPendingFieldInput } from '@/Field/pendingFieldInput'
import { injectFieldForControl } from '@/Field/useFieldBinding'
import { provideFieldFocusExtension } from '@/Field/useFieldFocusWithin'
import { providePopoverRootContext } from '@/Popover/PopoverRoot.vue'
import { providePopperRoot } from '@/Popper/PopperRootContext'
import { isEqual } from '@/shared/compare'
import { isSegmentFieldChange } from '@/shared/date/segmentField'
import { provideFormResetDefault } from '@/shared/formReset'
import { useDatePicker } from './useDatePicker'

defineOptions({
  inheritAttrs: false,
})
const props = withDefaults(defineProps<DatePickerRootProps>(), {
  defaultValue: undefined,
  defaultOpen: false,
  open: undefined,
  modal: false,
  pagedNavigation: false,
  preventDeselect: false,
  weekdayFormat: 'narrow',
  fixedWeeks: false,
  numberOfMonths: 1,
  disabled: false,
  readonly: false,
  placeholder: undefined,
  isDateDisabled: undefined,
  isDateUnavailable: undefined,
  closeOnSelect: false,
  view: undefined,
  defaultView: undefined,
  maxView: 'year',
  yearsPerPage: 12,
  columns: 4,
})
const emits = defineEmits<DatePickerRootEmits>()
const { locale: propLocale, dir: propDir } = toRefs(props)

const dir = useDirection(propDir)
const locale = useLocale(propLocale)

// The value, placeholder, open (through the composed `usePopover`) and view
// models with their `beforeUpdate:` / `update:` emits live in the composable.
// The root provides the Popover context itself instead of rendering a
// `PopoverRoot`, so `open` has one model.
// Inside a `FieldRoot`, the composed `DateFieldRoot` is the field's control and
// reports edits made in its segments. A pick in the calendar never commits through
// the field, which reads it as parent-driven; the picker reports that one as
// the user's input, deciding by reason as every control does.
// Not claimed: the composed field claims it (`null` when another control owns it).
const fieldContext = injectFieldForControl()
const pendingInput = fieldContext ? createPendingFieldInput<unknown>() : undefined

const { context, popover } = useDatePicker({
  modelValue: () => props.modelValue,
  defaultValue: props.defaultValue,
  placeholder: () => props.placeholder,
  defaultPlaceholder: props.defaultPlaceholder,
  open: () => props.open,
  defaultOpen: props.defaultOpen,
  modal: () => props.modal,
  view: () => props.view,
  defaultView: props.defaultView,
  maxView: () => props.maxView,
  closeOnSelect: () => props.closeOnSelect,
  locale,
  dir,
  id: () => props.id,
  name: () => props.name,
  form: () => props.form,
  autocomplete: () => props.autocomplete,
  required: () => props.required,
  disabled: () => props.disabled,
  readonly: () => props.readonly,
  minValue: () => props.minValue,
  maxValue: () => props.maxValue,
  granularity: () => props.granularity,
  hourCycle: () => props.hourCycle,
  hideTimeZone: () => props.hideTimeZone,
  step: () => props.step,
  stepSnapping: () => props.stepSnapping,
  isDateDisabled: computed(() => props.isDateDisabled),
  isDateUnavailable: computed(() => props.isDateUnavailable),
  weekStartsOn: () => props.weekStartsOn,
  weekdayFormat: () => props.weekdayFormat,
  fixedWeeks: () => props.fixedWeeks,
  numberOfMonths: () => props.numberOfMonths,
  pagedNavigation: () => props.pagedNavigation,
  preventDeselect: () => props.preventDeselect,
  yearsPerPage: () => props.yearsPerPage,
  columns: () => props.columns,
  baseId: useId(undefined, 'reka-popover'),
  emit: emits,
  onOpenComplete: value => emits('update:openComplete', value),
  // A segment edit commits here too (the field's `beforeUpdate:modelValue`
  // runs the picker's change); the field records and reports that one itself.
  onUpdate: pendingInput
    ? (value, details) => {
        if (!isSegmentFieldChange(details.reason))
          pendingInput.record(value, details)
      }
    : undefined,
})

if (fieldContext) {
  // After render, as the field's own watcher, so its hidden input is current.
  watch(() => context.modelValue.value, (value) => {
    const pending = pendingInput!.take()
    // Anything but a recorded calendar pick (a segment edit, a programmatic
    // or parent-driven change): the field reports it itself.
    if (pending && isEqual(pending.value, value))
      fieldContext.handleControlInput({ value })
  }, { flush: 'post' })

  // The trigger and the (portaled) calendar are part of the field's control:
  // focus moving into them from the segments doesn't touch the field.
  provideFieldFocusExtension({
    elements: () => {
      const fieldElement = (context.dateFieldRef.value as { $el?: Node } | undefined)?.$el
      return [popover.context.triggerElement.value, getElementByIdFrom(fieldElement, popover.context.contentId)]
    },
    open: () => popover.context.open.value,
  })
}

providePopoverRootContext(popover.context)
provideDatePickerRootContext(context)
// The field goes back to it on a native reset of the owning form.
provideFormResetDefault(props.defaultValue)

providePopperRoot('popover')
</script>

<template>
  <slot />
</template>
