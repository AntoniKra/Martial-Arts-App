import { workoutDataLabels } from '@/application/workoutDataLabels'
import { createContext, useContext } from 'react'
import type { WorkoutPlanRepository } from './workout/workoutPlanRepository'
import type { RecordedWorkoutSession, WorkoutSessionRepository } from './workout-session/workoutSessionRepository'
import type { CollectionState } from './useRepositoryCollection'
import type { WorkoutPlan } from '@/domain/workout/workout.types'
import type { WorkoutSession } from '@/domain/workout-session/workoutSession.types'
import type { FocusSkill } from '@/domain/focus-skill/focusSkill.types'
import type { FocusSkillRepository } from './focus-skill/focusSkillRepository'
import type { WeekPlanRepository } from './week-plan/weekPlanRepository'
import type { WeekPlanCollectionState } from './week-plan/useWeekPlanCollection'
import type { AthleteProfile, BodyWeight } from '@/domain/profile/profile.types'
import type { ProfileRepository, BodyWeightRepository } from './profile/profileRepository'
import type { WellbeingEntry } from '@/domain/wellbeing/wellbeing'
import type { WellbeingRepository } from './profile/wellbeingRepository'
import type { PersonalExercise } from '@/domain/exercise/exercise'
import type { ExerciseRepository } from './exercise/exerciseRepository'
import type { RecurringWeek } from '@/domain/week-plan/weekPlan.types'
import type { RecurringWeekRepository } from './week-plan/recurringWeekRepository'

import type { AccountSettingsState } from './settings/useAccountSettings'

export interface WorkoutData {
  accountSettings: AccountSettingsState
  recurringWeeks: CollectionState<RecurringWeek>
  recurringWeekRepository: RecurringWeekRepository
  retryRecurringWeeks: () => void
  exercises: CollectionState<PersonalExercise>
  exerciseRepository: ExerciseRepository
  retryExercises: () => void
  wellbeing: CollectionState<WellbeingEntry>
  wellbeingRepository: WellbeingRepository
  retryWellbeing: () => void
  profile: CollectionState<AthleteProfile>
  bodyWeights: CollectionState<BodyWeight>
  profileRepository: ProfileRepository
  bodyWeightRepository: BodyWeightRepository
  retryProfile: () => void
  retryBodyWeights: () => void
  weekPlans: WeekPlanCollectionState
  currentWeek: string
  weekPlanRepository: WeekPlanRepository
  retryWeekPlans: () => void
  retrySessions: () => void
  retryFocusSkills: () => void
  plans: CollectionState<WorkoutPlan>
  sessions: CollectionState<WorkoutSession>
  focusSkills: CollectionState<FocusSkill>
  planRepository: WorkoutPlanRepository
  sessionRepository: WorkoutSessionRepository
  completedWorkoutRetries: readonly RecordedWorkoutSession[]
  saveRecordedSession: (session: RecordedWorkoutSession) => Promise<void>
  focusSkillRepository: FocusSkillRepository
  retry: () => void
}

export const WorkoutDataContext = createContext<WorkoutData | null>(null)

export function useWorkoutData(): WorkoutData {
  const data = useContext(WorkoutDataContext)
  if (!data) throw new Error('Missing workout data provider')
  return data
}

export function useWorkoutPlan(id: string) {
  const { plans, retry } = useWorkoutData()
  if (plans.status === 'loading') return { loadState: { status: 'loading' as const }, retry }
  if (plans.status === 'error') return { loadState: { status: 'error' as const, message: workoutDataLabels.planLoadError }, retry }
  const plan = plans.items.find((item) => item.id === id)
  return { loadState: plan ? { status: 'success' as const, plan } : { status: 'notFound' as const }, retry }
}
