<!-- This file was automatically generated. Do not edit it manually -->

<llm-exclude>
<PropsTable :data="[
  {
    'name': 'allowNonContiguousRanges',
    'description': '<p>When combined with <code>isDateUnavailable</code>, determines whether non-contiguous ranges, i.e. ranges containing unavailable dates, may be selected.</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'false'
  },
  {
    'name': 'closeOnSelect',
    'description': '<p>Whether or not to close the popover on range select</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'false'
  },
  {
    'name': 'columns',
    'description': '<p>The number of cells per row in the month and year views</p>\n',
    'type': 'number',
    'required': false,
    'default': '4'
  },
  {
    'name': 'defaultOpen',
    'description': '<p>The open state of the popover when it is initially rendered. Use when you do not need to control its open state.</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'false'
  },
  {
    'name': 'defaultPlaceholder',
    'description': '<p>The default placeholder date</p>\n',
    'type': 'DateValue',
    'required': false
  },
  {
    'name': 'defaultValue',
    'description': '<p>The default value for the calendar</p>\n',
    'type': 'DateRange',
    'required': false,
    'default': '{ start: undefined, end: undefined }'
  },
  {
    'name': 'defaultView',
    'description': '<p>The calendar view shown when the picker opens. Defaults to <code>day</code>.</p>\n',
    'type': '\'day\' | \'month\' | \'year\'',
    'required': false
  },
  {
    'name': 'dir',
    'description': '<p>The reading direction of the date field when applicable. &lt;br&gt; If omitted, inherits globally from <code>ConfigProvider</code> or assumes LTR (left-to-right) reading mode.</p>\n',
    'type': '\'ltr\' | \'rtl\'',
    'required': false
  },
  {
    'name': 'disabled',
    'description': '<p>Whether or not the date field is disabled</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'false'
  },
  {
    'name': 'fixedDate',
    'description': '<p>Which part of the range should be fixed</p>\n',
    'type': '\'start\' | \'end\'',
    'required': false
  },
  {
    'name': 'fixedWeeks',
    'description': '<p>Whether or not to always display 6 weeks in the calendar</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'false'
  },
  {
    'name': 'form',
    'description': '<p>The <code>id</code> of the form that owns the field. Use it when the control is not inside that form.\nBy default, the field belongs to the form it is inside.</p>\n',
    'type': 'string',
    'required': false
  },
  {
    'name': 'granularity',
    'description': '<p>The granularity to use for formatting times. Defaults to day if a <code>Temporal.PlainDate</code> is provided, otherwise defaults to minute. The field will render segments for each part of the date up to and including the specified granularity</p>\n',
    'type': '\'day\' | \'hour\' | \'minute\' | \'second\'',
    'required': false
  },
  {
    'name': 'hideTimeZone',
    'description': '<p>Whether or not to hide the time zone segment of the field</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'hourCycle',
    'description': '<p>The hour cycle used for formatting times. Defaults to the local preference</p>\n',
    'type': '12 | 24',
    'required': false
  },
  {
    'name': 'id',
    'description': '<p>Id of the element</p>\n',
    'type': 'string',
    'required': false
  },
  {
    'name': 'isDateDisabled',
    'description': '<p>A function that returns whether or not a date is disabled. The picker\'s calendar always commits days, so it is called only for day-view cells (with <code>\'day\'</code> as its second argument); the month and year views apply only <code>minValue</code>, <code>maxValue</code> and <code>disabled</code>.</p>\n',
    'type': 'Matcher',
    'required': false
  },
  {
    'name': 'isDateHighlightable',
    'description': '<p>A function that returns whether or not a date is highlightable</p>\n',
    'type': 'Matcher',
    'required': false
  },
  {
    'name': 'isDateUnavailable',
    'description': '<p>A function that returns whether or not a date is unavailable. The field marks the range invalid when either end, or any day between them, is unavailable. The picker\'s calendar always commits days, so it is called there only for day-view cells (with <code>\'day\'</code> as its second argument); the month and year views apply only <code>minValue</code>, <code>maxValue</code> and <code>disabled</code>.</p>\n',
    'type': 'Matcher',
    'required': false
  },
  {
    'name': 'locale',
    'description': '<p>The locale to use for formatting dates</p>\n',
    'type': 'string',
    'required': false
  },
  {
    'name': 'maximumLength',
    'description': '<p>The maximum length of the range in days (inclusive).</p>\n',
    'type': 'number',
    'required': false
  },
  {
    'name': 'maxValue',
    'description': '<p>The maximum date that can be selected</p>\n',
    'type': 'DateValue',
    'required': false
  },
  {
    'name': 'maxView',
    'description': '<p>The coarsest view <code>DateRangePickerViewTrigger</code> can switch to.</p>\n',
    'type': '\'day\' | \'month\' | \'year\'',
    'required': false,
    'default': '\'year\''
  },
  {
    'name': 'minValue',
    'description': '<p>The minimum date that can be selected</p>\n',
    'type': 'DateValue',
    'required': false
  },
  {
    'name': 'modal',
    'description': '<p>The modality of the popover. When <code>true</code>, page scroll is locked, the rest of\nthe page (except the trigger) is covered by an internal backdrop that\ncloses the popover on press, and only the popover content is visible to\nscreen readers.</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'false'
  },
  {
    'name': 'modelValue',
    'description': '<p>The controlled value of the field. Can be bound as <code>v-model</code>. <code>null</code> is a controlled empty range.</p>\n',
    'type': 'DateRange | null',
    'required': false
  },
  {
    'name': 'name',
    'description': '<p>The name of the field. Submitted with its owning form as part of a name/value pair.</p>\n',
    'type': 'string',
    'required': false
  },
  {
    'name': 'numberOfMonths',
    'description': '<p>The number of months to display at once in the day view</p>\n',
    'type': 'number',
    'required': false,
    'default': '1'
  },
  {
    'name': 'open',
    'description': '<p>The controlled open state of the popover.</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'pagedNavigation',
    'description': '<p>In the day view, makes the previous and next buttons move by the number of months displayed at once (<code>numberOfMonths</code>) rather than one month. The month view always pages by one year and the year view by <code>yearsPerPage</code> years.</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'false'
  },
  {
    'name': 'placeholder',
    'description': '<p>The placeholder date, which is used to determine what month to display when no date is selected. This updates as the user navigates the calendar and can be used to programmatically control the calendar view</p>\n',
    'type': 'DateValue',
    'required': false
  },
  {
    'name': 'preventDeselect',
    'description': '<p>Whether or not to prevent the user from deselecting a date without selecting another date first</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'false'
  },
  {
    'name': 'readonly',
    'description': '<p>Whether or not the date field is readonly</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'false'
  },
  {
    'name': 'required',
    'description': '<p>When <code>true</code>, indicates that the user must set the value before the owning form can be submitted.</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'step',
    'description': '<p>The stepping interval for the time fields. Defaults to <code>1</code>.</p>\n',
    'type': 'DateStep',
    'required': false
  },
  {
    'name': 'stepSnapping',
    'description': '<p>Whether to enforce snapping the time value to the nearest step increment after input. Defaults to <code>false</code>.</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'false'
  },
  {
    'name': 'view',
    'description': '<p>The controlled view: the unit the calendar currently shows. Can be bound as <code>v-model:view</code>.</p>\n',
    'type': '\'day\' | \'month\' | \'year\'',
    'required': false
  },
  {
    'name': 'weekdayFormat',
    'description': '<p>The format to use for the weekday strings provided via the weekdays slot prop</p>\n',
    'type': '\'narrow\' | \'short\' | \'long\'',
    'required': false,
    'default': '\'narrow\''
  },
  {
    'name': 'weekStartsOn',
    'description': '<p>The day of the week to start the calendar on</p>\n',
    'type': '0 | 1 | 2 | 3 | 4 | 5 | 6',
    'required': false
  },
  {
    'name': 'yearsPerPage',
    'description': '<p>The number of years to display per page in the year view</p>\n',
    'type': 'number',
    'required': false,
    'default': '12'
  }
]" />

