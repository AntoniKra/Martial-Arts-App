// @vitest-environment jsdom

import { act, createElement, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountService } from '@/application/account/accountService'
import { ExerciseForm } from '@/features/exercises/ExerciseForm'
import { exerciseLabels } from '@/features/exercises/exerciseLabels'
import { ManualWorkoutForm } from '@/features/manual-workout/ManualWorkoutForm'
import { manualFocusErrorLabels, manualWorkoutLabels } from '@/features/manual-workout/manualWorkoutLabels'
import { BodyWeightForm } from '@/features/profile/BodyWeightForm'
import { PasswordChangeForm } from '@/features/profile/PasswordChangeForm'
import { WeightClassForm } from '@/features/profile/WeightClassForm'
import { profileLabels } from '@/features/profile/profileLabels'
import { profileSettingsLabels } from '@/features/profile/profileSettingsLabels'
import { ExerciseLibraryView } from '@/features/workout-builder/components/ExerciseLibraryView'
import { workoutFeedbackLabels } from '@/features/workout-feedback/workoutFeedbackLabels'
import { Component as ProfileConsentPage } from '@/pages/ProfileConsentPage'
import { personalExercise } from './exerciseBuilders'
import { manualFocusRating, manualWorkoutSession } from './manualWorkoutBuilder'

const ready = { status: 'ready', items: [], complete: true, invalidDocumentIds: [], pendingIds: new Set<string>() }
const pendingSave = () => new Promise<void>(() => {})
const saveProfile = vi.fn(pendingSave)
vi.mock('@/application/workoutDataContext', () => ({
  useWorkoutData: () => ({ exercises: ready, profile: ready, profileRepository: { save: saveProfile } }),
}))
vi.mock('@/features/focus-skills/AddFocusSkill', () => ({ AddFocusSkill: () => null }))
vi.mock('@/features/wellbeing/LazyWellbeingWorkoutLine', () => ({ LazyWellbeingWorkoutLine: () => null }))

const today = '2026-12-12'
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
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function render(element: ReactElement) {
  act(() => root.render(element))
}

function renderRoute(element: ReactElement) {
  const router = createMemoryRouter([{ path: '/', element }])
  render(createElement(RouterProvider, { router }))
}

function find<T extends HTMLElement>(selector: string, root: ParentNode = container): T {
  const element = root.querySelector<T>(selector)
  if (!element) throw new Error(`Missing element ${selector}`)
  return element
}

function submit() {
  act(() => find('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
}

function change(input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')?.set?.call(input, value)
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
  })
}

function expectDescription(element: HTMLElement, message: string) {
  expect(element.getAttribute('aria-invalid')).toBe('true')
  const ids = element.getAttribute('aria-describedby')?.split(' ') ?? []
  for (const id of ids) expect(document.getElementById(id)).not.toBeNull()
  expect(ids.map((id) => document.getElementById(id)?.textContent)).toContain(message)
}

function initialSaveStatus() {
  const status = find('[role="status"].sr-only')
  expect(status.textContent).toBe('')
  return status
}

describe('exercise form errors', () => {
  it('describes both selection groups and focuses the first checkbox when the name is valid', () => {
    render(createElement(ExerciseForm, { initial: personalExercise({ disciplines: [], blockTypes: [] }), onSave: vi.fn(), onCancel: vi.fn() }))
    submit()
    const groups = container.querySelectorAll<HTMLElement>('fieldset[aria-invalid="true"]')
    expect(groups).toHaveLength(2)
    for (const group of groups) expectDescription(group, exerciseLabels.invalidSelection)
    const first = find('input', groups[0])
    expectDescription(first, exerciseLabels.invalidSelection)
    expect(document.activeElement).toBe(first)
  })

  it('focuses an invalid round duration and leaves valid controls unmarked', () => {
    render(createElement(ExerciseForm, { initial: personalExercise({
      defaultConfiguration: { mode: 'rounds', roundCount: 3, roundDurationSeconds: 0, restBetweenRoundsSeconds: 0 },
    }), onSave: vi.fn(), onCancel: vi.fn() }))
    submit()
    const field = find('input[aria-invalid="true"]')
    expect(field.parentElement?.textContent).toBe(exerciseLabels.work)
    expectDescription(field, exerciseLabels.invalidConfiguration)
    expect(document.activeElement).toBe(field)
    expect(container.querySelectorAll('[aria-invalid="true"]')).toHaveLength(1)
  })

  it('links and focuses the custom name in the builder with a stable error id', () => {
    render(createElement(ExerciseLibraryView, {
      blockType: 'bag', disciplineKey: 'boxing', libraryUiState: { tab: 'custom', customName: ' ', searchQuery: '' },
      onLibraryUiStateChange: vi.fn(), onBack: vi.fn(), onConfigure: vi.fn(),
    }))
    const input = find('form input')
    submit()
    expectDescription(input, exerciseLabels.invalidName)
    expect(document.activeElement).toBe(input)
    const id = input.getAttribute('aria-describedby')
    submit()
    expect(input.getAttribute('aria-describedby')).toBe(id)
  })
})

