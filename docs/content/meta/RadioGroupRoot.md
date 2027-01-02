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
    'description': '<p>The value of the radio item that should be checked when initially rendered.</p>\n<p>Use when you do not need to control the state of the radio items.</p>\n',
    'type': 'AcceptableValue',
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
    'description': '<p>When <code>true</code>, prevents the user from interacting with radio items.</p>\n',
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
    'name': 'loop',
    'description': '<p>When <code>true</code>, keyboard navigation will loop from last item to first, and vice versa.</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'true'
  },
  {
    'name': 'modelValue',
    'description': '<p>The controlled value of the radio item to check. Can be binded as <code>v-model</code>.</p>\n',
    'type': 'AcceptableValue',
    'required': false
  },
  {
    'name': 'name',
    'description': '<p>The name of the field. Submitted with its owning form as part of a name/value pair.</p>\n',
    'type': 'string',
    'required': false
  },
  {
    'name': 'orientation',
    'description': '<p>The orientation of the component.</p>\n',
    'type': '\'horizontal\' | \'vertical\'',
    'required': false
  },
  {
    'name': 'required',
    'description': '<p>When <code>true</code>, indicates that the user must set the value before the owning form can be submitted.</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'false'
  }
]" />

<EmitsTable :data="[
  {
    'name': 'beforeUpdate:modelValue',
    'description': '<p>Event handler called before the radio group value changes; call <code>details.cancel()</code> to keep the current value</p>\n',
    'type': '[payload: AcceptableValue, details: ChangeEventDetails&lt;\'item-press\', Event&gt;]'
  },
  {
    'name': 'update:modelValue',
    'description': '<p>Event handler called when the radio group value changes</p>\n',
    'type': '[payload: AcceptableValue, details: ChangeEventDetails&lt;\'item-press\', Event&gt;]'
  }
]" />

<SlotsTable :data="[
  {
    'name': 'modelValue',
    'description': '<p>Current input values</p>\n',
    'type': 'null | string | number | bigint | Record&lt;string, any&gt;'
  }
]" />
</llm-exclude>

<llm-only>

**Props**

| Name | Description | Type | Required | Default |
| --- | --- | --- | --- | --- |
| `as` | The element or component this component should render as. Can be overwritten by `asChild`. | `AsTag \| Component` | No | `"div"` |
| `asChild` | Change the default rendered element for the one passed as a child, merging their props and behavior. Read our Composition guide for more details. | `boolean` | No | - |
| `defaultValue` | The value of the radio item that should be checked when initially rendered. Use when you do not need to control the state of the radio items. | `AcceptableValue` | No | - |
| `dir` | The reading direction of the combobox when applicable. \<br> If omitted, inherits globally from `ConfigProvider` or assumes LTR (left-to-right) reading mode. | `"ltr" \| "rtl"` | No | - |
| `disabled` | When `true`, prevents the user from interacting with radio items. | `boolean` | No | `false` |
| `form` | The `id` of the form that owns the field. Use it when the control is not inside that form. By default, the field belongs to the form it is inside. | `string` | No | - |
| `loop` | When `true`, keyboard navigation will loop from last item to first, and vice versa. | `boolean` | No | `true` |
| `modelValue` | The controlled value of the radio item to check. Can be binded as `v-model`. | `AcceptableValue` | No | - |
| `name` | The name of the field. Submitted with its owning form as part of a name/value pair. | `string` | No | - |
| `orientation` | The orientation of the component. | `"horizontal" \| "vertical"` | No | - |
| `required` | When `true`, indicates that the user must set the value before the owning form can be submitted. | `boolean` | No | `false` |

**Events**

| Name | Description | Type |
| --- | --- | --- |
| `beforeUpdate:modelValue` | Event handler called before the radio group value changes; call `details.cancel()` to keep the current value | `[payload: AcceptableValue, details: ChangeEventDetails<"item-press", Event>]` |
| `update:modelValue` | Event handler called when the radio group value changes | `[payload: AcceptableValue, details: ChangeEventDetails<"item-press", Event>]` |

**Slots**

| Name | Description | Type |
| --- | --- | --- |
| `modelValue` | Current input values | `null \| string \| number \| bigint \| Record<string, any>` |

</llm-only>
