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
    'name': 'by',
    'description': '<p>Use this to compare objects by a particular field, or pass your own comparison function for complete control over how values are compared (a function runs for every value, strings included). Read once at setup: changing it after mount has no effect.</p>\n',
    'type': 'string | ((a: AcceptableValue, b: AcceptableValue) =&gt; boolean)',
    'required': false
  },
  {
    'name': 'defaultValue',
    'description': '<p>The value of the listbox when initially rendered. Use when you do not need to control the state of the Listbox</p>\n',
    'type': 'AcceptableValue | AcceptableValue[]',
    'required': false
  },
  {
    'name': 'dir',
    'description': '<p>The reading direction of the listbox when applicable. &lt;br&gt; If omitted, inherits globally from <code>ConfigProvider</code> or assumes LTR (left-to-right) reading mode.</p>\n',
    'type': '\'ltr\' | \'rtl\'',
    'required': false
  },
  {
    'name': 'disabled',
    'description': '<p>When <code>true</code>, prevents the user from interacting with listbox</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'filter',
    'description': '<p>Filters the items by the <code>ListboxFilter</code> search term: called as <code>filter(text, search, value)</code> with the item\'s\n<code>textValue</code> (or text content; in a <code>ListboxVirtualizer</code>, <code>textContent(option)</code>), it returns whether the item\nmatches. Items that do not match are not rendered, so keyboard navigation, typeahead and select-all skip them.\nOmitted or <code>null</code>, the listbox does not filter (filter the items yourself, or on a server).</p>\n',
    'type': 'ListboxFilterFunction&lt;AcceptableValue&gt; | null',
    'required': false
  },
  {
    'name': 'form',
    'description': '<p>The <code>id</code> of the form that owns the field. Use it when the control is not inside that form.\nBy default, the field belongs to the form it is inside.</p>\n',
    'type': 'string',
    'required': false
  },
  {
    'name': 'getNavigationIntent',
    'description': '<p>Resolves what a keydown means for keyboard navigation. Return <code>undefined</code> to fall back to the default mapping\n(arrows, Home, End, PageUp, PageDown — orientation and reading-direction aware), <code>null</code> to opt the key out (for\nEnter this also skips the selection), or <code>\'select\'</code> to select the highlighted item as Enter does. <code>ListboxFilter</code>\nnever passes unmodified printable keys (they stay text input), and Space on a focused item already selects it, so a\n<code>\'select\'</code> intent for Space does not select it twice.</p>\n',
    'type': '((event: KeyboardEvent) =&gt; ListboxNavigationIntent | null | undefined)',
    'required': false
  },
  {
    'name': 'highlightOnHover',
    'description': '<p>When <code>true</code>, hover over item will trigger highlight</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'keepFocusOnValueChange',
    'description': '<p>When <code>true</code>, a programmatic <code>modelValue</code> change made while focus is outside the listbox\n(e.g. on a text input) highlights the selected item without focusing it or scrolling the\npage to it, so focus stays where it is. A virtualized list still scrolls its own viewport\nto the item. When focus is already inside the listbox, focus follows the new highlight as\nusual. User interaction (click, keyboard, typeahead) is not affected. When <code>false</code>, the\nchange moves focus to the selected item and scrolls it into view.</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'true'
  },
  {
    'name': 'loop',
    'description': '<p>When <code>true</code>, keyboard navigation will loop from last item to first, and vice versa.</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'max',
    'description': '<p>Maximum number of options the user can select. Only applies when <code>multiple</code> is <code>true</code>.\nA selection that would go over it (click, &lt;kbd&gt;Enter&lt;/kbd&gt;, range or select-all) is blocked\nand emits <code>invalid</code>. <code>0</code> means no limit. It does not clamp a <code>modelValue</code> set programmatically.</p>\n',
    'type': 'number',
    'required': false
  },
  {
    'name': 'modelValue',
    'description': '<p>The controlled value of the listbox. Can be binded with <code>v-model</code>.</p>\n',
    'type': 'AcceptableValue | AcceptableValue[]',
    'required': false
  },
  {
    'name': 'multiple',
    'description': '<p>Whether multiple options can be selected or not.</p>\n',
    'type': 'boolean',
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
    'description': '<p>The orientation of the listbox. &lt;br&gt;Mainly so arrow navigation is done accordingly (left &amp; right vs. up &amp; down)</p>\n',
    'type': '\'horizontal\' | \'vertical\'',
    'required': false,
    'default': '\'vertical\''
  },
  {
    'name': 'required',
    'description': '<p>When <code>true</code>, indicates that the user must set the value before the owning form can be submitted.</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'selectionBehavior',
    'description': '<p>How multiple selection should behave in the collection.</p>\n',
    'type': '\'replace\' | \'toggle\'',
    'required': false,
    'default': '\'toggle\''
  }
]" />

