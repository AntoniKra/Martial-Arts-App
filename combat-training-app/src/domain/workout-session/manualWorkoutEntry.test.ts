import { describe, expect, it } from 'vitest'
import { manualFocusRating, manualWorkoutSession } from '@/test/manualWorkoutBuilder'
import { workoutSession } from '@/test/workoutSessionBuilders'
import { buildManualWorkoutSession, changeManualParts, changeManualSparringRounds, countManualSparringRounds, createManualWorkoutDraft, findManualWorkoutDuplicate,
  latestManualWorkout, previousWorkoutNotes, applyPreviousManualWorkout, manualFocusPlace, validateManualWorkout,
  type ManualWorkoutDraft } from './manualWorkoutEntry'
import { MAX_MANUAL_SPARRING_ROUNDS } from './workoutSessionLimits'
import { isRpeFromMemory } from './rpeRecall'
import { getPreviousCorrection, prepareWorkoutFeedback } from './workoutFeedback'
import type { FocusSkill } from '@/domain/focus-skill/focusSkill.types'
import { hasFocusSkillEntries, selectFocusSkillAssessments } from '@/domain/focus-skill/focusSkillProgress'
import { calculateProfileStatistics } from '@/domain/profile/profileStatistics'

const today = '2026-11-12', now = '2026-11-12T12:00:00.000Z'
const noRounds = { light: 0, technical: 0, hard: 0 }
const draft = (patch: Partial<ManualWorkoutDraft> = {}): ManualWorkoutDraft => ({
  ...createManualWorkoutDraft(today), disciplineKey: 'boxing', category: 'bag', parts: ['bag'], durationMinutes: '90', rpe: 0, ...patch,
})
const skill: FocusSkill = { id: 'guard', name: 'Guard', criterion: 'Chin', createdAt: now, updatedAt: now, archivedAt: null,
  openCorrection: { problem: 'Guard', fix: 'Chin', sessionId: 'earlier', workoutDate: '2026-11-10' } }

