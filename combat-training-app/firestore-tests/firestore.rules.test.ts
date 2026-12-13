import { readFileSync } from 'node:fs'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { setLogLevel } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { personalExercise } from '../src/test/exerciseBuilders'
import { IMPLEMENTED_USER_COLLECTIONS } from '../src/infrastructure/firebase/userCollections'
import { exerciseDocumentSchema } from '../src/infrastructure/firebase/exerciseDocumentSchema'
import { focusSkillDocumentSchema } from '../src/infrastructure/firebase/focusSkillDocumentSchema'
import { workoutSessionDocumentSchema } from '../src/infrastructure/firebase/workoutDocumentSchemas'
import { MAX_MANUAL_SPARRING_ROUNDS } from '../src/domain/workout-session/workoutSessionLimits'

const ownerId = 'athlete-one'
const documentId = '21a507bc-7f90-4b9f-a890-2ba3a53ee67a'
const instant = '2026-11-08T09:00:00.000Z'
type Document = Record<string, unknown>
const otherId = 'athlete-two'
const outsiders = ['other', 'signedOut'] as const
const laterInstant = '2026-11-08T10:00:00.000Z'

function outsiderDb(actor: (typeof outsiders)[number]) {
  const context = actor === 'other'
    ? environment.authenticatedContext(otherId, { email_verified: true })
    : environment.unauthenticatedContext()
  return context.firestore()
}

describe('account settings', () => {
  const collectionPath = `users/${ownerId}/settings`
  const path = `${collectionPath}/app`
  const create = (): Document => ({
    schemaVersion: 1, themeMode: 'system', preparationSeconds: 10,
    endWarnings: { roundSeconds: 30, restSeconds: 5 }, defaultDisciplineKey: null,
    createdAt: instant, updatedAt: instant,
  })
  const editTime = '2026-11-08T10:00:00.001Z'

  it('lets the verified owner manage settings without a profile or consent', async () => {
    const db = ownerDatabase(), ref = db.doc(path)
    await assertSucceeds(ref.set(create()))
    await assertSucceeds(db.collection(collectionPath).get())
    await assertSucceeds(ref.update({ themeMode: 'dark', preparationSeconds: 5,
      'endWarnings.roundSeconds': null, defaultDisciplineKey: 'muay_thai', updatedAt: editTime }))
    const snapshot = await assertSucceeds(ref.get())
    expect(snapshot.data()).toMatchObject({ endWarnings: { roundSeconds: null, restSeconds: 5 }, defaultDisciplineKey: 'muay_thai' })
    await assertSucceeds(ref.update({ 'endWarnings.restSeconds': null, defaultDisciplineKey: null, updatedAt: editTime }))
    await assertFails(db.doc(`${collectionPath}/other`).set(create()))
    await assertSucceeds(ref.delete())
  })

  it.each(['other', 'signedOut', 'unverified', 'missingVerification'])('denies access to %s', async (actor) => {
    const context = actor === 'signedOut' ? environment.unauthenticatedContext()
      : environment.authenticatedContext(actor === 'other' ? otherId : ownerId,
        actor === 'missingVerification' ? {} : { email_verified: actor !== 'unverified' })
    const db = context.firestore(), ref = db.doc(path)
    await assertFails(ref.set(create()))
    await ownerDatabase().doc(path).set(create())
    await assertFails(ref.get())
    await assertFails(db.collection(collectionPath).get())
    await assertFails(ref.update({ themeMode: 'dark', updatedAt: editTime }))
    await assertFails(ref.delete())
  })

  it.each([
    { schemaVersion: 2 }, { themeMode: 'contrast' }, { themeMode: 1 }, { extra: true },
    { preparationSeconds: '10' }, { preparationSeconds: 7 }, { preparationSeconds: 10.5 }, { preparationSeconds: null },
    { endWarnings: null }, { endWarnings: { roundSeconds: 5 } }, { endWarnings: { roundSeconds: '5', restSeconds: 5 } },
    { endWarnings: { roundSeconds: 5, restSeconds: 'off' } }, { endWarnings: { roundSeconds: 45, restSeconds: null } },
    { endWarnings: { roundSeconds: null, restSeconds: 15 } }, { endWarnings: { roundSeconds: 5, restSeconds: 5, another: null } },
    { defaultDisciplineKey: 'wrestling' }, { defaultDisciplineKey: false },
    { createdAt: 'invalid' }, { updatedAt: 'invalid' },
  ])('rejects invalid fields on create and update (%j)', async (patch) => {
    const ref = ownerDatabase().doc(path)
    await assertFails(ref.set({ ...create(), ...patch }))
    await assertSucceeds(ref.set(create()))
    await assertFails(ref.update({ updatedAt: editTime, ...patch }))
  })

  it('rejects missing required fields, unequal initialization times and changes to creation time', async () => {
    const ref = ownerDatabase().doc(path)
    for (const key of Object.keys(create())) {
      const value = create()
      delete value[key]
      await assertFails(ref.set(value))
    }
    await assertFails(ref.set({ ...create(), updatedAt: editTime }))
    await assertSucceeds(ref.set(create()))
    await assertFails(ref.update({ createdAt: laterInstant, updatedAt: editTime }))
  })

  it('keeps the first server creation and still applies an explicit edit from an offline competitor', async () => {
    const first = ownerDatabase().doc(path)
    const offline = ownerDatabase()
    const second = offline.doc(path)
    await offline.disableNetwork()
    // Both clients use exactly the same creation time. The write shape still distinguishes initialization.
    const rejectedCreate = assertFails(second.set({ ...create(), themeMode: 'light', preparationSeconds: 30 }))
    const queuedEdit = assertSucceeds(second.update({ 'endWarnings.restSeconds': null, updatedAt: editTime }))
    await assertSucceeds(first.set({ ...create(), themeMode: 'dark' }))
    await offline.enableNetwork()
    await Promise.all([rejectedCreate, queuedEdit])
    expect((await first.get({ source: 'server' })).data()).toEqual({
      ...create(), themeMode: 'dark', endWarnings: { roundSeconds: 30, restSeconds: null }, updatedAt: editTime,
    })
  })

  it('allows exporting and deleting an invalid settings document', async () => {
    await environment.withSecurityRulesDisabled(async (admin) => {
      await admin.firestore().doc(path).set({ schemaVersion: 99 })
    })
    const db = ownerDatabase()
    expect((await assertSucceeds(db.collection(collectionPath).get())).size).toBe(1)
    await assertSucceeds(db.doc(path).delete())
  })
})

describe('personal exercise library', () => {
  const path = `users/${ownerId}/exercises/${documentId}`
  const create = (): Document => ({ ...personalExercise({ id: documentId }), schemaVersion: 1 })
  it('allows verified owner CRUD, copying, favorite, archive and restore with exact defaults', async () => {
    const ref = ownerDatabase().doc(path)
    await assertSucceeds(ref.set({ ...create(), copiedFromId: 'combo-jab-cross' }))
    await assertSucceeds(ref.get())
    await assertSucceeds(ownerDatabase().collection(`users/${ownerId}/exercises`).get())
    await assertSucceeds(ref.update({ namePl: 'Updated', favorite: true, lastUsedAt: instant, archivedAt: instant }))
    await assertSucceeds(ref.update({ archivedAt: null, defaultConfiguration: { mode: 'continuous', durationSeconds: 86400 } }))
    await assertSucceeds(ref.delete())
  })
  it.each(['other', 'signedOut', 'unverified', 'missingVerification'])('denies all library operations for %s', async (actor) => {
    await ownerDatabase().doc(path).set(create())
    const context = actor === 'signedOut' ? environment.unauthenticatedContext()
      : environment.authenticatedContext(actor === 'other' ? 'athlete-two' : ownerId,
        actor === 'missingVerification' ? {} : { email_verified: actor !== 'unverified' })
    const db = context.firestore(), ref = db.doc(path)
    await assertFails(ref.get()); await assertFails(ref.update({ namePl: 'Forbidden' })); await assertFails(ref.delete())
    await assertFails(db.collection(`users/${ownerId}/exercises`).get())
    await assertFails(db.doc(`users/${ownerId}/exercises/new`).set({ ...create(), id: 'new' }))
  })
  it.each([
    { schemaVersion: 2 }, { id: 'different' }, { namePl: '' }, { namePl: 'x'.repeat(101) }, { type: 'strength' },
    { disciplines: [] }, { disciplines: ['boxing', 'boxing'] }, { disciplines: ['wrestling'] }, { disciplines: 'boxing' },
    { blockTypes: [] }, { blockTypes: ['bag', 'bag'] }, { blockTypes: ['unknown'] }, { blockTypes: 'bag' },
    { favorite: 1 }, { lastUsedAt: 'yesterday' }, { archivedAt: false }, { copiedFromId: 'bad/id' }, { createdAt: 'invalid' }, { extra: true },
    ...[0, -1, 1.5, 86401, '60'].map((durationSeconds) => ({ defaultConfiguration: { mode: 'continuous', durationSeconds } })),
    ...[0, 100, 1.5].map((roundCount) => ({ defaultConfiguration: { mode: 'rounds', roundCount, roundDurationSeconds: 60, restBetweenRoundsSeconds: 0 } })),
    { defaultConfiguration: { mode: 'rounds', roundCount: 3, roundDurationSeconds: 0, restBetweenRoundsSeconds: 0 } },
    { defaultConfiguration: { mode: 'rounds', roundCount: 3, roundDurationSeconds: 60, restBetweenRoundsSeconds: -1 } },
    { defaultConfiguration: { mode: 'rounds', roundCount: 3, roundDurationSeconds: 60, restBetweenRoundsSeconds: 86401 } },
    { defaultConfiguration: { mode: 'continuous', durationSeconds: 60, extra: true } },
  ])('rejects invalid library fields on create and update: %j', async (patch) => {
    const ref = ownerDatabase().doc(path)
    await assertFails(ref.set({ ...create(), ...patch }))
    await assertSucceeds(ref.set(create()))
    await assertFails(ref.update(patch))
  })
  it.each(Object.keys(personalExercise()).concat('schemaVersion'))('rejects missing required %s', async (key) => {
    const value = create(); delete value[key]
    await assertFails(ownerDatabase().doc(path).set(value))
  })
  it.each([' ', ' Prawy prosty', 'Prawy prosty ', '\u00a0Prawy prosty', 'Prawy prosty\uFEFF'])(
    'rejects untrimmed exercise names on create and update (%j)', async (namePl) => {
      const ref = ownerDatabase().doc(path)
      const valid = { ...create(), namePl: 'Prawy prosty' }
      expect(exerciseDocumentSchema.safeParse(valid).success).toBe(true)
      expect(exerciseDocumentSchema.safeParse({ ...valid, namePl }).success).toBe(false)
      await assertFails(ref.set({ ...valid, namePl }))
      await assertSucceeds(ref.set(valid))
      await assertFails(ref.update({ namePl }))
      await assertSucceeds(ref.update({ namePl: 'Lewy prosty' }))
    },
  )
  it('protects immutable type, provenance and creation time; a type change requires a new ID', async () => {
    const ref = ownerDatabase().doc(path)
    await ref.set({ ...create(), copiedFromId: 'builtin' })
    await assertFails(ref.update({ type: 'combination' }))
    await assertFails(ref.update({ copiedFromId: 'other' }))
    await assertFails(ref.update({ createdAt: '2026-11-02T10:00:00.000Z' }))
    await assertSucceeds(ownerDatabase().doc(`users/${ownerId}/exercises/new`).set({ ...create(), id: 'new', type: 'combination' }))
  })
  it('accepts optional focus-skill links in v2 while leaving existing v1 data unchanged', async () => {
    const ref = ownerDatabase().doc(`users/${ownerId}/focusSkills/${documentId}`)
    await assertSucceeds(ref.set(focusSkill()))
    await assertSucceeds(ref.update({ exerciseId: 'personal-guard', schemaVersion: 2 }))
    await assertFails(ref.update({ exerciseId: 'bad/id' }))
    await assertFails(ref.update({ exerciseId: 1 }))
    await assertFails(ref.update({ schemaVersion: 1 }))
    await assertSucceeds(ref.update({ exerciseId: null }))
  })
  it('accepts v2 plan sessions with new snapshot links', async () => {
    const value = workoutSession('plan')
    await assertSucceeds(ownerDatabase().doc(`users/${ownerId}/workoutSessions/${documentId}`).set({ ...value, schemaVersion: 2,
      stepResults: (value.stepResults as Document[]).map((step) => ({ ...step, combinationId: 'personal-guard' })) }))
  })
})