<EmitsTable :data="[
  {
    'name': 'beforeUpdate:modelValue',
    'description': '<p>Called before the range changes, from the field or the calendar; <code>details.cancel()</code> keeps the current range.</p>\n',
    'type': '[date: DateRange, details: ChangeEventDetails&lt;DateRangePickerChangeReason, Event&gt;]'
  },
  {
    'name': 'beforeUpdate:open',
    'description': '<p>Called before the open state changes; <code>details.cancel()</code> keeps the current state.</p>\n',
    'type': '[value: boolean, details: ChangeEventDetails&lt;DateRangePickerOpenChangeReason, Event&gt;]'
  },
  {
    'name': 'beforeUpdate:placeholder',
    'description': '<p>Called before the placeholder changes; <code>details.cancel()</code> keeps the current placeholder.</p>\n',
    'type': '[date: DateValue, details: ChangeEventDetails&lt;DateRangePickerChangeReason, Event&gt;]'
  },
  {
    'name': 'beforeUpdate:startValue',
    'description': '<p>Called before <code>update:startValue</code>; <code>details.cancel()</code> suppresses that event (the calendar\'s anchor still moves).</p>\n',
    'type': '[date: DateValue | undefined, details: ChangeEventDetails&lt;RangeCalendarChangeReason, Event&gt;]'
  },
  {
    'name': 'beforeUpdate:view',
    'description': '<p>Called before the calendar view changes; <code>details.cancel()</code> keeps the current view.</p>\n',
    'type': '[view: CalendarUnit, details: ChangeEventDetails&lt;RangeCalendarChangeReason, Event&gt;]'
  },
  {
    'name': 'update:modelValue',
    'description': '<p>Event handler called whenever the model value changes</p>\n',
    'type': '[date: DateRange, details: ChangeEventDetails&lt;DateRangePickerChangeReason, Event&gt;]'
  },
  {
    'name': 'update:open',
    'description': '<p>Event handler called when the open state of the popover changes.</p>\n',
    'type': '[value: boolean, details: ChangeEventDetails&lt;DateRangePickerOpenChangeReason, Event&gt;]'
  },
  {
    'name': 'update:openComplete',
    'description': '<p>Event handler called after the open or close animations of the content have finished.</p>\n',
    'type': '[value: boolean]'
  },
  {
    'name': 'update:placeholder',
    'description': '<p>Event handler called whenever the placeholder value changes</p>\n',
    'type': '[date: DateValue, details: ChangeEventDetails&lt;DateRangePickerChangeReason, Event&gt;]'
  },
  {
    'name': 'update:startValue',
    'description': '<p>Event handler called whenever the start value changes</p>\n',
    'type': '[date: DateValue | undefined, details: ChangeEventDetails&lt;RangeCalendarChangeReason, Event&gt;]'
  },
  {
    'name': 'update:view',
    'description': '<p>Event handler called whenever the calendar view changes</p>\n',
    'type': '[view: CalendarUnit, details: ChangeEventDetails&lt;RangeCalendarChangeReason, Event&gt;]'
  }
]" />

