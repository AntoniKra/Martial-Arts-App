import { actionLabels } from '@/components/ui/actionLabels'
import { profileSettingsLabels } from '@/features/profile/profileSettingsLabels'

export const workoutPlanLabels = {
  listTitle: 'Moje plany',
  moreOptions: 'Więcej opcji planu',
  start: 'Rozpocznij trening',
  edit: 'Edytuj plan',
  editHeading: 'Edycja planu',
  trainingSettings: profileSettingsLabels.trainingLink,
  cancel: actionLabels.cancel,
  delete: 'Usuń plan',
  confirmDelete: 'Usunąć plan?',
  deleteWarning: 'Plan zostanie trwale usunięty. Treningi w historii pozostaną bez zmian.',
  deleteFailed: 'Nie udało się usunąć planu. Plan pozostał zapisany. Spróbuj ponownie.',
  deleted: 'Plan został usunięty. Treningi w historii pozostają dostępne.',
  deleting: 'Usuwanie…',
  loading: 'Ładowanie planu…',
  backToPlans: 'Wróć do planów',
} as const
