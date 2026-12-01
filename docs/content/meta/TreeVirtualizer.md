<!-- This file was automatically generated. Do not edit it manually -->

<llm-exclude>
<PropsTable :data="[
  {
    'name': 'estimateSize',
    'description': '<p>Estimated size (in px) of each item</p>\n',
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
    'name': 'infiniteScroll',
    'description': '<p>Emit <code>infinite-scroll</code> when the end of the expanded items enters the rendered range. Independent of <code>hasMore</code>.</p>\n',
    'type': 'boolean',
    'required': false,
    'default': 'false'
  },
  {
    'name': 'loadMoreChunkSize',
    'description': '<p>Number of root items requested by each <code>load-more</code> event.</p>\n',
    'type': 'number',
    'required': false,
    'default': '25'
  },
  {
    'name': 'overscan',
    'description': '<p>Number of items rendered outside the visible area</p>\n',
    'type': 'number',
    'required': false
  },
  {
    'name': 'textContent',
    'description': '<p>Text content for each item to achieve type-ahead feature</p>\n',
    'type': '((item: Record&lt;string, any&gt;) =&gt; string)',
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
    'description': '<p>Emitted with the requested chunk size when the loading row enters the rendered range.</p>\n',
    'type': '[chunkSize: number]'
  }
]" />

<SlotsTable :data="[
  {
    'name': 'item',
    'description': '',
    'type': 'FlattenedItem&lt;Record&lt;string, any&gt;&gt;'
  },
  {
    'name': 'virtualizer',
    'description': '',
    'type': 'Virtualizer&lt;Element | Window, Element&gt;'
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
| `estimateSize` | Estimated size (in px) of each item | `number \| ((index: number) => number)` | No | - |
| `hasMore` | Whether another page is available. Defaults to false. Adds one row for the loading slot. | `boolean` | No | `false` |
| `infiniteScroll` | Emit infinite-scroll when the end of the expanded items enters the rendered range. Independent of hasMore. | `boolean` | No | `false` |
| `loadMoreChunkSize` | Number of root items requested by each load-more event. | `number` | No | `25` |
| `overscan` | Number of items rendered outside the visible area | `number` | No | - |
| `textContent` | Text content for each item to achieve type-ahead feature | `((item: Record<string, any>) => string)` | No | - |

**Events**

| Name | Description | Type |
| --- | --- | --- |
| `infiniteScroll` | Emitted when the last item enters the rendered range. | `[]` |
| `loadMore` | Emitted with the requested chunk size when the loading row enters the rendered range. | `[chunkSize: number]` |

**Slots**

| Name | Description | Type |
| --- | --- | --- |
| `item` |  | `FlattenedItem<Record<string, any>>` |
| `virtualizer` |  | `Virtualizer<Element \| Window, Element>` |
| `virtualItem` |  | `VirtualItem` |

</llm-only>