function workoutPlan(): Document {
  return {
    schemaVersion: 1,
    id: documentId,
    disciplineKey: 'boxing',
    customName: null,
    nameSnapshot: 'Boxing workout',
    mainGoal: null,
    createdAt: instant,
    updatedAt: instant,
    blocks: [{
      id: 'block-one',
      blockType: 'sparring',
      sparringIntensity: null,
      items: [{
        id: 'exercise-one',
        type: 'exercise',
        combinationId: null,
        exerciseNameSnapshot: 'Sparring',
        instruction: null,
        focusSkillId: null,
        configuration: { mode: 'rounds', roundCount: 1, roundDurationSeconds: 180, restBetweenRoundsSeconds: 60 },
      }],
    }],
  }
}

function focusSkill(): Document {
  return { schemaVersion: 1, id: documentId, name: 'Guard return', criterion: 'Hand returns to the chin',
    openCorrection: null, archivedAt: null, createdAt: instant, updatedAt: instant }
}

function workoutSession(source: 'plan' | 'quickTimer' | 'manual'): Document {
  const common: Document = {
    schemaVersion: 1,
    id: documentId,
    source,
    status: 'completed',
    disciplineKey: 'boxing',
    category: 'sparring',
    workoutDate: '2026-11-08',
    timezone: 'Europe/Warsaw',
    durationSeconds: 180.5,
    workSeconds: source === 'manual' ? null : 180,
    sparringSeconds: source === 'manual' ? null : 180,
    completion: source === 'manual' ? null : { completed: 1, planned: 1, unit: source === 'plan' ? 'exercise' : 'round' },
    note: null,
    rpe: null,
    rpeRecordedAt: null,
    sparring: [{ blockId: source === 'plan' ? 'block-one' : null, intensity: null, rounds: 1 }],
    createdAt: instant,
    updatedAt: instant,
  }
  if (source === 'manual') return { ...common, durationSeconds: 180, rpe: 0, rpeRecordedAt: instant,
    focusRatings: [], sparring: [{ blockId: null, intensity: 'hard', rounds: 1 }] }

  const timed = {
    ...common,
    startedAt: instant,
    completedAt: '2026-11-08T09:03:00.500Z',
    stepResults: [{
      playbackStepId: 'step-one',
      workoutItemId: 'exercise-one',
      blockId: 'block-one',
      blockType: 'sparring',
      kind: 'exercise',
      nameSnapshot: 'Sparring',
      roundNumber: 1,
      roundCount: 1,
      plannedDurationSeconds: 180,
      performedDurationSeconds: 180,
      outcome: 'completed',
    }],
  }
  return source === 'quickTimer' ? timed : {
    ...timed,
    workoutPlanId: 'bc20f2ae-f7d7-4f74-b73c-4e045c36202a',
    workoutPlanNameSnapshot: 'Boxing workout',
    focusRatings: [],
    exerciseRatings: [],
  }
}

function planV2(): Document {
  const value = workoutSession('plan')
  const steps = value.stepResults as Document[]
  return { ...value, schemaVersion: 2, stepResults: steps.map((step) => ({ ...step, combinationId: 'personal-guard' })) }
}

function manualV2(): Document {
  return { ...workoutSession('manual'), schemaVersion: 2, category: 'mixed', parts: ['pads', 'sparring'] }
}

function ratingEntries(manual: boolean, count = 3): Document[] {
  return Array.from({ length: count }, (_, index) => ({
    workoutItemId: manual ? null : `exercise-${index}`,
    focusSkillId: manual ? `skill-${index}` : 'shared-skill',
    skillNameSnapshot: 'Guard', criterionSnapshot: 'Return to the chin', blockType: 'sparring',
    assessment: manual ? 4 : null, correction: { problem: 'Dropping guard', fix: 'Touch the chin' },
    previousCorrectionCheck: 'better',
  }))
}

const scenarios = [
  { name: 'focus skill', collection: 'focusSkills', create: focusSkill },
  { name: 'workout plan', collection: 'workoutPlans', create: workoutPlan },
  { name: 'plan session', collection: 'workoutSessions', create: () => workoutSession('plan') },
  { name: 'quick timer session', collection: 'workoutSessions', create: () => workoutSession('quickTimer') },
  { name: 'manual session', collection: 'workoutSessions', create: () => workoutSession('manual') },
]

let environment: RulesTestEnvironment

beforeAll(async () => {
  // Refuse standalone runs or a remote emulator; the project ID is never read from .firebaserc.
  if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080') {
    throw new Error('Run npm run test:rules with the demo Firestore emulator on 127.0.0.1:8080.')
  }
  // Permission errors are expected and asserted below; keep unexpected test failures visible.
  setLogLevel('silent')
  environment = await initializeTestEnvironment({
    projectId: 'demo-combat-training',
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'),
    },
  })
})

beforeEach(async () => {
  await environment.clearFirestore()
})

afterAll(async () => {
  await environment?.cleanup()
})

function ownerDatabase() {
  return environment.authenticatedContext(ownerId, { email_verified: true }).firestore()
}

const consent = { grantedAt: instant, noticeVersion: '2026-11', adultConfirmed: true }
const profilePath = `users/${ownerId}`
const weightDate = '2026-11-13'
const weightPath = `${profilePath}/bodyWeights/${weightDate}`
const profileDocument = (): Document => ({ schemaVersion: 1, healthDataConsent: consent,
  weightClassLabel: null, createdAt: instant, updatedAt: instant })
const weightDocument = (): Document => ({ schemaVersion: 1, date: weightDate, weightKg: 76.4,
  createdAt: instant, updatedAt: instant })

describe.each([
  { name: 'bodyWeights', consentField: 'healthDataConsent', marker: 'bodyWeightWithdrawal',
    entry: weightDocument, patch: { weightKg: 77.1 } },
  { name: 'readiness', consentField: 'wellbeingConsent', marker: 'wellbeingWithdrawal',
    entry: (): Document => ({ schemaVersion: 1, questionsVersion: 1, date: weightDate,
      sleep: 3, energy: 3, soreness: 3, stress: 3, note: null, createdAt: instant, updatedAt: instant }),
    patch: { note: 'Edited' } },
])('$name requires current consent throughout a write', ({ name, consentField, marker, entry, patch }) => {
  const path = `${profilePath}/${name}/${weightDate}`
  const enabled = () => ({ ...profileDocument(), wellbeingConsent: consent })
  const pending = { [marker]: { generation: 1, pending: true } }
  const finished = {
    [consentField]: null, [marker]: { generation: 1, pending: false },
    ...(consentField === 'healthDataConsent' ? { weightClassLabel: null } : {}),
  }

  it.each(['2026-12', '2099-99'])('rejects first consent and regrant with version %s', async (noticeVersion) => {
    const profile = ownerDatabase().doc(profilePath)
    const inactive = { ...enabled(), [consentField]: null }
    const unsupported = { ...consent, noticeVersion }
    await assertFails(profile.set({ ...inactive, [consentField]: unsupported }))
    await assertSucceeds(profile.set(enabled()))
    await assertSucceeds(profile.update(pending))
    await assertSucceeds(profile.update(finished))
    await assertFails(profile.update({ [consentField]: unsupported }))
    await assertSucceeds(profile.update({ [consentField]: consent }))
    expect((await profile.get()).data()?.[marker]).toEqual({ generation: 1, pending: false })
  })

  it.each([
    { ...consent, noticeVersion: '2026-12' },
    { ...consent, noticeVersion: '2099-99' },
    { ...consent, adultConfirmed: false },
  ])('does not accept an invalid stored consent for create or update (%j)', async (storedConsent) => {
    const owner = ownerDatabase()
    const ref = owner.doc(path)
    const profile = owner.doc(profilePath)
    const nextDate = '2026-11-14'
    const fresh = owner.doc(`${profilePath}/${name}/${nextDate}`)
    await assertSucceeds(profile.set(enabled()))
    await assertSucceeds(ref.set(entry()))
    await environment.withSecurityRulesDisabled((context) => context.firestore().doc(profilePath)
      .set({ ...enabled(), [consentField]: storedConsent }))
    await assertFails(fresh.set({ ...entry(), date: nextDate }))
    await assertFails(ref.update(patch))
    expect((await ref.get()).data()).toEqual(entry())
    await environment.withSecurityRulesDisabled((context) => context.firestore().doc(profilePath).set(enabled()))
    await assertSucceeds(fresh.set({ ...entry(), date: nextDate }))
    await assertSucceeds(ref.update(patch))
  })

  it('lets the owner retain or withdraw a stored older consent', async () => {
    const owner = ownerDatabase()
    const ref = owner.doc(path)
    const profile = owner.doc(profilePath)
    const old = { ...consent, noticeVersion: '2026-10' }
    await environment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore()
      await db.doc(profilePath).set({ ...enabled(), [consentField]: old })
      await db.doc(path).set(entry())
    })
    await assertSucceeds(profile.update({ updatedAt: '2026-11-16T10:00:00.000Z' }))
    const updated = (await profile.get()).data()
    expect(updated?.[consentField]).toEqual(old)
    await assertSucceeds(profile.update(pending))
    const batch = owner.batch()
    batch.delete(ref)
    batch.update(profile, finished)
    await assertSucceeds(batch.commit())
    expect((await ref.get()).exists).toBe(false)
    expect((await profile.get()).data()).toMatchObject(finished)
  })

  describe.each(['lock', 'delete'] as const)('combined profile %s', (profileOperation) => {
    it.each(['create', 'update'] as const)('atomically rejects an otherwise valid %s', async (entryOperation) => {
      const owner = ownerDatabase()
      const profile = owner.doc(profilePath), ref = owner.doc(path)
      const before = enabled(), original = entry()
      await assertSucceeds(profile.set(before))
      if (entryOperation === 'update') await assertSucceeds(ref.set(original))

      const batch = owner.batch()
      if (profileOperation === 'lock') batch.update(profile, pending)
      else batch.delete(profile)
      if (entryOperation === 'create') batch.set(ref, original)
      else batch.update(ref, patch)
      await assertFails(batch.commit())
      expect((await profile.get()).data()).toEqual(before)
      expect((await ref.get()).data()).toEqual(entryOperation === 'update' ? original : undefined)

      if (entryOperation === 'create') await assertSucceeds(ref.set(original))
      else await assertSucceeds(ref.update(patch))
      if (profileOperation === 'lock') await assertSucceeds(profile.update(pending))
      else await assertSucceeds(profile.delete())
    })
  })

  it.each(['other', 'signedOut'] as const)('denies a valid profile grant and valid entry writes for %s', async (actor) => {
    const owner = ownerDatabase()
    const outsider = actor === 'other'
      ? environment.authenticatedContext('athlete-two', { email_verified: true }).firestore()
      : environment.unauthenticatedContext().firestore()
    const profile = owner.doc(profilePath)
    const original = entry()
    await assertFails(outsider.doc(profilePath).set(enabled()))
    await assertSucceeds(profile.set({ ...enabled(), [consentField]: null }))
    await assertFails(outsider.doc(profilePath).update({ [consentField]: consent }))
    await assertSucceeds(profile.update({ [consentField]: consent }))
    await assertFails(outsider.doc(path).set(original))
    await assertSucceeds(owner.doc(path).set(original))
    await assertFails(outsider.doc(path).update(patch))
    await assertSucceeds(owner.doc(path).update(patch))
  })
})

