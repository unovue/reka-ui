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
    'name': 'disabled',
    'description': '<p>When <code>true</code>, prevents the user from interacting with the toggle.</p>\n',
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
    'name': 'value',
    'description': '<p>A string value for the toggle group item. All items within a toggle group should use a unique value.</p>\n',
    'type': 'AcceptableValue',
    'required': true
  }
]" />

<SlotsTable :data="[
  {
    'name': 'modelValue',
    'description': '<p>Current value</p>\n',
    'type': 'boolean | null | undefined'
  },
  {
    'name': 'state',
    'description': '<p>Current state</p>\n',
    'type': '\'checked\' | \'unchecked\''
  },
  {
    'name': 'pressed',
    'description': '<p>Current pressed state</p>\n',
    'type': 'boolean | null | undefined'
  },
  {
    'name': 'disabled',
    'description': '<p>Current disabled state</p>\n',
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
| `disabled` | When `true`, prevents the user from interacting with the toggle. | `boolean` | No | - |
| `form` | The `id` of the form that owns the field. Use it when the control is not inside that form. By default, the field belongs to the form it is inside. | `string` | No | - |
| `value` | A string value for the toggle group item. All items within a toggle group should use a unique value. | `AcceptableValue` | Yes | - |

**Slots**

| Name | Description | Type |
| --- | --- | --- |
| `modelValue` | Current value | `boolean \| null \| undefined` |
| `state` | Current state | `"checked" \| "unchecked"` |
| `pressed` | Current pressed state | `boolean \| null \| undefined` |
| `disabled` | Current disabled state | `boolean` |

</llm-only>