<EmitsTable :data="[
  {
    'name': 'beforeUpdate:modelValue',
    'description': '<p>Event handler called before the value changes; call <code>details.cancel()</code> to keep the current value. The value is an array when <code>multiple</code>, and <code>undefined</code> when a single selection is cleared.</p>\n',
    'type': '[value: ListboxModelValue&lt;AcceptableValue, M&gt;, details: ChangeEventDetails&lt;ListboxChangeReason, Event&gt;]'
  },
  {
    'name': 'entryFocus',
    'description': '<p>Event handler called when container is being focused. Can be prevented.</p>\n',
    'type': '[event: CustomEvent&lt;any&gt;]'
  },
  {
    'name': 'highlight',
    'description': '<p>Event handler when highlighted element changes.</p>\n',
    'type': '[payload: { ref: HTMLElement; value: AcceptableValue; } | undefined]'
  },
  {
    'name': 'invalid',
    'description': '<p>Event handler called when a selection is blocked because it would go over <code>max</code>. The payload is the first value over the limit.</p>\n',
    'type': '[payload: AcceptableValue]'
  },
  {
    'name': 'leave',
    'description': '<p>Event handler called when the mouse leave the container</p>\n',
    'type': '[event: Event]'
  },
  {
    'name': 'update:modelValue',
    'description': '<p>Event handler called when the value changes.</p>\n',
    'type': '[value: ListboxModelValue&lt;AcceptableValue, M&gt;, details: ChangeEventDetails&lt;ListboxChangeReason, Event&gt;]'
  }
]" />

<SlotsTable :data="[
  {
    'name': 'modelValue',
    'description': '<p>Current active value</p>\n',
    'type': 'ListboxModelValue&lt;T, M&gt;'
  }
]" />
</llm-exclude>

<llm-only>

**Props**

