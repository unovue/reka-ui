import { ReactiveEffect } from 'vue'

/**
 * Runs `fn` without the reactive effect around it tracking what `fn` reads.
 *
 * A scope's cleanup needs it when it runs other code (an event's handlers): a component that
 * unmounts is cleaned up inside its parent's render, which would then depend on whatever that
 * code reads. The parent renders a second time when it changes (#613), and keeps the unmounted
 * component in memory while it doesn't (#3726).
 *
 * The reads are tracked by an effect of their own, stopped right after: `vue` doesn't export
 * `pauseTracking`.
 *
 * @internal
 */
export function untracked<T>(fn: () => T): T {
  const effect = new ReactiveEffect(fn)
  try {
    return effect.run()
  }
  finally {
    effect.stop()
  }
}
