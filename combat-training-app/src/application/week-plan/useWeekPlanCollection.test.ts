import { expect, it, vi } from 'vitest'
import { generateScheduledWeek } from '@/domain/week-plan/scheduledWeek'
import { mountHook } from '@/test/mountHook'
import type { WeekPlanRepository, WeekPlanSnapshot } from './weekPlanRepository'
import { useWeekPlanCollection } from './useWeekPlanCollection'

vi.mock('react', async () => ({ ...(await import('@/test/mountHook')).mockReactHooks }))

const week = '2026-12-07'
const followingWeek = '2026-12-14'
const now = new Date('2026-12-11T12:00:00Z')

function repository() {
  const unsubscribe = vi.fn()
  const subscribe = vi.fn<WeekPlanRepository['subscribe']>().mockReturnValue(unsubscribe)
  return { subscribe, unsubscribe, save: vi.fn(), reconcile: vi.fn() } satisfies WeekPlanRepository & { unsubscribe: () => void }
}

function snapshot(weekStart: string): WeekPlanSnapshot {
  return { items: [generateScheduledWeek(weekStart, undefined, now)], rangeStart: '2026-09-14', complete: true,
    fromCache: false, pendingIds: new Set(), hasPendingWrites: false, invalidDocumentIds: [] }
}

it('retries initialization before the first snapshot and restarts the listener after a snapshot', () => {
  const repo = repository()
  const retryInitialization = vi.fn()
  const hook = mountHook(useWeekPlanCollection, repo, week, retryInitialization)
  const [, change, error] = repo.subscribe.mock.calls[0]
  error(new Error('SDK unavailable'))
  expect(hook.result().state.status).toBe('error')
  hook.result().retry()
  expect(retryInitialization).toHaveBeenCalledTimes(1)
  expect(repo.subscribe).toHaveBeenCalledTimes(1)

  const data = snapshot(week)
  change(data)
  error(new Error('Listener failed'))
  expect(hook.result().state).toMatchObject({ status: 'error', items: data.items })
  hook.result().retry()
  expect(hook.result().state.status).toBe('loading')
  expect(repo.unsubscribe).toHaveBeenCalledTimes(1)
  expect(repo.subscribe).toHaveBeenCalledTimes(2)
  expect(retryInitialization).toHaveBeenCalledTimes(1)
  repo.subscribe.mock.calls[1][1](data)
  expect(hook.result().state).toMatchObject({ status: 'ready', items: data.items })
})

it('switches week and repository without displaying previous results', () => {
  const first = repository()
  const second = repository()
  const retryInitialization = vi.fn()
  const hook = mountHook(useWeekPlanCollection, first, week, retryInitialization)
  first.subscribe.mock.calls[0][1](snapshot(week))

  hook.render(first, followingWeek, retryInitialization)
  expect(first.unsubscribe).toHaveBeenCalledTimes(1)
  expect(first.subscribe.mock.calls[1][0]).toBe(followingWeek)
  expect(hook.result().state).toMatchObject({ status: 'loading', rangeStart: '2026-09-21', items: [] })
  first.subscribe.mock.calls[1][1](snapshot(followingWeek))

  hook.render(second, followingWeek, retryInitialization)
  expect(first.unsubscribe).toHaveBeenCalledTimes(2)
  expect(second.subscribe.mock.calls[0][0]).toBe(followingWeek)
  expect(hook.result().state).toMatchObject({ status: 'loading', items: [] })
})
