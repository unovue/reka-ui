<!-- This file was automatically generated. Do not edit it manually -->

<llm-exclude>
<PropsTable :data="[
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
    'name': 'autocomplete',
    'description': '<p>The <code>autocomplete</code> attribute of the hidden native input, such as <code>bday</code> for a birth date.\nThe input has the type <code>date</code>, or <code>datetime-local</code> when the field has a time. A whole-date token such as <code>bday</code> applies only to the <code>date</code> type, so it has no effect on a field with a time.\nSee <a href=\'https://www.w3.org/WAI/WCAG22/Understanding/identify-input-purpose\'>WCAG 1.3.5 Identify Input Purpose</a>.</p>\n',
    'type': 'string',
    'required': false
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
    'type': 'DateValue',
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
    'name': 'isDateUnavailable',
    'description': '<p>A function that returns whether or not a date is unavailable</p>\n',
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
    'name': 'maxValue',
    'description': '<p>The maximum date that can be selected</p>\n',
    'type': 'DateValue',
    'required': false
  },
  {
    'name': 'minValue',
    'description': '<p>The minimum date that can be selected</p>\n',
    'type': 'DateValue',
    'required': false
  },
  {
    'name': 'modelValue',
    'description': '<p>The controlled value of the field. Can be bound as <code>v-model</code>. <code>null</code> is a controlled empty field.</p>\n',
    'type': 'DateValue | null',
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
    'description': '<p>The placeholder date, which is used to determine what month to display when no date is selected. This updates as the user navigates the calendar and can be used to programmatically control the calendar view</p>\n',
    'type': 'DateValue',
    'required': false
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
  }
]" />

<EmitsTable :data="[
  {
    'name': 'beforeUpdate:modelValue',
    'description': '<p>Called before the value changes; <code>details.cancel()</code> keeps the current value.</p>\n',
    'type': '[date: DateValue | undefined, details: ChangeEventDetails&lt;DateFieldChangeReason, Event&gt;]'
  },
  {
    'name': 'beforeUpdate:placeholder',
    'description': '<p>Called before the placeholder changes; <code>details.cancel()</code> keeps the current placeholder.</p>\n',
    'type': '[date: DateValue, details: ChangeEventDetails&lt;DateFieldChangeReason, Event&gt;]'
  },
  {
    'name': 'update:modelValue',
    'description': '<p>Event handler called whenever the model value changes</p>\n',
    'type': '[date: DateValue | undefined, details: ChangeEventDetails&lt;DateFieldChangeReason, Event&gt;]'
  },
  {
    'name': 'update:placeholder',
    'description': '<p>Event handler called whenever the placeholder value changes</p>\n',
    'type': '[date: DateValue, details: ChangeEventDetails&lt;DateFieldChangeReason, Event&gt;]'
  }
]" />

<SlotsTable :data="[
  {
    'name': 'modelValue',
    'description': '<p>The current date of the field</p>\n',
    'type': 'DateValue | undefined'
  },
  {
    'name': 'segments',
    'description': '<p>The date field segment contents</p>\n',
    'type': '{ part: SegmentPart; value: string; }[]'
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
| `as` | The element or component this component should render as. Can be overwritten by `asChild`. | `AsTag \| Component` | No | `"div"` |
| `asChild` | Change the default rendered element for the one passed as a child, merging their props and behavior. Read our Composition guide for more details. | `boolean` | No | - |
| `autocomplete` | The `autocomplete` attribute of the hidden native input, such as `bday` for a birth date. The input has the type `date`, or `datetime-local` when the field has a time. A whole-date token such as `bday` applies only to the `date` type, so it has no effect on a field with a time. See WCAG 1.3.5 Identify Input Purpose. | `string` | No | - |
| `defaultPlaceholder` | The default placeholder date | `DateValue` | No | - |
| `defaultValue` | The default value for the calendar | `DateValue` | No | - |
| `dir` | The reading direction of the date field when applicable. \<br> If omitted, inherits globally from `ConfigProvider` or assumes LTR (left-to-right) reading mode. | `"ltr" \| "rtl"` | No | - |
| `disabled` | Whether or not the date field is disabled | `boolean` | No | `false` |
| `form` | The `id` of the form that owns the field. Use it when the control is not inside that form. By default, the field belongs to the form it is inside. | `string` | No | - |
| `granularity` | The granularity to use for formatting times. Defaults to day if a `Temporal.PlainDate` is provided, otherwise defaults to minute. The field will render segments for each part of the date up to and including the specified granularity | `"day" \| "hour" \| "minute" \| "second"` | No | - |
| `hideTimeZone` | Whether or not to hide the time zone segment of the field | `boolean` | No | - |
| `hourCycle` | The hour cycle used for formatting times. Defaults to the local preference | `12 \| 24` | No | - |
| `id` | Id of the element | `string` | No | - |
| `isDateUnavailable` | A function that returns whether or not a date is unavailable | `Matcher` | No | - |
| `locale` | The locale to use for formatting dates | `string` | No | - |
| `maxValue` | The maximum date that can be selected | `DateValue` | No | - |
| `minValue` | The minimum date that can be selected | `DateValue` | No | - |
| `modelValue` | The controlled value of the field. Can be bound as `v-model`. `null` is a controlled empty field. | `DateValue \| null` | No | - |
| `name` | The name of the field. Submitted with its owning form as part of a name/value pair. | `string` | No | - |
| `placeholder` | The placeholder date, which is used to determine what month to display when no date is selected. This updates as the user navigates the calendar and can be used to programmatically control the calendar view | `DateValue` | No | - |
| `readonly` | Whether or not the date field is readonly | `boolean` | No | `false` |
| `required` | When `true`, indicates that the user must set the value before the owning form can be submitted. | `boolean` | No | - |
| `step` | The stepping interval for the time fields. Defaults to `1`. | `DateStep` | No | - |
| `stepSnapping` | Whether to enforce snapping the time value to the nearest step increment after input. Defaults to `false`. | `boolean` | No | `false` |

**Events**

| Name | Description | Type |
| --- | --- | --- |
| `beforeUpdate:modelValue` | Called before the value changes; `details.cancel()` keeps the current value. | `[date: DateValue \| undefined, details: ChangeEventDetails<DateFieldChangeReason, Event>]` |
| `beforeUpdate:placeholder` | Called before the placeholder changes; `details.cancel()` keeps the current placeholder. | `[date: DateValue, details: ChangeEventDetails<DateFieldChangeReason, Event>]` |
| `update:modelValue` | Event handler called whenever the model value changes | `[date: DateValue \| undefined, details: ChangeEventDetails<DateFieldChangeReason, Event>]` |
| `update:placeholder` | Event handler called whenever the placeholder value changes | `[date: DateValue, details: ChangeEventDetails<DateFieldChangeReason, Event>]` |

**Slots**

| Name | Description | Type |
| --- | --- | --- |
| `modelValue` | The current date of the field | `DateValue \| undefined` |
| `segments` | The date field segment contents | `{ part: SegmentPart; value: string; }[]` |
| `isInvalid` | Value if the input is invalid | `boolean` |

**Methods**

| Name | Description | Type |
| --- | --- | --- |
| `setFocusedElement` | Records `el` as the focused segment for keyboard navigation. It does not move focus; call `el.focus()` for that. | `(el: HTMLElement) => void` |

</llm-only>
