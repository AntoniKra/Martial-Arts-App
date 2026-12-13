import { collection, deleteDoc, doc, getDocsFromCache, onSnapshot, setDoc, updateDoc, type Firestore, type QuerySnapshot } from 'firebase/firestore'
import type { RepositorySnapshot, SubscribableRepository } from '@/application/repositorySubscription'
import { hasPerformanceObserver, reportPerformanceEvent } from '@/application/performance/performanceEvents'
import { workoutDocumentVersion } from './workoutDocumentVersion'

interface PendingWrite<T> {
  matches: (items: ReadonlyMap<string, T>) => boolean
  resolve: () => void
  reject: (error: unknown) => void
}

export function parseDocumentWithId<T extends { id: string }>(
  document: { id: string; data: () => unknown },
  parse: (value: unknown) => T,
): T {
  const item = parse(document.data())
  if (item.id !== document.id) throw new Error('Document identity mismatch')
  return item
}

/** A single collection listener confirms local writes; SDK promises confirm only the server. */
export class FirestoreWorkoutRepository<T extends { id: string; createdAt: string; updatedAt: string }> implements SubscribableRepository<T> {
  private items = new Map<string, T>()
  private writes = new Set<PendingWrite<T>>()
  private reportError: ((error: unknown) => void) | null = null
  private readable = false
  private writeFailed = false
  private readonly path

  constructor(
    db: Firestore,
    uid: string,
    private collectionName: 'workoutPlans' | 'workoutSessions' | 'focusSkills' | 'exercises' | 'recurringWeeks',
    private parse: (value: unknown) => T,
    private validateWrite?: (next: T, previous?: T) => void,
  ) {
    if (!uid || uid.includes('/')) throw new Error('Invalid user identity')
    this.path = collection(db, 'users', uid, collectionName)
  }

  subscribe(onChange: (snapshot: RepositorySnapshot<T>) => void, onError: (error: unknown) => void): () => void {
    if (this.reportError) throw new Error('Repository already subscribed')
    this.reportError = onError
    this.writeFailed = false
    let acceptInitialCache = this.collectionName === 'workoutPlans'
    // The Start screen can render a known plan before the shared Listen stream answers.
    const cachedPlans = acceptInitialCache ? getDocsFromCache(this.path) : undefined
    const receive = (snapshot: QuerySnapshot) => {
      const items = new Map<string, T>()
      const pendingIds = new Set<string>()
      const invalidDocumentIds: string[] = []
      for (const document of snapshot.docs) {
        try {
          const item = parseDocumentWithId(document, this.parse)
          items.set(item.id, item)
          if (document.metadata.hasPendingWrites) pendingIds.add(item.id)
        } catch { invalidDocumentIds.push(document.id) }
      }
      this.items = items
      this.readable = invalidDocumentIds.length === 0
      if (this.collectionName === 'workoutSessions' && hasPerformanceObserver()) reportPerformanceEvent({ type: 'snapshot', at: performance.now(),
        ids: new Set(items.keys()), pendingIds, hasPendingWrites: snapshot.metadata.hasPendingWrites, fromCache: snapshot.metadata.fromCache })
      onChange({ items: [...items.values()], pendingIds, hasPendingWrites: snapshot.metadata.hasPendingWrites,
        fromCache: snapshot.metadata.fromCache, invalidDocumentIds })
      if (this.collectionName === 'recurringWeeks' && this.writeFailed) {
        this.readable = false
        onError(new Error('Recurring week write rejected; retry subscription'))
      }
      for (const write of this.writes) {
        if (write.matches(items)) { this.writes.delete(write); write.resolve() }
      }
    }

    const stop = onSnapshot(this.path, { includeMetadataChanges: true }, (snapshot) => {
      acceptInitialCache = false
      receive(snapshot)
    }, (error) => {
      acceptInitialCache = false
      this.readable = false
      this.rejectWrites(error)
      onError(error)
    })
    void cachedPlans?.then((snapshot) => {
      if (acceptInitialCache && !snapshot.empty) receive(snapshot)
    }, () => { /* The live listener can still supply the plans. */ })

    return () => {
      acceptInitialCache = false
      if (this.collectionName === 'workoutSessions') reportPerformanceEvent({ type: 'unsubscribe' })
      stop()
      this.reportError = null
      this.items.clear()
      this.readable = false
      this.rejectWrites(new Error('Repository subscription closed'))
    }
  }

