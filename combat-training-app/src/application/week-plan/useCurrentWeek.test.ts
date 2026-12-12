import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mountHook } from '@/test/mountHook'
import { useCurrentWeek } from './useCurrentWeek'

vi.mock('react', async () => ({ ...(await import('@/test/mountHook')).mockReactHooks }))

const sunday = new Date(2026, 11, 13, 23, 59, 59)
const monday = new Date(2026, 11, 14, 0, 0, 0)

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(sunday)
  vi.stubGlobal('window', Object.assign(new EventTarget(), { setInterval, clearInterval }))
  vi.stubGlobal('document', new EventTarget())
})

afterEach(() => vi.useRealTimers())
afterAll(() => vi.unstubAllGlobals())

it('crosses local midnight into the new week on the interval', () => {
  const hook = mountHook(useCurrentWeek)
  expect(hook.result()).toBe('2026-12-07')
  vi.advanceTimersByTime(999)
  expect(hook.result()).toBe('2026-12-07')
  vi.advanceTimersByTime(1)
  expect(hook.result()).toBe('2026-12-14')
})

it.each(['visibilitychange', 'focus', 'pageshow'])('refreshes on %s after the clock advanced while inactive', (event) => {
  const hook = mountHook(useCurrentWeek)
  vi.setSystemTime(monday)
  expect(hook.result()).toBe('2026-12-07')
  const target = event === 'visibilitychange' ? document : window
  target.dispatchEvent(new Event(event))
  expect(hook.result()).toBe('2026-12-14')
})
