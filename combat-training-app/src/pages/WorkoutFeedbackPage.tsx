import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link, useLocation, useNavigate, useNavigation, useParams, useSearchParams } from 'react-router-dom'
import { useWorkoutData } from '@/application/workoutDataContext'
import { routes } from '@/app/routes'
import { prepareWorkoutFeedback } from '@/domain/workout-session/workoutFeedback'
import { WorkoutFeedbackForm } from '@/features/workout-feedback/WorkoutFeedbackForm'
import { workoutFeedbackLabels as labels } from '@/features/workout-feedback/workoutFeedbackLabels'
import { WorkoutDataWarning } from '@/features/workouts/components/WorkoutDataWarning'
import { actionLabels } from '@/components/ui/actionLabels'
import { Button } from '@/components/ui/Button'
import { BackIcon } from '@/components/ui/BackButton'
import { useAuth } from '@/features/auth/authContext'
import { prepareQuickTimerFeedback } from '@/domain/quick-timer/quickTimerFeedback'
import { resolveQuickTimerDefaults } from '@/domain/quick-timer/quickTimer'
import { QuickTimerFeedbackForm } from '@/features/quick-timer/QuickTimerFeedbackForm'
import { WorkoutRpeSummary } from '@/features/workout-feedback/WorkoutRpeSummary'

const WORKOUT_FEEDBACK_WAIT_MS = 10_000

function subscribeToConnection(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

function isOnline() {
  return globalThis.navigator?.onLine !== false
}

export function Component() {
  const { sessionId = '' } = useParams()
  return <WorkoutFeedbackPage key={sessionId} sessionId={sessionId} />
}

function WorkoutFeedbackPage({ sessionId }: { sessionId: string }) {
  const { sessions, focusSkills, sessionRepository, retry } = useWorkoutData()
  const { state } = useAuth()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { key: locationKey } = useLocation()
  const { state: navigationState } = useNavigation()
  const [savedFrom, setSavedFrom] = useState<string | null>(null)
  const [waitExpired, setWaitExpired] = useState(false)
  const online = useSyncExternalStore(subscribeToConnection, isOnline, isOnline)
  const session = sessions.items.find((value) => value.id === sessionId)
  const waitingForServer = !session && sessions.status !== 'error' && sessions.fromCache

  useEffect(() => {
    // Completing a save must not replace a navigation the athlete already started.
    if (savedFrom === locationKey && navigationState === 'idle') {
      void navigate(routes.progressHistory, { state: { savedSessionId: sessionId } })
    }
  }, [locationKey, navigate, navigationState, savedFrom, sessionId])

  useEffect(() => {
    if (!waitingForServer || waitExpired) return
    const timeout = window.setTimeout(() => setWaitExpired(true), WORKOUT_FEEDBACK_WAIT_MS)
    return () => window.clearTimeout(timeout)
  }, [waitingForServer, waitExpired])

  if (waitingForServer && !waitExpired && (online || sessions.status === 'loading')) {
    return <p role="status" className="p-4 text-muted">{labels.loading}</p>
  }
  if (sessions.status === 'error') return <div className="space-y-4 p-4">
    <h1 className="font-display text-lg text-ink">{labels.loadError}</h1><Button onClick={retry}>{actionLabels.retry}</Button>
  </div>
  if (!session || session.source === 'manual') return <div className="space-y-4 p-4">
    <h1 className="font-display text-lg text-ink">{labels.unavailable}</h1>
    <Link to={routes.progressHistory} className="inline-flex min-h-touch min-w-touch items-center gap-1"><BackIcon size={16} />{labels.back}</Link>
  </div>
  if (session.source === 'plan' && focusSkills.status === 'loading') return <p role="status" className="p-4 text-muted">{labels.loading}</p>
  if (session.source === 'plan' && focusSkills.status === 'error') return <div className="space-y-4 p-4"><h1 className="font-display text-lg text-ink">{labels.loadError}</h1><Button onClick={retry}>{actionLabels.retry}</Button></div>
  const uid = state.status === 'ready' ? state.session?.uid : undefined
  if (!uid) return null
  return <><WorkoutDataWarning /><WorkoutRpeSummary key={session.id} session={session} uid={uid} initialOpen={searchParams.get('rpe') === '1'}
    onSave={async (value, recordedAt) => {
      if (!await sessionRepository.saveRpe(session.id, value, recordedAt)) throw new Error('Session no longer available')
    }}>{(rpeCard) => session.source === 'quickTimer' ? <QuickTimerFeedbackForm key={session.id} session={session} pending={sessions.pendingIds.has(session.id)}
      hasPreviousCategory={resolveQuickTimerDefaults(sessions.items, session).hasPreviousCategory}
      rpeCard={rpeCard}
      onSave={async (draft) => {
        const feedback = prepareQuickTimerFeedback(session, draft, new Date().toISOString())
        if (!await sessionRepository.saveQuickTimerFeedback(session.id, feedback)) throw new Error('Session no longer available')
        setSavedFrom(locationKey)
      }} /> : <WorkoutFeedbackForm key={session.id} session={session} sessions={sessions.items} skills={focusSkills.items} rpeCard={rpeCard}
    pending={sessions.pendingIds.has(session.id)} onSave={async (draft) => {
      const feedback = prepareWorkoutFeedback(session, draft, focusSkills.items, new Date().toISOString())
      if (!await sessionRepository.saveFeedback(session.id, feedback)) throw new Error('Session no longer available')
      setSavedFrom(locationKey)
    }} />}</WorkoutRpeSummary></>
}