describe('health consent and body weights', () => {
  it('allows owner profile lifecycle, protects consent identity and permits fresh consent after withdrawal', async () => {
    const ref = ownerDatabase().doc(profilePath)
    await assertSucceeds(ref.set(profileDocument()))
    expect((await assertSucceeds(ref.get())).data()?.healthDataConsent).toEqual(consent)
    await assertSucceeds(ref.update({ weightClassLabel: '−77 kg' }))
    await assertFails(ref.update({ healthDataConsent: { ...consent, grantedAt: '2026-11-13T09:00:00.000Z' } }))
    await assertFails(ref.update({ healthDataConsent: { ...consent, noticeVersion: '2026-12' } }))
    await assertFails(ref.update({ createdAt: '2026-11-13T09:00:00.000Z' }))
    await assertFails(ref.update({ healthDataConsent: null, weightClassLabel: null }))
    await assertSucceeds(ref.update({ bodyWeightWithdrawal: { generation: 1, pending: true } }))
    await assertSucceeds(ref.update({ healthDataConsent: null, weightClassLabel: null, bodyWeightWithdrawal: { generation: 1, pending: false } }))
    await assertSucceeds(ref.update({ healthDataConsent: { ...consent, grantedAt: '2026-11-13T09:00:00.000Z' } }))
    expect((await ref.get()).data()?.bodyWeightWithdrawal).toEqual({ generation: 1, pending: false })
    await assertSucceeds(ref.delete())
  })

  it.each([
    ['healthDataConsent', { ...consent, adultConfirmed: false }],
    ['healthDataConsent', { grantedAt: instant, noticeVersion: '2026-11' }],
    ['healthDataConsent', { ...consent, adultConfirmed: 1 }],
    ['healthDataConsent', { ...consent, extra: true }],
    ['healthDataConsent', { ...consent, noticeVersion: '2026-1' }],
    ['healthDataConsent', { ...consent, grantedAt: '2026-11-08' }],
    ['healthDataConsent', []], ['weightClassLabel', 'x'.repeat(21)], ['weightClassLabel', ''],
    ['weightClassLabel', 77], ['extra', true], ['schemaVersion', 2], ['updatedAt', null],
  ] as [string, unknown][])('denies invalid profile %s on create and update (%j)', async (field, value) => {
    const ref = ownerDatabase().doc(profilePath)
    await assertFails(ref.set({ ...profileDocument(), [field]: value }))
    await assertSucceeds(ref.set(profileDocument()))
    await assertFails(ref.update({ [field]: value }))
  })

  it('rejects a category without consent on creation and withdrawal', async () => {
    const ref = ownerDatabase().doc(profilePath)
    await assertFails(ref.set({ ...profileDocument(), healthDataConsent: null, weightClassLabel: '−77 kg' }))
    await assertSucceeds(ref.set({ ...profileDocument(), weightClassLabel: 'x'.repeat(20) }))
    await ref.update({ bodyWeightWithdrawal: { generation: 1, pending: true } })
    await assertFails(ref.update({ healthDataConsent: null, bodyWeightWithdrawal: { generation: 1, pending: false } }))
  })

  it('requires consent for writes, but permits reads and deletion after withdrawal', async () => {
    const db = ownerDatabase(), ref = db.doc(weightPath)
    await assertFails(ref.set(weightDocument()))
    await db.doc(profilePath).set({ ...profileDocument(), healthDataConsent: null })
    await assertFails(ref.set(weightDocument()))
    await db.doc(profilePath).update({ healthDataConsent: consent })
    await assertSucceeds(ref.set(weightDocument()))
    await assertSucceeds(ref.update({ weightKg: 30 }))
    await assertSucceeds(ref.update({ weightKg: 250 }))
    await assertFails(ref.update({ createdAt: '2026-11-13T09:00:00.000Z' }))
    await db.doc(profilePath).update({ bodyWeightWithdrawal: { generation: 1, pending: true } })
    await db.doc(profilePath).update({ healthDataConsent: null, bodyWeightWithdrawal: { generation: 1, pending: false } })
    await assertFails(ref.update({ weightKg: 77 }))
    await assertSucceeds(ref.get())
    expect((await assertSucceeds(db.collection(`${profilePath}/bodyWeights`).get())).size).toBe(1)
    await assertSucceeds(ref.delete())
  })

  it('blocks measurement writes in both owner contexts during withdrawal and lets the second finish it', async () => {
    const first = ownerDatabase(), second = ownerDatabase()
    const profile = first.doc(profilePath)
    const weights = `${profilePath}/bodyWeights`, lateDate = '2026-11-14'
    await profile.set({ ...profileDocument(), bodyWeightWithdrawal: null, wellbeingConsent: consent })
    await first.doc(weightPath).set(weightDocument())
    await assertSucceeds(profile.update({ bodyWeightWithdrawal: { generation: 1, pending: true } }))

    const snapshot = await assertSucceeds(second.collection(weights).get())
    expect(snapshot.docs.map((document) => document.ref.path)).toEqual([weightPath])
    for (const db of [first, second]) {
      await assertFails(db.doc(`${weights}/${lateDate}`).set({ ...weightDocument(), date: lateDate }))
      await assertFails(db.doc(weightPath).update({ weightKg: 77 }))
    }
    const batch = second.batch()
    for (const document of snapshot.docs) batch.delete(document.ref)
    batch.update(second.doc(profilePath), {
      healthDataConsent: null, weightClassLabel: null, bodyWeightWithdrawal: { generation: 1, pending: false },
    })
    await assertSucceeds(batch.commit())
    expect((await second.collection(weights).get()).size).toBe(0)
    expect((await profile.get()).data()).toMatchObject({
      healthDataConsent: null, bodyWeightWithdrawal: { generation: 1, pending: false }, wellbeingConsent: consent,
    })
  })

  it('only permits starting the next generation and finishing the current generation', async () => {
    const profile = ownerDatabase().doc(profilePath)
    const pending = { generation: 1, pending: true }
    await assertFails(profile.set({ ...profileDocument(), bodyWeightWithdrawal: pending }))
    await profile.set(profileDocument())
    for (const generation of [0, 1.5, 2, Number.MAX_SAFE_INTEGER + 1]) {
      await assertFails(profile.update({ bodyWeightWithdrawal: { generation, pending: true } }))
    }
    await assertSucceeds(profile.update({ bodyWeightWithdrawal: pending }))
    await assertFails(profile.update({ healthDataConsent: null }))
    await assertFails(profile.update({ bodyWeightWithdrawal: null }))
    await assertFails(profile.update({ bodyWeightWithdrawal: { ...pending, pending: false } }))
    await assertFails(profile.update({ healthDataConsent: null, bodyWeightWithdrawal: { generation: 2, pending: false } }))
    await assertSucceeds(profile.update({ healthDataConsent: null, bodyWeightWithdrawal: { ...pending, pending: false } }))
    await assertFails(profile.update({ bodyWeightWithdrawal: null }))
  })

  it('rejects an old deletion batch atomically after a later withdrawal and new consent', async () => {
    const first = ownerDatabase(), second = ownerDatabase(), profile = second.doc(profilePath)
    await profile.set(profileDocument())
    await first.doc(weightPath).set(weightDocument())
    await profile.update({ bodyWeightWithdrawal: { generation: 1, pending: true } })
    const delayed = first.batch()
    delayed.delete(first.doc(weightPath))
    delayed.update(first.doc(profilePath), { bodyWeightWithdrawal: { generation: 1, pending: true } })

    const finish = second.batch()
    finish.delete(second.doc(weightPath))
    finish.update(profile, { healthDataConsent: null, bodyWeightWithdrawal: { generation: 1, pending: false } })
    await assertSucceeds(finish.commit())
    await profile.update({ healthDataConsent: consent })
    await profile.update({ bodyWeightWithdrawal: { generation: 2, pending: true } })
    await profile.update({ healthDataConsent: null, bodyWeightWithdrawal: { generation: 2, pending: false } })
    await profile.update({ healthDataConsent: consent })
    const fresh = { ...weightDocument(), weightKg: 81 }
    await second.doc(weightPath).set(fresh)

    await assertFails(delayed.commit())
    expect((await second.doc(weightPath).get()).data()).toEqual(fresh)
    expect((await profile.get()).data()).toMatchObject({
      healthDataConsent: consent, bodyWeightWithdrawal: { generation: 2, pending: false },
    })
  })

  it('rejects granting consent and creating a body weight in the same batch without changing either document', async () => {
    const db = ownerDatabase()
    const profile = db.doc(profilePath), weight = db.doc(weightPath)
    await assertSucceeds(profile.set({ ...profileDocument(), healthDataConsent: null }))
    const batch = db.batch()
    batch.update(profile, { healthDataConsent: consent })
    batch.set(weight, weightDocument())
    await assertFails(batch.commit())
    expect((await assertSucceeds(profile.get())).data()?.healthDataConsent).toBeNull()
    expect((await assertSucceeds(weight.get())).exists).toBe(false)
  })

  it.each([
    ['weightKg', 29.9], ['weightKg', 250.1], ['weightKg', '76.4'],
    ['date', '2026-11-12'], ['date', '13.11.2026'], ['extra', true],
    ['schemaVersion', 2], ['createdAt', null], ['updatedAt', '2026-11-08'],
  ] as [string, unknown][])('denies invalid weight %s on create and update (%j)', async (field, value) => {
    const db = ownerDatabase(), ref = db.doc(weightPath)
    await db.doc(profilePath).set(profileDocument())
    await assertFails(ref.set({ ...weightDocument(), [field]: value }))
    await assertSucceeds(ref.set(weightDocument()))
    await assertFails(ref.update({ [field]: value }))
  })

  it.each(['profile', 'weight'] as const)('requires every field on %s', async (kind) => {
    const db = ownerDatabase()
    if (kind === 'weight') await db.doc(profilePath).set(profileDocument())
    const original = kind === 'profile' ? profileDocument() : weightDocument()
    const ref = db.doc(kind === 'profile' ? profilePath : weightPath)
    for (const field of Object.keys(original)) {
      const incomplete = { ...original }
      delete incomplete[field]
      await assertFails(ref.set(incomplete))
    }
  })

  describe.each(['other', 'signedOut', 'unverified', 'missingClaim'])('rejects %s', (actor) => {
    it.each(['profile', 'weight'])('denies all operations on %s', async (kind) => {
      const owner = ownerDatabase()
      await owner.doc(profilePath).set(profileDocument())
      await owner.doc(weightPath).set(weightDocument())
      const context = actor === 'signedOut' ? environment.unauthenticatedContext()
        : actor === 'other' ? environment.authenticatedContext('athlete-two', { email_verified: true })
          : actor === 'unverified' ? environment.authenticatedContext(ownerId, { email_verified: false })
            : environment.authenticatedContext(ownerId)
      const db = context.firestore(), ref = db.doc(kind === 'profile' ? profilePath : weightPath)
      await assertFails(ref.get())
      await assertFails(ref.set(kind === 'profile' ? profileDocument() : weightDocument()))
      await assertFails(ref.update({ updatedAt: instant }))
      await assertFails(ref.delete())
      // Creation is distinct from replacement of the existing document.
      await owner.doc(kind === 'profile' ? profilePath : weightPath).delete()
      await assertFails(ref.set(kind === 'profile' ? profileDocument() : weightDocument()))
      if (kind === 'weight') await assertFails(db.collection(`${profilePath}/bodyWeights`).get())
    })
  })
})

