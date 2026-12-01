<!-- This file was automatically generated. Do not edit it manually -->

<llm-exclude>
<PropsTable :data="[
  {
    'name': 'estimateSize',
    'description': '<p>Estimated size (in px) of each item.</p>\n<p>A change of a numeric estimate measures the items again. A callback is not watched,\nas an inline callback is a new function on every render: when its results change,\ncall <code>virtualizer.measure()</code> on the exposed instance.</p>\n',
    'type': 'number | ((index: number) =&gt; number)',
    'required': false
  },
  {
    'name': 'hasMore',
    'description': '<p>Whether another page is available. Defaults to false. Adds one row for the <code>loading</code> slot.</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'false'
  },
  {
    'name': 'horizontal',
    'description': '<p>Whether to virtualize items horizontally.</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'infiniteScroll',
    'description': '<p>Emit <code>infinite-scroll</code> when the end of the options enters the rendered range. Independent of <code>hasMore</code>.</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'false'
  },
  {
    'name': 'options',
    'description': '<p>List of items</p>\n',
    'type': 'T',
    'required': true
  },
  {
    'name': 'overscan',
    'description': '<p>Number of items rendered outside the visible area</p>\n',
    'type': 'number',
    'required': false
  }
]" />

<EmitsTable :data="[
  {
    'name': 'infiniteScroll',
    'description': '<p>Emitted when the last item enters the rendered range.</p>\n',
    'type': '[]'
  },
  {
    'name': 'loadMore',
    'description': '<p>Emitted when the loading row enters the rendered range.</p>\n',
    'type': '[]'
  }
]" />

<SlotsTable :data="[
  {
    'name': 'option',
    'description': '',
    'type': 'T'
  },
  {
    'name': 'virtualizer',
    'description': '',
    'type': 'Virtualizer&lt;HTMLElement, Element&gt;'
  },
  {
    'name': 'virtualItem',
    'description': '',
    'type': 'VirtualItem'
  }
]" />
</llm-exclude>

<llm-only>

**Props**

| Name | Description | Type | Required | Default |
| --- | --- | --- | --- | --- |
| `estimateSize` | Estimated size (in px) of each item. A change of a numeric estimate measures the items again. A callback is not watched, as an inline callback is a new function on every render: when its results change, call virtualizer.measure() on the exposed instance. | `number \| ((index: number) => number)` | No | - |
| `hasMore` | Whether another page is available. Defaults to false. Adds one row for the loading slot. | `boolean` | No | `false` |
| `horizontal` | Whether to virtualize items horizontally. | `boolean` | No | - |
| `infiniteScroll` | Emit infinite-scroll when the end of the options enters the rendered range. Independent of hasMore. | `boolean` | No | `false` |
| `options` | List of items | `T` | Yes | - |
| `overscan` | Number of items rendered outside the visible area | `number` | No | - |

**Events**

| Name | Description | Type |
| --- | --- | --- |
| `infiniteScroll` | Emitted when the last item enters the rendered range. | `[]` |
| `loadMore` | Emitted when the loading row enters the rendered range. | `[]` |

**Slots**

| Name | Description | Type |
| --- | --- | --- |
| `option` |  | `T` |
| `virtualizer` |  | `Virtualizer<HTMLElement, Element>` |
| `virtualItem` |  | `VirtualItem` |

</llm-only>