  private rejectWrites(error: unknown) {
    for (const write of this.writes) write.reject(error)
    this.writes.clear()
  }

  private write(action: () => Promise<void>, matches: PendingWrite<T>['matches'], onServerRejection?: (error: unknown) => void): Promise<void> {
    if (!this.reportError) return Promise.reject(new Error('Repository is not subscribed'))
    if (this.collectionName === 'recurringWeeks' && this.writeFailed) return Promise.reject(new Error('Recurring week requires a retry'))
    return new Promise((resolve, reject) => {
      const pending = { matches, resolve, reject }
      this.writes.add(pending)
      try {
        void action().then(() => {
          // Also handles a no-op write that produces no new local snapshot.
          this.writes.delete(pending)
          resolve()
        }, (error: unknown) => {
          this.writes.delete(pending)
          reject(error)
          if (this.collectionName === 'recurringWeeks') { this.writeFailed = true; this.readable = false }
          if (onServerRejection) onServerRejection(error)
          else this.reportError?.(error)
        })
        // An identical document is already durable locally, even if its server write is still queued.
        if (matches(this.items)) { this.writes.delete(pending); resolve() }
      } catch (error) { this.writes.delete(pending); reject(error) }
    })
  }

  prepareSave(value: T) {
    const schemaVersion = workoutDocumentVersion(value)
    const item = this.parse({ ...value, schemaVersion })
    const previous = this.items.get(item.id)
    if (previous && ['workoutPlans', 'workoutSessions', 'focusSkills'].includes(this.collectionName)
      && previous.createdAt !== item.createdAt) throw new Error('Creation time must be preserved')
    this.validateWrite?.(item, previous)
    return { item, schemaVersion }
  }

  async save(value: T, action?: () => Promise<void>, onServerRejection?: (error: unknown) => void): Promise<void> {
    const { item, schemaVersion } = this.prepareSave(value)
    const expected = JSON.stringify(item)
    if (this.collectionName === 'workoutSessions' && hasPerformanceObserver() && !this.items.has(item.id) && 'source' in item && item.source === 'manual') {
      reportPerformanceEvent({ type: 'save', id: item.id, at: performance.now() })
    }
    try {
      await this.write(action ?? (() => setDoc(doc(this.path, item.id), { ...item, schemaVersion })),
        (items) => JSON.stringify(items.get(item.id)) === expected, onServerRejection)
    } catch (error) {
      if (this.collectionName === 'workoutSessions') reportPerformanceEvent({ type: 'save-error', id: item.id })
      throw error
    }
  }

  getItems(): readonly T[] {
    if (!this.reportError || !this.readable) throw new Error('Collection is not completely available')
    return [...this.items.values()]
  }

  async delete(id: string, action: () => Promise<void> = () => deleteDoc(doc(this.path, id))): Promise<boolean> {
    if (!this.items.has(id)) return false
    await this.write(action, (items) => !items.has(id))
    return true
  }

  async updateNote(id: string, note: string | null): Promise<boolean> {
    const current = this.items.get(id)
    if (!current) return false
    // Validate the complete resulting document, but update only the changed fields.
    const item = this.prepareSave({ ...current, note, updatedAt: new Date().toISOString() }).item
    await this.write(() => updateDoc(doc(this.path, id), { note, updatedAt: item.updatedAt }),
      (items) => JSON.stringify(items.get(id)) === JSON.stringify(item))
    return true
  }

  validateUpdate(id: string, fields: Partial<T>): T {
    const current = this.items.get(id)
    if (!current) throw new Error('Document is no longer available')
    return this.prepareSave({ ...current, ...fields }).item
  }

  async updateFields(id: string, fields: Partial<T>, action: () => Promise<void>): Promise<boolean> {
    if (!this.items.has(id)) return false
    this.validateUpdate(id, fields)
    await this.write(action, (items) => {
      const item = items.get(id)
      return !!item && (Object.keys(fields) as (keyof T)[]).every((key) => JSON.stringify(item[key]) === JSON.stringify(fields[key]))
    })
    return true
  }
}
