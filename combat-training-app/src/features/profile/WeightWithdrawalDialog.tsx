import { useWorkoutData } from '@/application/workoutDataContext'
import { ProfileConfirmDialog } from './ProfileConfirmDialog'
import { profileLabels as labels } from './profileLabels'

export function WeightWithdrawalDialog({ onClose }: { onClose: () => void }) {
  const { bodyWeights, profileRepository } = useWorkoutData()
  return <ProfileConfirmDialog title={labels.withdrawTitle}
    description={labels.withdrawDescription(bodyWeights.items.length + bodyWeights.invalidDocumentIds.length)}
    confirm={labels.withdrawConfirm} onClose={onClose} onConfirm={async () => {
      if (!navigator.onLine) throw new Error('Offline')
      await profileRepository.withdrawConsent()
    }} failureMessage={() => navigator.onLine ? labels.withdrawalFailed : labels.onlineRequired} />
}