describe('profile forms', () => {
  it('describes date and weight independently and focuses the first invalid input', () => {
    const onSave = vi.fn(pendingSave)
    render(createElement(BodyWeightForm, { today, weights: [], editing: null, onSave, onClose: vi.fn() }))
    const date = find<HTMLInputElement>('input[type="date"]')
    const weight = find<HTMLInputElement>('input[inputmode="decimal"]')
    const status = initialSaveStatus()
    change(date, '2026-12-13')
    submit()
    expectDescription(date, profileLabels.invalidMeasurementDate)
    expectDescription(weight, profileLabels.invalidWeight)
    expect(document.activeElement).toBe(date)
    expect(onSave).not.toHaveBeenCalled()
    change(date, today)
    submit()
    expect(date.getAttribute('aria-describedby')).toBeNull()
    expect(document.activeElement).toBe(weight)
    change(weight, '80')
    submit()
    expect(find('[role="status"].sr-only')).toBe(status)
    expect(status.textContent).toBe(profileLabels.saving)
  })

  it('focuses the category, preserves its hint and separates save failure from validation', async () => {
    const onSave = vi.fn(async () => { throw new Error('test failure') })
    render(createElement(WeightClassForm, { current: 'x'.repeat(21), onSave, onClose: vi.fn() }))
    const input = find<HTMLInputElement>('input')
    const status = initialSaveStatus()
    const hint = input.getAttribute('aria-describedby')
    expect(hint).toBeTruthy()
    submit()
    expectDescription(input, profileLabels.invalidCategory)
    expect(input.getAttribute('aria-describedby')?.split(' ')).toContain(hint)
    expect(document.activeElement).toBe(input)
    expect(onSave).not.toHaveBeenCalled()

    change(input, '−77 kg')
    await act(async () => { find('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    expect(find('[role="alert"]').textContent).toBe(profileLabels.saveFailed)
    expect(input.getAttribute('aria-invalid')).toBe('false')
    expect(input.getAttribute('aria-describedby')).toBe(hint)
    expect(find('[role="status"].sr-only')).toBe(status)
  })

  it('updates the initially mounted category status while saving', () => {
    render(createElement(WeightClassForm, { current: '−77 kg', onSave: pendingSave, onClose: vi.fn() }))
    const status = initialSaveStatus()
    submit()
    expect(find('[role="status"].sr-only')).toBe(status)
    expect(status.textContent).toBe(profileLabels.saving)
  })

  it('updates the initially mounted consent status while saving', () => {
    renderRoute(createElement(ProfileConsentPage))
    const status = initialSaveStatus()
    for (const control of container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')) act(() => control.click())
    submit()
    expect(find('[role="status"].sr-only')).toBe(status)
    expect(status.textContent).toBe(profileLabels.saving)
    expect(saveProfile).toHaveBeenCalledOnce()
  })

  it('updates the initially mounted password status while saving', () => {
    const service: AccountService = {
      collections: [], providers: [], readData: vi.fn(), reauthenticatePassword: vi.fn(), reauthenticateGoogle: vi.fn(),
      changePassword: vi.fn(pendingSave), confirmationAgeMs: vi.fn(), deleteCollection: vi.fn(), deleteProfile: vi.fn(),
      deleteAuthUser: vi.fn(), cleanupDevice: vi.fn(),
    }
    render(createElement(PasswordChangeForm, { service }))
    const status = initialSaveStatus()
    act(() => find('button[aria-expanded]').click())
    change(find('input[autocomplete="current-password"]'), 'current-test-only')
    change(find('input[autocomplete="new-password"]'), 'replacement-test-only')
    submit()
    expect(find('[role="status"].sr-only')).toBe(status)
    expect(status.textContent).toBe(profileSettingsLabels.changingPassword)
  })
})

describe('manual workout form', () => {
  it.each([
    { makeInvalid: () => change(find<HTMLSelectElement>('article select'), ''), selector: 'select[aria-invalid="true"]', message: manualFocusErrorLabels.missingPlace },
    { makeInvalid: () => act(() => find('.feedback-clear-assessment').click()), selector: 'fieldset[aria-invalid="true"]', message: manualFocusErrorLabels.missingAssessment },
    { makeInvalid: () => change(find<HTMLTextAreaElement>(`article textarea[placeholder="${workoutFeedbackLabels.fixPlaceholder}"]`), ''),
      selector: 'textarea[aria-invalid="true"]', message: manualFocusErrorLabels.invalidCorrection },
  ])('links and focuses the invalid focus control $selector', ({ makeInvalid, selector, message }) => {
    const original = manualWorkoutSession({ parts: ['bag', 'pads'], focusRatings: [manualFocusRating({ correction: { problem: 'Test note', fix: 'Test fix' } })] })
    renderRoute(createElement(ManualWorkoutForm, { original, sessions: [], skills: [], skillsStatus: 'ready',
      onRetrySkills: vi.fn(), onSave: vi.fn(), returnTo: '/' }))
    makeInvalid()
    find('button[type="submit"]').focus()
    submit()
    const target = find(selector)
    expectDescription(target, message)
    if (target instanceof HTMLFieldSetElement) {
      expect(target.querySelector('legend')?.textContent).toBe(workoutFeedbackLabels.focusQuestion)
      expect(document.activeElement).toBe(target.querySelector('input[type="radio"]'))
    } else {
      expect(document.activeElement).toBe(target)
    }
    expect(find('article').parentElement?.hasAttribute('aria-describedby')).toBe(false)
  })

  it.each(['cancel event', 'return button'])('restores focus after removing the closed dialog via %s', (method) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(`${today}T12:00:00Z`))
    const onSave = vi.fn()
    const duplicate = manualWorkoutSession({ workoutDate: today, parts: ['bag'] })
    renderRoute(createElement(ManualWorkoutForm, { sessions: [duplicate], skills: [], skillsStatus: 'ready',
      onRetrySkills: vi.fn(), onSave, returnTo: '/', prefill: {
        workoutDate: today, disciplineKey: 'boxing', parts: ['bag'], durationMinutes: '90', weekStart: '2026-12-07',
      } }))
    const slider = find('[role="slider"]')
    act(() => slider.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Home' })))
    submit()
    const dialog = find<HTMLDialogElement>('dialog')
    expect(dialog.open).toBe(true)
    const save = find<HTMLButtonElement>('button[type="submit"]')
    const focus = save.focus.bind(save)
    const focusSpy = vi.spyOn(save, 'focus').mockImplementation(() => {
      expect(dialog.open).toBe(false)
      expect(dialog.isConnected).toBe(false)
      focus()
    })
    if (method === 'cancel event') act(() => dialog.dispatchEvent(new Event('cancel', { cancelable: true })))
    else {
      const returnButton = Array.from(dialog.querySelectorAll('button')).find((button) => button.textContent === manualWorkoutLabels.returnToEntry)
      expect(returnButton).toBeDefined()
      act(() => returnButton?.click())
    }
    expect(focusSpy).toHaveBeenCalledOnce()
    expect(document.activeElement).toBe(save)
    expect(onSave).not.toHaveBeenCalled()
  })
})
