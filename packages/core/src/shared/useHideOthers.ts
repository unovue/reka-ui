import type { MaybeElementRef } from '@vueuse/core'
import type { WatchStopHandle } from 'vue'
import { unrefElement } from '@vueuse/core'
import { supportsInert } from 'aria-hidden'
import { nextTick, onBeforeUnmount, watch } from 'vue'
import { injectConfigProviderContext } from '@/ConfigProvider/ConfigProvider.vue'
import { context as dismissableLayerContext } from '@/DismissableLayer/context'
import { agentRegistrar } from './useAgentRegistration'

type SuppressionMode = 'inert' | 'aria-hidden'

interface LayerEntry {
  el: Element
  mode: SuppressionMode
}

interface AttrState {
  attr: SuppressionMode
  marker: 'data-inert-ed' | 'data-aria-hidden'
  applied: Set<Element>
  uncontrolled: Set<Element>
}

interface DocumentState {
  layers: LayerEntry[]
  inert: AttrState
  ariaHidden: AttrState
}

const documentStates = new Map<HTMLElement, DocumentState>()
let inertLayerCount = 0
let stopBranchWatch: WatchStopHandle | undefined

function unwrapHost(node: Node | null): Element | null {
  return node && ((node as ShadowRoot).host || unwrapHost(node.parentNode))
}

function resolveTarget(body: HTMLElement, target: Element): Element | null {
  if (body.contains(target))
    return target
  const host = unwrapHost(target)
  return host && body.contains(host) ? host : null
}

function collectOthers(body: HTMLElement, targets: Element[]): Set<Element> {
  const elementsToKeep = new Set<Element>()
  const elementsToStop = new Set(targets)
  const keep = (el: Node | null) => {
    if (!el || elementsToKeep.has(el as Element))
      return
    elementsToKeep.add(el as Element)
    if (el !== body)
      keep(el.parentNode)
  }
  targets.forEach(keep)

  const others = new Set<Element>()
  const walk = (parent: Element) => {
    if (elementsToStop.has(parent))
      return
    for (let i = 0; i < parent.children.length; i++) {
      const node = parent.children[i]
      if (elementsToKeep.has(node))
        walk(node)
      else
        others.add(node)
    }
  }
  walk(body)
  return others
}

function reconcileAttr(state: AttrState, nextNodes: Set<Element>) {
  for (const node of state.applied) {
    if (!nextNodes.has(node)) {
      if (!state.uncontrolled.has(node))
        node.removeAttribute(state.attr)
      state.uncontrolled.delete(node)
      node.removeAttribute(state.marker)
      state.applied.delete(node)
    }
  }
  for (const node of nextNodes) {
    if (state.applied.has(node))
      continue
    try {
      const value = node.getAttribute(state.attr)
      const alreadySet = value !== null && value !== 'false'
      if (alreadySet)
        state.uncontrolled.add(node)
      else
        node.setAttribute(state.attr, 'true')
      node.setAttribute(state.marker, 'true')
      state.applied.add(node)
    }
    catch {}
  }
}

function syncDocument(body: HTMLElement) {
  const docState = documentStates.get(body)
  if (!docState)
    return

  const { layers } = docState
  const active = layers
    .map(layer => ({ layer, resolved: resolveTarget(body, layer.el) }))
    .filter((entry): entry is { layer: LayerEntry, resolved: Element } => entry.resolved !== null)

  // Compute each control attribute independently so overlapping `inert` and
  // `aria-hidden` layers never share counters or leave stale attributes behind.
  const collectForMode = (mode: SuppressionMode) => {
    let lastIndex = -1
    for (let i = active.length - 1; i >= 0; i--) {
      if (active[i].layer.mode === mode) {
        lastIndex = i
        break
      }
    }
    if (lastIndex === -1)
      return new Set<Element>()

    // Keep the newest layer of this mode, any newer active layer regardless of
    // mode (clearing earlier suppression on a newly activated retained modal and
    // its ancestors), live regions, and (for inert mode) DismissableLayer branches.
    const targets: Element[] = active.slice(lastIndex).map(entry => entry.resolved)
    for (const el of body.querySelectorAll('[aria-live]')) {
      const resolved = resolveTarget(body, el)
      if (resolved)
        targets.push(resolved)
    }
    if (mode === 'inert') {
      const doc = body.ownerDocument
      for (const branch of dismissableLayerContext.branches) {
        if (branch.ownerDocument !== doc || !branch.isConnected)
          continue
        const resolved = resolveTarget(body, branch)
        if (resolved)
          targets.push(resolved)
      }
    }
    return collectOthers(body, targets)
  }

  reconcileAttr(docState.inert, collectForMode('inert'))
  reconcileAttr(docState.ariaHidden, collectForMode('aria-hidden'))

  if (layers.length === 0)
    documentStates.delete(body)
}