describe('manual workout validation and construction', () => {
  it.each(['2026-11-05', today])('accepts the inclusive date boundary %s and RPE zero', (workoutDate) => {
    expect(validateManualWorkout(draft({ workoutDate }), today).ok).toBe(true)
  })
  it.each([['2026-11-04', 'Data może być najwyżej 7 dni wstecz.'], ['2026-11-13', 'Data nie może być w przyszłości.'],
    ['2026-02-30', 'Wybierz datę treningu.']])('rejects date %s', (workoutDate, error) => {
    expect(validateManualWorkout(draft({ workoutDate }), today)).toMatchObject({ ok: false, errors: { workoutDate: error } })
  })
  it('preserves an old date while editing but rejects changing it to another old day', () => {
    expect(validateManualWorkout(draft({ workoutDate: '2025-01-01' }), today, '2025-01-01').ok).toBe(true)
    expect(validateManualWorkout(draft({ workoutDate: '2025-01-02' }), today, '2025-01-01').ok).toBe(false)
  })
  it.each(['1', '480'])('accepts %s minutes', (durationMinutes) => {
    expect(validateManualWorkout(draft({ durationMinutes }), today).ok).toBe(true)
  })
  it.each(['', '0', '481', '1.5', 'text'])('rejects minutes %s', (durationMinutes) => {
    expect(validateManualWorkout(draft({ durationMinutes }), today).ok).toBe(false)
  })
  it.each([{ disciplineKey: '' }, { parts: [] }, { parts: ['bag', 'bag'] }, { rpe: null }, { rpe: 11 }, { rpe: 1.5 },
    { parts: ['sparring'] }, { parts: ['bag', 'sparring'] },
    { focusRatings: [{ ...manualFocusRating(), assessment: null }] },
    { parts: ['technique', 'pads'], focusRatings: [{ ...manualFocusRating(), blockType: null }] },
    { parts: ['conditioning'], focusRatings: [{ ...manualFocusRating(), blockType: null }] },
    { focusRatings: [manualFocusRating({ correction: { problem: 'Problem', fix: '' } })] },
    { focusRatings: [manualFocusRating(), manualFocusRating()] }, { note: 'x'.repeat(1001) },
  ] satisfies Partial<ManualWorkoutDraft>[])('rejects incomplete or invalid input %j', (patch) => {
    expect(validateManualWorkout(draft(patch), today).ok).toBe(false)
  })
  it('builds a complete new entry and preserves identity, timezone and RPE time on unrelated edits', () => {
    const validated = validateManualWorkout(draft({ parts: ['sparring'], sparringRounds: { ...noRounds, hard: 6 } }), today)
    if (!validated.ok) throw new Error('Invalid fixture')
    const session = buildManualWorkoutSession(validated.values, { id: 'new', now, timezone: 'Europe/Warsaw' })
    expect(session).toMatchObject({ id: 'new', durationSeconds: 5400, rpe: 0, rpeRecordedAt: now, workSeconds: null,
      sparringSeconds: null, completion: null, sparring: [{ blockId: null, intensity: 'hard', rounds: 6 }], createdAt: now, updatedAt: now })
    const later = '2026-11-13T14:00:00.000Z'
    const edited = buildManualWorkoutSession({ ...validated.values, durationMinutes: '120' }, { id: 'ignored', now: later, timezone: 'UTC', original: session })
    expect(edited).toMatchObject({ id: 'new', createdAt: now, timezone: 'Europe/Warsaw', rpeRecordedAt: now, updatedAt: later, durationSeconds: 7200 })
    expect(buildManualWorkoutSession({ ...validated.values, rpe: 7 }, { id: 'new', now: later, timezone: 'UTC', original: session }).rpeRecordedAt).toBe(later)
  })
  it('returns a correction code independently of other rating errors', () => {
    const rating = { ...manualFocusRating(), assessment: null }
    const key = `focus-${rating.focusSkillId}`
    expect(validateManualWorkout(draft({ focusRatings: [rating] }), today))
      .toMatchObject({ ok: false, errors: { [key]: 'missingAssessment' } })
    expect(validateManualWorkout(draft({ focusRatings: [{ ...rating, correction: { problem: 'Problem', fix: '' } }] }), today))
      .toMatchObject({ ok: false, errors: { [key]: 'invalidCorrection' } })
  })

  it('maps places from the category and requires a new choice for mixed or conditioning', () => {
    const rating = { ...manualFocusRating(), blockType: null }
    expect(validateManualWorkout(draft({ parts: ['bag', 'pads'], focusRatings: [rating] }), today))
      .toEqual({ ok: false, errors: { [`focus-${rating.focusSkillId}`]: 'missingPlace' } })
    for (const category of ['technique', 'pads', 'bag', 'sparring', 'strengthAndConditioning'] as const) expect(manualFocusPlace(category)).toBe(category)
    expect(changeManualParts(draft({ focusRatings: [manualFocusRating()] }), ['pads']).focusRatings[0].blockType).toBe('pads')
    expect(changeManualParts(draft({ focusRatings: [manualFocusRating()] }), ['technique', 'pads']).focusRatings[0].blockType).toBeNull()
    expect(manualFocusPlace('conditioning')).toBeNull()
  })
  it('finds the newest duplicate across sources, excludes self and only warns on date/category edits', () => {
    const entry = manualWorkoutSession(), planned = workoutSession({ id: 'plan', workoutDate: today, category: 'bag', createdAt: now })
    expect(findManualWorkoutDuplicate({ workoutDate: today, category: 'bag' }, [planned])).toEqual(planned)
    expect(findManualWorkoutDuplicate(entry, [entry], entry)).toBeNull()
    expect(findManualWorkoutDuplicate(entry, [planned], entry)).toBeNull()
    expect(findManualWorkoutDuplicate({ workoutDate: today, category: 'pads' }, [planned])).toBeNull()
    expect(findManualWorkoutDuplicate(entry, [planned, { ...entry, id: 'newer', createdAt: '2026-11-12T13:00:00.000Z' }])?.id).toBe('newer')
    expect(findManualWorkoutDuplicate({ ...entry, workoutDate: today }, [planned], { ...entry, workoutDate: '2026-11-11' })).toEqual(planned)
  })
})