describe.each(scenarios)('$name', ({ collection, create }) => {
  const path = `users/${ownerId}/${collection}/${documentId}`

  it('allows the verified owner to create, read, list, update and delete', async () => {
    const database = ownerDatabase()
    const reference = database.doc(path)
    const original = create()
    await assertSucceeds(reference.set(original))
    expect((await assertSucceeds(reference.get())).data()).toEqual(original)
    expect((await assertSucceeds(database.collection(`users/${ownerId}/${collection}`).get())).size).toBe(1)
    const patch = collection === 'focusSkills' ? { name: 'Updated skill', criterion: 'Updated criterion' }
      : collection === 'workoutPlans' ? { customName: 'Updated workout' } : { note: 'Updated note' }
    await assertSucceeds(reference.update(patch))
    expect((await assertSucceeds(reference.get())).data()).toMatchObject(patch)
    await assertSucceeds(reference.delete())
    expect((await assertSucceeds(reference.get())).exists).toBe(false)
  })

  it.each(['second account', 'signed out', 'unverified owner', 'missing verification claim'])(
    'denies every operation for %s',
    async (actor) => {
      await assertSucceeds(ownerDatabase().doc(path).set(create()))
      const context = actor === 'signed out' ? environment.unauthenticatedContext()
        : actor === 'second account' ? environment.authenticatedContext('athlete-two', { email_verified: true })
          : actor === 'unverified owner' ? environment.authenticatedContext(ownerId, { email_verified: false })
            : environment.authenticatedContext(ownerId)
      const database = context.firestore()
      const reference = database.doc(path)
      const newId = '8c96e427-aa39-4fe9-b566-67e9fd359c34'
      await assertFails(database.doc(`users/${ownerId}/${collection}/${newId}`).set({ ...create(), id: newId }))
      await assertFails(reference.get())
      await assertFails(database.collection(`users/${ownerId}/${collection}`).get())
      await assertFails(reference.update({ updatedAt: instant }))
      await assertFails(reference.delete())
    },
  )

  const invalidCommonFields: [string, unknown][] = [
    ['schemaVersion', collection === 'workoutSessions' && create().source === 'plan' ? 3 : 2], ['schemaVersion', '1'],
    ['id', 'another-document'], ['id', 42],
    ['createdAt', new Date(instant)], ['createdAt', '2026-11-08'],
    ['updatedAt', null], ['updatedAt', 42],
    ['unexpectedField', true],
  ]
  const invalidPlanFields: [string, unknown][] = [
    ['disciplineKey', 'wrestling'], ['disciplineKey', null],
    ['customName', 42], ['mainGoal', false], ['nameSnapshot', ''], ['nameSnapshot', null],
    ['blocks', {}], ['blocks', null],
  ]
  const rated = { rpe: 0, rpeRecordedAt: instant }
  const timedFields: [string, unknown, Document?][] = [
    ['durationSeconds', 0, { durationSeconds: 1, workSeconds: 0, sparringSeconds: 0 }],
    ['workSeconds', 1.5, { sparringSeconds: 0 }],
    ['sparringSeconds', '180'], ['sparringSeconds', -1],
  ]
  const invalidSessionFields: [string, unknown, Document?][] = [
    ['disciplineKey', 'wrestling'], ['disciplineKey', null],
    ['source', 'unknown'], ['status', 'in_progress'], ['category', 'warmup'], ['category', 'unknown'],
    ['workoutDate', '08.11.2026'], ['workoutDate', 42], ['timezone', null], ['timezone', '+01:00'],
    ['durationSeconds', '180'],
    ...(create().source === 'manual' ? [] : timedFields),
    ['note', 'n'.repeat(1001)], ['note', 42],
    ['rpe', -1, rated], ['rpe', 11, rated], ['rpe', 5.5, rated], ['rpe', '5', rated],
    ['rpeRecordedAt', 'yesterday', rated], ['rpeRecordedAt', new Date(instant), rated],
    ['sparring', {}], ['sparring', null],
  ]

  const correction = { problem: 'Dropping guard', fix: 'Touch the chin', sessionId: documentId, workoutDate: '2026-11-08' }
  const invalidFocusFields: [string, unknown][] = [
    ['name', ''], ['name', 'n'.repeat(81)], ['name', 42],
    ['criterion', ''], ['criterion', 'c'.repeat(201)], ['criterion', null],
    ['archivedAt', 'yesterday'], ['archivedAt', new Date(instant)],
    ['openCorrection', []], ['openCorrection', {}],
    ...[
      { ...correction, problem: '' }, { ...correction, problem: 'p'.repeat(201) },
      { ...correction, fix: '' }, { ...correction, fix: 'f'.repeat(201) },
      { ...correction, sessionId: '' }, { ...correction, workoutDate: '08.11.2026' },
      { ...correction, extra: true },
      ...Object.keys(correction).map((field) => {
        const incomplete: Document = { ...correction }
        delete incomplete[field]
        return incomplete
      }),
    ].map((value): [string, unknown] => ['openCorrection', value]),
  ]

  it.each([...invalidCommonFields, ...(collection === 'focusSkills' ? invalidFocusFields
    : collection === 'workoutPlans' ? invalidPlanFields : invalidSessionFields)])(
    'denies an invalid value for %s (%j)',
    async (field, value, baseline) => {
      const reference = ownerDatabase().doc(path)
      const valid = { ...create(), ...baseline }
      await assertFails(reference.set({ ...valid, [field]: value }))
      await assertSucceeds(reference.set(valid))
      // Source immutability is tested with a valid replacement session.
      if (field !== 'source') await assertFails(reference.update({ [field]: value }))
    },
  )

  it.each(Object.keys(create()))('denies create and replacement without required %s', async (field) => {
    const reference = ownerDatabase().doc(path)
    const incomplete = create()
    delete incomplete[field]
    await assertFails(reference.set(incomplete))
    await assertSucceeds(reference.set(create()))
    await assertFails(reference.set(incomplete))
  })

  it('allows the owner to delete even an invalid legacy document', async () => {
    await environment.withSecurityRulesDisabled(async (context) => {
      await assertSucceeds(context.firestore().doc(path).set({ schemaVersion: 0 }))
    })
    await assertSucceeds(ownerDatabase().doc(path).delete())
  })
})

describe.each([
  ...scenarios,
  { name: 'focus skill v2', collection: 'focusSkills', create: () => ({ ...focusSkill(), schemaVersion: 2, exerciseId: null }) },
  { name: 'plan session v2', collection: 'workoutSessions', create: planV2 },
  { name: 'manual session v2', collection: 'workoutSessions', create: manualV2 },
])('$name preserves creation time', ({ collection, create }) => {
  const path = `users/${ownerId}/${collection}/${documentId}`

  it('allows valid edits but rejects changing only createdAt by patch or full replacement', async () => {
    const ref = ownerDatabase().doc(path)
    const original = create()
    await assertSucceeds(ref.set(original))
    await assertFails(ref.update({ createdAt: laterInstant }))
    await assertFails(ref.set({ ...original, createdAt: laterInstant }))
    const fields = collection === 'workoutSessions' ? { note: 'Edited' }
      : collection === 'focusSkills' ? { name: 'Edited' } : { customName: 'Edited' }
    await assertSucceeds(ref.update(fields))
    await assertSucceeds(ref.set({ ...original, ...fields, updatedAt: laterInstant }))
    expect((await ref.get()).data()?.createdAt).toBe(instant)
  })

  it.each(outsiders)('denies otherwise valid v1/v2 create, read, list, patch and full replacement for %s', async (actor) => {
    const outsider = outsiderDb(actor)
    const ref = outsider.doc(path)
    const owner = ownerDatabase()
    const original = create()
    const fields = { updatedAt: laterInstant }
    await assertFails(ref.set(original))
    await assertSucceeds(owner.doc(path).set(original))
    await assertFails(ref.get())
    await assertFails(outsider.collection(`users/${ownerId}/${collection}`).get())
    await assertFails(ref.update(fields))
    await assertFails(ref.set({ ...original, ...fields }))
    await assertFails(ref.delete())
    await assertSucceeds(owner.doc(path).update(fields))
  })
})

describe('session history', () => {
  const path = `users/${ownerId}/workoutSessions/${documentId}`
  const original = planV2()
  const step = (original.stepResults as Document[])[0]
  it.each([
    ['plan reference', { workoutPlanId: 'other-plan' }],
    ['plan name', { workoutPlanNameSnapshot: 'A new name' }],
    ['stage name', { stepResults: [{ ...step, nameSnapshot: 'A new stage' }] }],
    ['stage link', { stepResults: [{ ...step, combinationId: 'other-exercise' }] }],
  ] as const)('protects the %s while allowing ratings', async (_label, patch) => {
    const ref = ownerDatabase().doc(path)
    expect(workoutSessionDocumentSchema.safeParse({ ...original, ...patch }).success).toBe(true)
    await assertSucceeds(ref.set(original))
    await assertFails(ref.update(patch))
    await assertFails(ref.set({ ...original, ...patch }))
    await assertSucceeds(ref.update({ focusRatings: ratingEntries(false) }))
  })

  it('protects source even when the replacement is a valid document for the other source', async () => {
    const ref = ownerDatabase().doc(path)
    const replacement = workoutSession('quickTimer')
    expect(workoutSessionDocumentSchema.safeParse(replacement).success).toBe(true)
    await assertSucceeds(ref.set(original))
    await assertFails(ref.set(replacement))
    await assertSucceeds(ref.set({ ...original, note: 'Edited' }))
  })

  it('preserves the manual timezone and allows the same entry to move from v1 to v2', async () => {
    const ref = ownerDatabase().doc(path)
    const original = workoutSession('manual')
    const timezone = 'Europe/Paris'
    expect(workoutSessionDocumentSchema.safeParse({ ...original, timezone }).success).toBe(true)
    await assertSucceeds(ref.set(original))
    await assertFails(ref.update({ timezone }))
    await assertSucceeds(ref.set(manualV2()))
    expect((await ref.get()).data()).toMatchObject({ schemaVersion: 2, timezone: original.timezone })
  })
})

describe('reference IDs', () => {
  it.each([1, 2])('rejects a slash in a focus correction session ID in v%i', async (version) => {
    const ref = ownerDatabase().doc(`users/${ownerId}/focusSkills/${documentId}`)
    const original = { ...focusSkill(), ...(version === 2 ? { schemaVersion: 2, exerciseId: null } : {}) }
    const openCorrection = { problem: 'Dropping guard', fix: 'Touch the chin', sessionId: 'legacy-session', workoutDate: '2026-11-08' }
    const invalid = { ...openCorrection, sessionId: 'a/b' }
    expect(focusSkillDocumentSchema.safeParse({ ...original, openCorrection }).success).toBe(true)
    expect(focusSkillDocumentSchema.safeParse({ ...original, openCorrection: invalid }).success).toBe(false)
    await assertFails(ref.set({ ...original, openCorrection: invalid }))
    await assertSucceeds(ref.set({ ...original, openCorrection }))
    await assertFails(ref.update({ openCorrection: invalid }))
    await assertSucceeds(ref.update({ openCorrection: { ...openCorrection, sessionId: 'plan-1765882873932' } }))
  })
})

describe('focus skill boundaries', () => {
  it('allows bounded text, an exact correction object and an archive instant', async () => {
    const reference = ownerDatabase().doc(`users/${ownerId}/focusSkills/${documentId}`)
    await assertSucceeds(reference.set({ ...focusSkill(), name: 'n'.repeat(80), criterion: 'c'.repeat(200),
      openCorrection: { problem: 'p'.repeat(200), fix: 'f'.repeat(200), sessionId: documentId, workoutDate: '2026-11-08' },
      archivedAt: instant }))
    await assertSucceeds(reference.update({ openCorrection: null, archivedAt: null }))
  })
})

describe('post-workout feedback batch', () => {
  const sessionPath = `users/${ownerId}/workoutSessions/${documentId}`
  const skillPath = `users/${ownerId}/focusSkills/${documentId}`
  const correction = { problem: 'Dropped guard', fix: 'Touch chin', sessionId: documentId, workoutDate: '2026-11-08' }
  const feedback = {
    focusRatings: [{ workoutItemId: 'exercise-one', focusSkillId: documentId, skillNameSnapshot: 'Guard',
      criterionSnapshot: 'Hand returns', blockType: 'sparring', assessment: 4,
      correction: { problem: correction.problem, fix: correction.fix }, previousCorrectionCheck: null }],
    exerciseRatings: [], note: 'Workout note', updatedAt: '2026-11-08T10:00:00.000Z',
  }

  beforeEach(async () => {
    await ownerDatabase().doc(sessionPath).set(workoutSession('plan'))
    await ownerDatabase().doc(skillPath).set(focusSkill())
  })

  it('allows the owner to save feedback and replace or close the open correction atomically', async () => {
    const db = ownerDatabase()
    const batch = db.batch()
    batch.update(db.doc(sessionPath), feedback)
    batch.update(db.doc(skillPath), { openCorrection: correction, updatedAt: feedback.updatedAt })
    await assertSucceeds(batch.commit())
    expect((await db.doc(sessionPath).get()).data()?.note).toBe('Workout note')
    expect((await db.doc(skillPath).get()).data()?.openCorrection).toEqual(correction)
    const closing = db.batch()
    closing.update(db.doc(sessionPath), { focusRatings: [{ ...feedback.focusRatings[0], previousCorrectionCheck: 'better' }] })
    closing.update(db.doc(skillPath), { openCorrection: null })
    await assertSucceeds(closing.commit())
  })

  it.each(['other', 'signedOut', 'unverified', 'invalidNote', 'fourRatings', 'invalidCorrection'] as const)(
    'rejects the entire batch for %s', async (scenario) => {
      const db = scenario === 'other' ? environment.authenticatedContext('athlete-two', { email_verified: true }).firestore()
        : scenario === 'signedOut' ? environment.unauthenticatedContext().firestore()
          : scenario === 'unverified' ? environment.authenticatedContext(ownerId, { email_verified: false }).firestore() : ownerDatabase()
      const batch = db.batch()
      batch.update(db.doc(sessionPath), { ...feedback,
        ...(scenario === 'invalidNote' ? { note: 'x'.repeat(1001) } : {}),
        ...(scenario === 'fourRatings' ? { focusRatings: ratingEntries(false, 4) } : {}),
      })
      batch.update(db.doc(skillPath), { openCorrection: scenario === 'invalidCorrection' ? { ...correction, fix: '' } : correction })
      await assertFails(batch.commit())
      expect((await ownerDatabase().doc(sessionPath).get()).data()?.note).toBeNull()
      expect((await ownerDatabase().doc(skillPath).get()).data()?.openCorrection).toBeNull()
    },
  )
})

