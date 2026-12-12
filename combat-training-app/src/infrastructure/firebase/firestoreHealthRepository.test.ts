import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Firestore } from 'firebase/firestore'
import type { AthleteProfile, BodyWeight } from '@/domain/profile/profile.types'
import { createFirestoreHealthRepositories } from './firestoreHealthRepository'
import type { WellbeingEntry } from '@/domain/wellbeing/wellbeing'

type Change = (snapshot: unknown) => void
const sdk = vi.hoisted(() => ({
  listeners: new Map<string, Change>(), errors: new Map<string, (error: Error) => void>(),
  set: vi.fn<() => Promise<void>>(), remove: vi.fn<() => Promise<void>>(),
  read: vi.fn<() => Promise<{ docs: { id: string }[] }>>(),
  commit: vi.fn<(operations: unknown[]) => Promise<void>>(), batches: [] as unknown[][],
  lock: vi.fn<() => Promise<void>>(), profileData: {} as Record<string, unknown>,
  transactionUpdates: [] as Record<string, unknown>[],
}))
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, ...path: string[]) => path.join('/'),
  doc: (_db: unknown, ...path: string[]) => path.join('/'),
  onSnapshot: (path: string, _options: unknown, change: Change, error: (error: Error) => void) => {
    sdk.listeners.set(path, change); sdk.errors.set(path, error)
    return () => { sdk.listeners.delete(path); sdk.errors.delete(path) }
  },
  setDoc: sdk.set, deleteDoc: sdk.remove, getDocsFromServer: sdk.read,
  runTransaction: async (_db: unknown, action: (transaction: { get: () => Promise<unknown>; update: (path: string, fields: Record<string, unknown>) => void }) => Promise<unknown>) => {
    const result = await action({ get: async () => ({ exists: () => true, data: () => sdk.profileData }),
      update: (_path, fields) => { sdk.transactionUpdates.push(fields); sdk.profileData = { ...sdk.profileData, ...fields } } })
    await sdk.lock()
    return result
  },
  writeBatch: () => {
    const operations: unknown[] = []
    return { delete: (path: string) => operations.push(['delete', path]),
      update: (path: string, fields: unknown) => operations.push(['update', path, fields]),
      commit: () => { sdk.batches.push(operations); return sdk.commit(operations) } }
  },
}))

const uid = 'athlete', profilePath = 'users/athlete', weightPath = `${profilePath}/bodyWeights`
const instant = '2026-11-13T09:00:00.000Z'
const profile: AthleteProfile = { healthDataConsent: { grantedAt: instant, noticeVersion: '2026-11', adultConfirmed: true },
  weightClassLabel: '−77 kg', createdAt: instant, updatedAt: instant }
const weight: BodyWeight = { date: '2026-11-13', weightKg: 76.4, createdAt: instant, updatedAt: instant }
const metadata = (fromCache = false, hasPendingWrites = false) => ({ fromCache, hasPendingWrites })
function emitProfile(value: unknown = profile, fromCache = false, pending = false) {
  sdk.profileData = value ? { ...value, schemaVersion: 1 } : {}
  sdk.listeners.get(profilePath)?.({ id: uid, exists: () => value !== null,
    data: () => value && { ...value, schemaVersion: 1 }, metadata: metadata(fromCache, pending) })
}
function emitWeights(values: unknown[] = [], fromCache = false, pending = false, ids?: string[]) {
  sdk.listeners.get(weightPath)?.({ docs: values.map((value, index) => ({ id: ids?.[index] ?? (value as BodyWeight).date,
    data: () => ({ ...value as object, schemaVersion: 1 }), metadata: metadata(fromCache, pending) })), metadata: metadata(fromCache, pending) })
}
function subscribed() {
  const repositories = createFirestoreHealthRepositories({} as Firestore, uid)
  const profileChange = vi.fn(), weightChange = vi.fn(), error = vi.fn()
  const stopProfile = repositories.profile.subscribe(profileChange, error)
  const stopWeights = repositories.bodyWeights.subscribe(weightChange, error)
  emitProfile(); emitWeights()
  return { repositories, profileChange, weightChange, error, stopProfile, stopWeights }
}
const browserEvents = new EventTarget()
const lockGeneration = 1
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(new Date(instant))
  vi.stubGlobal('navigator', { onLine: true })
  vi.stubGlobal('addEventListener', browserEvents.addEventListener.bind(browserEvents))
  vi.stubGlobal('removeEventListener', browserEvents.removeEventListener.bind(browserEvents))
  sdk.set.mockImplementation(() => new Promise(() => {}))
  sdk.remove.mockImplementation(() => new Promise(() => {}))
  sdk.read.mockResolvedValue({ docs: [] }); sdk.commit.mockResolvedValue()
  sdk.lock.mockResolvedValue()
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.clearAllMocks(); sdk.listeners.clear(); sdk.errors.clear(); sdk.batches.length = 0; sdk.transactionUpdates.length = 0 })

