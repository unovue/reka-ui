<!-- This file was automatically generated. Do not edit it manually -->

<llm-exclude>
<PropsTable :data="[
  {
    'name': 'allowNonContiguousRanges',
    'description': '<p>When combined with <code>isTimeUnavailable</code>, determines whether non-contiguous ranges, i.e. ranges containing unavailable times, are valid. The two ends are always checked.</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'false'
  },
  {
    'name': 'allowWrap',
    'description': '<p>Whether a range whose end is earlier than its start is allowed, for a daily window that wraps\npast midnight such as <code>22:00</code> to <code>06:00</code>.</p>\n<p>Wrapping only applies when both values fall on the same calendar day, which is always the case\nfor <code>PlainTime</code> values. When the values carry a date and the end is on an earlier day than the start,\nthe range stays invalid.</p>\n<p><code>minValue</code> and <code>maxValue</code> still bound the start and the end separately, so they cannot describe\na window that crosses midnight.</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'false'
  },
  {
    'name': 'as',
    'description': '<p>The element or component this component should render as. Can be overwritten by <code>asChild</code>.</p>\n',
    'type': 'AsTag | Component',
    'required': false,
    'default': '\'div\''
  },
  {
    'name': 'asChild',
    'description': '<p>Change the default rendered element for the one passed as a child, merging their props and behavior.</p>\n<p>Read our <a href=\'https://www.reka-ui.com/docs/guides/composition\'>Composition</a> guide for more details.</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'defaultPlaceholder',
    'description': '<p>The default placeholder time</p>\n',
    'type': 'TimeValue',
    'required': false
  },
  {
    'name': 'defaultValue',
    'description': '<p>The default value for the field</p>\n',
    'type': 'TimeRange',
    'required': false
  },
  {
    'name': 'dir',
    'description': '<p>The reading direction of the time field when applicable. &lt;br&gt; If omitted, inherits globally from <code>ConfigProvider</code> or assumes LTR (left-to-right) reading mode.</p>\n',
    'type': '\'ltr\' | \'rtl\'',
    'required': false
  },
  {
    'name': 'disabled',
    'description': '<p>Whether or not the time field is disabled</p>\n',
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
    'description': '<p>The granularity to use for formatting times. Defaults to minute. The field will render segments for each part of the time up to and including the specified granularity</p>\n',
    'type': '\'hour\' | \'minute\' | \'second\'',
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
    'name': 'isTimeUnavailable',
    'description': '<p>A function that returns whether or not a time is unavailable. The range is invalid when either end is unavailable,\nor, unless <code>allowNonContiguousRanges</code> is set, when a time between them is: every unit of the <code>granularity</code> is checked\n(each minute by default), whatever the <code>step</code>.\nA range of more than 1,440 units is sampled at a wider interval, so it can miss an unavailable time shorter than that interval.</p>\n',
    'type': 'Matcher',
    'required': false
  },
  {
    'name': 'locale',
    'description': '<p>The locale to use for formatting times</p>\n',
    'type': 'string',
    'required': false
  },
  {
    'name': 'maxValue',
    'description': '<p>The maximum time that can be selected</p>\n',
    'type': 'TimeValue',
    'required': false
  },
  {
    'name': 'minValue',
    'description': '<p>The minimum time that can be selected</p>\n',
    'type': 'TimeValue',
    'required': false
  },
  {
    'name': 'modelValue',
    'description': '<p>The controlled checked state of the field. Can be bound as <code>v-model</code>. <code>null</code> is a controlled empty range.</p>\n',
    'type': 'TimeRange | null',
    'required': false
  },
  {
    'name': 'name',
    'description': '<p>The name of the field. Submitted with its owning form as part of a name/value pair.</p>\n',
    'type': 'string',
    'required': false
  },
  {
    'name': 'placeholder',
    'description': '<p>The placeholder time, which is used to determine what time to display when no time is selected. This updates as the user navigates the field</p>\n',
    'type': 'TimeValue',
    'required': false
  },
  {
    'name': 'readonly',
    'description': '<p>Whether or not the time field is readonly</p>\n',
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
    'description': '<p>Whether to enforce snapping the value to the nearest step increment after input. Defaults to <code>false</code>.</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'false'
  }
]" />

<EmitsTable :data="[
  {
    'name': 'beforeUpdate:modelValue',
    'description': '<p>Called before the range changes; <code>details.cancel()</code> keeps the current range.</p>\n',
    'type': '[date: TimeRange, details: ChangeEventDetails&lt;TimeRangeFieldChangeReason, Event&gt;]'
  },
  {
    'name': 'beforeUpdate:placeholder',
    'description': '<p>Called before the placeholder changes; <code>details.cancel()</code> keeps the current placeholder.</p>\n',
    'type': '[date: TimeValue, details: ChangeEventDetails&lt;TimeRangeFieldChangeReason, Event&gt;]'
  },
  {
    'name': 'update:modelValue',
    'description': '<p>Event handler called whenever the model value changes</p>\n',
    'type': '[date: TimeRange, details: ChangeEventDetails&lt;TimeRangeFieldChangeReason, Event&gt;]'
  },
  {
    'name': 'update:placeholder',
    'description': '<p>Event handler called whenever the placeholder value changes</p>\n',
    'type': '[date: TimeValue, details: ChangeEventDetails&lt;TimeRangeFieldChangeReason, Event&gt;]'
  }
]" />

