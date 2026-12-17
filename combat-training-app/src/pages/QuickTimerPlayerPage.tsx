import { useCallback, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import * as z from 'zod/mini'
import { routes } from '@/app/routes'
import { useWorkoutData } from '@/application/workoutDataContext'
import { workoutPlanDocumentSchema } from '@/infrastructure/firebase/workoutDocumentSchemas'
import { useActiveWorkout } from '@/features/workout-player/activeWorkoutContext'
import { InterruptedWorkoutDialog } from '@/features/workout-player/components/InterruptedWorkoutDialog'
import { useLeaveInterruptedWorkout } from '@/features/workout-player/hooks/useLeaveInterruptedWorkout'
import { WorkoutPlayerView } from '@/features/workout-player/components/WorkoutPlayerView'
import { selectRestoredWorkout } from '@/features/workout-player/utils/selectRestoredWorkout'

const stateSchema = z.object({ quickTimerPlan: workoutPlanDocumentSchema })

export function Component() {
  const navigate = useNavigate()
  const location = useLocation()
  const { recovery, repository } = useActiveWorkout()
  const { saveRecordedSession: saveWorkoutSession } = useWorkoutData()
  const [restored] = useState(() => selectRestoredWorkout(recovery, { source: 'quickTimer' }))
  const resumed = restored?.kind === 'resume' ? restored.workout : undefined
  const [plan] = useState(() => {
    if (resumed) return resumed.plan
    const result = stateSchema.safeParse(location.state)
    if (!result.success) return null
    const { schemaVersion: _version, ...value } = result.data.quickTimerPlan
    return value
  })
  const onSessionSaved = useCallback((id: string) => { void navigate(routes.workoutFeedback(id), { replace: true }) }, [navigate])
  const leaveInterrupted = useLeaveInterruptedWorkout()
  // The stored interrupted workout, possibly a plan, is decided before a new timer may start.
  if (restored?.kind === 'interrupted') return <InterruptedWorkoutDialog planName={restored.workout.plan.nameSnapshot} lastSeenAt={restored.workout.lastSeenAt}
    onSave={async () => { await saveWorkoutSession(restored.session); repository.clear(); await navigate(routes.workoutFeedback(restored.session.id), { replace: true }) }}
    onDiscard={() => { repository.clear(); void navigate(routes.home, { replace: true }) }} onLater={leaveInterrupted} />
  if (!plan) return <Navigate to={routes.quickTimer} replace />
  return <WorkoutPlayerView source="quickTimer" loadState={{ status: 'success', plan }} workoutsListPath={routes.workouts}
    workoutDetailsPath={routes.quickTimer} onRetry={() => {}} saveWorkoutSession={saveWorkoutSession} onSessionSaved={onSessionSaved}
    initialWorkout={resumed} activeWorkoutRepository={repository} />
}