<SlotsTable :data="[
  {
    'name': 'modelValue',
    'description': '<p>The current range</p>\n',
    'type': 'DateRange'
  },
  {
    'name': 'open',
    'description': '<p>Whether the popover is open</p>\n',
    'type': 'boolean'
  }
]" />
</llm-exclude>

<llm-only>

**Props**

| Name | Description | Type | Required | Default |
| --- | --- | --- | --- | --- |
| `allowNonContiguousRanges` | When combined with `isDateUnavailable`, determines whether non-contiguous ranges, i.e. ranges containing unavailable dates, may be selected. | `boolean` | No | `false` |
| `closeOnSelect` | Whether or not to close the popover on range select | `boolean` | No | `false` |
| `columns` | The number of cells per row in the month and year views | `number` | No | `4` |
| `defaultOpen` | The open state of the popover when it is initially rendered. Use when you do not need to control its open state. | `boolean` | No | `false` |
| `defaultPlaceholder` | The default placeholder date | `DateValue` | No | - |
| `defaultValue` | The default value for the calendar | `DateRange` | No | `{ start: undefined, end: undefined }` |
| `defaultView` | The calendar view shown when the picker opens. Defaults to `day`. | `"day" \| "month" \| "year"` | No | - |
| `dir` | The reading direction of the date field when applicable. \<br> If omitted, inherits globally from `ConfigProvider` or assumes LTR (left-to-right) reading mode. | `"ltr" \| "rtl"` | No | - |
| `disabled` | Whether or not the date field is disabled | `boolean` | No | `false` |
| `fixedDate` | Which part of the range should be fixed | `"start" \| "end"` | No | - |
| `fixedWeeks` | Whether or not to always display 6 weeks in the calendar | `boolean` | No | `false` |
| `form` | The `id` of the form that owns the field. Use it when the control is not inside that form. By default, the field belongs to the form it is inside. | `string` | No | - |
| `granularity` | The granularity to use for formatting times. Defaults to day if a `Temporal.PlainDate` is provided, otherwise defaults to minute. The field will render segments for each part of the date up to and including the specified granularity | `"day" \| "hour" \| "minute" \| "second"` | No | - |
| `hideTimeZone` | Whether or not to hide the time zone segment of the field | `boolean` | No | - |
| `hourCycle` | The hour cycle used for formatting times. Defaults to the local preference | `12 \| 24` | No | - |
| `id` | Id of the element | `string` | No | - |
| `isDateDisabled` | A function that returns whether or not a date is disabled. The picker's calendar always commits days, so it is called only for day-view cells (with `'day'` as its second argument); the month and year views apply only `minValue`, `maxValue` and `disabled`. | `Matcher` | No | - |
| `isDateHighlightable` | A function that returns whether or not a date is highlightable | `Matcher` | No | - |
| `isDateUnavailable` | A function that returns whether or not a date is unavailable. The field marks the range invalid when either end, or any day between them, is unavailable. The picker's calendar always commits days, so it is called there only for day-view cells (with `'day'` as its second argument); the month and year views apply only `minValue`, `maxValue` and `disabled`. | `Matcher` | No | - |
| `locale` | The locale to use for formatting dates | `string` | No | - |
| `maximumLength` | The maximum length of the range in days (inclusive). | `number` | No | - |
| `maxValue` | The maximum date that can be selected | `DateValue` | No | - |
| `maxView` | The coarsest view `DateRangePickerViewTrigger` can switch to. | `"day" \| "month" \| "year"` | No | `"year"` |
| `minValue` | The minimum date that can be selected | `DateValue` | No | - |
| `modal` | The modality of the popover. When `true`, page scroll is locked, the rest of the page (except the trigger) is covered by an internal backdrop that closes the popover on press, and only the popover content is visible to screen readers. | `boolean` | No | `false` |
| `modelValue` | The controlled value of the field. Can be bound as `v-model`. `null` is a controlled empty range. | `DateRange \| null` | No | - |
| `name` | The name of the field. Submitted with its owning form as part of a name/value pair. | `string` | No | - |
| `numberOfMonths` | The number of months to display at once in the day view | `number` | No | `1` |
| `open` | The controlled open state of the popover. | `boolean` | No | - |
| `pagedNavigation` | In the day view, makes the previous and next buttons move by the number of months displayed at once (`numberOfMonths`) rather than one month. The month view always pages by one year and the year view by `yearsPerPage` years. | `boolean` | No | `false` |
| `placeholder` | The placeholder date, which is used to determine what month to display when no date is selected. This updates as the user navigates the calendar and can be used to programmatically control the calendar view | `DateValue` | No | - |
| `preventDeselect` | Whether or not to prevent the user from deselecting a date without selecting another date first | `boolean` | No | `false` |
| `readonly` | Whether or not the date field is readonly | `boolean` | No | `false` |
| `required` | When `true`, indicates that the user must set the value before the owning form can be submitted. | `boolean` | No | - |
| `step` | The stepping interval for the time fields. Defaults to `1`. | `DateStep` | No | - |
| `stepSnapping` | Whether to enforce snapping the time value to the nearest step increment after input. Defaults to `false`. | `boolean` | No | `false` |
| `view` | The controlled view: the unit the calendar currently shows. Can be bound as `v-model:view`. | `"day" \| "month" \| "year"` | No | - |
| `weekdayFormat` | The format to use for the weekday strings provided via the weekdays slot prop | `"narrow" \| "short" \| "long"` | No | `"narrow"` |
| `weekStartsOn` | The day of the week to start the calendar on | `0 \| 1 \| 2 \| 3 \| 4 \| 5 \| 6` | No | - |
| `yearsPerPage` | The number of years to display per page in the year view | `number` | No | `12` |