function updateBranchWatcher() {
  if (inertLayerCount > 0 && !stopBranchWatch) {
    stopBranchWatch = watch(
      () => [...dismissableLayerContext.branches],
      () => {
        for (const [body, docState] of documentStates) {
          if (docState.layers.some(layer => layer.mode === 'inert'))
            syncDocument(body)
        }
      },
      { flush: 'sync' },
    )
  }
  else if (inertLayerCount === 0 && stopBranchWatch) {
    stopBranchWatch()
    stopBranchWatch = undefined
  }
}

/**
 * Hides other elements from assistive technology after the target's auto-focus.
 * Restores them when the target clears or its owner starts unmounting, before
 * focus can return to the background.
 */
export function useHideOthers(target: MaybeElementRef) {
  const config = injectConfigProviderContext(null)
  let active: { body: HTMLElement, entry: LayerEntry } | undefined

  function release() {
    if (!active)
      return
    const { body, entry } = active
    active = undefined
    const docState = documentStates.get(body)
    if (!docState)
      return
    const index = docState.layers.indexOf(entry)
    if (index === -1)
      return
    docState.layers.splice(index, 1)
    if (entry.mode === 'inert') {
      inertLayerCount--
      updateBranchWatcher()
    }
    syncDocument(body)
  }

  watch(() => unrefElement(target), async (el, _, onCleanup) => {
    release()
    // disable hideOthers on test mode
    if (import.meta.env.MODE === 'test' || !el)
      return

    let cancelled = false
    onCleanup(() => { cancelled = true })
    // This synchronous watcher can run before descendants receive their props.
    // Let them render, then let FocusScope's nextTick auto-focus move focus inside.
    await nextTick()
    await nextTick()
    if (cancelled || !el.isConnected)
      return
    // Skip if inside a closed native popover
    // Use try/catch as `:popover-open` pseudo-class is not supported in all browsers (e.g. Safari 18)
    let isInsideClosedPopover = false
    try {
      isInsideClosedPopover = !!el?.closest('[popover]:not(:popover-open)')
    }
    catch {}
    if (!isInsideClosedPopover) {
      const body = el.ownerDocument.body
      if (!body)
        return
      const mode: SuppressionMode = config?.modalInert?.value && supportsInert() ? 'inert' : 'aria-hidden'
      // The agent bridge, when there is one, notes what the app hid itself before everything else is hidden too.
      agentRegistrar.hiding?.()
      let docState = documentStates.get(body)
      if (!docState) {
        docState = {
          layers: [],
          inert: { attr: 'inert', marker: 'data-inert-ed', applied: new Set(), uncontrolled: new Set() },
          ariaHidden: { attr: 'aria-hidden', marker: 'data-aria-hidden', applied: new Set(), uncontrolled: new Set() },
        }
        documentStates.set(body, docState)
      }
      const entry: LayerEntry = { el, mode }
      docState.layers.push(entry)
      active = { body, entry }
      if (mode === 'inert') {
        inertLayerCount++
        updateBranchWatcher()
      }
      syncDocument(body)
    }
  }, { flush: 'sync' })

  // Restore the background before a descendant FocusScope restores focus to it.
  onBeforeUnmount(release)
}