describe('manual sparring rounds', () => {
  it.each([-1, 1.5, MAX_MANUAL_SPARRING_ROUNDS + 1, null])('rejects an invalid count even when another intensity has rounds: %s', (hard) => {
    const result = validateManualWorkout(draft({ parts: ['sparring'], sparringRounds: { ...noRounds, light: 2, hard } }), today)
    expect(result).toMatchObject({ ok: false, errors: { sparringRounds: expect.any(String) } })
  })

  it('requires at least one round and saves only nonzero intensities in order', () => {
    expect(validateManualWorkout(draft({ parts: ['sparring'] }), today)).toEqual({
      ok: false, errors: { sparringRounds: 'Dodaj co najmniej 1 rundę sparingu albo odznacz „Sparing”.' },
    })
    const sparringRounds = { hard: 2, light: MAX_MANUAL_SPARRING_ROUNDS, technical: 0 }
    expect(countManualSparringRounds(sparringRounds)).toBe(MAX_MANUAL_SPARRING_ROUNDS + 2)
    expect(validateManualWorkout(draft({ parts: ['sparring'], sparringRounds }), today)).toMatchObject({
      ok: true, values: { sparring: [{ blockId: null, intensity: 'light', rounds: MAX_MANUAL_SPARRING_ROUNDS },
        { blockId: null, intensity: 'hard', rounds: 2 }] },
    })
    expect(validateManualWorkout(draft({ sparringRounds }), today)).toMatchObject({ ok: true, values: { sparring: [] } })
    expect(changeManualSparringRounds(sparringRounds, 'light', 1)).toEqual(sparringRounds)
    expect(changeManualSparringRounds(sparringRounds, 'technical', -1)).toEqual(sparringRounds)
  })

  it.each([undefined, ['sparring'] as const].map((parts) => ({ parts })))('preserves an unknown count until sparring changes, parts=%j', ({ parts }) => {
    const original = manualWorkoutSession({ category: 'sparring', ...(parts ? { parts: [...parts] } : {}),
      sparring: [{ blockId: null, intensity: 'hard', rounds: null }] })
    const initial = createManualWorkoutDraft(today, '', original)
    expect(initial.sparringRounds).toEqual({ ...noRounds, hard: null })
    const validate = (values: ManualWorkoutDraft) => validateManualWorkout(values, today, original.workoutDate, original)
    expect(validate({ ...initial, note: 'Only the note changed' })).toMatchObject({ ok: true, values: { sparring: original.sparring } })
    const edited = changeManualSparringRounds(initial.sparringRounds, 'technical', 1)
    expect(edited).toEqual({ ...noRounds, technical: 1 })
    expect(validate({ ...initial, sparringRounds: edited })).toMatchObject({
      ok: true, values: { sparring: [{ blockId: null, intensity: 'technical', rounds: 1 }] },
    })
    expect(validate({ ...initial, sparringRounds: changeManualSparringRounds(edited, 'technical', -1) }).ok).toBe(false)
    expect(validate(changeManualParts(changeManualParts(initial, ['bag']), ['bag', 'sparring'])).ok).toBe(false)
  })
})

