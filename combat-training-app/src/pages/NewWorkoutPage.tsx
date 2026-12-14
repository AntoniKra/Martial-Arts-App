import { useReducer } from 'react'
import { useNavigate } from 'react-router-dom'

import { useDefaultDiscipline } from '@/application/settings/useDefaultDiscipline'
import { useWorkoutData } from '@/application/workoutDataContext'
import { routes } from '@/app/routes'
import type { WorkoutPlan } from '@/domain/workout/workout.types'
import { WorkoutBuilderView } from '@/features/workout-builder/components/WorkoutBuilderView'
import {
  createInitialWorkoutBuilderState,
  workoutBuilderReducer,
} from '@/features/workout-builder/state/workoutBuilder.reducer'

export function Component() {
  const navigate = useNavigate()
  const { defaultDisciplineKey } = useDefaultDiscipline()
  const [state, dispatch] = useReducer(
    workoutBuilderReducer,
    defaultDisciplineKey,
    createInitialWorkoutBuilderState,
  )
  const { planRepository: workoutPlanRepository } = useWorkoutData()

  if (!state.disciplineLocked && state.draft.disciplineKey === null && defaultDisciplineKey) {
    dispatch({ type: 'seedDiscipline', disciplineKey: defaultDisciplineKey })
  }

  function handlePlanSaved(plan: WorkoutPlan): void {
    navigate(routes.workouts, { replace: true, state: { savedPlanId: plan.id } })
  }

  return (
    <WorkoutBuilderView
      state={state}
      dispatch={dispatch}
      workoutPlanRepository={workoutPlanRepository}
      onPlanSaved={handlePlanSaved}
    />
  )
}
