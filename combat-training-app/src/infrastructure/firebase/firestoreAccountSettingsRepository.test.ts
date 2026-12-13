import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Firestore } from 'firebase/firestore'
import type { AccountSettings } from '@/domain/settings/accountSettings'
import { createFirestoreAccountSettingsRepository } from './firestoreAccountSettingsRepository'

interface SourceSnapshot {
  metadata: { fromCache: boolean; hasPendingWrites: boolean }
  exists(): boolean
  data(): unknown
}
const sdk = vi.hoisted(() => ({
  onSnapshot: vi.fn(), stop: vi.fn(), create: vi.fn(), update: vi.fn(),
}))
vi.mock('firebase/firestore', () => ({
  doc: (_db: Firestore, ...path: string[]) => path.join('/'),
  onSnapshot: sdk.onSnapshot, setDoc: sdk.create, updateDoc: sdk.update,
}))

const instant = '2026-11-08T09:00:00.000Z'
const path = 'users/athlete/settings/app'
const initial: AccountSettings = {
  themeMode: 'light', preparationSeconds: 5, endWarnings: { roundSeconds: null, restSeconds: 5 }, defaultDisciplineKey: null,
}
const initialDocument = { ...initial, schemaVersion: 1, createdAt: instant, updatedAt: instant }

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(instant))
  sdk.onSnapshot.mockReturnValue(sdk.stop)
  sdk.create.mockResolvedValue(undefined)
  sdk.update.mockResolvedValue(undefined)
})
afterEach(() => vi.useRealTimers())

function observe() {
  const repository = createFirestoreAccountSettingsRepository({} as Firestore, 'athlete', initial)
  const onChange = vi.fn(), onError = vi.fn()
  const stop = repository.subscribe(onChange, onError)
  const args = sdk.onSnapshot.mock.lastCall
  if (!args) throw new Error('Missing document listener')
  const receive = args[2] as (snapshot: SourceSnapshot) => void
  const fail = args[3] as (error: unknown) => void

  return {
    repository, onChange, onError, stop, fail,
    emit(value: unknown, fromCache = false, hasPendingWrites = false) {
      receive({ exists: () => value !== undefined, data: () => value, metadata: { fromCache, hasPendingWrites } })
    },
  }
}

describe('account settings repository', () => {
  it('initializes just once after a confirmed absence', () => {
    const { emit } = observe()
    expect(sdk.onSnapshot).toHaveBeenCalledWith(path, { includeMetadataChanges: true }, expect.any(Function), expect.any(Function))
    emit(undefined, true)
    expect(sdk.create).not.toHaveBeenCalled()
    emit(undefined)
    emit(undefined)
    expect(sdk.create).toHaveBeenCalledExactlyOnceWith(path, initialDocument)
  })

  it('uses account data from cache and never reinitializes after account deletion', () => {
    const { emit, onChange, stop } = observe()
    const saved = { ...initialDocument, themeMode: 'dark', defaultDisciplineKey: 'k1' }
    emit(saved, true)
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ items: [saved], fromCache: true }))
    emit(undefined)
    expect(sdk.create).not.toHaveBeenCalled()
    stop()
    expect(sdk.stop).toHaveBeenCalledOnce()
  })

  it('exposes an invalid record or a read failure without treating either as absence', async () => {
    const { emit, fail, onChange, onError, repository } = observe()
    emit({ ...initialDocument, preparationSeconds: '5' })
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ invalidDocumentIds: ['app'], items: [] }))
    fail(Error('Permission denied'))
    await repository.save({ themeMode: 'dark' })
    expect(onError).toHaveBeenCalledOnce()
    expect(sdk.create).not.toHaveBeenCalled()
    expect(sdk.update).not.toHaveBeenCalled()
  })

  it('adopts the winning account snapshot without surfacing the rejected initialization', async () => {
    sdk.create.mockRejectedValueOnce({ code: 'permission-denied' })
    const { emit, onChange, onError } = observe()
    emit(undefined)
    const winner = { ...initialDocument, themeMode: 'dark', preparationSeconds: 30 }
    emit(winner)
    await Promise.resolve()
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ items: [winner], hasPendingWrites: false }))
    expect(onError).not.toHaveBeenCalled()
  })

  it('queues the first edit even when the deferred listener has not opened', async () => {
    const repository = createFirestoreAccountSettingsRepository({} as Firestore, 'athlete', initial)
    await repository.save({ themeMode: 'dark' })
    expect(sdk.create).toHaveBeenCalledExactlyOnceWith(path, initialDocument)
    expect(sdk.update).toHaveBeenCalledExactlyOnceWith(path, {
      themeMode: 'dark', updatedAt: '2026-11-08T09:00:00.001Z',
    })
  })

  it('queues an explicit edit independently of offline initialization and sends only the touched fields', async () => {
    sdk.create.mockReturnValue(new Promise<void>(() => {}))
    sdk.update.mockReturnValue(new Promise<void>(() => {}))
    const { emit, onChange, repository } = observe()
    emit(undefined, true)
    await repository.save({ endWarnings: { restSeconds: null }, defaultDisciplineKey: 'muay_thai' })
    expect(sdk.create).toHaveBeenCalledExactlyOnceWith(path, initialDocument)
    expect(sdk.update).toHaveBeenCalledExactlyOnceWith(path, {
      'endWarnings.restSeconds': null, defaultDisciplineKey: 'muay_thai', updatedAt: '2026-11-08T09:00:00.001Z',
    })
    expect(sdk.create.mock.invocationCallOrder[0]).toBeLessThan(sdk.update.mock.invocationCallOrder[0])
    emit(initialDocument, true, true)
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ hasPendingWrites: true, pendingIds: new Set(['app']) }))
  })
})
