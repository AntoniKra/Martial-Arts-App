import type { SubscribableRepository } from '@/application/repositorySubscription'
import type { AccountSettings, AccountSettingsPatch } from '@/domain/settings/accountSettings'

export interface AccountSettingsRepository extends SubscribableRepository<AccountSettings> {
  save(patch: AccountSettingsPatch): Promise<void>
}
