<!-- This file was automatically generated. Do not edit it manually -->

<llm-exclude>
<PropsTable :data="[
  {
    'name': 'as',
    'description': '<p>The element or component this component should render as. Can be overwritten by <code>asChild</code>.</p>\n',
    'type': 'AsTag | Component',
    'required': false,
    'default': '\'button\''
  },
  {
    'name': 'asChild',
    'description': '<p>Change the default rendered element for the one passed as a child, merging their props and behavior.</p>\n<p>Read our <a href=\'https://www.reka-ui.com/docs/guides/composition\'>Composition</a> guide for more details.</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'defaultValue',
    'description': '<p>The value of the checkbox when it is initially rendered. Use when you do not need to control its value.</p>\n',
    'type': '\'indeterminate\' | NoInfer&lt;TrueValue | FalseValue&gt;',
    'required': false
  },
  {
    'name': 'disabled',
    'description': '<p>When <code>true</code>, prevents the user from interacting with the checkbox</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'falseValue',
    'description': '<p>The value used when the checkbox is unchecked. Defaults to <code>false</code>.</p>\n',
    'type': 'FalseValue',
    'required': false,
    'default': '(() => false) as unknown as undefined'
  },
  {
    'name': 'form',
    'description': '<p>The <code>id</code> of the form that owns the field. Use it when the control is not inside that form.\nBy default, the field belongs to the form it is inside.</p>\n',
    'type': 'string',
    'required': false
  },
  {
    'name': 'id',
    'description': '<p>Id of the element</p>\n',
    'type': 'string',
    'required': false
  },
  {
    'name': 'modelValue',
    'description': '<p>The controlled value of the checkbox. Can be binded with v-model.</p>\n',
    'type': '\'indeterminate\' | NoInfer&lt;TrueValue | FalseValue&gt; | null',
    'required': false
  },
  {
    'name': 'name',
    'description': '<p>The name of the field. Submitted with its owning form as part of a name/value pair.</p>\n',
    'type': 'string',
    'required': false
  },
  {
    'name': 'parent',
    'description': '<p>When <code>true</code> inside a <code>CheckboxGroupRoot</code>, the checkbox controls the values listed in the\ngroup\'s <code>allValues</code>: it shows their combined state and checks or unchecks them all.\nDisabled checkboxes keep their value. A parent checkbox doesn\'t submit a value of its own.</p>\n',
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
    'name': 'trueValue',
    'description': '<p>The value used when the checkbox is checked. Defaults to <code>true</code>.</p>\n',
    'type': 'TrueValue',
    'required': false,
    'default': '(() => true) as unknown as undefined'
  },
  {
    'name': 'value',
    'description': '<p>The value given as data when submitted with a <code>name</code>.</p>\n',
    'type': 'AcceptableValue',
    'required': false,
    'default': '\'on\''
  }
]" />

<EmitsTable :data="[
  {
    'name': 'beforeUpdate:modelValue',
    'description': '<p>Event handler called before the value of the checkbox changes; <code>details.cancel()</code> vetoes the change.</p>\n',
    'type': '[value: TrueValue | FalseValue | \'indeterminate\', details: ChangeEventDetails&lt;\'trigger-press\', Event&gt;]'
  },
  {
    'name': 'update:modelValue',
    'description': '<p>Event handler called when the value of the checkbox changes.</p>\n',
    'type': '[value: TrueValue | FalseValue | \'indeterminate\', details: ChangeEventDetails&lt;\'trigger-press\', Event&gt;]'
  }
]" />

<SlotsTable :data="[
  {
    'name': 'modelValue',
    'description': '<p>Current value</p>\n',
    'type': 'null | TrueValue | FalseValue | \'indeterminate\''
  },
  {
    'name': 'state',
    'description': '<p>Current state</p>\n',
    'type': 'false | true | \'indeterminate\''
  }
]" />
</llm-exclude>

<llm-only>

**Props**

| Name | Description | Type | Required | Default |
| --- | --- | --- | --- | --- |
| `as` | The element or component this component should render as. Can be overwritten by `asChild`. | `AsTag \| Component` | No | `"button"` |
| `asChild` | Change the default rendered element for the one passed as a child, merging their props and behavior. Read our Composition guide for more details. | `boolean` | No | - |
| `defaultValue` | The value of the checkbox when it is initially rendered. Use when you do not need to control its value. | `"indeterminate" \| NoInfer<TrueValue \| FalseValue>` | No | - |
| `disabled` | When `true`, prevents the user from interacting with the checkbox | `boolean` | No | - |
| `falseValue` | The value used when the checkbox is unchecked. Defaults to `false`. | `FalseValue` | No | `(() => false) as unknown as undefined` |
| `form` | The `id` of the form that owns the field. Use it when the control is not inside that form. By default, the field belongs to the form it is inside. | `string` | No | - |
| `id` | Id of the element | `string` | No | - |
| `modelValue` | The controlled value of the checkbox. Can be binded with v-model. | `"indeterminate" \| NoInfer<TrueValue \| FalseValue> \| null` | No | - |
| `name` | The name of the field. Submitted with its owning form as part of a name/value pair. | `string` | No | - |
| `parent` | When `true` inside a `CheckboxGroupRoot`, the checkbox controls the values listed in the group's `allValues`: it shows their combined state and checks or unchecks them all. Disabled checkboxes keep their value. A parent checkbox doesn't submit a value of its own. | `boolean` | No | - |
| `required` | When `true`, indicates that the user must set the value before the owning form can be submitted. | `boolean` | No | - |
| `trueValue` | The value used when the checkbox is checked. Defaults to `true`. | `TrueValue` | No | `(() => true) as unknown as undefined` |
| `value` | The value given as data when submitted with a `name`. | `AcceptableValue` | No | `"on"` |

**Events**

| Name | Description | Type |
| --- | --- | --- |
| `beforeUpdate:modelValue` | Event handler called before the value of the checkbox changes; `details.cancel()` vetoes the change. | `[value: TrueValue \| FalseValue \| "indeterminate", details: ChangeEventDetails<"trigger-press", Event>]` |
| `update:modelValue` | Event handler called when the value of the checkbox changes. | `[value: TrueValue \| FalseValue \| "indeterminate", details: ChangeEventDetails<"trigger-press", Event>]` |

**Slots**

| Name | Description | Type |
| --- | --- | --- |
| `modelValue` | Current value | `null \| TrueValue \| FalseValue \| "indeterminate"` |
| `state` | Current state | `false \| true \| "indeterminate"` |

</llm-only>
