import { useEffect, useState } from 'react'
import { workoutDataLabels as labels } from '@/application/workoutDataLabels'

interface WorkoutSaveStatusProps {
  saving?: boolean
  pending?: boolean
  accepted?: boolean
  failed?: boolean
  /** Always names the plan or session, so the hidden region never repeats a visible badge word for word. */
  name: string
}

export function WorkoutSaveStatus({ saving, pending, accepted, failed, name }: WorkoutSaveStatusProps) {
  const [wasPending, setWasPending] = useState(false)
  const [ready, setReady] = useState(!saving && !pending && !accepted)
  if (pending && !wasPending) setWasPending(true)
  const status = saving ? labels.saving : pending ? labels.pending : accepted || wasPending ? labels.saved : ''
  const message = name && status ? labels.namedSaveStatus(name, status) : status

  useEffect(() => {
    if (ready || failed || !message) return
    // Allow an empty live region to reach the accessibility tree before its first announcement.
    let nextFrame = 0
    const frame = requestAnimationFrame(() => { nextFrame = requestAnimationFrame(() => setReady(true)) })
    return () => {
      cancelAnimationFrame(frame)
      cancelAnimationFrame(nextFrame)
    }
  }, [failed, message, ready])

  return <span role="status" className="sr-only">{ready && !failed ? message : ''}</span>
}
