import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

export function useWorkoutSaveNavigationId(key: 'savedPlanId' | 'savedSessionId') {
  const { pathname, search, hash, state } = useLocation()
  const navigate = useNavigate()
  const value: unknown = state?.[key]
  const id = typeof value === 'string' ? value : null
  const [savedId, setSavedId] = useState(id)
  if (id !== null && id !== savedId) setSavedId(id)

  useEffect(() => {
    if (id === null) return
    void navigate({ pathname, search, hash }, { replace: true, preventScrollReset: true, state: null })
  }, [hash, id, navigate, pathname, search])

  return savedId
}
