<!-- This file was automatically generated. Do not edit it manually -->

<llm-exclude>
<PropsTable :data="[
  {
    'name': 'align',
    'description': '<p>Placement of the viewport for css variables <code>(--reka-navigation-menu-viewport-left, --reka-navigation-menu-viewport-top)</code>.</p>\n',
    'type': '\'start\' | \'center\' | \'end\'',
    'required': false,
    'default': '\'center\''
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
    'name': 'avoidClipping',
    'description': '<p>When <code>true</code>, keeps the viewport inside the ancestors that clip it (an <code>overflow</code> other\nthan <code>visible</code>, or paint containment) instead of the document, and sets the position\ncss variables in the coordinates of the viewport\'s containing block.</p>\n',
    'type': 'boolean',
    'required': false
  },
  {
    'name': 'forceMount',
    'description': '<p>Used to force mounting when more control is needed. Useful when\ncontrolling animation with Vue animation libraries.</p>\n',
    'type': 'boolean',
    'required': false
  }
]" />

<SlotsTable :data="[
  {
    'name': 'width',
    'description': '<p>Width of the active content in pixels, <code>undefined</code> until it is measured</p>\n',
    'type': 'number | undefined'
  },
  {
    'name': 'height',
    'description': '<p>Height of the active content in pixels, <code>undefined</code> until it is measured</p>\n',
    'type': 'number | undefined'
  },
  {
    'name': 'left',
    'description': '<p>Value of <code>--reka-navigation-menu-viewport-left</code> in pixels, <code>undefined</code> until it is measured</p>\n',
    'type': 'number | undefined'
  },
  {
    'name': 'top',
    'description': '<p>Value of <code>--reka-navigation-menu-viewport-top</code> in pixels, <code>undefined</code> until it is measured</p>\n',
    'type': 'number | undefined'
  }
]" />
</llm-exclude>

<llm-only>

**Props**

| Name | Description | Type | Required | Default |
| --- | --- | --- | --- | --- |
| `align` | Placement of the viewport for css variables (--reka-navigation-menu-viewport-left, --reka-navigation-menu-viewport-top). | `"start" \| "center" \| "end"` | No | `"center"` |
| `as` | The element or component this component should render as. Can be overwritten by asChild. | `AsTag \| Component` | No | `"div"` |
| `asChild` | Change the default rendered element for the one passed as a child, merging their props and behavior. Read our Composition guide for more details. | `boolean` | No | - |
| `avoidClipping` | When true, keeps the viewport inside the ancestors that clip it (an overflow other than visible, or paint containment) instead of the document, and sets the position css variables in the coordinates of the viewport's containing block. | `boolean` | No | - |
| `forceMount` | Used to force mounting when more control is needed. Useful when controlling animation with Vue animation libraries. | `boolean` | No | - |

**Slots**

| Name | Description | Type |
| --- | --- | --- |
| `width` | Width of the active content in pixels, undefined until it is measured | `number \| undefined` |
| `height` | Height of the active content in pixels, undefined until it is measured | `number \| undefined` |
| `left` | Value of --reka-navigation-menu-viewport-left in pixels, undefined until it is measured | `number \| undefined` |
| `top` | Value of --reka-navigation-menu-viewport-top in pixels, undefined until it is measured | `number \| undefined` |

</llm-only>