describe.each(['plan', 'quickTimer'] as const)('%s timed session', (source) => {
  const path = `users/${ownerId}/workoutSessions/${documentId}`
  const valid = workoutSession(source)
  const unit = source === 'plan' ? 'exercise' : 'round'
  const completion = { completed: 1, planned: 1, unit }
  const step = (valid.stepResults as Document[])[0]
  const steps = Array.from({ length: 501 }, (_, index) => ({ ...step, playbackStepId: `step-${index}` }))
  const invalidFields: [string, unknown][] = [
    ['startedAt', null], ['completedAt', '2026-11-08T08:59:59.000Z'],
    ['stepResults', {}], ['workSeconds', null], ['sparringSeconds', null],
    ['completion', null], ['completion', []],
    ['completion', { ...completion, completed: 2 }],
    ['completion', { ...completion, unit: source === 'plan' ? 'round' : 'exercise' }],
    ['completion', { completed: 1, planned: 1 }],
    ['completion', { ...completion, completed: -1 }],
    ['completion', { ...completion, completed: 0.5 }],
    ['completion', { ...completion, extra: true }],
    ...(source === 'plan' ? [
      ['workoutPlanId', null], ['workoutPlanId', 'a/b'], ['workoutPlanNameSnapshot', ''],
      ['focusRatings', {}], ['focusRatings', ratingEntries(false, 4)],
      ['exerciseRatings', null],
    ] as [string, unknown][] : [
      ['workoutPlanId', 'another-plan'], ['workoutPlanNameSnapshot', 'Not allowed'],
      ['focusRatings', []], ['exerciseRatings', []],
    ] as [string, unknown][]),
  ]

  const immutablePlanFields = ['stepResults', 'workoutPlanId', 'workoutPlanNameSnapshot']
  it.each(invalidFields)('denies an invalid value for %s (%j)', async (field, value) => {
    const reference = ownerDatabase().doc(path)
    await assertFails(reference.set({ ...valid, [field]: value }))
    await assertSucceeds(reference.set(valid))
    // Separate shape validation from the immutability of plan snapshots.
    if (source !== 'plan' || !immutablePlanFields.includes(field)) {
      await assertFails(reference.update({ [field]: value }))
    }
  })

  it('rejects a 501st otherwise valid step', async () => {
    const reference = ownerDatabase().doc(path)
    await assertFails(reference.set({ ...valid, stepResults: steps }))
    await assertSucceeds(reference.set({ ...valid, stepResults: steps.slice(0, -1) }))
    if (source === 'quickTimer') await assertFails(reference.update({ stepResults: steps }))
  })

  it('allows documented boundaries and partial status', async () => {
    const reference = ownerDatabase().doc(path)
    const boundary = {
      ...workoutSession(source),
      status: 'partial',
      note: 'n'.repeat(1000),
      rpe: 0,
      rpeRecordedAt: instant,
      workSeconds: 0,
      sparringSeconds: 0,
      stepResults: steps.slice(0, -1),
      ...(source === 'plan' ? { focusRatings: ratingEntries(false) } : {}),
    }
    await assertSucceeds(reference.set(boundary))
    await assertSucceeds(reference.update({ rpe: 10, ...(source === 'quickTimer' ? { stepResults: [] } : {}) }))
  })
})

describe('manual session', () => {
  const path = `users/${ownerId}/workoutSessions/${documentId}`
  const multi = () => ({ ...workoutSession('manual'), schemaVersion: 2, category: 'mixed', parts: ['technique', 'pads', 'sparring'] })
  const light = { blockId: null, intensity: 'light', rounds: MAX_MANUAL_SPARRING_ROUNDS }
  const technical = { ...light, intensity: 'technical', rounds: 1 }
  const hard = { ...light, intensity: 'hard', rounds: 2 }
  const allIntensities = [light, technical, hard]
  it.each([[hard], [light, hard], allIntensities].map((sparring) => ({ sparring })))('allows valid manual sparring: %j', async ({ sparring }) => {
    const ref = ownerDatabase().doc(path)
    await assertSucceeds(ref.set({ ...multi(), sparring }))
    await assertSucceeds(ref.update({ sparring }))
    expect((await ref.get()).data()?.sparring).toEqual(sparring)
  })
  it.each([
    [], [hard, hard], [hard, light], [...allIntensities, hard],
    [{ ...light, rounds: null }, hard], [light, { ...hard, rounds: null }],
    [{ ...light, blockId: 'unexpected' }], [{ ...hard, intensity: null }], [{ ...hard, extra: true }],
    ...[0, -1, 1.5, MAX_MANUAL_SPARRING_ROUNDS + 1].map((rounds) => [{ ...hard, rounds }]),
  ].map((sparring) => ({ sparring })))('rejects malformed sparring on create and update: %j', async ({ sparring }) => {
    const ref = ownerDatabase().doc(path)
    await assertFails(ref.set({ ...multi(), sparring }))
    await assertSucceeds(ref.set(multi()))
    await assertFails(ref.update({ sparring }))
  })
  it('accepts three fully populated ratings together with three sparring intensities', async () => {
    const ref = ownerDatabase().doc(path)
    const value = { ...multi(), sparring: allIntensities, focusRatings: ratingEntries(true) }
    expect(workoutSessionDocumentSchema.safeParse(value).success).toBe(true)
    await assertSucceeds(ref.set(value))
    await assertSucceeds(ref.update({ note: 'Edited' }))
  })

  it('allows legacy unknown rounds in both versions and requires a sparring part in v2', async () => {
    const ref = ownerDatabase().doc(path)
    const sparring = [{ ...hard, rounds: null }]
    await assertSucceeds(ref.set({ ...workoutSession('manual'), sparring }))
    await assertSucceeds(ref.update({ note: 'Edited legacy note' }))
    await assertSucceeds(ref.set({ ...multi(), sparring }))
    await assertSucceeds(ref.update({ note: 'Edited v2 note' }))
    expect((await ref.get()).data()?.sparring).toEqual(sparring)
    await assertFails(ref.set({ ...multi(), category: 'pads', parts: ['pads'], sparring: allIntensities }))
    await assertFails(ref.update({ category: 'pads', parts: ['pads'] }))
  })
  it('accepts v2 lists from one to six parts and keeps v1 entries readable without rewriting', async () => {
    const ref = ownerDatabase().doc(path)
    await assertSucceeds(ref.set(multi()))
    await assertSucceeds(ref.update({ parts: ['technique', 'pads', 'bag', 'sparring', 'conditioning', 'other'] }))
    await assertSucceeds(ref.set({ ...multi(), category: 'pads', parts: ['pads'], sparring: [] }))
    await assertSucceeds(ref.set({ ...multi(), parts: ['other'], sparring: [] }))
    await assertSucceeds(ref.set({ ...workoutSession('manual'), category: 'mixed' }))
    expect((await ref.get()).data()?.schemaVersion).toBe(1)
    expect((await ref.get()).data()).not.toHaveProperty('parts')
  })
  it.each([[], ['pads', 'pads'], ['unknown'], ['technique', 'pads', 'bag', 'sparring', 'conditioning', 'other', 'pads'], null, 'pads']
    .map((parts) => ({ parts })))('rejects invalid parts on create and update: %j', async ({ parts }) => {
    const ref = ownerDatabase().doc(path)
    await assertFails(ref.set({ ...multi(), parts }))
    await assertSucceeds(ref.set(multi()))
    await assertFails(ref.update({ parts }))
  })
  it.each([{ parts: undefined }, { category: 'pads' }, { sparring: [] }, { schemaVersion: 1 }, { schemaVersion: 3 }])('rejects missing parts or inconsistent version/category/sparring: %j', async (patch) => {
    const value: Document = { ...multi(), ...patch }
    if (value.parts === undefined) delete value.parts
    await assertFails(ownerDatabase().doc(path).set(value))
  })
  it.each(['other', 'signedOut', 'unverified'])('rejects v2 access by %s', async (actor) => {
    const value = { ...multi(), sparring: allIntensities }
    await ownerDatabase().doc(path).set(value)
    const context = actor === 'signedOut' ? environment.unauthenticatedContext()
      : environment.authenticatedContext(actor === 'other' ? 'athlete-two' : ownerId, { email_verified: actor !== 'unverified' })
    const db = context.firestore()
    const ref = db.doc(path)
    await assertFails(ref.get()); await assertFails(ref.set(value)); await assertFails(ref.update({ sparring: [light] })); await assertFails(ref.delete())
    await assertFails(db.doc(`users/${ownerId}/workoutSessions/new`).set({ ...value, id: 'new' }))
  })
  it.each([
    ['startedAt', instant], ['completedAt', instant], ['stepResults', []],
    ['workoutPlanId', 'another-plan'], ['workoutPlanNameSnapshot', 'Not allowed'],
    ['exerciseRatings', []], ['status', 'partial'],
    ['completion', { completed: 1, planned: 1, unit: 'exercise' }],
    ['focusRatings', ratingEntries(true, 4)], ['rpe', null], ['rpeRecordedAt', null],
    ['workSeconds', 120], ['sparringSeconds', 60], ['durationSeconds', 30],
    ['durationSeconds', 28801], ['durationSeconds', 180.5], ['sparring', [light, hard]],
  ])('denies create and update with forbidden %s', async (field, value) => {
    const reference = ownerDatabase().doc(path)
    await assertFails(reference.set({ ...workoutSession('manual'), [field as string]: value }))
    await assertSucceeds(reference.set(workoutSession('manual')))
    await assertFails(reference.update({ [field as string]: value }))
  })

  it('allows zero or three valid ratings and bounded duration without checking date age', async () => {
    const reference = ownerDatabase().doc(path)
    await assertSucceeds(reference.set(workoutSession('manual')))
    await assertSucceeds(reference.update({ focusRatings: ratingEntries(true), durationSeconds: 28800, rpe: 10, workoutDate: '2025-01-01' }))
    await assertSucceeds(reference.update({ focusRatings: [], durationSeconds: 60 }))
  })
})

describe.each([
  { name: 'plan v1', create: () => workoutSession('plan'), manual: false },
  { name: 'plan v2', create: planV2, manual: false },
  { name: 'manual v1', create: () => workoutSession('manual'), manual: true },
  { name: 'manual v2', create: manualV2, manual: true },
])('$name focus rating shape', ({ create, manual }) => {
  const violations = [
    ...[0, 1, 2].map((index) => ({ name: `extra key at position ${index}`, index, patch: { extra: true } })),
    { name: 'missing criterion snapshot', index: 1, patch: {} },
    { name: 'invalid focus skill ID', index: 1, patch: { focusSkillId: 'invalid/id' } },
    ...(manual ? [{ name: 'duplicate focus skill ID', index: 2, patch: { focusSkillId: 'skill-0' } }] : []),
  ]
  it.each(violations)('rejects $name in an otherwise valid list', async ({ name, index, patch }) => {
    const ref = ownerDatabase().doc(`users/${ownerId}/workoutSessions/${documentId}`)
    const focusRatings = ratingEntries(manual)
    const valid = { ...create(), focusRatings }
    const invalid = focusRatings.map((entry, position) => position === index ? { ...entry, ...patch } : entry)
    if (name === 'missing criterion snapshot') delete invalid[index].criterionSnapshot
    expect(workoutSessionDocumentSchema.safeParse(valid).success).toBe(true)
    expect(workoutSessionDocumentSchema.safeParse({ ...valid, focusRatings: invalid }).success).toBe(false)
    await assertFails(ref.set({ ...valid, focusRatings: invalid }))
    await assertSucceeds(ref.set(valid))
    await assertFails(ref.update({ focusRatings: invalid }))
    await assertSucceeds(ref.update({ focusRatings: focusRatings.slice(0, 2) }))
  })
})

