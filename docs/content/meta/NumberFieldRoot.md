<!-- This file was automatically generated. Do not edit it manually -->

<llm-exclude>
<PropsTable :data="[
  {
    'name': 'allowInvalid',
    'description': '<p>When <code>true</code>, a typed value is kept as-is even if invalid (out of <code>min</code>/<code>max</code> range or off the step grid); step interactions still clamp and snap. The field does not flag the value as invalid (no <code>aria-invalid</code>/<code>data-invalid</code>), so validating and surfacing the error is up to the consumer.</p>\n',
    'type': 'boolean',
    'required': false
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
    'name': 'defaultValue',
    'description': '<p>The value of the number field when initially rendered. Use when you do not need to control the state of the number field.</p>\n',
    'type': 'number',
    'required': false
  },
  {
    'name': 'disabled',
    'description': '<p>When <code>true</code>, prevents the user from interacting with the Number Field.</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'disableWheelChange',
    'description': '<p>When <code>true</code>, prevents the value from changing on wheel scroll.</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'focusOnChange',
    'description': '<p>When <code>true</code>, the input will be focused when the value changes.</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'true'
  },
  {
    'name': 'form',
    'description': '<p>The <code>id</code> of the form that owns the field. Use it when the control is not inside that form.\nBy default, the field belongs to the form it is inside.</p>\n',
    'type': 'string',
    'required': false
  },
  {
    'name': 'formatOptions',
    'description': '<p>Formatting options for the value displayed in the number field. This also affects what characters are allowed to be typed by the user.</p>\n',
    'type': 'Intl.NumberFormatOptions',
    'required': false
  },
  {
    'name': 'id',
    'description': '<p>Id of the element</p>\n',
    'type': 'string',
    'required': false
  },
  {
    'name': 'invertWheelChange',
    'description': '<p>When <code>true</code>, inverts the direction of the wheel change.</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'keepValueOnUnparsableInput',
    'description': '<p>When <code>true</code>, committing text that cannot be parsed as a number (e.g. a lone <code>.</code> or <code>-</code>) keeps the current value and restores its formatted text, instead of clearing the value. Empty or whitespace-only input still clears the value.</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'locale',
    'description': '<p>The locale to use for formatting and currencies</p>\n',
    'type': 'string',
    'required': false
  },
  {
    'name': 'max',
    'description': '<p>The largest value allowed for the input.</p>\n',
    'type': 'number',
    'required': false
  },
  {
    'name': 'min',
    'description': '<p>The smallest value allowed for the input.</p>\n',
    'type': 'number',
    'required': false
  },
  {
    'name': 'modelValue',
    'description': '<p>The controlled value of the number field. Can be bound as <code>v-model</code>.</p>\n',
    'type': 'number | null',
    'required': false
  },
  {
    'name': 'name',
    'description': '<p>The name of the field. Submitted with its owning form as part of a name/value pair.</p>\n',
    'type': 'string',
    'required': false
  },
  {
    'name': 'readonly',
    'description': '<p>When <code>true</code>, the Number Field is read-only.</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'required',
    'description': '<p>When <code>true</code>, indicates that the user must set the value before the owning form can be submitted.</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'startingValue',
    'description': '<p>The value the first increment or decrement sets when the field is empty. It is clamped to <code>min</code>/<code>max</code> but not snapped to <code>step</code>. Defaults to <code>min</code>, or <code>0</code> when <code>min</code> is not set.</p>\n',
    'type': 'number',
    'required': false
  },
  {
    'name': 'step',
    'description': '<p>The amount that the input value changes with each increment or decrement &quot;tick&quot;.</p>\n',
    'type': 'number',
    'required': false,
    'default': '1'
  },
  {
    'name': 'stepSnapping',
    'description': '<p>When <code>false</code>, prevents the value from snapping to the nearest increment of the step value</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'true'
  }
]" />

<EmitsTable :data="[
  {
    'name': 'beforeUpdate:modelValue',
    'description': '<p>Called before the value changes; <code>details.cancel()</code> keeps the current value.</p>\n',
    'type': '[val: number | undefined, details: ChangeEventDetails&lt;NumberFieldChangeReason, Event&gt;]'
  },
  {
    'name': 'update:modelValue',
    'description': '<p>Event handler called when the value of the control changes. <code>details.reason</code> is always <code>\'none\'</code> and\n<code>details.event</code> is the native <code>input</code> event; there is no <code>beforeUpdate</code>.</p>\n',
    'type': '[val: number | undefined, details: ChangeEventDetails&lt;NumberFieldChangeReason, Event&gt;]'
  },
  {
    'name': 'valueCommit',
    'description': '<p>Emitted when the user finishes a change: on blur or Enter after typing, when a held step button is released, and together with <code>update:modelValue</code> for keyboard and wheel steps. <code>update:modelValue</code> fires on each keystroke whose parsed value differs from the current one.</p>\n',
    'type': '[val: number | undefined]'
  }
]" />

