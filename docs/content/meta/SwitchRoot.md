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
    'description': '<p>The state of the switch when it is initially rendered. Use when you do not need to control its state.</p>\n',
    'type': 'NoInfer&lt;TrueValue | FalseValue&gt;',
    'required': false
  },
  {
    'name': 'disabled',
    'description': '<p>When <code>true</code>, prevents the user from interacting with the switch.</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'falseValue',
    'description': '<p>The value used when the switch is off. Defaults to <code>false</code>.</p>\n',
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
    'description': '',
    'type': 'string',
    'required': false
  },
  {
    'name': 'modelValue',
    'description': '<p>The controlled state of the switch. Can be bind as <code>v-model</code>.</p>\n',
    'type': 'null | NoInfer&lt;TrueValue | FalseValue&gt;',
    'required': false
  },
  {
    'name': 'name',
    'description': '<p>The name of the field. Submitted with its owning form as part of a name/value pair.</p>\n',
    'type': 'string',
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
    'description': '<p>The value used when the switch is on. Defaults to <code>true</code>.</p>\n',
    'type': 'TrueValue',
    'required': false,
    'default': '(() => true) as unknown as undefined'
  },
  {
    'name': 'value',
    'description': '<p>The value given as data when submitted with a <code>name</code>.</p>\n',
    'type': 'string',
    'required': false,
    'default': '\'on\''
  }
]" />

<EmitsTable :data="[
  {
    'name': 'beforeUpdate:modelValue',
    'description': '<p>Event handler called before the value of the switch changes; <code>details.cancel()</code> vetoes the change.</p>\n',
    'type': '[payload: TrueValue | FalseValue, details: ChangeEventDetails&lt;SwitchChangeReason, Event&gt;]'
  },
  {
    'name': 'update:modelValue',
    'description': '<p>Event handler called when the value of the switch changes.</p>\n',
    'type': '[payload: TrueValue | FalseValue, details: ChangeEventDetails&lt;SwitchChangeReason, Event&gt;]'
  }
]" />

<SlotsTable :data="[
  {
    'name': 'modelValue',
    'description': '<p>Current value</p>\n',
    'type': 'TrueValue | FalseValue'
  },
  {
    'name': 'checked',
    'description': '<p>Whether the switch is checked</p>\n',
    'type': 'boolean'
  }
]" />
</llm-exclude>

<llm-only>

**Props**

| Name | Description | Type | Required | Default |
| --- | --- | --- | --- | --- |
| `as` | The element or component this component should render as. Can be overwritten by `asChild`. | `AsTag \| Component` | No | `"button"` |
| `asChild` | Change the default rendered element for the one passed as a child, merging their props and behavior. Read our Composition guide for more details. | `boolean` | No | - |
| `defaultValue` | The state of the switch when it is initially rendered. Use when you do not need to control its state. | `NoInfer<TrueValue \| FalseValue>` | No | - |
| `disabled` | When `true`, prevents the user from interacting with the switch. | `boolean` | No | - |
| `falseValue` | The value used when the switch is off. Defaults to `false`. | `FalseValue` | No | `(() => false) as unknown as undefined` |
| `form` | The `id` of the form that owns the field. Use it when the control is not inside that form. By default, the field belongs to the form it is inside. | `string` | No | - |
| `id` |  | `string` | No | - |
| `modelValue` | The controlled state of the switch. Can be bind as `v-model`. | `null \| NoInfer<TrueValue \| FalseValue>` | No | - |
| `name` | The name of the field. Submitted with its owning form as part of a name/value pair. | `string` | No | - |
| `required` | When `true`, indicates that the user must set the value before the owning form can be submitted. | `boolean` | No | - |
| `trueValue` | The value used when the switch is on. Defaults to `true`. | `TrueValue` | No | `(() => true) as unknown as undefined` |
| `value` | The value given as data when submitted with a `name`. | `string` | No | `"on"` |

**Events**

| Name | Description | Type |
| --- | --- | --- |
| `beforeUpdate:modelValue` | Event handler called before the value of the switch changes; `details.cancel()` vetoes the change. | `[payload: TrueValue \| FalseValue, details: ChangeEventDetails<SwitchChangeReason, Event>]` |
| `update:modelValue` | Event handler called when the value of the switch changes. | `[payload: TrueValue \| FalseValue, details: ChangeEventDetails<SwitchChangeReason, Event>]` |

**Slots**

| Name | Description | Type |
| --- | --- | --- |
| `modelValue` | Current value | `TrueValue \| FalseValue` |
| `checked` | Whether the switch is checked | `boolean` |

</llm-only>
