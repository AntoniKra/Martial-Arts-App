import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { createWorkoutPlaybackTimeline } from '@/domain/workout-playback/createWorkoutPlaybackTimeline'
import { rpeRemainingSeconds } from '@/features/workout-feedback/rpeCountdown'
import { useWorkoutPlayback } from '@/features/workout-player/hooks/useWorkoutPlayback'
import { useWorkoutSessionRecorder } from '@/features/workout-player/hooks/useWorkoutSessionRecorder'
import type { WorkoutPlaybackEvent } from '@/features/workout-player/types/workoutPlaybackEvents.types'
import { createWorkoutGongController } from '@/features/workout-player/utils/createWorkoutGongController'
import { mountHook } from '@/test/mountHook'
import { block, roundsExercise, workoutPlan } from '@/test/workoutBuilders'

vi.mock('react', async () => ({ ...(await import('@/test/mountHook')).mockReactHooks }))

const startMs = Date.parse('2026-12-12T10:00:00Z')
const visibility = Object.assign(new EventTarget(), { visibilityState: 'visible' })

function showTab(): void {
  visibility.visibilityState = 'visible'
  visibility.dispatchEvent(new Event('visibilitychange'))
}

function suspendTabUntil(nowMs: number): void {
  visibility.visibilityState = 'hidden'
  visibility.dispatchEvent(new Event('visibilitychange'))
  // Move the wall clock without executing any of the suspended timer callbacks.
  vi.setSystemTime(nowMs)
  showTab()
}

function mountPlayer(roundCount = 1) {
  const plan = workoutPlan([block('block', [roundsExercise('exercise', roundCount, 40, 20)])])
  const timeline = createWorkoutPlaybackTimeline(plan)
  const playGong = vi.fn()
  const gong = createWorkoutGongController(timeline.steps, { play: playGong, unlock: vi.fn(), dispose: vi.fn() })
  const recorder = mountHook(useWorkoutSessionRecorder, plan, timeline)
  const { onPlaybackEvent } = recorder.result()
  const player = mountHook(useWorkoutPlayback, timeline, {
    onPlaybackEvent(event: WorkoutPlaybackEvent) {
      onPlaybackEvent(event)
      gong.onPlaybackEvent(event)
    },
    onEndWarning: gong.playEndWarning,
    endWarnings: { roundSeconds: 10, restSeconds: 10 },
    preparation: 10,
  })

  player.result().start()
  player.result()
  return { player, recorder, playGong }
}

beforeAll(() => vi.stubGlobal('document', visibility))
afterAll(() => vi.unstubAllGlobals())

beforeEach(() => {
  visibility.visibilityState = 'visible'
  vi.useFakeTimers()
  vi.setSystemTime(startMs)
})

afterEach(() => vi.useRealTimers())

describe('workout playback after suspension', () => {
  it('records the actual last-round deadline and expires the RPE countdown while asleep', async () => {
    const { player, recorder } = mountPlayer()
    vi.advanceTimersByTime(10_000)
    player.result()
    vi.advanceTimersByTime(20_000)
    expect(player.result().playback.remainingSeconds).toBe(20)

    suspendTabUntil(Date.now() + 12 * 60_000)
    await Promise.resolve()

    expect(player.result().playback.status).toBe('completed')
    const { completedSession } = recorder.result()
    expect(completedSession).not.toBeNull()
    if (!completedSession) throw new Error('Expected the completed session to be recorded')
    expect.soft(completedSession.completedAt).toBe('2026-12-12T10:00:50.000Z')
    expect.soft(rpeRemainingSeconds(completedSession.completedAt, Date.now())).toBe(0)
  })

  it.each(['pause', 'goToPreviousStep', 'goToNextStep'] as const)(
    'records the deadline if %s first notices that the workout has already elapsed',
    (action) => {
      const { player, recorder } = mountPlayer()
      vi.advanceTimersByTime(10_000)
      const controls = player.result()
      vi.setSystemTime(startMs + 70_000)

      controls[action]({
        expectedStepIndex: controls.playback.currentStepIndex,
        expectedStepRevision: controls.playback.stepRevision,
      })

      expect(recorder.result().completedSession).toMatchObject({ completedAt: '2026-12-12T10:00:50.000Z' })
    },
  )

  it('records the time of manual confirmation even when the workout was paused earlier', () => {
    const { player, recorder } = mountPlayer(2)
    vi.advanceTimersByTime(10_000)
    player.result()
    vi.advanceTimersByTime(45_000)
    player.result().pause()
    vi.advanceTimersByTime(2_000)

    player.result().endEarly()

    expect(recorder.result().completedSession).toMatchObject({
      completedAt: '2026-12-12T10:00:57.000Z',
      status: 'partial',
    })
  })

  it.each([
    { resumeAtMs: 41_000, remainingSeconds: 9, signal: 'endingSoon' },
    { resumeAtMs: 43_000, remainingSeconds: 7, signal: 'endingSoon' },
    { resumeAtMs: 43_001, remainingSeconds: 7, signal: 'restEnd' },
  ])('chooses $signal once when resuming from preparation at $resumeAtMs ms', async ({ resumeAtMs, remainingSeconds, signal }) => {
    const { player, playGong } = mountPlayer()
    expect(player.result().playback.status).toBe('preparing')

    suspendTabUntil(startMs + resumeAtMs)
    await Promise.resolve()

    expect(player.result().playback).toMatchObject({ status: 'running', currentStepIndex: 0, remainingSeconds })
    showTab()
    vi.advanceTimersByTime(500)
    await Promise.resolve()
    expect(playGong).toHaveBeenCalledExactlyOnceWith(signal)
  })

  it('warns for the current rest when preparation and the first round elapsed in the background', async () => {
    const { player, playGong } = mountPlayer(2)

    suspendTabUntil(startMs + 61_000)
    await Promise.resolve()

    expect(player.result().playback).toMatchObject({ status: 'running', currentStepIndex: 1, remainingSeconds: 9 })
    expect(playGong).toHaveBeenCalledExactlyOnceWith('endingSoon')
  })

  it('plays only the workout-end gong if every stage elapsed during preparation catch-up', async () => {
    const { player, recorder, playGong } = mountPlayer(2)

    suspendTabUntil(startMs + 120_000)
    await Promise.resolve()

    expect(player.result().playback.status).toBe('completed')
    expect(playGong).toHaveBeenCalledExactlyOnceWith('workoutEnd')
    expect(recorder.result().completedSession).toMatchObject({ completedAt: '2026-12-12T10:01:50.000Z' })
  })
})
