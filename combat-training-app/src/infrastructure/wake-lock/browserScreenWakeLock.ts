import type { ScreenWakeLockService } from '@/application/wake-lock/screenWakeLock'

const REACQUIRE_DELAY_MS = 1_000
const MAX_REACQUIRE_ATTEMPTS = 3

function release(sentinel: WakeLockSentinel): void {
  try {
    void sentinel.release().catch(() => {})
  } catch {
    // Releasing an already revoked lock is best effort.
  }
}

export function createBrowserScreenWakeLock(): ScreenWakeLockService {
  let active = false
  let generation = 0
  let pendingGeneration: number | null = null
  let sentinel: WakeLockSentinel | null = null
  let reacquireTimer: ReturnType<typeof setTimeout> | null = null
  let reacquireAttempts = 0

  function releaseCurrent(): void {
    const previous = sentinel
    sentinel = null
    if (previous !== null) {
      release(previous)
    }
  }

  function scheduleReacquire(): void {
    if (!active || document.visibilityState !== 'visible' ||
        reacquireTimer !== null || reacquireAttempts >= MAX_REACQUIRE_ATTEMPTS) {
      return
    }

    reacquireTimer = setTimeout(() => {
      reacquireTimer = null
      reacquireAttempts += 1
      void acquire(true)
    }, REACQUIRE_DELAY_MS)
  }

  async function acquire(retrying = false): Promise<void> {
    if (!active || typeof navigator === 'undefined' || !navigator.wakeLock ||
        typeof document === 'undefined' || document.visibilityState !== 'visible' ||
        pendingGeneration === generation || reacquireTimer !== null || (sentinel !== null && !sentinel.released)) {
      return
    }

    const requestedGeneration = generation
    pendingGeneration = requestedGeneration

    try {
      const acquired = await navigator.wakeLock.request('screen')

      if (!active || generation !== requestedGeneration || document.visibilityState !== 'visible') {
        release(acquired)
        return
      }

      if (acquired.released) {
        scheduleReacquire()
        return
      }

      sentinel = acquired
      acquired.addEventListener('release', () => {
        if (sentinel === acquired) {
          sentinel = null
          scheduleReacquire()
        }
      }, { once: true })
    } catch {
      // Only a browser revocation starts a series of retries; initial denial remains a silent fallback.
      if (retrying && generation === requestedGeneration) {
        scheduleReacquire()
      }
    } finally {
      if (pendingGeneration === requestedGeneration) {
        pendingGeneration = null
      }
    }
  }

  function stopAcquiring(): void {
    generation += 1
    pendingGeneration = null
    if (reacquireTimer !== null) {
      clearTimeout(reacquireTimer)
      reacquireTimer = null
    }
    reacquireAttempts = 0
    releaseCurrent()
  }

  function handleVisibilityChange(): void {
    if (document.visibilityState === 'visible') {
      void acquire()
    } else {
      stopAcquiring()
    }
  }

  return {
    activate() {
      if (active || typeof document === 'undefined') {
        return
      }

      active = true
      document.addEventListener('visibilitychange', handleVisibilityChange)
      void acquire()
    },
    dispose() {
      active = false
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange)
      }
      stopAcquiring()
    },
  }
}
