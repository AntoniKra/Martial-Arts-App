import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'

import { Button } from '@/components/ui/Button'
import { pwaLabels } from './pwaLabels'
import { watchForPwaUpdates } from './pwaUpdateChecks'
import { shouldShowUpdatePrompt } from './shouldShowUpdatePrompt'

export function PwaUpdatePrompt() {
  const { pathname } = useLocation()
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>()
  const reloadPending = useRef(false)
  const refreshRequested = useRef(false)
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, workerRegistration) {
      setRegistration(workerRegistration)
    },
    onNeedReload() {
      reloadPending.current = true
      // Another tab can activate the worker, or navigation can win the race.
      if (refreshRequested.current && shouldShowUpdatePrompt(true, window.location.pathname)) {
        window.location.reload()
      }
    },
  })

  useEffect(() => {
    if (registration) return watchForPwaUpdates(registration)
  }, [registration])

  if (!shouldShowUpdatePrompt(needRefresh, pathname)) return null

  function refresh() {
    // Recheck the live URL: navigation can happen before React commits a render.
    if (shouldShowUpdatePrompt(needRefresh, window.location.pathname)) {
      refreshRequested.current = true
      if (reloadPending.current) window.location.reload()
      else void updateServiceWorker(true)
    }
  }

  return (
    <aside aria-label={pwaLabels.updatePrompt} className="fixed inset-x-4 top-4 z-50 mx-auto flex max-w-lg flex-wrap items-center justify-between gap-3 border border-bd bg-surface p-4 text-ink">
      <p role="status">{pwaLabels.updateAvailable}</p>
      <Button onClick={refresh}>{pwaLabels.refresh}</Button>
    </aside>
  )
}