describe('session rule and parser parity', () => {
  const path = `users/${ownerId}/workoutSessions/${documentId}`
  const max = Number.MAX_SAFE_INTEGER

  describe.each(['plan', 'quickTimer'] as const)('%s', (source) => {
    const unit = source === 'plan' ? 'exercise' : 'round'
    it.each([
      { patch: { rpe: 5 }, baseline: {} },
      { patch: { rpeRecordedAt: instant }, baseline: {} },
      { patch: { sparringSeconds: 181 }, baseline: {} },
      { patch: { workSeconds: 181 }, baseline: {} },
      { patch: { workSeconds: max + 1 }, baseline: { durationSeconds: max + 1, workSeconds: max } },
      { patch: { completion: { completed: 1, planned: max + 1, unit } }, baseline: { completion: { completed: 1, planned: max, unit } } },
    ])('denies one invalid field in %j', async ({ patch, baseline }) => {
      const ref = ownerDatabase().doc(path)
      const valid = { ...workoutSession(source), ...baseline }
      expect(workoutSessionDocumentSchema.safeParse(valid).success).toBe(true)
      expect(workoutSessionDocumentSchema.safeParse({ ...valid, ...patch }).success).toBe(false)
      await assertFails(ref.set({ ...valid, ...patch }))
      await assertSucceeds(ref.set(valid))
      await assertFails(ref.update(patch))
      await assertSucceeds(ref.update({ note: 'Edited' }))
    })
  })

  it.each([1, 2])('checks step links against plan session version v%i in the parser', async (version) => {
    const ref = ownerDatabase().doc(path)
    const original = version === 1 ? workoutSession('plan') : planV2()
    const mismatch = { ...original, schemaVersion: version === 1 ? 2 : 1 }
    expect(workoutSessionDocumentSchema.safeParse(original).success).toBe(true)
    expect(workoutSessionDocumentSchema.safeParse(mismatch).success).toBe(false)
    // Only the parser inspects all stage entries.
    await assertSucceeds(ref.set(mismatch))
    await assertSucceeds(ref.delete())
    await assertSucceeds(ref.set(original))
  })

  it.each([
    { category: 'mixed' },
    { sparring: [{ blockId: 'unexpected', intensity: null, rounds: 1 }] },
  ])('rejects new timer data %j and preserves a previously stored value during edits', async (patch) => {
    const ref = ownerDatabase().doc(path)
    const original = workoutSession('quickTimer')
    const legacy = { ...original, ...patch }
    expect(workoutSessionDocumentSchema.safeParse(legacy).success).toBe(true)
    await assertFails(ref.set(legacy))
    await assertSucceeds(ref.set(original))
    await assertFails(ref.update(patch))
    await environment.withSecurityRulesDisabled((context) => context.firestore().doc(path).set(legacy))
    await assertSucceeds(ref.update({ note: 'Edited legacy entry' }))
    await assertSucceeds(ref.set({ ...legacy, note: 'Replaced legacy entry' }))
    await assertSucceeds(ref.set(original))
  })

  it('keeps more than three valid timed sparring entries eligible for writes', async () => {
    const ref = ownerDatabase().doc(path)
    const original = workoutSession('quickTimer')
    const sparring = Array.from({ length: 6 }, () => ({ blockId: null, intensity: 'hard', rounds: 1 }))
    expect(workoutSessionDocumentSchema.safeParse({ ...original, sparring }).success).toBe(true)
    await assertSucceeds(ref.set({ ...original, sparring }))
  })
})

function readinessDocument(): Document {
  return { schemaVersion: 1, questionsVersion: 1, date: weightDate, sleep: 1, energy: 5, soreness: 3, stress: 3,
    note: null, createdAt: instant, updatedAt: instant }
}

describe('wellbeing consent and daily entries', () => {
  const path = `${profilePath}/readiness/${weightDate}`
  const entry = readinessDocument
  const enabled = () => ({ ...profileDocument(), wellbeingConsent: consent })
  const withdrawalGeneration = 1
  const laterGeneration = 2
  it('keeps old profiles valid, requires separate consent and preserves existing consent identity', async () => {
    const db = ownerDatabase(), profile = db.doc(profilePath), ref = db.doc(path)
    await assertFails(ref.set(entry()))
    await assertSucceeds(profile.set(profileDocument()))
    await assertFails(ref.set(entry()))
    await assertSucceeds(profile.update({ wellbeingConsent: consent }))
    await assertSucceeds(ref.set(entry()))
    await assertSucceeds(ref.get())
    await assertSucceeds(db.collection(`${profilePath}/readiness`).get())
    await assertSucceeds(ref.update({ sleep: 5, energy: 1, note: 'x'.repeat(300) }))
    await assertFails(ref.update({ createdAt: '2026-11-13T09:00:00.000Z' }))
    await assertFails(profile.update({ wellbeingConsent: { ...consent, grantedAt: '2026-11-13T09:00:00.000Z' } }))
    await assertFails(profile.update({ wellbeingConsent: null }))
    await assertSucceeds(profile.update({ wellbeingWithdrawal: { generation: withdrawalGeneration, pending: true } }))
    await assertSucceeds(profile.update({ wellbeingConsent: null, wellbeingWithdrawal: { generation: withdrawalGeneration, pending: false } }))
    await assertFails(ref.update({ sleep: 2 }))
    await assertSucceeds(ref.get())
    await assertSucceeds(ref.delete())
    expect((await profile.get()).data()?.healthDataConsent).toEqual(consent)
    await assertSucceeds(profile.update({ wellbeingConsent: consent }))
  })
  it.each([false, null, 1])('rejects invalid adult confirmation %s', async (adultConfirmed) => {
    await assertFails(ownerDatabase().doc(profilePath).set({ ...enabled(), wellbeingConsent: { ...consent, adultConfirmed } }))
  })
  it('blocks writes from another session before taking the deletion snapshot, leaving no late document', async () => {
    const deleting = ownerDatabase(), writing = environment.authenticatedContext(ownerId, { email_verified: true }).firestore()
    await deleting.doc(profilePath).set(enabled())
    await writing.doc(path).set(entry())
    await deleting.doc(profilePath).update({ wellbeingWithdrawal: { generation: withdrawalGeneration, pending: true } })
    const snapshot = await deleting.collection(`${profilePath}/readiness`).get()
    const batch = deleting.batch()
    for (const document of snapshot.docs) batch.delete(document.ref)
    batch.update(deleting.doc(profilePath), { wellbeingConsent: null, wellbeingWithdrawal: { generation: withdrawalGeneration, pending: false } })
    const latePath = `${profilePath}/readiness/2026-11-14`
    await Promise.all([
      assertFails(writing.doc(latePath).set({ ...entry(), date: '2026-11-14' })),
      assertFails(writing.doc(path).update({ sleep: 4 })),
      assertSucceeds(batch.commit()),
    ])
    expect((await deleting.collection(`${profilePath}/readiness`).get()).size).toBe(0)
    expect((await deleting.doc(profilePath).get()).data()?.wellbeingConsent).toBeNull()
  })
  it('prevents unlocking, dropping or replacing an active marker without completing that generation', async () => {
    const ref = ownerDatabase().doc(profilePath)
    await ref.set(enabled())
    await ref.update({ wellbeingWithdrawal: { generation: withdrawalGeneration, pending: true } })
    for (const wellbeingWithdrawal of [null, { generation: withdrawalGeneration, pending: false }, { generation: laterGeneration, pending: true }]) {
      await assertFails(ref.update({ wellbeingWithdrawal }))
    }
    await assertFails(ref.set(enabled()))
    await assertFails(ref.update({ wellbeingConsent: { ...consent, grantedAt: '2026-11-13T09:00:00.000Z' } }))
    await assertSucceeds(ref.update({ wellbeingWithdrawal: { generation: withdrawalGeneration, pending: false }, wellbeingConsent: null }))
    await ref.update({ wellbeingConsent: consent })
    await assertSucceeds(ownerDatabase().doc(path).set(entry()))
  })
  it.each([null, false, 1, {}, { pending: true },
    ...['bad', 0, -1, 1.5, 9007199254740992].map((generation) => ({ generation, pending: true })),
    { generation: withdrawalGeneration, pending: 'true' }, { generation: withdrawalGeneration, pending: true, extra: true }])(
    'rejects an invalid start marker %j', async (wellbeingWithdrawal) => {
      const ref = ownerDatabase().doc(profilePath)
      await ref.set(enabled())
      if (wellbeingWithdrawal === null) {
        await ref.update({ wellbeingWithdrawal: { generation: withdrawalGeneration, pending: true } })
      }
      await assertFails(ref.update({ wellbeingWithdrawal }))
    })
  it.each([undefined, null])('starts old profiles with marker %s at generation one and requires each exact successor', async (marker) => {
    const ref = ownerDatabase().doc(profilePath)
    await ref.set({ ...enabled(), ...(marker === undefined ? {} : { wellbeingWithdrawal: marker }) })
    await assertFails(ref.update({ wellbeingWithdrawal: { generation: 2, pending: true } }))
    for (const generation of [1, 2, 3]) {
      await assertFails(ref.update({ wellbeingWithdrawal: { generation, pending: false }, wellbeingConsent: null }))
      await assertSucceeds(ref.update({ wellbeingWithdrawal: { generation, pending: true } }))
      await assertSucceeds(ref.update({ wellbeingWithdrawal: { generation, pending: true } }))
      await assertFails(ref.update({ wellbeingWithdrawal: { generation: generation + 1, pending: false }, wellbeingConsent: null }))
      await assertSucceeds(ref.update({ wellbeingWithdrawal: { generation, pending: false }, wellbeingConsent: null }))
      await assertFails(ref.update({ wellbeingWithdrawal: null }))
      await assertFails(ref.set(enabled()))
      await assertFails(ref.update({ wellbeingWithdrawal: { generation: generation + 1, pending: false } }))
      await assertSucceeds(ref.update({ wellbeingConsent: consent }))
      expect((await ref.get()).data()?.wellbeingWithdrawal).toEqual({ generation, pending: false })
      for (const invalid of [generation, generation - 1, generation + 2]) {
        await assertFails(ref.update({ wellbeingWithdrawal: { generation: invalid, pending: true } }))
      }
    }
  })
  it('rejects late intermediate and final batches after a regrant, also during a later withdrawal', async () => {
    const db = ownerDatabase(), profile = db.doc(profilePath), ref = db.doc(path)
    await profile.set(enabled())
    await profile.update({ wellbeingWithdrawal: { generation: withdrawalGeneration, pending: true } })
    await profile.update({ wellbeingWithdrawal: { generation: withdrawalGeneration, pending: false }, wellbeingConsent: null })
    await profile.update({ wellbeingConsent: consent })
    await ref.set(entry())
    for (const startNext of [false, true]) {
      if (startNext) await profile.update({ wellbeingWithdrawal: { generation: laterGeneration, pending: true } })
      for (const pending of [true, false]) {
        const queued = db.batch()
        queued.delete(ref)
        queued.update(profile, { wellbeingWithdrawal: { generation: withdrawalGeneration, pending }, ...(pending ? {} : { wellbeingConsent: null }) })
        await assertFails(queued.commit())
        expect((await ref.get()).exists).toBe(true)
        expect((await profile.get()).data()?.wellbeingConsent).toEqual(consent)
      }
    }
  })
  it('rejects the entire delayed intermediate A batch after B finishes and consent is regranted again', async () => {
    const first = ownerDatabase(), second = environment.authenticatedContext(ownerId, { email_verified: true }).firestore()
    const profile = first.doc(profilePath), today = '2026-11-14'
    const collection = first.collection(`${profilePath}/readiness`)
    await profile.set(enabled())
    const seed = first.batch()
    for (let offset = 0; offset < 498; offset++) {
      const date = new Date(Date.UTC(2026, 10, 14 - offset)).toISOString().slice(0, 10)
      seed.set(collection.doc(date), { ...entry(), date })
    }
    await seed.commit()
    await profile.update({ wellbeingWithdrawal: { generation: withdrawalGeneration, pending: true } })
    const snapshot = await collection.get()
    expect(snapshot.size).toBe(498)
    // Hold A's full intermediate batch until both generations have finished.
    const delayedA = first.batch()
    for (const document of snapshot.docs) delayedA.delete(document.ref)
    delayedA.update(profile, { wellbeingWithdrawal: { generation: withdrawalGeneration, pending: true } })

    const finishA = second.batch()
    for (const document of snapshot.docs) finishA.delete(second.doc(document.ref.path))
    finishA.update(second.doc(profilePath), { wellbeingWithdrawal: { generation: withdrawalGeneration, pending: true } })
    await finishA.commit()
    await second.doc(profilePath).update({ wellbeingWithdrawal: { generation: withdrawalGeneration, pending: false }, wellbeingConsent: null })
    await second.doc(profilePath).update({ wellbeingConsent: consent })
    await second.doc(profilePath).update({ wellbeingWithdrawal: { generation: laterGeneration, pending: true } })
    await second.doc(profilePath).update({ wellbeingWithdrawal: { generation: laterGeneration, pending: false }, wellbeingConsent: null })
    const regranted = { ...consent, grantedAt: '2026-11-14T10:00:00.000Z' }
    await second.doc(profilePath).update({ wellbeingConsent: regranted })
    const fresh = { ...entry(), date: today, note: 'New entry after B' }
    await second.doc(`${profilePath}/readiness/${today}`).set(fresh)
    const profileBefore = (await second.doc(profilePath).get()).data()

    await assertFails(delayedA.commit())
    expect((await second.doc(`${profilePath}/readiness/${today}`).get()).data()).toEqual(fresh)
    expect((await collection.get()).size).toBe(1)
    expect((await second.doc(profilePath).get()).data()).toEqual(profileBefore)
  })
  it.each(['other', 'signedOut', 'unverified'])('denies starting or finishing withdrawal as %s', async (actor) => {
    const owner = ownerDatabase()
    await owner.doc(profilePath).set(enabled()); await owner.doc(path).set(entry())
    const context = actor === 'signedOut' ? environment.unauthenticatedContext()
      : environment.authenticatedContext(actor === 'other' ? 'athlete-two' : ownerId, { email_verified: actor !== 'unverified' })
    const db = context.firestore()
    await assertFails(db.doc(profilePath).update({ wellbeingWithdrawal: { generation: withdrawalGeneration, pending: true } }))
    await owner.doc(profilePath).update({ wellbeingWithdrawal: { generation: withdrawalGeneration, pending: true } })
    const batch = db.batch(); batch.delete(db.doc(path))
    batch.update(db.doc(profilePath), { wellbeingConsent: null, wellbeingWithdrawal: { generation: withdrawalGeneration, pending: false } })
    await assertFails(batch.commit())
    expect((await owner.doc(path).get()).exists).toBe(true)
  })
  it('rejects granting consent and writing an entry in the same batch with no partial writes', async () => {
    const db = ownerDatabase(), profile = db.doc(profilePath), ref = db.doc(path)
    await profile.set({ ...profileDocument(), wellbeingConsent: null })
    const batch = db.batch(); batch.update(profile, { wellbeingConsent: consent }); batch.set(ref, entry())
    await assertFails(batch.commit())
    expect((await profile.get()).data()?.wellbeingConsent).toBeNull()
    expect((await ref.get()).exists).toBe(false)
  })
  it('rejects consent plus entry when the profile does not exist yet', async () => {
    const db = ownerDatabase(), batch = db.batch()
    batch.set(db.doc(profilePath), enabled()); batch.set(db.doc(path), entry())
    await assertFails(batch.commit())
    expect((await db.doc(profilePath).get()).exists).toBe(false)
  })
  it.each([
    ['sleep', 0], ['sleep', 6], ['energy', 2.5], ['soreness', '3'], ['stress', null], ['note', 'x'.repeat(301)], ['note', 3],
    ['date', '2026-11-12'], ['date', 'yesterday'], ['schemaVersion', 2], ['questionsVersion', 2], ['createdAt', null], ['updatedAt', 'today'], ['extra', true],
  ] as [string, unknown][])('rejects invalid %s on create and update (%j)', async (field, value) => {
    const db = ownerDatabase(), ref = db.doc(path)
    await db.doc(profilePath).set(enabled())
    await assertFails(ref.set({ ...entry(), [field]: value }))
    await ref.set(entry())
    await assertFails(ref.update({ [field]: value }))
  })
  it('requires exactly all daily entry fields', async () => {
    const db = ownerDatabase(), ref = db.doc(path)
    await db.doc(profilePath).set(enabled())
    for (const field of Object.keys(entry())) {
      const partial = entry(); delete partial[field]
      await assertFails(ref.set(partial))
    }
  })
  it.each(['other', 'signedOut', 'unverified', 'missingClaim'])('denies all operations for %s', async (actor) => {
    const owner = ownerDatabase()
    await owner.doc(profilePath).set(enabled()); await owner.doc(path).set(entry())
    const context = actor === 'signedOut' ? environment.unauthenticatedContext()
      : environment.authenticatedContext(actor === 'other' ? 'athlete-two' : ownerId, actor === 'missingClaim' ? {} : { email_verified: actor !== 'unverified' })
    const db = context.firestore(), ref = db.doc(path)
    await assertFails(ref.get()); await assertFails(db.collection(`${profilePath}/readiness`).get())
    await assertFails(ref.set(entry())); await assertFails(ref.update({ sleep: 2 })); await assertFails(ref.delete())
    await owner.doc(path).delete(); await assertFails(ref.set(entry()))
  })
})

