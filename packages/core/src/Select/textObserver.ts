const OPTIONS: MutationObserverInit = { characterData: true, childList: true, subtree: true }

/**
 * One MutationObserver for many text elements; a record runs the callback of
 * the observed element it is in.
 *
 * @internal
 */
export class TextObserver {
  private observer: MutationObserver | undefined = undefined
  private readonly callbacks = new Map<Node, () => void>()

  observe(element: Node, callback: () => void): void {
    if (typeof MutationObserver === 'undefined')
      return
    this.observer ??= new MutationObserver(records => this.flush(records))
    this.callbacks.set(element, callback)
    this.observer.observe(element, OPTIONS)
  }

  unobserve(element: Node | null | undefined): void {
    if (element)
      this.callbacks.delete(element)
    // A MutationObserver cannot unobserve one target. Records from a removed
    // element find no callback and are ignored.
  }

  disconnect(): void {
    this.observer?.disconnect()
    this.observer = undefined
    this.callbacks.clear()
  }

  private flush(records: MutationRecord[]): void {
    const ran = new Set<() => void>()
    for (const record of records) {
      for (let node: Node | null = record.target; node; node = node.parentNode) {
        const callback = this.callbacks.get(node)
        if (callback) {
          if (!ran.has(callback)) {
            ran.add(callback)
            callback()
          }
          break
        }
      }
    }
  }
}
