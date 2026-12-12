import { onTestFinished } from 'vitest'

interface Effect {
  dependencies: readonly unknown[]
  setup: () => void | (() => void)
  cleanup?: () => void
}

interface HookState {
  cursor: number
  values: unknown[]
  effects: Map<number, Effect>
  pendingEffects: Map<number, Effect>
}

let active: HookState

export const mockReactHooks = {
  useState<T>(initial: T | (() => T)) {
    const state = active
    const index = state.cursor++
    if (!(index in state.values)) state.values[index] = typeof initial === 'function' ? (initial as () => T)() : initial
    const set = (next: T | ((current: T) => T)) => {
      state.values[index] = typeof next === 'function' ? (next as (current: T) => T)(state.values[index] as T) : next
    }
    return [state.values[index] as T, set] as const
  },

  useRef<T>(initial: T) {
    return mockReactHooks.useState(() => ({ current: initial }))[0]
  },

  useEffect(setup: Effect['setup'], dependencies: readonly unknown[]) {
    const index = active.cursor++
    const previous = active.effects.get(index)
    if (!previous || dependencies.some((value, i) => !Object.is(value, previous.dependencies[i]))) {
      active.pendingEffects.set(index, { setup, dependencies })
    }
  },

  useCallback<T>(callback: T) {
    return callback
  },
}

// Call result() after driving a repository callback or timer to observe the next render.
export function mountHook<Args extends unknown[], Result>(hook: (...args: Args) => Result, ...initialArgs: Args) {
  const state: HookState = { cursor: 0, values: [], effects: new Map(), pendingEffects: new Map() }
  let args = initialArgs

  function render(...nextArgs: Args) {
    args = nextArgs
    state.cursor = 0
    active = state
    const result = hook(...args)
    for (const [index, effect] of state.pendingEffects) {
      state.effects.get(index)?.cleanup?.()
      effect.cleanup = effect.setup() ?? undefined
      state.effects.set(index, effect)
    }
    state.pendingEffects.clear()
    return result
  }

  onTestFinished(() => {
    for (const { cleanup } of state.effects.values()) cleanup?.()
  })
  render(...args)
  return { render, result: () => render(...args) }
}
