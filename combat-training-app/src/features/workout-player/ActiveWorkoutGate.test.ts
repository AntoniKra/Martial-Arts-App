// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ActiveWorkout } from '@/application/workout/activeWorkoutRepository'
import { WorkoutDataContext, type WorkoutData } from '@/application/workoutDataContext'
import { createWorkoutPlaybackTimeline } from '@/domain/workout-playback/createWorkoutPlaybackTimeline'
import { AuthContext, type AuthContextValue } from '@/features/auth/authContext'
import { ACTIVE_WORKOUT_STORAGE_PREFIX, createActiveWorkoutRepository } from '@/infrastructure/storage/activeWorkoutStorage'
import { Component as QuickTimerPlayerPage } from '@/pages/QuickTimerPlayerPage'
import { Component as WorkoutPlayerPage } from '@/pages/WorkoutPlayerPage'
import { activeQuickTimer } from '@/test/quickTimerBuilders'
import { block, roundsExercise, workoutPlan } from '@/test/workoutBuilders'
import { ActiveWorkoutGate } from './ActiveWorkoutGate'
import { workoutPlayerLabels as labels } from './workoutPlayerLabels'

const uid = 'athlete-1'
const storageKey = ACTIVE_WORKOUT_STORAGE_PREFIX + uid
const lastSeenAt = Date.parse('2026-11-08T10:03:10.000Z')
// The whole plan would have ended while the app was closed, so recovery asks instead of resuming.
const reopenedAt = lastSeenAt + 600_000

let container: HTMLDivElement
let root: Root

beforeAll(() => {
  // jsdom exposes the open attribute but does not implement dialog methods.
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false } },
  })
})

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(reopenedAt)
  localStorage.clear()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function interruptedPlanWorkout(): ActiveWorkout {
  const plan = workoutPlan([block('bag', [roundsExercise('jab', 3, 120, 30)], 'bag')])
  const steps = createWorkoutPlaybackTimeline(plan).steps
  return {
    schemaVersion: 1,
    plan,
    playback: { status: 'running', currentStepIndex: 2, remainingSeconds: 80, stepRevision: 3 },
    deadlineMs: lastSeenAt + 80_000,
    pausedRemainingMs: null,
    recorder: {
      timezone: 'Europe/Warsaw', sessionId: 'session', startedAt: new Date(lastSeenAt - 190_000).toISOString(),
      stepResults: [0, 1].map((index) => ({ stepIndex: index, playbackStepId: steps[index].id,
        plannedDurationSeconds: steps[index].durationSeconds, performedDurationSeconds: steps[index].durationSeconds, outcome: 'completed' as const })),
      attempts: [
        { kind: 'exercise', blockType: 'bag', performedDurationMs: 120_000, outcome: 'completed' },
        { kind: 'roundRest', blockType: 'bag', performedDurationMs: 30_000, outcome: 'completed' },
      ],
      exerciseRatings: [], focusRatings: [], completedAt: null, endedEarly: false,
    },
    lastSeenAt,
  }
}

function storeSnapshot(workout: ActiveWorkout) {
  const raw = JSON.stringify(workout)
  localStorage.setItem(storageKey, raw)
  return raw
}

async function openApp(initialPath = '/') {
  const auth = { state: { status: 'ready', session: { uid, emailVerified: true } } } as unknown as AuthContextValue
  const data = {
    plans: { status: 'loading' }, retry: vi.fn(), focusSkills: { status: 'loading', items: [] }, saveRecordedSession: vi.fn(),
  } as unknown as WorkoutData
  const page = (title: string) => createElement('h1', null, title)
  const router = createMemoryRouter([{
    element: createElement(ActiveWorkoutGate, {
      createRepository: createActiveWorkoutRepository,
      createCompletedStorage: () => ({ readAll: () => [], save: vi.fn(), remove: vi.fn() }),
    }),
    children: [
      { path: '/', element: page('Start') },
      { path: '/workouts/:workoutId', element: page('Plan details') },
      { path: '/workouts/:workoutId/active', Component: WorkoutPlayerPage },
      { path: '/quick-timer', element: page('Quick timer settings') },
      { path: '/quick-timer/active', Component: QuickTimerPlayerPage },
    ],
  }], { initialEntries: [initialPath] })
  await act(async () => root.render(createElement(AuthContext.Provider, { value: auth },
    createElement(WorkoutDataContext.Provider, { value: data }, createElement(RouterProvider, { router })))))
  return router
}

