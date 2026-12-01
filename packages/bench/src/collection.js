// Large collections (scenario `collection`, opt-in): ONE instance of ./collection/<Family>.vue
// with 1,000 / 5,000 items. These fixtures are separate from ./fixtures, so the mount scenario's
// numbers never depend on them. See collectionScenario() in main.js for how each hook is used.
//   open     open the popup (popup families); `opened` is its end state
//   focus    put focus where the keyboard interaction starts
//   navKey   the key pressed up to 50 times
//   marker   element that moves on every key press (highlight or focus)
//   type     type one typeahead / filter character; `typed` is its end state (default: the
//            marker moved); `untype` undoes it (untimed)
//   select   select the given item; `selected` is its end state
import { nextTick } from 'vue'
import { $, $$, hover, key, press, typeInto } from './families.js'

export const COLLECTION_SIZES = [1000, 5000]

const LETTERS = 'abcdefghijklmnopqrstuvwxyz'
// Labels start with a rotating letter, so one typeahead character always has a next match.
export function makeOpts(items) {
  return Array.from({ length: items }, (_, i) => ({ value: `v${i}`, label: `${LETTERS[i % 26]} option ${i}` }))
}
// Folders of ten (one folder + nine files), all expanded: `items` visible rows.
export function makeTree(items) {
  const roots = []
  for (let i = 0; i < items; i++) {
    const node = { title: `${LETTERS[i % 26]} node ${i}` }
    if (i % 10 === 0)
      roots.push({ ...node, children: [] })
    else
      roots.at(-1).children.push(node)
  }
  return roots
}
export const folderKeys = tree => tree.filter(n => n.children.length).map(n => n.title)

// A macrotask that is neither a timer (nested timers are clamped to 4 ms) nor a frame.
export function task() {
  return new Promise((r) => {
    const c = new MessageChannel()
    c.port1.onmessage = () => r()
    c.port2.postMessage(0)
  })
}
// Style + layout, synchronously: what the browser would do before the next paint.
export const layout = () => document.body.offsetHeight
export const active = () => document.activeElement ?? document.body

// Resolves as soon as `cond()` holds: checked after Vue's flush, then after every macrotask.
export async function until(cond, what, timeout = 20000) {
  await nextTick()
  const start = performance.now()
  while (!cond()) {
    if (performance.now() - start > timeout)
      throw new Error(`timeout waiting for: ${what}`)
    await task()
  }
}

const highlighted = root => $('[data-highlighted]', root)
const option = (root, k) => $$('[role="option"]', root)[k]
const pressed = el => el.getAttribute('aria-pressed') === 'true' || el.getAttribute('data-state') === 'on'

// Families that move focus with the arrow keys (roving focus).
function roving(role, navKey = 'ArrowDown') {
  return {
    focus: root => $(`[role="${role}"]`, root).focus(),
    navKey,
    marker: active,
  }
}

export const COLLECTIONS = {
  Combobox: {
    open: root => press($('.trg', root)),
    opened: () => !!$('[role="option"]'),
    focus: root => $('input', root).focus(),
    navKey: 'ArrowDown',
    marker: () => highlighted(document),
    // filter down to the options containing the character, then (untimed) back to all of them
    type: (root, ch) => typeInto($('input', root), ch),
    typed: (root, ch, before) => $$('[role="option"]').length !== before.options,
    untype: root => typeInto($('input', root), ''),
    select: (root, k) => press(option(document, k)),
    selected: () => !$('[role="listbox"]'),
  },
  DropdownMenu: {
    open: root => press($('.trg', root)),
    opened: () => !!$('[role="menuitem"]'),
    focus: () => $('[role="menu"]').focus(),
    navKey: 'ArrowDown',
    marker: active,
    type: (root, ch) => key(active(), ch),
    select: (root, k) => press($$('[role="menuitem"]')[k]),
    selected: () => !$('[role="menu"]'),
  },
  Listbox: {
    focus: root => $('[role="listbox"]', root).focus(),
    navKey: 'ArrowDown',
    marker: highlighted,
    type: (root, ch) => key(active(), ch),
    select: (root, k) => press(option(root, k)),
    selected: (root, k) => option(root, k).getAttribute('aria-selected') === 'true',
  },
  RadioGroup: {
    ...roving('radio'),
    select: (root, k) => press($$('[role="radio"]', root)[k]),
    selected: (root, k) => $$('[role="radio"]', root)[k].getAttribute('aria-checked') === 'true',
  },
  Select: {
    open: root => press($('.trg', root)),
    opened: () => !!$('[role="option"]'),
    focus: () => {},
    navKey: 'ArrowDown',
    marker: active,
    type: (root, ch) => key(active(), ch),
    select: (root, k) => {
      const el = option(document, k)
      hover(el, 'pointermove')
      press(el)
    },
    selected: () => !$('[role="listbox"]'),
  },
  Tabs: {
    ...roving('tab', 'ArrowRight'),
    select: (root, k) => press($$('[role="tab"]', root)[k]),
    selected: (root, k) => $$('[role="tab"]', root)[k].getAttribute('aria-selected') === 'true',
  },
  ToggleGroup: {
    focus: root => $('button', root).focus(),
    navKey: 'ArrowRight',
    marker: active,
    select: (root, k) => press($$('button', root)[k]),
    selected: (root, k) => pressed($$('button', root)[k]),
  },
  Tree: {
    ...roving('treeitem'),
    type: (root, ch) => key(active(), ch),
    select: (root, k) => press($$('[role="treeitem"]', root)[k]),
    selected: (root, k) => $$('[role="treeitem"]', root)[k].getAttribute('aria-selected') === 'true',
  },
}
