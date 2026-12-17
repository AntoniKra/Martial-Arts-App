// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { WorkoutGongContext } from '@/application/audio/workoutGongContext'
import { ScreenWakeLockContext } from '@/application/wake-lock/screenWakeLockContext'
import type { ActiveWorkout } from '@/application/workout/activeWorkoutRepository'
import { WorkoutDataContext, type WorkoutData } from '@/application/workoutDataContext'
import type { WorkoutPlan } from '@/domain/workout/workout.types'
import { createWorkoutPlaybackTimeline } from '@/domain/workout-playback/createWorkoutPlaybackTimeline'
import { AuthContext, type AuthContextValue } from '@/features/auth/authContext'
import { ACTIVE_WORKOUT_STORAGE_PREFIX, createActiveWorkoutRepository } from '@/infrastructure/storage/activeWorkoutStorage'
import { Component as QuickTimerPlayerPage } from '@/pages/QuickTimerPlayerPage'
import { Component as WorkoutPlayerPage } from '@/pages/WorkoutPlayerPage'
import { activeQuickTimer, quickTimerPlan } from '@/test/quickTimerBuilders'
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

const otherPlan: WorkoutPlan = { ...workoutPlan([block('pads', [roundsExercise('cross', 2, 60, 30)], 'pads')]),
  id: 'plan-2', nameSnapshot: 'Tarcze — inny plan' }

async function openApp(initialPath = '/') {
  const auth = { state: { status: 'ready', session: { uid, emailVerified: true } } } as unknown as AuthContextValue
  const data = {
    plans: { status: 'ready', items: [otherPlan] }, retry: vi.fn(),
    focusSkills: { status: 'ready', items: [], fromCache: false }, saveRecordedSession: vi.fn(),
    accountSettings: {
      settings: { themeMode: 'system', preparationSeconds: 10, endWarnings: { roundSeconds: 10, restSeconds: 10 }, defaultDisciplineKey: null },
      status: 'ready', hasPendingWrites: false, updateSettings: vi.fn(),
    },
  } as unknown as WorkoutData
  const gong = { unlock: vi.fn(), play: vi.fn(), dispose: vi.fn() }
  const createWakeLock = () => ({ activate: vi.fn(), dispose: vi.fn() })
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
      { path: '/workout-sessions/:sessionId/feedback', element: page('Summary') },
    ],
  }], { initialEntries: [initialPath] })
  await act(async () => root.render(createElement(AuthContext.Provider, { value: auth },
    createElement(WorkoutDataContext.Provider, { value: data },
      createElement(WorkoutGongContext.Provider, { value: gong },
        createElement(ScreenWakeLockContext.Provider, { value: createWakeLock }, createElement(RouterProvider, { router })))))))
  return router
}

function storedPlanId() {
  const raw = localStorage.getItem(storageKey)
  return raw === null ? null : (JSON.parse(raw) as ActiveWorkout).plan.id
}

async function navigate(router: Awaited<ReturnType<typeof openApp>>, path: string, state?: unknown) {
  await act(async () => { await router.navigate(path, { state }) })
}

function interruptedDialog() {
  return [...container.querySelectorAll('dialog')].find((dialog) => dialog.querySelector('h1')?.textContent === labels.interruptedTitle) ?? null
}

function heading() {
  return container.querySelector('h1')?.textContent
}

function findButton(name: string) {
  return [...container.querySelectorAll('button')]
    .find((button) => (button.getAttribute('aria-label') ?? button.textContent) === name) ?? null
}

async function clickButton(name: string) {
  const button = findButton(name)
  if (!button) throw new Error(`Missing button ${name}`)
  await act(async () => button.click())
}

async function decideLater() {
  await clickButton(labels.decideLater)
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

describe('guarding a deferred interrupted workout', () => {
  const storedName = interruptedPlanWorkout().plan.nameSnapshot

  function dialogShowsStoredWorkout() {
    const dialog = interruptedDialog()
    expect(dialog?.textContent).toContain(storedName)
    expect(dialog?.querySelector('time')?.getAttribute('datetime')).toBe(new Date(lastSeenAt).toISOString())
  }

  it('asks about the stored workout before another plan can start, and defers again untouched', async () => {
    const raw = storeSnapshot(interruptedPlanWorkout())
    const router = await openApp('/')
    await decideLater()

    await navigate(router, '/workouts/plan-2/active')
    dialogShowsStoredWorkout()
    expect(container.textContent).not.toContain(otherPlan.nameSnapshot)
    expect(findButton(labels.start)).toBeNull()

    await decideLater()
    expect(router.state.location.pathname).toBe('/')
    expect(localStorage.getItem(storageKey)).toBe(raw)
  })

  it('asks about the stored plan workout before a new quick timer can start', async () => {
    const raw = storeSnapshot(interruptedPlanWorkout())
    const router = await openApp('/')
    await decideLater()

    await navigate(router, '/quick-timer/active', { quickTimerPlan: { schemaVersion: 1, ...quickTimerPlan() } })
    expect(router.state.location.pathname).toBe('/quick-timer/active')
    dialogShowsStoredWorkout()
    expect(findButton(labels.start)).toBeNull()
    expect(localStorage.getItem(storageKey)).toBe(raw)
  })

  it('saves the stored workout, not the opened plan, from another plan player', async () => {
    storeSnapshot(interruptedPlanWorkout())
    const router = await openApp('/')
    await decideLater()
    await navigate(router, '/workouts/plan-2/active')

    await clickButton(labels.saveInterrupted)
    expect(router.state.location.pathname).toBe('/workout-sessions/session/feedback')
    expect(localStorage.getItem(storageKey)).toBeNull()
  })

  it('lets the other plan start after the stored workout is discarded', async () => {
    storeSnapshot(interruptedPlanWorkout())
    const router = await openApp('/')
    await decideLater()
    await navigate(router, '/workouts/plan-2/active')

    await clickButton(labels.discard)
    expect(router.state.location.pathname).toBe('/')
    expect(localStorage.getItem(storageKey)).toBeNull()

    await navigate(router, '/workouts/plan-2/active')
    expect(interruptedDialog()).toBeNull()
    await clickButton(labels.start)
    expect(storedPlanId()).toBe('plan-2')
  })
})