**Events**

| Name | Description | Type |
| --- | --- | --- |
| `beforeUpdate:modelValue` | Called before the range changes, from the field or the calendar; `details.cancel()` keeps the current range. | `[date: DateRange, details: ChangeEventDetails<DateRangePickerChangeReason, Event>]` |
| `beforeUpdate:open` | Called before the open state changes; `details.cancel()` keeps the current state. | `[value: boolean, details: ChangeEventDetails<DateRangePickerOpenChangeReason, Event>]` |
| `beforeUpdate:placeholder` | Called before the placeholder changes; `details.cancel()` keeps the current placeholder. | `[date: DateValue, details: ChangeEventDetails<DateRangePickerChangeReason, Event>]` |
| `beforeUpdate:startValue` | Called before `update:startValue`; `details.cancel()` suppresses that event (the calendar's anchor still moves). | `[date: DateValue \| undefined, details: ChangeEventDetails<RangeCalendarChangeReason, Event>]` |
| `beforeUpdate:view` | Called before the calendar view changes; `details.cancel()` keeps the current view. | `[view: CalendarUnit, details: ChangeEventDetails<RangeCalendarChangeReason, Event>]` |
| `update:modelValue` | Event handler called whenever the model value changes | `[date: DateRange, details: ChangeEventDetails<DateRangePickerChangeReason, Event>]` |
| `update:open` | Event handler called when the open state of the popover changes. | `[value: boolean, details: ChangeEventDetails<DateRangePickerOpenChangeReason, Event>]` |
| `update:openComplete` | Event handler called after the open or close animations of the content have finished. | `[value: boolean]` |
| `update:placeholder` | Event handler called whenever the placeholder value changes | `[date: DateValue, details: ChangeEventDetails<DateRangePickerChangeReason, Event>]` |
| `update:startValue` | Event handler called whenever the start value changes | `[date: DateValue \| undefined, details: ChangeEventDetails<RangeCalendarChangeReason, Event>]` |
| `update:view` | Event handler called whenever the calendar view changes | `[view: CalendarUnit, details: ChangeEventDetails<RangeCalendarChangeReason, Event>]` |

**Slots**

| Name | Description | Type |
| --- | --- | --- |
| `modelValue` | The current range | `DateRange` |
| `open` | Whether the popover is open | `boolean` |

</llm-only>