describe('health repository local writes and subscriptions', () => {
  it('confirms pending profile and weight writes from local snapshots before server acknowledgement', async () => {
    const { repositories, weightChange, profileChange } = subscribed()
    const saveWeight = repositories.bodyWeights.save(weight)
    emitWeights([weight], true, true)
    await saveWeight
    expect(weightChange.mock.lastCall?.[0]).toMatchObject({ hasPendingWrites: true, pendingIds: new Set([weight.date]) })
    expect(sdk.set).toHaveBeenCalledWith(`${weightPath}/${weight.date}`, { ...weight, schemaVersion: 1 })
    const changed = { ...profile, weightClassLabel: '+91 kg' }
    const saveProfile = repositories.profile.save(changed)
    emitProfile(changed, true, true)
    await saveProfile
    expect(profileChange.mock.lastCall?.[0].hasPendingWrites).toBe(true)
    const removed = repositories.bodyWeights.delete(weight.date)
    emitWeights([], true, true)
    await removed
  })
  it('blocks creation in an incomplete cache, permits cached edits, and preserves createdAt', async () => {
    const repositories = createFirestoreHealthRepositories({} as Firestore, uid)
    repositories.profile.subscribe(vi.fn(), vi.fn()); repositories.bodyWeights.subscribe(vi.fn(), vi.fn())
    emitProfile(null, true); emitWeights([], true)
    await expect(repositories.profile.save(profile)).rejects.toThrow('safely available')
    emitProfile(profile, true); emitWeights([weight], true)
    const changed = { ...weight, weightKg: 77 }
    const saved = repositories.bodyWeights.save(changed)
    emitWeights([changed], true, true)
    await saved
    await expect(repositories.bodyWeights.save({ ...changed, createdAt: '2026-11-12T09:00:00.000Z' })).rejects.toThrow('Creation')
    await expect(repositories.bodyWeights.save({ ...changed, date: '2026-11-12' })).rejects.toThrow('safely available')
  })
  it('rejects invalid, future and unconsented writes before invoking the SDK', async () => {
    const { repositories } = subscribed()
    await expect(repositories.bodyWeights.save({ ...weight, weightKg: 76.44 })).rejects.toThrow()
    await expect(repositories.bodyWeights.save({ ...weight, date: '2026-11-14' })).rejects.toThrow('date')
    emitProfile({ ...profile, healthDataConsent: null, weightClassLabel: null })
    await expect(repositories.bodyWeights.save(weight)).rejects.toThrow('consent')
    expect(sdk.set).not.toHaveBeenCalled()
  })
  it.each(['healthDataConsent', 'wellbeingConsent'] as const)('rejects direct revocation of %s before invoking the SDK', async (field) => {
    const { repositories } = subscribed()
    const existing = { ...profile, wellbeingConsent: profile.healthDataConsent }
    emitProfile(existing)
    await expect(repositories.profile.save({ ...existing, [field]: null, weightClassLabel: null })).rejects.toThrow('Withdraw')
    expect(sdk.set).not.toHaveBeenCalled()

    const unchangedConsents = { ...existing, weightClassLabel: '+91 kg' }
    const saved = repositories.profile.save(unchangedConsents)
    emitProfile(unchangedConsents, true, true)
    await saved
    expect(sdk.set).toHaveBeenCalledOnce()
  })

  it.each(['bodyWeightWithdrawal', 'wellbeingWithdrawal'] as const)('preserves %s during ordinary profile saves', async (field) => {
    const { repositories } = subscribed()
    const marker = { generation: 2, pending: false }
    const existing = { ...profile, [field]: marker }
    emitProfile(existing)
    await expect(repositories.profile.save(profile)).rejects.toThrow('markers')
    await expect(repositories.profile.save({ ...existing, [field]: { ...marker, generation: 1 } })).rejects.toThrow('markers')
    expect(sdk.set).not.toHaveBeenCalled()

    const changed = { ...existing, weightClassLabel: '+91 kg' }
    const saved = repositories.profile.save(changed)
    emitProfile(changed, true, true)
    await saved
    expect(sdk.set).toHaveBeenCalledWith(profilePath, { ...changed, schemaVersion: 1 })
  })

  it.each(['2026-12', '2099-99'])('rejects new unsupported consent versions before invoking the SDK (%s)', async (noticeVersion) => {
    const { repositories } = subscribed()
    const consent = { ...profile.healthDataConsent!, noticeVersion }
    const noConsent = { ...profile, healthDataConsent: null, weightClassLabel: null }
    emitProfile(null)
    await expect(repositories.profile.save({ ...profile, healthDataConsent: consent })).rejects.toThrow('version')
    await expect(repositories.profile.save({ ...noConsent, wellbeingConsent: consent })).rejects.toThrow('version')
    const afterWithdrawal = { ...noConsent, wellbeingWithdrawal: { generation: 1, pending: false },
      bodyWeightWithdrawal: { generation: 1, pending: false } }
    emitProfile(afterWithdrawal)
    await expect(repositories.profile.save({ ...afterWithdrawal, healthDataConsent: consent })).rejects.toThrow('version')
    await expect(repositories.profile.save({ ...afterWithdrawal, wellbeingConsent: consent })).rejects.toThrow('version')
    expect(sdk.set).not.toHaveBeenCalled()
  })

  it('reads legacy weight consent, blocks measurement writes, and permits dedicated withdrawal', async () => {
    const { repositories, profileChange } = subscribed()
    const legacy = { ...profile, healthDataConsent: { ...profile.healthDataConsent!, noticeVersion: '2026-10' } }
    emitProfile(legacy)
    expect(profileChange.mock.lastCall?.[0]).toMatchObject({ items: [legacy], invalidDocumentIds: [] })
    await expect(repositories.bodyWeights.save(weight)).rejects.toThrow('consent')
    expect(sdk.set).not.toHaveBeenCalled()

    const edited = { ...legacy, weightClassLabel: '+91 kg' }
    const saved = repositories.profile.save(edited)
    emitProfile(edited, true, true)
    await saved
    sdk.read.mockResolvedValue({ docs: [{ id: weight.date }] })
    await repositories.profile.withdrawConsent()
    expect(sdk.transactionUpdates).toEqual([{ bodyWeightWithdrawal: { generation: 1, pending: true }, updatedAt: instant }])
    expect(sdk.batches.flat()).toEqual([
      ['delete', `${weightPath}/${weight.date}`],
      ['update', profilePath, { bodyWeightWithdrawal: { generation: 1, pending: false },
        healthDataConsent: null, weightClassLabel: null, updatedAt: instant }],
    ])
  })

  it('filters invalid and identity-mismatched documents and blocks overwriting them', async () => {
    const { repositories, weightChange } = subscribed()
    emitWeights([{ ...weight, weightKg: 0 }, weight], false, false, [weight.date, '2026-11-12'])
    expect(weightChange.mock.lastCall?.[0]).toMatchObject({ items: [], invalidDocumentIds: [weight.date, '2026-11-12'] })
    await expect(repositories.bodyWeights.save(weight)).rejects.toThrow('safely available')
  })
  it('reports late rejection after local success until resubscription and closes pending operations on sign out', async () => {
    let reject!: (error: Error) => void
    sdk.set.mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail }))
    const { repositories, error, stopWeights } = subscribed()
    const saved = repositories.bodyWeights.save(weight)
    emitWeights([weight], true, true); await saved
    reject(new Error('permission-denied')); await Promise.resolve()
    expect(error).toHaveBeenCalledOnce()
    emitWeights([])
    expect(error).toHaveBeenCalledTimes(2)
    await expect(repositories.bodyWeights.save(weight)).rejects.toThrow('safely available')
    stopWeights()
    repositories.bodyWeights.subscribe(vi.fn(), error); emitWeights([])
    const pending = repositories.bodyWeights.save(weight)
    const rejected = expect(pending).rejects.toThrow('closed')
    // Cleanup is the same path used by the account provider and clearFirestoreCache.
    sdk.errors.get(weightPath)?.(new Error('closed'))
    await rejected
  })
})

