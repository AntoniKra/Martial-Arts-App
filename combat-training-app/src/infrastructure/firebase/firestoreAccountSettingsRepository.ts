import { doc, onSnapshot, setDoc, updateDoc, type Firestore } from 'firebase/firestore'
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
  let initializationAttempted = false
  let documentSeen = false
  let readFailed = false
  let reportError: ((error: unknown) => void) | undefined

  function initialize() {
    if (documentSeen || initializationAttempted) return
    initializationAttempted = true
    const createdAt = new Date(Math.floor(Date.now() / 1000) * 1000).toISOString()
    const document = accountSettingsDocumentSchema.parse({ ...initial, createdAt, updatedAt: createdAt, schemaVersion: 1 })
    // Rules reject this create-shaped write if another device already initialized the account.
    void setDoc(reference(), document).catch(() => {})
  }

  return {
    subscribe(onChange, onError) {
      reportError = onError
      readFailed = false
      const stop = onSnapshot(reference(), { includeMetadataChanges: true }, (snapshot) => {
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
        if (!fromCache && !hasPendingWrites && !snapshot.exists()) initialize()
      }, (error) => {
        readFailed = true
        onError(error)
      })
      return () => { reportError = undefined; stop() }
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

      initialize()
      const onError = reportError
      // An existing settings document must receive the explicit edit even if the create above loses.
      void updateDoc(reference(), { ...fields, updatedAt }).catch((error: unknown) => {
        if (!onError || reportError === onError) reportError?.(error)
      })
    },
  }
}
