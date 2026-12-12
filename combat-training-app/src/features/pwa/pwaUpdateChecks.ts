import { isActiveWorkoutPath } from '@/application/auth/resolveAuthRoute'

const minCheckIntervalMs = 15 * 60 * 1000
const hourlyCheckIntervalMs = 60 * 60 * 1000

interface UpdateCheckState {
  now: number
  lastCheckAt: number
  visible: boolean
  pathname: string
}

export function shouldCheckForPwaUpdate({ now, lastCheckAt, visible, pathname }: UpdateCheckState): boolean {
  return visible && now - lastCheckAt >= minCheckIntervalMs && !isActiveWorkoutPath(pathname.toLowerCase())
}

export function watchForPwaUpdates(registration: { update(): Promise<unknown> }): () => void {
  // Registering the worker already checks the version on page load.
  let lastCheckAt = Date.now()
  function check() {
    const now = Date.now()
    const visible = document.visibilityState === 'visible'
    if (!shouldCheckForPwaUpdate({ now, lastCheckAt, visible, pathname: window.location.pathname })) return

    // Count attempts before calling update so both triggers share the same cooldown.
    lastCheckAt = now
    void registration.update().catch(() => {
      // The app can be offline. The next eligible check can retry.
    })
  }

  document.addEventListener('visibilitychange', check)
  const interval = window.setInterval(check, hourlyCheckIntervalMs)
  return () => {
    document.removeEventListener('visibilitychange', check)
    window.clearInterval(interval)
  }
}