describe('manual parts and reusable answers', () => {
  it('requires a conscious parts choice when editing only the note of legacy mixed sparring', () => {
    const original = manualWorkoutSession({ category: 'mixed', sparring: [{ blockId: null, intensity: 'hard', rounds: 6 }],
      focusRatings: [manualFocusRating({ blockType: 'pads' })] })
    const before = structuredClone(original)
    const edited = { ...createManualWorkoutDraft(today, '', original), note: 'Only the note changed' }
    expect(edited.parts).toEqual([])
    expect(edited.focusRatings).toEqual(original.focusRatings)
    expect(validateManualWorkout(edited, today, original.workoutDate, original)).toMatchObject({ ok: false, errors: { parts: expect.any(String) } })
    expect(calculateProfileStatistics([original], today).categories).toEqual([])
    expect(calculateProfileStatistics([original], today).partCounts).toEqual([{ part: 'sparring', count: 1 }])
    expect(original).toEqual(before)
    expect(applyPreviousManualWorkout(createManualWorkoutDraft(today), original).parts).toEqual([])
  })
  it.each([undefined, ['technique', 'pads'] as const].map((parts) => ({ parts })))('preserves saved focus places across parts changes and allows explicit place edits, parts=%j', ({ parts }) => {
    const original = manualWorkoutSession({ category: 'mixed', ...(parts ? { parts: [...parts] } : {}),
      sparring: parts ? [] : [{ blockId: null, intensity: 'hard', rounds: 6 }], focusRatings: [manualFocusRating({ blockType: 'pads' })] })
    const initial = createManualWorkoutDraft(today, '', original)
    const selected = changeManualParts({ ...initial, sparringRounds: { ...noRounds, hard: 6 } }, ['sparring'], original)
    expect(selected.focusRatings[0].blockType).toBe('pads')
    const validated = validateManualWorkout(selected, today, original.workoutDate, original)
    if (!validated.ok) throw new Error('Invalid confirmed parts')
    const saved = buildManualWorkoutSession(validated.values, { id: 'ignored', now, timezone: 'UTC', original })
    expect(saved).toMatchObject({ parts: ['sparring'], category: 'sparring', focusRatings: original.focusRatings, createdAt: original.createdAt })
    const changedPlace = { ...selected, focusRatings: [manualFocusRating({ blockType: 'bag' })] }
    const explicit = validateManualWorkout(changedPlace, today, original.workoutDate, original)
    if (!explicit.ok) throw new Error('Invalid explicit place')
    expect(explicit.values.focusRatings[0].blockType).toBe('bag')
  })
  it('starts without parts or RPE, reads legacy categories and never guesses a mixed breakdown', () => {
    expect(createManualWorkoutDraft(today)).toMatchObject({ parts: [], rpe: null })
    expect(createManualWorkoutDraft(today, '', manualWorkoutSession()).parts).toEqual(['bag'])
    expect(createManualWorkoutDraft(today, '', manualWorkoutSession({ category: 'mixed' })).parts).toEqual([])
    expect(createManualWorkoutDraft(today, '', manualWorkoutSession({ category: 'strengthAndConditioning' })).parts).toEqual(['other'])
  })
  it('validates unknown, repeated and too many parts and accepts all six distinct values', () => {
    expect(validateManualWorkout({ ...draft(), parts: ['unknown'] } as unknown as ManualWorkoutDraft, today).ok).toBe(false)
    expect(validateManualWorkout(draft({ parts: ['technique', 'pads', 'bag', 'sparring', 'conditioning', 'other'],
      sparringRounds: { ...noRounds, light: 1 } }), today).ok).toBe(true)
    expect(validateManualWorkout({ ...draft(), parts: Array(7).fill('bag') }, today).ok).toBe(false)
  })
  it('copies only discipline, duration and parts from the previous club entry, never subjective answers', () => {
    const previous = manualWorkoutSession({ disciplineKey: 'kickboxing', parts: ['technique', 'pads', 'sparring'], category: 'mixed',
      sparring: [{ blockId: null, intensity: 'hard', rounds: 8 }], note: 'Previous note', rpe: 9 })
    const empty = createManualWorkoutDraft(today)
    expect(applyPreviousManualWorkout(empty, previous)).toMatchObject({ disciplineKey: 'kickboxing', durationMinutes: '90',
      parts: previous.parts, rpe: null, sparringRounds: noRounds, note: '', focusRatings: [] })
    const own = draft({ rpe: 4, sparringRounds: { ...noRounds, light: 2 }, note: 'My note' })
    expect(applyPreviousManualWorkout(own, previous)).toMatchObject({ rpe: 4, sparringRounds: own.sparringRounds, note: 'My note' })
    expect(previous.parts).toEqual(['technique', 'pads', 'sparring'])
  })
  it('clears sparring details on deselection and requires rounds on reselection', () => {
    const cleared = changeManualParts(draft({ parts: ['bag', 'sparring'], sparringRounds: { ...noRounds, hard: 6 } }), ['bag'])
    expect(cleared.sparringRounds).toEqual(noRounds)
    expect(validateManualWorkout(changeManualParts(cleared, ['bag', 'sparring']), today).ok).toBe(false)
  })
  it('selects only club entries by training day and offers at most three distinct nonempty notes', () => {
    const entries = [manualWorkoutSession({ id: 'old', workoutDate: '2026-11-09', createdAt: '2026-11-13T12:00:00.000Z', note: 'Old' }),
      manualWorkoutSession({ id: 'latest', note: 'Latest' }), manualWorkoutSession({ id: 'duplicate', note: 'Latest' }),
      manualWorkoutSession({ id: 'third', workoutDate: '2026-11-10', note: 'Third' }),
      manualWorkoutSession({ id: 'fourth', workoutDate: '2026-11-08', note: 'Fourth' }), workoutSession({ workoutDate: '2026-11-11', note: 'Player note' })]
    expect(latestManualWorkout(entries)?.id).toBe('latest')
    expect(previousWorkoutNotes(entries)).toEqual(['Latest', 'Player note', 'Third'])
    expect(previousWorkoutNotes(entries, 'latest')).toEqual(['Latest', 'Player note', 'Third'])
    expect(latestManualWorkout([workoutSession()])).toBeUndefined()
  })
  it('detects duplicates by overlapping parts and does not warn on unrelated edits or reordered parts', () => {
    const original = manualWorkoutSession({ category: 'mixed', parts: ['pads', 'bag'] })
    const other = manualWorkoutSession({ id: 'other', category: 'mixed', parts: ['pads', 'technique'] })
    expect(findManualWorkoutDuplicate({ workoutDate: today, category: 'mixed', parts: ['bag', 'pads'] }, [other], original)).toBeNull()
    expect(findManualWorkoutDuplicate({ workoutDate: today, category: 'mixed', parts: ['bag', 'technique'] }, [other], original)).toEqual(other)
  })
})

