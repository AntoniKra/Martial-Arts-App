import { useEffect, useState } from 'react'
import { markWelcomeIntroSeen, readWelcomeIntroSeen } from '@/infrastructure/storage/welcomeIntroStorage'
import { chooseWelcomeIntroMode, createWelcomeIntroSession, type WelcomeIntroMode } from './welcomeIntroMode'

const session = createWelcomeIntroSession()

/**
 * Decides once per welcome screen whether the intro plays long, short or not at all.
 * Status screens (loading, errors) pass enabled = false: they neither play nor count as a visit.
 */
export function useWelcomeIntroMode(enabled: boolean): WelcomeIntroMode {
  const [mode] = useState<WelcomeIntroMode>(() => !enabled ? 'static' : chooseWelcomeIntroMode({
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    seenBefore: readWelcomeIntroSeen(),
    continuesAuthScreen: session.continuesAuthScreen(performance.now()),
  }))

  useEffect(() => {
    if (!enabled) return
    if (mode !== 'static') markWelcomeIntroSeen()
    session.recordMount()
    return () => session.recordUnmount(performance.now())
  }, [enabled, mode])

  return mode
}
