<!-- This file was automatically generated. Do not edit it manually -->

<llm-exclude>
<PropsTable :data="[
  {
    'name': 'allValues',
    'description': '<p>Every value a parent checkbox (<code>CheckboxRoot</code> with <code>parent</code>) controls. The parent is\nchecked when all of them are in the model, unchecked when none are, and indeterminate otherwise.</p>\n',
    'type': 'AcceptableValue[]',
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
    'description': '<p>The value of the checkbox when it is initially rendered. Use when you do not need to control its value.</p>\n',
    'type': 'AcceptableValue[]',
    'required': false
  },
  {
    'name': 'dir',
    'description': '<p>The direction of navigation between items.</p>\n',
    'type': '\'ltr\' | \'rtl\'',
    'required': false
  },
  {
    'name': 'disabled',
    'description': '<p>When <code>true</code>, prevents the user from interacting with the checkboxes</p>\n',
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
    'name': 'loop',
    'description': '<p>Whether keyboard navigation should loop around</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'max',
    'description': '<p>The maximum number of values that can be selected. Once reached, the unchecked\ncheckboxes get <code>aria-disabled</code> but stay focusable, so consider telling users\nabout the limit. Style them with <code>[aria-disabled=&quot;true&quot;]</code>.</p>\n',
    'type': 'number | null',
    'required': false
  },
  {
    'name': 'modelValue',
    'description': '<p>The controlled value of the checkbox. Can be binded with v-model.</p>\n',
    'type': 'AcceptableValue[]',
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
    'description': '<p>The orientation of the group.\nMainly so arrow navigation is done accordingly (left &amp; right vs. up &amp; down)</p>\n',
    'type': '\'horizontal\' | \'vertical\'',
    'required': false
  },
  {
    'name': 'required',
    'description': '<p>When <code>true</code>, indicates that the user must set the value before the owning form can be submitted.</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'rovingFocus',
    'description': '<p>When <code>false</code>, navigating through the items using arrow keys will be disabled.</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'true'
  }
]" />

<EmitsTable :data="[
  {
    'name': 'beforeUpdate:modelValue',
    'description': '<p>Event handler called before the value of the checkbox group changes; <code>details.cancel()</code> vetoes the change.</p>\n',
    'type': '[value: AcceptableValue[], details: ChangeEventDetails&lt;\'item-press\', Event&gt;]'
  },
  {
    'name': 'update:modelValue',
    'description': '<p>Event handler called when the value of the checkbox changes.</p>\n',
    'type': '[value: AcceptableValue[], details: ChangeEventDetails&lt;\'item-press\', Event&gt;]'
  }
]" />
</llm-exclude>

<llm-only>

**Props**

| Name | Description | Type | Required | Default |
| --- | --- | --- | --- | --- |
| `allValues` | Every value a parent checkbox (`CheckboxRoot` with `parent`) controls. The parent is checked when all of them are in the model, unchecked when none are, and indeterminate otherwise. | `AcceptableValue[]` | No | - |
| `as` | The element or component this component should render as. Can be overwritten by `asChild`. | `AsTag \| Component` | No | `"div"` |
| `asChild` | Change the default rendered element for the one passed as a child, merging their props and behavior. Read our Composition guide for more details. | `boolean` | No | - |
| `defaultValue` | The value of the checkbox when it is initially rendered. Use when you do not need to control its value. | `AcceptableValue[]` | No | - |
| `dir` | The direction of navigation between items. | `"ltr" \| "rtl"` | No | - |
| `disabled` | When `true`, prevents the user from interacting with the checkboxes | `boolean` | No | - |
| `form` | The `id` of the form that owns the field. Use it when the control is not inside that form. By default, the field belongs to the form it is inside. | `string` | No | - |
| `loop` | Whether keyboard navigation should loop around | `boolean` | No | - |
| `max` | The maximum number of values that can be selected. Once reached, the unchecked checkboxes get `aria-disabled` but stay focusable, so consider telling users about the limit. Style them with `[aria-disabled="true"]`. | `number \| null` | No | - |
| `modelValue` | The controlled value of the checkbox. Can be binded with v-model. | `AcceptableValue[]` | No | - |
| `name` | The name of the field. Submitted with its owning form as part of a name/value pair. | `string` | No | - |
| `orientation` | The orientation of the group. Mainly so arrow navigation is done accordingly (left & right vs. up & down) | `"horizontal" \| "vertical"` | No | - |
| `required` | When `true`, indicates that the user must set the value before the owning form can be submitted. | `boolean` | No | - |
| `rovingFocus` | When `false`, navigating through the items using arrow keys will be disabled. | `boolean` | No | `true` |

**Events**

| Name | Description | Type |
| --- | --- | --- |
| `beforeUpdate:modelValue` | Event handler called before the value of the checkbox group changes; `details.cancel()` vetoes the change. | `[value: AcceptableValue[], details: ChangeEventDetails<"item-press", Event>]` |
| `update:modelValue` | Event handler called when the value of the checkbox changes. | `[value: AcceptableValue[], details: ChangeEventDetails<"item-press", Event>]` |

</llm-only>