async function navigate(router: Awaited<ReturnType<typeof openApp>>, path: string) {
  await act(async () => { await router.navigate(path) })
}

function interruptedDialog() {
  return [...container.querySelectorAll('dialog')].find((dialog) => dialog.querySelector('h1')?.textContent === labels.interruptedTitle) ?? null
}

function heading() {
  return container.querySelector('h1')?.textContent
}

async function decideLater() {
  const later = [...container.querySelectorAll('button')].find((button) => button.textContent === labels.decideLater)
  if (!later) throw new Error('Missing the deferral button')
  await act(async () => later.click())
}

async function pressEscape() {
  const dialog = interruptedDialog()
  if (!dialog) throw new Error('Missing the interrupted workout dialog')
  await act(async () => { dialog.dispatchEvent(new Event('cancel', { cancelable: true })) })
}

describe('deferring an interrupted workout', () => {
  it('leaves to Start without touching the snapshot and does not redirect back during the session', async () => {
    const raw = storeSnapshot(interruptedPlanWorkout())
    const router = await openApp('/')
    expect(router.state.location.pathname).toBe('/workouts/plan-1/active')
    expect(interruptedDialog()).not.toBeNull()

    await decideLater()
    expect(router.state.location.pathname).toBe('/')
    // The gate redirect replaced Start, so there is no in-app entry to return to and Start replaces the player.
    expect(router.state.historyAction).toBe('REPLACE')
    expect(heading()).toBe('Start')
    expect(interruptedDialog()).toBeNull()
    expect(localStorage.getItem(storageKey)).toBe(raw)

    await navigate(router, '/workouts/plan-1')
    await navigate(router, '/')
    expect(router.state.location.pathname).toBe('/')
    expect(heading()).toBe('Start')
    expect(localStorage.getItem(storageKey)).toBe(raw)
  })

  it('asks again when the same player opens later in the session, and Escape defers back to the screen it came from', async () => {
    const raw = storeSnapshot(interruptedPlanWorkout())
    const router = await openApp('/')
    await decideLater()

    await navigate(router, '/workouts/plan-1')
    await navigate(router, '/workouts/plan-1/active')
    expect(interruptedDialog()).not.toBeNull()

    // The browser router numbers in-app entries; here the player follows the plan details screen.
    vi.spyOn(window.history, 'state', 'get').mockReturnValue({ idx: 2, key: 'player' })
    await pressEscape()
    expect(router.state.location.pathname).toBe('/workouts/plan-1')
    expect(router.state.historyAction).toBe('POP')
    expect(interruptedDialog()).toBeNull()
    expect(localStorage.getItem(storageKey)).toBe(raw)
  })

  it('shows the same dialog on the next app open, still undecided', async () => {
    const raw = storeSnapshot(interruptedPlanWorkout())
    await openApp('/')
    await pressEscape()
    expect(localStorage.getItem(storageKey)).toBe(raw)

    act(() => root.unmount())
    root = createRoot(container)
    vi.setSystemTime(reopenedAt + 24 * 60 * 60 * 1000)
    const reopened = await openApp('/')
    expect(reopened.state.location.pathname).toBe('/workouts/plan-1/active')
    expect(interruptedDialog()).not.toBeNull()
    expect(localStorage.getItem(storageKey)).toBe(raw)
  })

  it('keeps a deferred quick timer and asks again when the quick timer player opens', async () => {
    const workout = activeQuickTimer()
    const raw = storeSnapshot(workout)
    vi.setSystemTime(workout.lastSeenAt + 13 * 60 * 60 * 1000)
    const router = await openApp('/')
    expect(router.state.location.pathname).toBe('/quick-timer/active')

    await decideLater()
    expect(router.state.location.pathname).toBe('/')
    expect(localStorage.getItem(storageKey)).toBe(raw)

    await navigate(router, '/quick-timer/active')
    expect(interruptedDialog()).not.toBeNull()
    expect(localStorage.getItem(storageKey)).toBe(raw)
  })
})