| Name | Description | Type | Required | Default |
| --- | --- | --- | --- | --- |
| `as` | The element or component this component should render as. Can be overwritten by `asChild`. | `AsTag \| Component` | No | `"div"` |
| `asChild` | Change the default rendered element for the one passed as a child, merging their props and behavior. Read our Composition guide for more details. | `boolean` | No | - |
| `by` | Use this to compare objects by a particular field, or pass your own comparison function for complete control over how values are compared (a function runs for every value, strings included). Read once at setup: changing it after mount has no effect. | `string \| ((a: AcceptableValue, b: AcceptableValue) => boolean)` | No | - |
| `defaultValue` | The value of the listbox when initially rendered. Use when you do not need to control the state of the Listbox | `AcceptableValue \| AcceptableValue[]` | No | - |
| `dir` | The reading direction of the listbox when applicable. \<br> If omitted, inherits globally from `ConfigProvider` or assumes LTR (left-to-right) reading mode. | `"ltr" \| "rtl"` | No | - |
| `disabled` | When `true`, prevents the user from interacting with listbox | `boolean` | No | - |
| `filter` | Filters the items by the `ListboxFilter` search term: called as `filter(text, search, value)` with the item's `textValue` (or text content; in a `ListboxVirtualizer`, `textContent(option)`), it returns whether the item matches. Items that do not match are not rendered, so keyboard navigation, typeahead and select-all skip them. Omitted or `null`, the listbox does not filter (filter the items yourself, or on a server). | `ListboxFilterFunction<AcceptableValue> \| null` | No | - |
| `form` | The `id` of the form that owns the field. Use it when the control is not inside that form. By default, the field belongs to the form it is inside. | `string` | No | - |
| `getNavigationIntent` | Resolves what a keydown means for keyboard navigation. Return `undefined` to fall back to the default mapping (arrows, Home, End, PageUp, PageDown — orientation and reading-direction aware), `null` to opt the key out (for Enter this also skips the selection), or `'select'` to select the highlighted item as Enter does. `ListboxFilter` never passes unmodified printable keys (they stay text input), and Space on a focused item already selects it, so a `'select'` intent for Space does not select it twice. | `((event: KeyboardEvent) => ListboxNavigationIntent \| null \| undefined)` | No | - |
| `highlightOnHover` | When `true`, hover over item will trigger highlight | `boolean` | No | - |
| `keepFocusOnValueChange` | When `true`, a programmatic `modelValue` change made while focus is outside the listbox (e.g. on a text input) highlights the selected item without focusing it or scrolling the page to it, so focus stays where it is. A virtualized list still scrolls its own viewport to the item. When focus is already inside the listbox, focus follows the new highlight as usual. User interaction (click, keyboard, typeahead) is not affected. When `false`, the change moves focus to the selected item and scrolls it into view. | `boolean` | No | `true` |
| `loop` | When `true`, keyboard navigation will loop from last item to first, and vice versa. | `boolean` | No | - |
| `max` | Maximum number of options the user can select. Only applies when `multiple` is `true`. A selection that would go over it (click, \<kbd>Enter\</kbd>, range or select-all) is blocked and emits `invalid`. `0` means no limit. It does not clamp a `modelValue` set programmatically. | `number` | No | - |
| `modelValue` | The controlled value of the listbox. Can be binded with `v-model`. | `AcceptableValue \| AcceptableValue[]` | No | - |
| `multiple` | Whether multiple options can be selected or not. | `boolean` | No | - |
| `name` | The name of the field. Submitted with its owning form as part of a name/value pair. | `string` | No | - |
| `orientation` | The orientation of the listbox. \<br>Mainly so arrow navigation is done accordingly (left & right vs. up & down) | `"horizontal" \| "vertical"` | No | `"vertical"` |
| `required` | When `true`, indicates that the user must set the value before the owning form can be submitted. | `boolean` | No | - |
| `selectionBehavior` | How multiple selection should behave in the collection. | `"replace" \| "toggle"` | No | `"toggle"` |

**Events**

| Name | Description | Type |
| --- | --- | --- |
| `beforeUpdate:modelValue` | Event handler called before the value changes; call `details.cancel()` to keep the current value. The value is an array when `multiple`, and `undefined` when a single selection is cleared. | `[value: ListboxModelValue<AcceptableValue, M>, details: ChangeEventDetails<ListboxChangeReason, Event>]` |
| `entryFocus` | Event handler called when container is being focused. Can be prevented. | `[event: CustomEvent<any>]` |
| `highlight` | Event handler when highlighted element changes. | `[payload: { ref: HTMLElement; value: AcceptableValue; } \| undefined]` |
| `invalid` | Event handler called when a selection is blocked because it would go over `max`. The payload is the first value over the limit. | `[payload: AcceptableValue]` |
| `leave` | Event handler called when the mouse leave the container | `[event: Event]` |
| `update:modelValue` | Event handler called when the value changes. | `[value: ListboxModelValue<AcceptableValue, M>, details: ChangeEventDetails<ListboxChangeReason, Event>]` |

**Slots**

| Name | Description | Type |
| --- | --- | --- |
| `modelValue` | Current active value | `ListboxModelValue<T, M>` |

</llm-only>
