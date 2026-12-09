import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PropsWithChildren } from 'react'
import { BrandMark } from '@/components/brand/BrandMark'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { authLabels as labels } from './authLabels'
import { useWelcomeIntroMode } from './welcome-intro/useWelcomeIntroMode'
import { LazyWelcomeIntro } from './welcome-intro/LazyWelcomeIntro'
import './auth.css'

export type AuthEntry = 'login' | 'register' | 'verify'

interface AuthPanel {
  entry?: AuthEntry
  opener?: AuthEntry
  initiallyOpen: boolean
  slideIn?: boolean
  onEntry?: (entry: AuthEntry) => void
}

// Keep in sync with the split layout in auth.css.
const desktopQuery = '(min-width: 900px)'
const isDesktop = () => window.matchMedia(desktopQuery).matches

function subscribeToDesktop(onChange: () => void) {
  const media = window.matchMedia(desktopQuery)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

function keepTabInPanel(event: KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== 'Tab' || (event.target instanceof Element && event.target.closest('dialog') !== event.currentTarget)) return
  const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), a[href]'))
    .filter((control) => control.getClientRects().length > 0)
  const first = controls[0]
  const last = controls.at(-1)
  const active = document.activeElement
  if (event.shiftKey && (active === first || (active instanceof HTMLElement && active.tabIndex === -1))) {
    event.preventDefault()
    last?.focus()
  } else if (!event.shiftKey && active === last) {
    event.preventDefault()
    first?.focus()
  }
}

function AuthLightning() {
  const gradientId = useId()
  return <svg className="auth-lightning" aria-hidden="true" focusable="false" viewBox="0 0 358 340" fill="var(--app-ember)">
    <defs>
      <linearGradient id={gradientId} x1="100%" x2="0%" y1="0%" y2="100%">
        <stop stopColor="var(--app-ember)" />
        <stop offset="35%" stopColor="var(--app-storm-mid)" stopOpacity=".75" />
        <stop offset="95%" stopColor="var(--app-storm-end)" stopOpacity="0" />
      </linearGradient>
    </defs>
    <path fill={`url(#${gradientId})`} d="M340 0 282 74h30l-54 94h32L184 318l42-104h-26l58-110h-30L276 0Z" />
    <path opacity=".55" d="M300 0 262 82h22l-34 68 68-104h-22l26-46Z" />
    <path d="M258 168l38 28 16 40 28 22m-44-62-10 30m26-152 24 24 14 36m-122-30-14-22-18-6" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path opacity=".75" d="m243 131 4 4-4 4-4-4Zm59-2 3 3-3 3-3-3Zm30-74 4 4-4 4-4-4Zm-115 192 4 4-4 4-4-4Z" />
  </svg>
}

interface AuthFrameProps {
  title: string
  panel?: AuthPanel
  /** The loading screen shows no decoration, so the welcome intro can start cleanly after it. */
  decoration?: 'none'
}