describe.each(['owner', ...outsiders] as const)('default denial for %s', (actor) => {
  const actorDb = () => actor === 'owner' ? ownerDatabase() : outsiderDb(actor)
  const weekStart = '2026-11-09'
  const weekPlan = { schemaVersion: 1, weekStart, items: [], revision: 1, editedAfterWeekEnd: false,
    createdAt: instant, updatedAt: instant }
  const recurringWeek = { schemaVersion: 1, id: 'default', itemCount: 0, revision: 1, createdAt: instant, updatedAt: instant }
  const cases: { path: string; document: Document; revision?: number }[] = [
    // The reserved collections have no schema. Use complete application documents there too.
    { path: `${profilePath}/inne/${documentId}`, document: workoutPlan() },
    { path: `${profilePath}/controlTests/${documentId}`, document: workoutPlan() },
    { path: `${profilePath}/controlTestResults/${documentId}`, document: workoutSession('manual') },
    { path: `${profilePath}/workoutPlans/${documentId}/nested/${documentId}`, document: workoutPlan() },
    { path: `${profilePath}/workoutSessions/${documentId}/nested/${documentId}`, document: workoutSession('plan') },
    { path: `${profilePath}/focusSkills/${documentId}/nested/${documentId}`, document: focusSkill() },
    { path: `${profilePath}/weekPlans/${weekStart}/nested/${weekStart}`, document: weekPlan, revision: 2 },
    { path: `${weightPath}/nested/${weightDate}`, document: weightDocument() },
    { path: `${profilePath}/readiness/${weightDate}/nested/${weightDate}`, document: readinessDocument() },
    { path: `${profilePath}/exercises/${documentId}/nested/${documentId}`, document: { ...personalExercise({ id: documentId }), schemaVersion: 1 } },
    { path: `${profilePath}/recurringWeeks/default/nested/default`, document: recurringWeek, revision: 2 },
    { path: `workoutPlans/${documentId}`, document: workoutPlan() },
    { path: `workoutSessions/${documentId}`, document: workoutSession('plan') },
    { path: `focusSkills/${documentId}`, document: focusSkill() },
    { path: `weekPlans/${weekStart}`, document: weekPlan, revision: 2 },
  ]
  it.each(cases)('denies all operations outside the allowed collections: $path', async ({ path, document, revision }) => {
    const reference = actorDb().doc(path)
    const patch = { updatedAt: laterInstant, ...(revision === undefined ? {} : { revision }) }
    await assertSucceeds(ownerDatabase().doc(profilePath).set({ ...profileDocument(), wellbeingConsent: consent }))
    await assertFails(reference.set(document))
    await environment.withSecurityRulesDisabled(async (context) => {
      await assertSucceeds(context.firestore().doc(path).set(document))
    })
    await assertFails(reference.get())
    await assertFails(reference.set({ ...document, ...patch }))
    await assertFails(reference.update(patch))
    await assertFails(reference.delete())
  })

  it('denies listing the users collection', async () => {
    await assertFails(actorDb().collection('users').get())
  })

  it.each(['controlTests', 'controlTestResults'])('denies listing the reserved collection %s', async (name) => {
    await assertFails(actorDb().collection(`${profilePath}/${name}`).get())
  })

  it.each(IMPLEMENTED_USER_COLLECTIONS)('denies queries across users for %s', async (name) => {
    await assertFails(actorDb().collectionGroup(name).get())
  })
})

describe('atomic owner isolation', () => {
  it('rejects a batch that updates one plan owned by the actor and one owned by another account', async () => {
    const owner = ownerDatabase()
    const other = outsiderDb('other')
    const ownPath = `users/${ownerId}/workoutPlans/${documentId}`
    const otherPath = `users/${otherId}/workoutPlans/${documentId}`
    const original = workoutPlan()
    await assertSucceeds(owner.doc(ownPath).set(original))
    await assertSucceeds(other.doc(otherPath).set(original))
    const patch = { customName: 'Edited plan' }
    const batch = owner.batch()
    batch.update(owner.doc(ownPath), patch)
    batch.update(owner.doc(otherPath), patch)
    await assertFails(batch.commit())
    expect((await owner.doc(ownPath).get()).data()).toEqual(original)
    expect((await other.doc(otherPath).get()).data()).toEqual(original)
    await assertSucceeds(owner.doc(ownPath).update(patch))
    await assertSucceeds(other.doc(otherPath).update(patch))
  })

  it.each(outsiders)('denies both phases of a weight withdrawal for %s', async (actor) => {
    const owner = ownerDatabase()
    const db = outsiderDb(actor)
    const profile = owner.doc(profilePath)
    const pending = { bodyWeightWithdrawal: { generation: 1, pending: true } }
    const finished = { healthDataConsent: null, bodyWeightWithdrawal: { generation: 1, pending: false } }
    await assertSucceeds(profile.set(profileDocument()))
    await assertSucceeds(owner.doc(weightPath).set(weightDocument()))
    await assertFails(db.doc(profilePath).update(pending))
    await assertSucceeds(profile.update(pending))
    await assertFails(db.doc(profilePath).update(finished))
    const batch = owner.batch()
    batch.delete(owner.doc(weightPath))
    batch.update(profile, finished)
    await assertSucceeds(batch.commit())
    expect((await profile.get()).data()).toMatchObject(finished)
    expect((await owner.doc(weightPath).get()).exists).toBe(false)
  })
})

