import { useWorkoutData } from '@/application/workoutDataContext'
import { useWorkoutSaveNavigationId } from './useWorkoutSaveNavigationId'
import { WorkoutSaveStatus } from './WorkoutSaveStatus'

export function WorkoutPlanSaveStatus() {
  const id = useWorkoutSaveNavigationId('savedPlanId')
  const { plans } = useWorkoutData()
  // Keep the region mounted when there is no save to announce.
  const plan = id && plans.status === 'ready' ? plans.items.find((item) => item.id === id) : undefined
  return <WorkoutSaveStatus name={plan?.nameSnapshot ?? ''} pending={Boolean(plan && plans.pendingIds.has(plan.id))} accepted={Boolean(plan)} failed={!plan} />
}