<SlotsTable :data="[
  {
    'name': 'modelValue',
    'description': '<p>The current time range of the field</p>\n',
    'type': 'TimeRange'
  },
  {
    'name': 'segments',
    'description': '<p>The time field segment contents</p>\n',
    'type': 'Record&lt;DateRangeType, { part: SegmentPart; value: string; }[]&gt;'
  },
  {
    'name': 'isInvalid',
    'description': '<p>Value if the input is invalid</p>\n',
    'type': 'boolean'
  }
]" />

<MethodsTable :data="[
  {
    'name': 'setFocusedElement',
    'description': '<p>Records <code>el</code> as the focused segment for keyboard navigation. It does not move focus; call <code>el.focus()</code> for that.</p>\n',
    'type': '(el: HTMLElement) =&gt; void'
  }
]" />
</llm-exclude>

<llm-only>

**Props**

| Name | Description | Type | Required | Default |
| --- | --- | --- | --- | --- |
| `allowNonContiguousRanges` | When combined with `isTimeUnavailable`, determines whether non-contiguous ranges, i.e. ranges containing unavailable times, are valid. The two ends are always checked. | `boolean` | No | `false` |
| `allowWrap` | Whether a range whose end is earlier than its start is allowed, for a daily window that wraps past midnight such as `22:00` to `06:00`. Wrapping only applies when both values fall on the same calendar day, which is always the case for `PlainTime` values. When the values carry a date and the end is on an earlier day than the start, the range stays invalid. `minValue` and `maxValue` still bound the start and the end separately, so they cannot describe a window that crosses midnight. | `boolean` | No | `false` |
| `as` | The element or component this component should render as. Can be overwritten by `asChild`. | `AsTag \| Component` | No | `"div"` |
| `asChild` | Change the default rendered element for the one passed as a child, merging their props and behavior. Read our Composition guide for more details. | `boolean` | No | - |
| `defaultPlaceholder` | The default placeholder time | `TimeValue` | No | - |
| `defaultValue` | The default value for the field | `TimeRange` | No | - |
| `dir` | The reading direction of the time field when applicable. \<br> If omitted, inherits globally from `ConfigProvider` or assumes LTR (left-to-right) reading mode. | `"ltr" \| "rtl"` | No | - |
| `disabled` | Whether or not the time field is disabled | `boolean` | No | `false` |
| `form` | The `id` of the form that owns the field. Use it when the control is not inside that form. By default, the field belongs to the form it is inside. | `string` | No | - |
| `granularity` | The granularity to use for formatting times. Defaults to minute. The field will render segments for each part of the time up to and including the specified granularity | `"hour" \| "minute" \| "second"` | No | - |
| `hideTimeZone` | Whether or not to hide the time zone segment of the field | `boolean` | No | - |
| `hourCycle` | The hour cycle used for formatting times. Defaults to the local preference | `12 \| 24` | No | - |
| `id` | Id of the element | `string` | No | - |
| `isTimeUnavailable` | A function that returns whether or not a time is unavailable. The range is invalid when either end is unavailable, or, unless `allowNonContiguousRanges` is set, when a time between them is: every unit of the `granularity` is checked (each minute by default), whatever the `step`. A range of more than 1,440 units is sampled at a wider interval, so it can miss an unavailable time shorter than that interval. | `Matcher` | No | - |
| `locale` | The locale to use for formatting times | `string` | No | - |
| `maxValue` | The maximum time that can be selected | `TimeValue` | No | - |
| `minValue` | The minimum time that can be selected | `TimeValue` | No | - |
| `modelValue` | The controlled checked state of the field. Can be bound as `v-model`. `null` is a controlled empty range. | `TimeRange \| null` | No | - |
| `name` | The name of the field. Submitted with its owning form as part of a name/value pair. | `string` | No | - |
| `placeholder` | The placeholder time, which is used to determine what time to display when no time is selected. This updates as the user navigates the field | `TimeValue` | No | - |
| `readonly` | Whether or not the time field is readonly | `boolean` | No | `false` |
| `required` | When `true`, indicates that the user must set the value before the owning form can be submitted. | `boolean` | No | - |
| `step` | The stepping interval for the time fields. Defaults to `1`. | `DateStep` | No | - |
| `stepSnapping` | Whether to enforce snapping the value to the nearest step increment after input. Defaults to `false`. | `boolean` | No | `false` |

**Events**

| Name | Description | Type |
| --- | --- | --- |
| `beforeUpdate:modelValue` | Called before the range changes; `details.cancel()` keeps the current range. | `[date: TimeRange, details: ChangeEventDetails<TimeRangeFieldChangeReason, Event>]` |
| `beforeUpdate:placeholder` | Called before the placeholder changes; `details.cancel()` keeps the current placeholder. | `[date: TimeValue, details: ChangeEventDetails<TimeRangeFieldChangeReason, Event>]` |
| `update:modelValue` | Event handler called whenever the model value changes | `[date: TimeRange, details: ChangeEventDetails<TimeRangeFieldChangeReason, Event>]` |
| `update:placeholder` | Event handler called whenever the placeholder value changes | `[date: TimeValue, details: ChangeEventDetails<TimeRangeFieldChangeReason, Event>]` |

**Slots**

| Name | Description | Type |
| --- | --- | --- |
| `modelValue` | The current time range of the field | `TimeRange` |
| `segments` | The time field segment contents | `Record<DateRangeType, { part: SegmentPart; value: string; }[]>` |
| `isInvalid` | Value if the input is invalid | `boolean` |

**Methods**

| Name | Description | Type |
| --- | --- | --- |
| `setFocusedElement` | Records `el` as the focused segment for keyboard navigation. It does not move focus; call `el.focus()` for that. | `(el: HTMLElement) => void` |

</llm-only>
