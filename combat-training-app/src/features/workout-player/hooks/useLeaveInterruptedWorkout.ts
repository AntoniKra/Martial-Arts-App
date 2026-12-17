import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { routes } from '@/app/routes'
import { screenBackTarget } from '@/components/screenBackTarget'

/**
 * Leaves the player like its route headers do, without touching the stored workout.
 * A player opened by the recovery gate has no in-app entry before it, so it falls back to Start;
 * replacing the entry keeps the system back gesture on Start from reopening the dialog.
 */
export function useLeaveInterruptedWorkout(): () => void {
  const navigate = useNavigate()
  return useCallback(() => {
    const target = screenBackTarget(window.history.state, routes.home)
    if (typeof target === 'number') void navigate(target)
    else void navigate(target, { replace: true })
  }, [navigate])
}
