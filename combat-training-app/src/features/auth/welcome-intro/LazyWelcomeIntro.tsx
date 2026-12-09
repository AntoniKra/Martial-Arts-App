import { Component, lazy, Suspense, useEffect, useState, type ReactNode, type RefObject } from 'react'
import type { WelcomeIntroMode } from './welcomeIntroMode'

// The intro is decoration, so it stays out of the start bundle and the first frame: the copy and buttons
// paint first, and the intro mounts in its own task afterwards (Lighthouse TBT, measurement of 9.12.2026).
const loadWelcomeIntro = () => import('./WelcomeIntro')
const WelcomeIntro = lazy(() => loadWelcomeIntro().then((module) => ({ default: module.WelcomeIntro })))

/** True from the first task after the browser has painted the screen once. */
function useAfterFirstPaint(): boolean {
  const [painted, setPainted] = useState(false)
  useEffect(() => {
    let timer = 0
    const frame = requestAnimationFrame(() => { timer = window.setTimeout(() => setPainted(true), 0) })
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
    }
  }, [])
  return painted
}

class IntroBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.onError()
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

interface LazyWelcomeIntroProps {
  mode: WelcomeIntroMode
  headerMark: RefObject<HTMLElement | null>
  /** Called when the intro cannot load (e.g. its file is missing offline), so the header mark shows again. */
  onUnavailable: () => void
}

export function LazyWelcomeIntro({ mode, headerMark, onUnavailable }: LazyWelcomeIntroProps) {
  const painted = useAfterFirstPaint()
  // Start the download with the first frame; mounting waits for the paint.
  useEffect(() => { void loadWelcomeIntro().catch(() => undefined) }, [])
  if (!painted) return null
  return (
    <IntroBoundary onError={onUnavailable}>
      <Suspense fallback={null}>
        <WelcomeIntro mode={mode} headerMark={headerMark} />
      </Suspense>
    </IntroBoundary>
  )
}