describe('recurring and dated week plans', () => {
  const club = { id: 'club', kind: 'club', day: 1, disciplineKey: 'muay_thai', startTime: '19:00', endTime: '20:30', parts: ['technique', 'pads'], clubName: null }
  const recurring = () => ({ schemaVersion: 1, id: 'default', itemCount: 1, revision: 1, createdAt: instant, updatedAt: instant })
  const scheduled = () => ({ schemaVersion: 2, weekStart: '2026-11-09', items: [], scheduleSize: 1, targetCount: 3, revision: 1, appliedRecurringRevision: 0, appliedRecurringIds: [], createdAt: instant, updatedAt: instant, editedAfterWeekEnd: false })
  const recurringEntry = (position = 0) => ({ schemaVersion: 1, id: `item-${position}`, position, activity: { ...club, id: String(position) }, createdAt: instant, updatedAt: instant })
  const scheduledEntry = (position = 0) => ({ schemaVersion: 2, weekStart: '2026-11-09', position, activity: { ...club, id: String(position), omitted: false }, createdAt: instant, updatedAt: instant })
  const cases = [
    { collection: 'recurringWeeks', id: 'default', create: recurring },
    { collection: 'weekPlans', id: '2026-11-09', create: scheduled },
    { collection: 'recurringWeeks', id: 'item-0', create: recurringEntry },
    { collection: 'weekPlans', id: '2026-11-09~0', create: scheduledEntry },
  ]
  for (const { collection, id, create } of cases.filter(({ id }) => id === 'default' || id === '2026-11-09')) {
    it(`requires the next revision for ${collection}, including legacy headers and denied actors`, async () => {
      const ref = ownerDatabase().doc(`users/${ownerId}/${collection}/${id}`)
      for (const revision of [0, -1, 2, 1.5, '1']) await assertFails(ref.set({ ...create(), revision }))
      const missing: Document = create(); delete missing.revision
      await assertFails(ref.set(missing))
      await environment.withSecurityRulesDisabled(async (context) => { await context.firestore().doc(ref.path).set(missing) })
      await assertSucceeds(ref.get())
      await assertSucceeds(ref.set({ ...create(), revision: 1 }))
      await assertSucceeds(ref.update({ revision: 2 }))
      for (const revision of [0, 1, 2, 4, 2.5, '3']) await assertFails(ref.update({ revision }))
      await assertFails(ref.set(missing))
      for (const context of [environment.unauthenticatedContext(), environment.authenticatedContext('other-account', { email_verified: true })]) {
        await assertFails(context.firestore().doc(ref.path).update({ revision: 3 }))
      }
      await assertSucceeds(ref.update({ revision: 3 }))
    })
  }
  for (const { collection, id, create } of cases) {
    const path = `users/${ownerId}/${collection}/${id}`
    const header = id === 'default' || id === '2026-11-09'
    const nextRevision = (revision: number) => header ? { revision } : {}
    it(`allows owner CRUD for ${collection} and protects creation time`, async () => {
      const ref = ownerDatabase().doc(path)
      await assertSucceeds(ref.set(create())); await assertSucceeds(ref.get())
      await assertSucceeds(ownerDatabase().collection(`users/${ownerId}/${collection}`).get())
      await assertFails(ref.update({ createdAt: laterInstant, ...nextRevision(2) }))
      await assertSucceeds(ref.update({ updatedAt: laterInstant, ...nextRevision(2) }))
      await assertSucceeds(ref.delete())
    })
    it.each(['other', 'signedOut', 'unverified'])(`denies every ${collection} operation for %s`, async (actor) => {
      const db = (actor === 'signedOut' ? environment.unauthenticatedContext() : environment.authenticatedContext(actor === 'other' ? otherId : ownerId, { email_verified: actor !== 'unverified' })).firestore()
      const ref = db.doc(path)
      const owner = ownerDatabase().doc(path)
      const patch = { updatedAt: laterInstant, ...nextRevision(2) }
      await assertFails(ref.set(create()))
      await assertSucceeds(owner.set(create()))
      await assertFails(ref.get())
      await assertFails(db.collection(`users/${ownerId}/${collection}`).get())
      await assertFails(ref.set({ ...create(), ...patch }))
      await assertFails(ref.update(patch))
      await assertFails(ref.delete())
      await assertSucceeds(owner.update(patch))
    })
    it.each([{ schemaVersion: 99 }, { extra: true }, { createdAt: 'yesterday' }])(`rejects malformed ${collection} documents %j`, async (fields) => {
      const ref = ownerDatabase().doc(path)
      await assertFails(ref.set({ ...create(), ...fields }))
      await assertSucceeds(ref.set(create()))
      await assertFails(ref.update({ ...fields, ...nextRevision(2) }))
      await assertSucceeds(ref.update({ updatedAt: laterInstant, ...nextRevision(2) }))
    })
    if (!header) it(`binds ${collection} position to its document path`, async () => {
      const ref = ownerDatabase().doc(path)
      await assertSucceeds(ref.set(create()))
      await assertFails(ref.update({ position: 1 }))
      await assertSucceeds(ref.update({ updatedAt: laterInstant }))
      if (collection === 'recurringWeeks') {
        await assertFails(ref.update({ id: 'item-1' }))
        await assertSucceeds(ref.update({ updatedAt: instant }))
      }
    })
    if (id.includes('~') || id.startsWith('item-')) it.each([{ day: 7 }, { day: null }, { day: 1.5 }, { startTime: '24:00' }, { endTime: '18:00' }, { disciplineKey: 'judo' },
      { parts: ['technique', 'technique'] }, { parts: ['mixed'] }, { extra: true }])(`rejects invalid ${collection} activity fields %j`, async (fields) => {
      const item = collection === 'weekPlans' ? { ...club, omitted: false } : club
      await assertFails(ownerDatabase().doc(path).set({ ...create(), activity: { ...item, ...fields } }))
    })
    it(`requires every ${collection}/${id} field`, async () => {
      for (const key of Object.keys(create())) {
        const value: Document = create(); delete value[key]
        await assertFails(ownerDatabase().doc(path).set(value))
      }
    })
  }
  for (const collection of ['recurringWeeks', 'weekPlans']) it(`accepts all fourteen ${collection} entries atomically and rejects an invalid last entry`, async () => {
    const db = ownerDatabase(), batch = db.batch()
    const id = (index: number) => collection === 'recurringWeeks' ? `item-${index}` : `2026-11-09~${index}`
    const entry = collection === 'recurringWeeks' ? recurringEntry : scheduledEntry
    const header = db.doc(`users/${ownerId}/${collection}/${collection === 'recurringWeeks' ? 'default' : '2026-11-09'}`)
    batch.set(header, collection === 'recurringWeeks' ? { ...recurring(), itemCount: 14 } : { ...scheduled(), scheduleSize: 14 })
    for (let index = 0; index < 14; index++) batch.set(db.doc(`users/${ownerId}/${collection}/${id(index)}`), entry(index))
    await assertSucceeds(batch.commit())
    expect((await db.collection(`users/${ownerId}/${collection}`).get()).size).toBe(15)
    const invalid = db.batch()
    invalid.update(header, { updatedAt: '2026-11-10T10:00:00.000Z', revision: 2 })
    invalid.set(db.doc(`users/${ownerId}/${collection}/${id(13)}`), { ...entry(13), activity: { ...entry(13).activity, day: 7 } })
    await assertFails(invalid.commit())
    expect((await header.get()).data()?.updatedAt).toBe(instant)
    await assertFails(db.doc(`users/${ownerId}/${collection}/${id(14)}`).set(entry(14)))
  })
  for (const collection of ['recurringWeeks', 'weekPlans']) it.each([0, 1])(`accepts a full ${collection} batch with %i entries and deletion of nonexistent slots`, async (count) => {
    const db = ownerDatabase(), batch = db.batch(), path = `users/${ownerId}/${collection}`
    const id = (position: number) => collection === 'recurringWeeks' ? `item-${position}` : `2026-11-09~${position}`
    batch.set(db.doc(`${path}/${collection === 'recurringWeeks' ? 'default' : '2026-11-09'}`),
      collection === 'recurringWeeks' ? { ...recurring(), itemCount: count } : { ...scheduled(), scheduleSize: count })
    for (let position = 0; position < count; position++) batch.set(db.doc(`${path}/${id(position)}`), collection === 'recurringWeeks' ? recurringEntry(position) : scheduledEntry(position))
    for (let position = count; position < 14; position++) batch.delete(db.doc(`${path}/${id(position)}`))
    await assertSucceeds(batch.commit())
    expect((await db.collection(path).get()).size).toBe(count + 1)
  })
  it('rejects another singleton, invalid target, missing fields and a sticky history reset', async () => {
    await assertFails(ownerDatabase().doc(`users/${ownerId}/recurringWeeks/other`).set({ ...recurring(), id: 'other' }))
    const ref = ownerDatabase().doc(`users/${ownerId}/weekPlans/2026-11-09`)
    for (const targetCount of [-1, 1.5, 15, '3']) await assertFails(ref.set({ ...scheduled(), targetCount }))
    for (const key of Object.keys(scheduled())) {
      const value: Document = scheduled(); delete value[key]
      await assertFails(ref.set(value))
    }
    await assertSucceeds(ref.set({ ...scheduled(), editedAfterWeekEnd: true }))
    await assertFails(ref.update({ editedAfterWeekEnd: false, revision: 2 }))
    await assertSucceeds(ref.update({ updatedAt: laterInstant, revision: 2 }))
  })
})

describe('week plan ownership and shallow validation', () => {
  const weekStart = '2026-11-09'
  const path = `users/${ownerId}/weekPlans/${weekStart}`
  const create = (): Document => ({ schemaVersion: 1, weekStart, revision: 1,
    items: [{ id: 'one', kind: 'plan', workoutPlanId: documentId, planNameSnapshot: 'Bag' }],
    createdAt: instant, updatedAt: instant, editedAfterWeekEnd: false })

  it('allows owner create, read, bounded query, update and delete with preserved history', async () => {
    const db = ownerDatabase(), reference = db.doc(path)
    await assertSucceeds(reference.set(create()))
    expect((await assertSucceeds(reference.get())).data()).toEqual(create())
    expect((await assertSucceeds(db.collection(`users/${ownerId}/weekPlans`).where('weekStart', '>=', '2026-08-17').get())).size).toBe(1)
    await assertSucceeds(reference.update({ items: [], updatedAt: '2026-11-10T10:00:00.000Z', editedAfterWeekEnd: true, revision: 2 }))
    await assertFails(reference.update({ editedAfterWeekEnd: false, revision: 3 }))
    await assertFails(reference.update({ createdAt: laterInstant, revision: 3 }))
    await assertSucceeds(reference.update({ updatedAt: laterInstant, revision: 3 }))
    await assertSucceeds(reference.delete())
    expect((await reference.get()).exists).toBe(false)
  })

  it.each(['other', 'signedOut', 'unverified', 'missingClaim'])('denies every operation for %s', async (actor) => {
    await ownerDatabase().doc(path).set(create())
    const context = actor === 'signedOut' ? environment.unauthenticatedContext()
      : actor === 'other' ? environment.authenticatedContext('athlete-two', { email_verified: true })
        : actor === 'unverified' ? environment.authenticatedContext(ownerId, { email_verified: false })
          : environment.authenticatedContext(ownerId)
    const db = context.firestore(), reference = db.doc(path)
    await assertFails(db.doc(`users/${ownerId}/weekPlans/2026-11-16`).set({ ...create(), weekStart: '2026-11-16' }))
    await assertFails(reference.get())
    await assertFails(db.collection(`users/${ownerId}/weekPlans`).where('weekStart', '>=', '2026-08-17').get())
    await assertFails(reference.update({ items: [], revision: 2 }))
    await assertFails(reference.delete())
    await assertSucceeds(ownerDatabase().doc(path).update({ items: [], revision: 2 }))
  })

  it.each([
    ['schemaVersion', 2], ['schemaVersion', '1'], ['weekStart', '2026-11-16'], ['weekStart', 42],
    ['weekStart', '09.11.2026'], ['createdAt', new Date(instant)], ['createdAt', '2026-11-08'],
    ['updatedAt', null], ['updatedAt', 42], ['editedAfterWeekEnd', 'true'], ['editedAfterWeekEnd', null],
    ['items', {}], ['items', null], ['items', Array.from({ length: 15 }, () => ({}))], ['extra', true],
  ] as [string, unknown][])('rejects invalid %s (%j) on create and update', async (field, value) => {
    const reference = ownerDatabase().doc(path)
    await assertFails(reference.set({ ...create(), [field]: value }))
    await assertSucceeds(reference.set(create()))
    await assertFails(reference.update({ [field]: value, revision: 2 }))
    await assertSucceeds(reference.update({ updatedAt: laterInstant, revision: 2 }))
  })

  it.each(Object.keys(create()))('requires %s on creation and replacement', async (field) => {
    const reference = ownerDatabase().doc(path), incomplete = create()
    delete incomplete[field]
    await assertFails(reference.set(incomplete))
    await assertSucceeds(reference.set(create()))
    const replacement: Document = { ...create(), revision: 2 }
    delete replacement[field]
    await assertFails(reference.set(replacement))
    await assertSucceeds(reference.set({ ...create(), revision: 2 }))
  })

  it('checks the document key date format, but leaves actual Monday and list entries to the app schema', async () => {
    const db = ownerDatabase()
    await assertFails(db.doc(`users/${ownerId}/weekPlans/not-a-date`).set({ ...create(), weekStart: 'not-a-date' }))
    const reference = db.doc(path)
    await assertSucceeds(reference.set({ ...create(), items: Array.from({ length: 14 }, () => ({})) }))
    await assertSucceeds(reference.update({ items: [], revision: 2 }))
  })
})

describe('quick timer feedback', () => {
  it('allows the owner to change the discipline of a quick timer session', async () => {
    const reference = ownerDatabase().doc(`users/${ownerId}/workoutSessions/${documentId}`)
    await assertSucceeds(reference.set(workoutSession('quickTimer')))
    await assertSucceeds(reference.update({ disciplineKey: 'kickboxing' }))
    expect((await reference.get()).data()?.disciplineKey).toBe('kickboxing')
  })

  it.each([null, 'light', 'technical', 'hard'])('allows owner sparring with intensity %s, round completion and later category changes', async (intensity) => {
    const reference = ownerDatabase().doc(`users/${ownerId}/workoutSessions/${documentId}`)
    const session = workoutSession('quickTimer')
    await assertSucceeds(reference.set(session))
    await assertSucceeds(reference.update({ sparring: [{ blockId: null, intensity, rounds: 1 }], updatedAt: '2026-11-13T10:00:00.000Z' }))
    const steps = session.stepResults as Document[]
    await assertSucceeds(reference.update({ category: 'pads', sparring: [], sparringSeconds: 0,
      stepResults: steps.map((step) => ({ ...step, blockType: 'pads', nameSnapshot: 'Tarcze' })) }))
    expect((await reference.get()).data()).toMatchObject({ source: 'quickTimer', category: 'pads', sparring: [], completion: { unit: 'round' } })
  })
})
