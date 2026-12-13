import { describe, expect, it, vi } from 'vitest'
import { createDeferredWorkoutRepositories, type WorkoutRepositories } from './deferredWorkoutRepositories'

describe('deferred workout repositories', () => {
  it('reports bootstrap errors without creating an unobserved weight promise before consent', async () => {
    const error = new Error('Bootstrap failed')
    const ready = Promise.reject<WorkoutRepositories>(error)
    const repositories = createDeferredWorkoutRepositories(ready)
    const onError = vi.fn()
    const stops = [repositories.plans, repositories.sessions, repositories.focusSkills, repositories.profile]
      .map((repository) => repository.subscribe(vi.fn(), onError))
    stops.push(repositories.weekPlans.subscribe('2026-11-09', vi.fn(), onError))
    await expect(ready).rejects.toBe(error)
    await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(5))
    for (const stop of stops) stop()
  })
  it('can render and unsubscribe while the external repositories are still loading', async () => {
    let connect!: (value: WorkoutRepositories) => void
    const ready = new Promise<WorkoutRepositories>((resolve) => { connect = resolve })
    const repositories = createDeferredWorkoutRepositories(ready)
    let subscriptions = 0
    const subscribe = () => { subscriptions += 1; return () => { subscriptions -= 1 } }
    const unsubscribe = repositories.plans.subscribe(() => {}, () => {})
    unsubscribe()
    connect({ settings: { subscribe, save: async () => {} }, recurringWeeks: { subscribe, save: async () => {} }, exercises: { subscribe, save: async () => {}, markUsed: async () => {}, setFavorite: async () => {}, setArchived: async () => {}, deleteUnused: async () => {} }, profile: { subscribe, save: async () => {}, withdrawConsent: async () => {} },
      bodyWeights: { subscribe, save: async () => {}, delete: async () => {} },
      wellbeing: { subscribe, save: async () => {}, withdrawConsent: async () => {} },
      weekPlans: { subscribe, save: async () => {}, reconcile: async () => {} }, plans: { subscribe, save: async () => {}, delete: async () => {} },
      sessions: { subscribe, save: async () => {}, saveRecorded: async () => {}, saveManual: async () => {}, delete: async () => true, updateNote: async () => true, saveFeedback: async () => true, saveQuickTimerFeedback: async () => true, saveRpe: async () => true },
      focusSkills: { subscribe, save: async () => {}, archive: async () => {}, deleteUnused: async () => {}, restore: async () => {} } })
    await ready
    expect(subscriptions).toBe(0)
    const stop = repositories.sessions.subscribe(() => {}, () => {})
    await ready
    expect(subscriptions).toBe(1)
    stop()
    expect(subscriptions).toBe(0)
    const stopSkills = repositories.focusSkills.subscribe(() => {}, () => {})
    await ready
    expect(subscriptions).toBe(1)
    stopSkills()
    expect(subscriptions).toBe(0)
    const stopWeeks = repositories.weekPlans.subscribe('2026-11-09', () => {}, () => {})
    await ready
    expect(subscriptions).toBe(1)
    stopWeeks()
    expect(subscriptions).toBe(0)
    const stopProfile = repositories.profile.subscribe(() => {}, () => {})
    const stopWeights = repositories.bodyWeights.subscribe(() => {}, () => {})
    const stopWellbeing = repositories.wellbeing.subscribe(() => {}, () => {})
    await vi.waitFor(() => expect(subscriptions).toBe(3))
    stopProfile()
    stopWeights()
    stopWellbeing()
    expect(subscriptions).toBe(0)
  })
})


it('forwards both weekly snapshots and the recurring week to the atomic repository save', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const repositories = createDeferredWorkoutRepositories(Promise.resolve({ weekPlans: { save } } as unknown as WorkoutRepositories))
  const plan = { weekStart: '2026-11-16', items: [], schedule: [], targetCount: 0, createdAt: '2026-11-16T10:00:00Z', updatedAt: '2026-11-16T10:00:00Z', editedAfterWeekEnd: false }
  const recurring = { id: 'default' as const, items: [], createdAt: plan.createdAt, updatedAt: plan.updatedAt }
  const current = { ...plan, weekStart: '2026-11-09' }
  await repositories.weekPlans.save(plan, recurring, current)
  expect(save).toHaveBeenCalledWith(plan, recurring, current, undefined)
})