describe('RPE recall in the saved timezone', () => {
  it.each([['2026-11-14T12:00:00.000Z', false], ['2026-11-15T12:00:00.000Z', true], [null, false]])('marks %s correctly', (rpeRecordedAt, expected) => {
    expect(isRpeFromMemory({ workoutDate: today, rpeRecordedAt, timezone: 'Europe/Warsaw' })).toBe(expected)
  })
  it('uses calendar days across DST and UTC midnight for any session source', () => {
    expect(isRpeFromMemory({ workoutDate: '2026-10-24', timezone: 'Europe/Warsaw', rpeRecordedAt: '2026-10-26T23:30:00.000Z' })).toBe(true)
    expect(isRpeFromMemory({ workoutDate: today, timezone: 'Pacific/Honolulu', rpeRecordedAt: '2026-11-15T08:00:00.000Z' })).toBe(false)
  })
})

describe('manual focus feedback', () => {
  const session = manualWorkoutSession()
  it.each(['same', 'notChecked', null] as const)('keeps the correction for %s', (check) => {
    expect(prepareWorkoutFeedback(session, { focusRatings: [manualFocusRating({ previousCorrectionCheck: check })], note: null }, [skill], now).correctionUpdates).toEqual([])
  })
  it('closes a previous correction with better and lets a new correction replace it', () => {
    const rating = manualFocusRating({ previousCorrectionCheck: 'better' })
    expect(prepareWorkoutFeedback(session, { focusRatings: [rating], note: null }, [skill], now).correctionUpdates).toEqual([{ focusSkillId: skill.id, openCorrection: null }])
    const correction = { problem: 'New problem', fix: 'New fix' }
    expect(prepareWorkoutFeedback(session, { focusRatings: [{ ...rating, correction }], note: null }, [skill], now).correctionUpdates)
      .toEqual([{ focusSkillId: skill.id, openCorrection: { ...correction, sessionId: session.id, workoutDate: today } }])
    expect(getPreviousCorrection({ ...session, workoutDate: '2026-11-09' }, skill)).toBeNull()
  })
  it('does not reopen a saved correction on unrelated edits and keys entries by focusSkillId', () => {
    const rating = manualFocusRating({ correction: { problem: 'Saved', fix: 'Fix' } })
    const entry = manualWorkoutSession({ focusRatings: [rating] })
    expect(prepareWorkoutFeedback(entry, { focusRatings: [rating], note: 'Edited note' }, [{ ...skill, openCorrection: null }], now).correctionUpdates).toEqual([])
  })
  it('includes manual ratings in the stable trend and blocks skill deletion even for unableToRate', () => {
    const manual = manualWorkoutSession({ focusRatings: [manualFocusRating({ assessment: 'unableToRate' })] })
    const plan = workoutSession({ id: 'plan', workoutDate: today, startedAt: '2026-11-12T11:00:00.000Z', focusRatings: [{ ...manualFocusRating(), workoutItemId: 'item' }] })
    const result = selectFocusSkillAssessments(skill, [manual, plan])
    expect(result.map((value) => [value.sessionId, value.planName])).toEqual([['plan', 'Workout'], ['manual', 'Trening poza aplikacją']])
    expect(hasFocusSkillEntries(skill.id, [manual])).toBe(true)
  })
})
