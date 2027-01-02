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
    'name': 'defaultValue',
    'description': '<p>The default value of the pin inputs when it is initially rendered. Use when you do not need to control its checked state.</p>\n',
    'type': 'PinInputValue&lt;Type&gt;',
    'required': false
  },
  {
    'name': 'dir',
    'description': '<p>The reading direction of the combobox when applicable. &lt;br&gt; If omitted, inherits globally from <code>ConfigProvider</code> or assumes LTR (left-to-right) reading mode.</p>\n',
    'type': '\'ltr\' | \'rtl\'',
    'required': false
  },
  {
    'name': 'disabled',
    'description': '<p>When <code>true</code>, prevents the user from interacting with the pin input</p>\n',
    'type': 'boolean',
    'required': false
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
    'name': 'mask',
    'description': '<p>When <code>true</code>, pin inputs will be treated as password.</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'modelValue',
    'description': '<p>The controlled checked state of the pin input. Can be binded as <code>v-model</code>.</p>\n',
    'type': 'PinInputValue&lt;Type&gt; | null',
    'required': false
  },
  {
    'name': 'name',
    'description': '<p>The name of the field. Submitted with its owning form as part of a name/value pair.</p>\n',
    'type': 'string',
    'required': false
  },
  {
    'name': 'otp',
    'description': '<p>When <code>true</code>, mobile devices will autodetect the OTP from messages or clipboard, and enable the autocomplete field.</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'placeholder',
    'description': '<p>The placeholder character to use for empty pin-inputs.</p>\n',
    'type': 'string',
    'required': false,
    'default': '\'\''
  },
  {
    'name': 'requireComplete',
    'description': '<p>When <code>true</code> and <code>required</code>, every mounted PIN input must be filled before the form can be submitted.\nSet to <code>false</code> to accept a shorter, nonempty PIN as a required value.</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'true'
  },
  {
    'name': 'required',
    'description': '<p>When <code>true</code>, indicates that the user must set the value before the owning form can be submitted.</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'type',
    'description': '<p>Input type for the inputs.</p>\n',
    'type': 'PinInputType',
    'required': false,
    'default': '\'text\' as any'
  }
]" />

<EmitsTable :data="[
  {
    'name': 'beforeUpdate:modelValue',
    'description': '<p>Event handler called before the value changes; <code>details.cancel()</code> vetoes the change.</p>\n',
    'type': '[value: PinInputValue&lt;Type&gt;, details: ChangeEventDetails&lt;PinInputChangeReason, Event&gt;]'
  },
  {
    'name': 'complete',
    'description': '<p>Event handler called when every input is filled.</p>\n',
    'type': '[value: PinInputValue&lt;Type&gt;]'
  },
  {
    'name': 'update:modelValue',
    'description': '<p>Event handler called when the value changes.</p>\n',
    'type': '[value: PinInputValue&lt;Type&gt;, details: ChangeEventDetails&lt;PinInputChangeReason, Event&gt;]'
  }
]" />

<SlotsTable :data="[
  {
    'name': 'modelValue',
    'description': '<p>Current input values</p>\n',
    'type': 'PinInputValue&lt;Type&gt;'
  }
]" />
</llm-exclude>

<llm-only>

**Props**

| Name | Description | Type | Required | Default |
| --- | --- | --- | --- | --- |
| `as` | The element or component this component should render as. Can be overwritten by `asChild`. | `AsTag \| Component` | No | `"div"` |
| `asChild` | Change the default rendered element for the one passed as a child, merging their props and behavior. Read our Composition guide for more details. | `boolean` | No | - |
| `defaultValue` | The default value of the pin inputs when it is initially rendered. Use when you do not need to control its checked state. | `PinInputValue<Type>` | No | - |
| `dir` | The reading direction of the combobox when applicable. \<br> If omitted, inherits globally from `ConfigProvider` or assumes LTR (left-to-right) reading mode. | `"ltr" \| "rtl"` | No | - |
| `disabled` | When `true`, prevents the user from interacting with the pin input | `boolean` | No | - |
| `form` | The `id` of the form that owns the field. Use it when the control is not inside that form. By default, the field belongs to the form it is inside. | `string` | No | - |
| `id` | Id of the element | `string` | No | - |
| `mask` | When `true`, pin inputs will be treated as password. | `boolean` | No | - |
| `modelValue` | The controlled checked state of the pin input. Can be binded as `v-model`. | `PinInputValue<Type> \| null` | No | - |
| `name` | The name of the field. Submitted with its owning form as part of a name/value pair. | `string` | No | - |
| `otp` | When `true`, mobile devices will autodetect the OTP from messages or clipboard, and enable the autocomplete field. | `boolean` | No | - |
| `placeholder` | The placeholder character to use for empty pin-inputs. | `string` | No | `""` |
| `requireComplete` | When `true` and `required`, every mounted PIN input must be filled before the form can be submitted. Set to `false` to accept a shorter, nonempty PIN as a required value. | `boolean` | No | `true` |
| `required` | When `true`, indicates that the user must set the value before the owning form can be submitted. | `boolean` | No | - |
| `type` | Input type for the inputs. | `PinInputType` | No | `"text" as any` |

**Events**

| Name | Description | Type |
| --- | --- | --- |
| `beforeUpdate:modelValue` | Event handler called before the value changes; `details.cancel()` vetoes the change. | `[value: PinInputValue<Type>, details: ChangeEventDetails<PinInputChangeReason, Event>]` |
| `complete` | Event handler called when every input is filled. | `[value: PinInputValue<Type>]` |
| `update:modelValue` | Event handler called when the value changes. | `[value: PinInputValue<Type>, details: ChangeEventDetails<PinInputChangeReason, Event>]` |

**Slots**

| Name | Description | Type |
| --- | --- | --- |
| `modelValue` | Current input values | `PinInputValue<Type>` |

</llm-only>