export function AuthFrame({ title, panel, decoration, children }: PropsWithChildren<AuthFrameProps>) {
  const desktop = useSyncExternalStore(subscribeToDesktop, isDesktop)
  // Screens with the entry panel are the welcome screen; status screens keep the static lightning.
  const intro = Boolean(panel)
  const introMode = useWelcomeIntroMode(intro)
  const headerMark = useRef<HTMLSpanElement>(null)
  const [introUnavailable, setIntroUnavailable] = useState(false)
  const markWaitsForIntro = intro && introMode !== 'static' && !introUnavailable
  const titleId = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const stage = useRef<HTMLElement>(null)
  const [opener, setOpener] = useState(panel?.opener ?? panel?.entry ?? 'login')
  const pressedBackdrop = useRef(false)
  const [openOverride, setOpenOverride] = useState<boolean | null>(null)
  const modal = Boolean(panel && !desktop)
  const open = openOverride ?? panel?.initiallyOpen ?? false

  useLayoutEffect(() => {
    const element = dialog.current
    if (!modal || !element) return
    if (open) {
      if (!element.open) element.showModal()
      element.scrollTop = 0
      heading.current?.focus({ preventScroll: true })
    } else if (element.open) {
      element.close()
      stage.current?.querySelector<HTMLButtonElement>(`[data-auth-entry="${opener}"]`)?.focus()
    }
  }, [modal, open, opener, title])

  useEffect(() => {
    const viewport = window.visualViewport
    const element = dialog.current
    if (!modal || !open || !viewport || !element) return

    // The layout viewport can stay full-height when Safari shows the keyboard.
    function fitViewport() {
      if (!viewport || !element) return
      const bottom = Math.max(0, document.documentElement.clientHeight - viewport.height - viewport.offsetTop)
      element.style.setProperty('--auth-viewport-height', `${viewport.height}px`)
      element.style.setProperty('--auth-viewport-bottom', `${bottom}px`)
      if (document.activeElement instanceof HTMLInputElement && element.contains(document.activeElement)) {
        document.activeElement.scrollIntoView({ block: 'nearest' })
      }
    }

    fitViewport()
    viewport.addEventListener('resize', fitViewport)
    viewport.addEventListener('scroll', fitViewport)
    return () => {
      viewport.removeEventListener('resize', fitViewport)
      viewport.removeEventListener('scroll', fitViewport)
    }
  }, [modal, open])

  function entryButton(entry: AuthEntry, label: string, primary = false) {
    return <button type="button" data-auth-entry={entry}
      className={primary ? 'auth-entry auth-primary' : 'auth-entry auth-entry-secondary'} aria-haspopup="dialog"
      onClick={() => {
        if (entry === panel?.entry) {
          setOpener(entry)
          setOpenOverride(true)
        } else panel?.onEntry?.(entry)
      }}>{label}</button>
  }

  const content = <div className="auth-panel-inner">
    <h2 id={titleId} ref={heading} tabIndex={modal ? -1 : undefined}
      className={panel?.entry === 'login' || panel?.entry === 'register' ? 'sr-only' : 'auth-panel-title'}>{title}</h2>
    {children}
  </div>

  return (
    <main className={`auth-frame motion-controls${panel ? '' : ' auth-frame-status'}`}>
      <section ref={stage} className="auth-stage" aria-labelledby="auth-welcome-title" inert={modal && open}>
        {!intro && decoration !== 'none' && <AuthLightning />}
        <header className="auth-stage-header">
          <span className="auth-brand has-mark">
            <span ref={headerMark} className="auth-brand-mark" style={markWaitsForIntro ? { opacity: 0 } : undefined}>
              <BrandMark />
            </span>
            {labels.brand}
          </span>
          {!desktop && <ThemeToggle />}
        </header>
        {intro && <LazyWelcomeIntro mode={introMode} headerMark={headerMark} onUnavailable={() => setIntroUnavailable(true)} />}
        <div className="auth-stage-bottom">
          <div className="auth-welcome-copy">
            <p className="auth-eyebrow">{labels.welcomeEyebrow}</p>
            <h1 id="auth-welcome-title">{labels.welcomeTitle}</h1>
            <p className="auth-welcome-description is-wide-only">{labels.welcomeDescription}</p>
          </div>
          {modal && <div className="auth-entry-actions">
            {panel?.entry === 'verify' ? entryButton('verify', labels.verifyTitle, true) : <>
              {entryButton('login', labels.login, true)}
              {entryButton('register', labels.register)}
            </>}
          </div>}
        </div>
      </section>
      {modal ? <dialog ref={dialog} className="auth-dialog" aria-modal="true" aria-labelledby={titleId}
        data-slide-in={(openOverride ?? panel?.slideIn) || undefined}
        onCancel={(event) => { event.preventDefault(); setOpenOverride(false) }}
        onKeyDown={keepTabInPanel}
        onPointerDown={(event) => { pressedBackdrop.current = event.target === event.currentTarget }}
        onClick={(event) => {
          if (pressedBackdrop.current && event.target === event.currentTarget) setOpenOverride(false)
          pressedBackdrop.current = false
        }}>
        <div className="auth-dialog-content">
          <header className="auth-dialog-header">
            <span className="auth-brand">{labels.brand}</span>
            <button type="button" aria-label={labels.closePanel} onClick={() => setOpenOverride(false)}>
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 6 12 12M18 6 6 18" /></svg>
            </button>
          </header>
          {content}
        </div>
      </dialog> : <section className="auth-pane" aria-labelledby={titleId}>
        {desktop && <div className="auth-desktop-theme"><ThemeToggle /></div>}
        {content}
      </section>}
    </main>
  )
}
