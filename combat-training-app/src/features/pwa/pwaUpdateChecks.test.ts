import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { shouldCheckForPwaUpdate, watchForPwaUpdates } from './pwaUpdateChecks'

const minute = 60_000
const registeredAt = Date.parse('2026-12-11T12:00:00Z')

describe('shouldCheckForPwaUpdate', () => {
  const updateContext = { lastCheckAt: registeredAt, visible: true, pathname: '/' }
  it.each([[0, false], [15 * minute - 1, false], [15 * minute, true], [24 * 60 * minute, true]] as const)(
    'checks after %i ms only when the minimum interval has elapsed', (elapsed, expected) => {
      expect(shouldCheckForPwaUpdate({ ...updateContext, now: registeredAt + elapsed })).toBe(expected)
    },
  )

  it('skips the hidden tab even after a day', () => {
    expect(shouldCheckForPwaUpdate({ ...updateContext, now: registeredAt + 24 * 60 * minute, visible: false })).toBe(false)
  })

  it.each(['/workouts/example/active', '/WORKOUTS/example/ACTIVE/', '/quick-timer/active', '/quick-timer/active/'])(
    'skips checks on the active workout route %s', (pathname) => {
      expect(shouldCheckForPwaUpdate({ ...updateContext, now: registeredAt + 60 * minute, pathname })).toBe(false)
    },
  )
})

describe('watchForPwaUpdates', () => {
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  const location = { pathname: '/' }
  const update = vi.fn<() => Promise<unknown>>()
  let stop: () => void

  beforeEach(() => {
    vi.useFakeTimers({ now: registeredAt })
    page.visibilityState = 'visible'
    location.pathname = '/'
    update.mockReset().mockResolvedValue(undefined)
    vi.stubGlobal('document', page)
    vi.stubGlobal('window', { location, setInterval, clearInterval })
    stop = watchForPwaUpdates({ update })
  })

  afterEach(() => {
    stop()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  function changeVisibility(visibility: 'visible' | 'hidden') {
    page.visibilityState = visibility
    page.dispatchEvent(new Event('visibilitychange'))
  }

  it('skips hours in the background and checks once on resume, then respects hourly and throttled triggers', () => {
    changeVisibility('hidden')
    vi.advanceTimersByTime(119 * minute)
    expect(update).not.toHaveBeenCalled()

    changeVisibility('visible')
    expect(update).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(minute)
    changeVisibility('hidden')
    changeVisibility('visible')
    expect(update).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(60 * minute)
    expect(update).toHaveBeenCalledTimes(2)
  })

  it('skips both triggers during a workout and can check on resume after leaving it', () => {
    location.pathname = '/quick-timer/active'
    changeVisibility('hidden')
    vi.advanceTimersByTime(60 * minute)
    changeVisibility('visible')
    vi.advanceTimersByTime(60 * minute)
    expect(update).not.toHaveBeenCalled()

    location.pathname = '/quick-timer'
    changeVisibility('hidden')
    changeVisibility('visible')
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('throttles rejected attempts and retries on the next eligible trigger', async () => {
    update.mockRejectedValueOnce(new Error('Offline'))
    await vi.advanceTimersByTimeAsync(60 * minute)
    expect(update).toHaveBeenCalledTimes(1)
    changeVisibility('hidden')
    changeVisibility('visible')
    expect(update).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(15 * minute)
    changeVisibility('hidden')
    changeVisibility('visible')
    expect(update).toHaveBeenCalledTimes(2)
  })

  it('cleans up the interval and visibility listener', () => {
    stop()
    vi.advanceTimersByTime(60 * minute)
    changeVisibility('hidden')
    changeVisibility('visible')
    expect(update).not.toHaveBeenCalled()
  })
})