describe('wellbeing repository', () => {
  const path = `${profilePath}/readiness`
  const entry: WellbeingEntry = { date: '2026-11-13', questionsVersion: 1, sleep: 3, energy: 3, soreness: 3, stress: 3, note: null, createdAt: instant, updatedAt: instant }
  const consented = { ...profile, wellbeingConsent: profile.healthDataConsent }
  function emitEntries(entries: WellbeingEntry[], pending = false, fromCache = false) {
    sdk.listeners.get(path)?.({ docs: entries.map((value) => ({ id: value.date, data: () => ({ ...value, schemaVersion: 1 }), metadata: metadata(fromCache, pending) })), metadata: metadata(fromCache, pending) })
  }
  it('requires separate consent, accepts only today, and confirms offline writes from local snapshots', async () => {
    const { repositories } = subscribed(), change = vi.fn()
    repositories.wellbeing.subscribe(change, vi.fn()); emitEntries([])
    await expect(repositories.wellbeing.save(entry)).rejects.toThrow('consent')
    emitProfile(consented)
    await expect(repositories.wellbeing.save({ ...entry, date: '2026-11-12' })).rejects.toThrow('today')
    await expect(repositories.wellbeing.save({ ...entry, date: '2026-11-14' })).rejects.toThrow('today')
    await expect(repositories.wellbeing.save({ ...entry, sleep: 0 })).rejects.toThrow()
    const saved = repositories.wellbeing.save(entry)
    emitEntries([entry], true)
    await expect(saved).resolves.toBeUndefined()
    expect(change.mock.lastCall?.[0].hasPendingWrites).toBe(true)
    await expect(repositories.wellbeing.save({ ...entry, createdAt: '2026-11-12T09:00:00.000Z' })).rejects.toThrow('Creation')
    await expect(repositories.profile.save({ ...consented, wellbeingConsent: null })).rejects.toThrow('Withdraw')
  })
  it('withdraws a readable legacy wellbeing consent and removes its entries', async () => {
    const { repositories, profileChange } = subscribed()
    const legacy = { ...consented, wellbeingConsent: { ...profile.healthDataConsent!, noticeVersion: '2026-10' } }
    emitProfile(legacy)
    expect(profileChange.mock.lastCall?.[0]).toMatchObject({ items: [legacy], invalidDocumentIds: [] })
    repositories.wellbeing.subscribe(vi.fn(), vi.fn()); emitEntries([])
    await expect(repositories.wellbeing.save(entry)).rejects.toThrow('consent')
    expect(sdk.set).not.toHaveBeenCalled()

    sdk.read.mockResolvedValue({ docs: [{ id: entry.date }] })
    await repositories.wellbeing.withdrawConsent()
    expect(sdk.transactionUpdates).toEqual([{ wellbeingWithdrawal: { generation: 1, pending: true }, updatedAt: instant }])
    expect(sdk.batches.flat()).toEqual([
      ['delete', `${path}/${entry.date}`],
      ['update', profilePath, { wellbeingWithdrawal: { generation: 1, pending: false }, wellbeingConsent: null, updatedAt: instant }],
    ])
  })

  it.each([0, 1, 498, 499, 500, 1200])('deletes all %s entries and clears only wellbeing consent in the last batch', async (count) => {
    const { repositories } = subscribed(); emitProfile(consented)
    sdk.read.mockResolvedValue({ docs: Array.from({ length: count }, (_, i) => ({ id: `record-${i}` })) })
    await repositories.wellbeing.withdrawConsent()
    expect(sdk.read).toHaveBeenCalledWith(path)
    const operations = sdk.batches.flat()
    expect(operations.filter((operation) => (operation as string[])[0] === 'delete')).toHaveLength(count)
    expect(sdk.batches.every((batch) => batch.length <= 499)).toBe(true)
    expect(operations.at(-1)).toEqual(['update', profilePath, { wellbeingConsent: null, wellbeingWithdrawal: { generation: lockGeneration, pending: false }, updatedAt: instant }])
    expect(sdk.lock.mock.invocationCallOrder[0]).toBeLessThan(sdk.read.mock.invocationCallOrder[0])
    expect(sdk.batches.every((batch) => (batch.at(-1) as unknown[])[0] === 'update')).toBe(true)
  })
  it('does nothing after a failed server read and retains consent after interrupted deletion', async () => {
    const { repositories } = subscribed(); emitProfile(consented)
    sdk.read.mockRejectedValueOnce(new Error('offline'))
    await expect(repositories.wellbeing.withdrawConsent()).rejects.toThrow('offline')
    expect(sdk.commit).not.toHaveBeenCalled()
    sdk.read.mockResolvedValue({ docs: Array.from({ length: 500 }, (_, i) => ({ id: String(i) })) })
    sdk.commit.mockRejectedValueOnce(new Error('interrupted'))
    await expect(repositories.wellbeing.withdrawConsent()).rejects.toThrow('interrupted')
    expect(sdk.batches.flat()).not.toContainEqual(['update', profilePath, expect.objectContaining({ wellbeingConsent: null })])
    sdk.read.mockResolvedValue({ docs: [] })
    await repositories.wellbeing.withdrawConsent()
    expect(sdk.batches.at(-1)).toEqual([['update', profilePath, { wellbeingConsent: null, wellbeingWithdrawal: { generation: lockGeneration, pending: false }, updatedAt: instant }]])
  })
  it.each([
    { previous: undefined, expected: 1 },
    { previous: null, expected: 1 },
    { previous: { generation: 7, pending: false }, expected: 8 },
    { previous: { generation: 7, pending: true }, expected: 7 },
  ])('starts or resumes the server generation from $previous as $expected', async ({ previous, expected }) => {
    const { repositories } = subscribed(); emitProfile(consented)
    // The transaction must use the server counter even when the subscription is stale.
    sdk.profileData = { ...consented, schemaVersion: 1, ...(previous === undefined ? {} : { wellbeingWithdrawal: previous }) }
    sdk.read.mockResolvedValue({ docs: Array.from({ length: 498 }, (_, i) => ({ id: String(i) })) })
    await repositories.wellbeing.withdrawConsent()
    expect(sdk.transactionUpdates).toEqual(previous?.pending ? [] : [{ wellbeingWithdrawal: { generation: expected, pending: true }, updatedAt: instant }])
    expect(sdk.batches[0].at(-1)).toEqual(['update', profilePath, { wellbeingWithdrawal: { generation: expected, pending: true }, updatedAt: instant }])
    expect(sdk.batches[1]).toEqual([['update', profilePath, { wellbeingWithdrawal: { generation: expected, pending: false }, wellbeingConsent: null, updatedAt: instant }]])
  })
  it('permits today after reopening with cache-only snapshots and preserves cached createdAt', async () => {
    const repositories = createFirestoreHealthRepositories({} as Firestore, uid)
    const error = vi.fn()
    repositories.profile.subscribe(vi.fn(), error); repositories.wellbeing.subscribe(vi.fn(), error)
    emitProfile(consented, true); emitEntries([], false, true)
    const created = repositories.wellbeing.save(entry)
    emitEntries([entry], true, true)
    await expect(created).resolves.toBeUndefined()
    await expect(repositories.wellbeing.save({ ...entry, createdAt: '2026-11-12T09:00:00.000Z' })).rejects.toThrow('Creation')
    sdk.set.mockRejectedValueOnce(new Error('permission-denied: server createdAt differs'))
    await expect(repositories.wellbeing.save({ ...entry, sleep: 4 })).rejects.toThrow('server createdAt differs')
    expect(error).toHaveBeenCalledOnce()
    emitEntries([entry])
    expect(error).toHaveBeenCalledTimes(2)
  })
  it('waits for the shared lock acknowledgement before reading any documents', async () => {
    const { repositories } = subscribed(); emitProfile(consented)
    let unlock!: () => void
    sdk.lock.mockImplementationOnce(() => new Promise((resolve) => { unlock = resolve }))
    const withdrawal = repositories.wellbeing.withdrawConsent()
    await vi.waitFor(() => expect(sdk.lock).toHaveBeenCalledOnce())
    expect(sdk.read).not.toHaveBeenCalled()
    unlock(); await withdrawal
  })
  it('rejects local writes with a cached withdrawal marker from another session', async () => {
    const { repositories } = subscribed()
    emitProfile({ ...consented, wellbeingWithdrawal: { generation: lockGeneration, pending: true } }, true)
    repositories.wellbeing.subscribe(vi.fn(), vi.fn()); emitEntries([], false, true)
    await expect(repositories.wellbeing.save(entry)).rejects.toThrow('consent')
    expect(sdk.set).not.toHaveBeenCalled()
  })
  it('returns offline errors during a queued batch, releases the local guard, and reuses the shared generation on retry', async () => {
    const { repositories } = subscribed(); emitProfile(consented)
    let completeQueued!: () => void
    sdk.commit.mockImplementationOnce(() => new Promise((resolve) => { completeQueued = resolve }))
    const first = repositories.wellbeing.withdrawConsent(), rejected = expect(first).rejects.toThrow('Offline')
    await vi.waitFor(() => expect(sdk.commit).toHaveBeenCalledOnce())
    vi.stubGlobal('navigator', { onLine: false }); browserEvents.dispatchEvent(new Event('offline'))
    await rejected
    vi.stubGlobal('navigator', { onLine: true })
    await repositories.wellbeing.withdrawConsent()
    expect(sdk.transactionUpdates).toHaveLength(1)
    expect(sdk.batches.at(-1)).toEqual([['update', profilePath, { wellbeingConsent: null,
      wellbeingWithdrawal: { generation: lockGeneration, pending: false }, updatedAt: expect.any(String) }]])
    completeQueued()
    await Promise.resolve()
  })
  it('does not enqueue another batch when the connection drops between batches', async () => {
    const { repositories } = subscribed(); emitProfile(consented)
    sdk.read.mockResolvedValue({ docs: Array.from({ length: 500 }, (_, i) => ({ id: String(i) })) })
    sdk.commit.mockImplementationOnce(async () => { vi.stubGlobal('navigator', { onLine: false }) })
    await expect(repositories.wellbeing.withdrawConsent()).rejects.toThrow('Offline')
    expect(sdk.commit).toHaveBeenCalledOnce()
    expect(sdk.batches[0]).toHaveLength(499)
    expect(sdk.batches[0].at(-1)).toEqual(['update', profilePath, { wellbeingWithdrawal: { generation: lockGeneration, pending: true }, updatedAt: instant }])
  })
})