<SlotsTable :data="[
  {
    'name': 'modelValue',
    'description': '',
    'type': 'number | undefined'
  },
  {
    'name': 'textValue',
    'description': '',
    'type': 'string'
  },
  {
    'name': 'readonly',
    'description': '',
    'type': 'boolean'
  }
]" />
</llm-exclude>

<llm-only>

**Props**

| Name | Description | Type | Required | Default |
| --- | --- | --- | --- | --- |
| `allowInvalid` | When `true`, a typed value is kept as-is even if invalid (out of `min`/`max` range or off the step grid); step interactions still clamp and snap. The field does not flag the value as invalid (no `aria-invalid`/`data-invalid`), so validating and surfacing the error is up to the consumer. | `boolean` | No | - |
| `as` | The element or component this component should render as. Can be overwritten by `asChild`. | `AsTag \| Component` | No | `"div"` |
| `asChild` | Change the default rendered element for the one passed as a child, merging their props and behavior. Read our Composition guide for more details. | `boolean` | No | - |
| `defaultValue` | The value of the number field when initially rendered. Use when you do not need to control the state of the number field. | `number` | No | - |
| `disabled` | When `true`, prevents the user from interacting with the Number Field. | `boolean` | No | - |
| `disableWheelChange` | When `true`, prevents the value from changing on wheel scroll. | `boolean` | No | - |
| `focusOnChange` | When `true`, the input will be focused when the value changes. | `boolean` | No | `true` |
| `form` | The `id` of the form that owns the field. Use it when the control is not inside that form. By default, the field belongs to the form it is inside. | `string` | No | - |
| `formatOptions` | Formatting options for the value displayed in the number field. This also affects what characters are allowed to be typed by the user. | `Intl.NumberFormatOptions` | No | - |
| `id` | Id of the element | `string` | No | - |
| `invertWheelChange` | When `true`, inverts the direction of the wheel change. | `boolean` | No | - |
| `keepValueOnUnparsableInput` | When `true`, committing text that cannot be parsed as a number (e.g. a lone `.` or `-`) keeps the current value and restores its formatted text, instead of clearing the value. Empty or whitespace-only input still clears the value. | `boolean` | No | - |
| `locale` | The locale to use for formatting and currencies | `string` | No | - |
| `max` | The largest value allowed for the input. | `number` | No | - |
| `min` | The smallest value allowed for the input. | `number` | No | - |
| `modelValue` | The controlled value of the number field. Can be bound as `v-model`. | `number \| null` | No | - |
| `name` | The name of the field. Submitted with its owning form as part of a name/value pair. | `string` | No | - |
| `readonly` | When `true`, the Number Field is read-only. | `boolean` | No | - |
| `required` | When `true`, indicates that the user must set the value before the owning form can be submitted. | `boolean` | No | - |
| `startingValue` | The value the first increment or decrement sets when the field is empty. It is clamped to `min`/`max` but not snapped to `step`. Defaults to `min`, or `0` when `min` is not set. | `number` | No | - |
| `step` | The amount that the input value changes with each increment or decrement "tick". | `number` | No | `1` |
| `stepSnapping` | When `false`, prevents the value from snapping to the nearest increment of the step value | `boolean` | No | `true` |

**Events**

| Name | Description | Type |
| --- | --- | --- |
| `beforeUpdate:modelValue` | Called before the value changes; `details.cancel()` keeps the current value. | `[val: number \| undefined, details: ChangeEventDetails<NumberFieldChangeReason, Event>]` |
| `update:modelValue` | Event handler called when the value of the control changes. `details.reason` is always `'none'` and `details.event` is the native `input` event; there is no `beforeUpdate`. | `[val: number \| undefined, details: ChangeEventDetails<NumberFieldChangeReason, Event>]` |
| `valueCommit` | Emitted when the user finishes a change: on blur or Enter after typing, when a held step button is released, and together with `update:modelValue` for keyboard and wheel steps. `update:modelValue` fires on each keystroke whose parsed value differs from the current one. | `[val: number \| undefined]` |

**Slots**

| Name | Description | Type |
| --- | --- | --- |
| `modelValue` |  | `number \| undefined` |
| `textValue` |  | `string` |
| `readonly` |  | `boolean` |

</llm-only>
