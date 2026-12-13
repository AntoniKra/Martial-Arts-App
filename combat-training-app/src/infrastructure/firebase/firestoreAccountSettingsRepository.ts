import { doc, getDocFromCache, onSnapshot, runTransaction, setDoc, updateDoc, type DocumentSnapshot, type Firestore } from 'firebase/firestore'
import type { AccountSettingsRepository } from '@/application/settings/accountSettingsRepository'
import type { AccountSettings } from '@/domain/settings/accountSettings'
import { accountSettingsDocumentSchema, accountSettingsPatchSchema } from './accountSettingsDocumentSchema'

const settingsId = 'app'

export function createFirestoreAccountSettingsRepository(
  db: Firestore,
  uid: string,
  initial: AccountSettings,
): AccountSettingsRepository {
  const reference = () => doc(db, 'users', uid, 'settings', settingsId)
  let migrating = false
  let initializationQueued = false
  let documentSeen = false
  let readFailed = false
  let reportError: ((error: unknown) => void) | undefined

  function initialDocument() {
    const createdAt = new Date(Math.floor(Date.now() / 1000) * 1000).toISOString()
    return accountSettingsDocumentSchema.parse({ ...initial, createdAt, updatedAt: createdAt, schemaVersion: 1 })
  }

  function migrate(onError: (error: unknown) => void) {
    if (documentSeen || migrating || initializationQueued) return
    migrating = true
    const ref = reference(), document = initialDocument()
    // An automatic import is safe to retry after sign-out and must not enter the queue of user edits.
    void runTransaction(db, async (transaction) => {
      const current = await transaction.get(ref)
      if (!current.exists() && reportError === onError) transaction.set(ref, document)
    }).catch(() => { migrating = false })
  }

  return {
    subscribe(onChange, onError) {
      reportError = onError
      readFailed = false
      let acceptInitialCache = true
      const ref = reference()
      const cached = getDocFromCache(ref)
      const receive = (snapshot: DocumentSnapshot) => {
        if (snapshot.exists()) documentSeen = true
        const result = snapshot.exists() ? accountSettingsDocumentSchema.safeParse(snapshot.data()) : undefined
        const { hasPendingWrites, fromCache } = snapshot.metadata
        readFailed = result?.success === false
        onChange({
          items: result?.success ? [result.data] : [],
          invalidDocumentIds: readFailed ? [settingsId] : [],
          pendingIds: new Set(hasPendingWrites ? [settingsId] : []),
          hasPendingWrites,
          fromCache,
        })
        if (!fromCache && !hasPendingWrites && !snapshot.exists()) migrate(onError)
      }

      const stop = onSnapshot(ref, { includeMetadataChanges: true }, (snapshot) => {
        acceptInitialCache = false
        receive(snapshot)
      }, (error) => {
        acceptInitialCache = false
        readFailed = true
        onError(error)
      })
      void cached.then((snapshot) => {
        if (acceptInitialCache && snapshot.exists()) receive(snapshot)
      }, () => { /* An empty cache leaves the device preferences in place. */ })
      return () => { acceptInitialCache = false; reportError = undefined; stop() }
    },

    async save(patch) {
      if (readFailed) return
      const { themeMode, preparationSeconds, defaultDisciplineKey, endWarnings } = accountSettingsPatchSchema.parse(patch)
      const now = Date.now()
      // Creation times use whole seconds. A queued edit remains distinct even on a different device's document.
      const updatedAt = new Date(now % 1000 === 0 ? now + 1 : now).toISOString()
      const fields = {
        ...(themeMode !== undefined && { themeMode }),
        ...(preparationSeconds !== undefined && { preparationSeconds }),
        ...(defaultDisciplineKey !== undefined && { defaultDisciplineKey }),
        ...(endWarnings?.roundSeconds !== undefined && { 'endWarnings.roundSeconds': endWarnings.roundSeconds }),
        ...(endWarnings?.restSeconds !== undefined && { 'endWarnings.restSeconds': endWarnings.restSeconds }),
      }
      if (!Object.keys(fields).length) return

      const ref = reference()
      if (!documentSeen && !initializationQueued) {
        initializationQueued = true
        // A first edit works offline; rules reject a duplicate creation while leaving the edit queued.
        void setDoc(ref, initialDocument()).catch(() => {})
      }
      const onError = reportError
      // An existing settings document must receive the explicit edit even if the create above loses.
      void updateDoc(ref, { ...fields, updatedAt }).catch((error: unknown) => {
        if (!onError || reportError === onError) reportError?.(error)
      })
    },
  }
}