describe('online body weight consent withdrawal', () => {
  const pending = { generation: lockGeneration, pending: true }
  const completed = { generation: lockGeneration, pending: false }

  it.each([0, 1, 498, 499, 500, 1200])('guards each batch and clears consent last for %s documents', async (count) => {
    const { repositories } = subscribed()
    sdk.read.mockResolvedValueOnce({ docs: Array.from({ length: count }, (_, index) => ({ id: String(index) })) })
    await repositories.profile.withdrawConsent()
    expect(sdk.transactionUpdates).toEqual([{ bodyWeightWithdrawal: pending, updatedAt: instant }])
    expect(sdk.batches.flatMap((batch) => batch.slice(0, -1)))
      .toEqual(Array.from({ length: count }, (_, index) => ['delete', `${weightPath}/${index}`]))
    expect(sdk.batches.slice(0, -1).map((batch) => batch.at(-1)))
      .toEqual(Array.from({ length: Math.floor(count / 498) }, () => ['update', profilePath, { bodyWeightWithdrawal: pending, updatedAt: instant }]))
    expect(sdk.batches.at(-1)?.at(-1)).toEqual(['update', profilePath, {
      healthDataConsent: null, weightClassLabel: null, bodyWeightWithdrawal: completed, updatedAt: instant,
    }])
    expect(sdk.batches.every((batch) => batch.length <= 499)).toBe(true)
    expect(sdk.read.mock.invocationCallOrder[0]).toBeLessThan(sdk.commit.mock.invocationCallOrder[0])
  })
  it('waits for server confirmation of the lock before reading the collection', async () => {
    const { repositories } = subscribed()
    let acknowledge!: () => void
    sdk.lock.mockImplementationOnce(() => new Promise((resolve) => { acknowledge = resolve }))
    const withdrawal = repositories.profile.withdrawConsent()
    await vi.waitFor(() => expect(sdk.lock).toHaveBeenCalledOnce())
    expect(sdk.read).not.toHaveBeenCalled()
    expect(sdk.commit).not.toHaveBeenCalled()
    acknowledge()
    await withdrawal
    expect(sdk.read).toHaveBeenCalledOnce()
  })
  it('keeps the lock and does not delete or clear consent on server-read failure', async () => {
    const { repositories } = subscribed()
    sdk.read.mockRejectedValueOnce(new Error('offline'))
    await expect(repositories.profile.withdrawConsent()).rejects.toThrow('offline')
    expect(sdk.transactionUpdates).toEqual([{ bodyWeightWithdrawal: pending, updatedAt: instant }])
    expect(sdk.batches).toEqual([])
  })
  it('reuses the server generation and clears consent on retry with the remaining documents', async () => {
    const { repositories } = subscribed()
    sdk.profileData = { ...sdk.profileData, bodyWeightWithdrawal: { generation: 7, pending: false } }
    sdk.read.mockResolvedValueOnce({ docs: Array.from({ length: 500 }, (_, index) => ({ id: String(index) })) })
    sdk.commit.mockResolvedValueOnce().mockRejectedValueOnce(new Error('interrupted'))
    await expect(repositories.profile.withdrawConsent()).rejects.toThrow('interrupted')
    expect(sdk.batches[0]).toHaveLength(499)
    sdk.read.mockResolvedValueOnce({ docs: [{ id: '498' }, { id: '499' }] })
    await repositories.profile.withdrawConsent()
    expect(sdk.transactionUpdates).toEqual([{ bodyWeightWithdrawal: { generation: 8, pending: true }, updatedAt: instant }])
    expect(sdk.batches.at(-1)).toEqual([['delete', `${weightPath}/498`], ['delete', `${weightPath}/499`],
      ['update', profilePath, {
        healthDataConsent: null, weightClassLabel: null, bodyWeightWithdrawal: { generation: 8, pending: false }, updatedAt: instant,
      }]])
  })
  it('rejects local measurement writes when the profile already has a shared lock', async () => {
    const { repositories } = subscribed()
    emitProfile({ ...profile, bodyWeightWithdrawal: pending }, true)
    await expect(repositories.bodyWeights.save(weight)).rejects.toThrow('consent')
    expect(sdk.set).not.toHaveBeenCalled()
  })
  it('blocks concurrent local writes and waits for each committed batch before preparing the next', async () => {
    const { repositories } = subscribed()
    sdk.read.mockResolvedValueOnce({ docs: Array.from({ length: 500 }, (_, index) => ({ id: String(index) })) })
    let finish!: () => void
    sdk.commit.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
    const withdrawal = repositories.profile.withdrawConsent()
    await vi.waitFor(() => expect(sdk.batches).toHaveLength(1))
    await expect(repositories.bodyWeights.save(weight)).rejects.toThrow('consent')
    await expect(repositories.profile.save(profile)).rejects.toThrow('progress')
    finish(); await withdrawal
    expect(sdk.batches).toHaveLength(2)
  })
})
