import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { welcomeIntroLabels as labels } from './welcomeIntroLabels'
import { getWelcomeIntroTimeline, type WelcomeIntroMode } from './welcomeIntroMode'
import './welcomeIntro.css'

interface WelcomeIntroProps {
  mode: WelcomeIntroMode
  /** The small mark in the stage header; the big mark flies into it. */
  headerMark: RefObject<HTMLElement | null>
}

// Owner's decision of 9 Dec 2026 (ADR 0022): the CT mark ignites, flies into the header and starts
// the round. Narrow stages end on plan and progress cards, wide stages on a phone with app screens.
// Only transform and opacity move. Text and buttons around the intro never wait for it.
export function WelcomeIntro({ mode, headerMark }: WelcomeIntroProps) {
  const root = useRef<HTMLDivElement>(null)
  const ignite = useRef<HTMLDivElement>(null)
  const igniteInner = useRef<HTMLDivElement>(null)
  const round = useRef<HTMLDivElement>(null)
  const phoneWrap = useRef<HTMLDivElement>(null)
  const phone = useRef<HTMLDivElement>(null)
  const [roundPlaying, setRoundPlaying] = useState(false)
  const [digits, setDigits] = useState<string>(labels.roundStart)
  const [screen, setScreen] = useState<'timer' | 'progress'>(mode === 'long' ? 'timer' : 'progress')
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')

  // The visual adapts to the free height between the header and the copy: the ring and the mark shrink,
  // and on short phones the chart and then the cards are left out.
  useLayoutEffect(() => {
    const element = root.current
    if (!element) return
    function measure() {
      if (!element) return
      const height = element.clientHeight
      element.style.setProperty('--wi-h', `${height}px`)
      element.style.setProperty('--wi-hn', String(height))
      element.dataset.space = height < 165 ? 'tight' : height < 290 ? 'compact' : 'roomy'
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (mode === 'static') return
    const wrap = phoneWrap.current
    const ending = wrap && getComputedStyle(wrap).display !== 'none' ? 'phone' : 'cards'
    const timeline = getWelcomeIntroTimeline(mode, ending)
    const timers: number[] = []
    const at = (ms: number, run: () => void) => { timers.push(window.setTimeout(run, ms)) }
    const ease = 'cubic-bezier(0.22, 1, 0.36, 1)'

    if (timeline.igniteRate !== 1) {
      ignite.current?.getAnimations({ subtree: true }).forEach((animation) => { animation.playbackRate = timeline.igniteRate })
    }

    at(timeline.flyAt, () => {
      const markBox = ignite.current?.querySelector('.wi-mark-svg')?.getBoundingClientRect()
      const target = headerMark.current?.getBoundingClientRect()
      const inner = igniteInner.current
      if (!markBox || !target || !inner || markBox.width === 0) return
      // The ignition SVG has room for the cuts around the mark (viewBox 11 11 78 78, mark 19..79 × 25..75).
      const mark = {
        x: markBox.left + markBox.width * (8 / 78), y: markBox.top + markBox.height * (14 / 78),
        width: markBox.width * (60 / 78), height: markBox.height * (50 / 78),
      }
      const dx = target.left + target.width / 2 - (mark.x + mark.width / 2)
      const dy = target.top + target.height / 2 - (mark.y + mark.height / 2)
      inner.animate(
        [{ transform: 'translate3d(0, 0, 0) scale(1)' }, { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${target.width / mark.width})` }],
        { duration: timeline.flyMs, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'forwards' },
      )
      inner.querySelector('.wi-halo')?.animate([{ opacity: 0.34 }, { opacity: 0 }], { duration: Math.round(timeline.flyMs * 0.6), fill: 'forwards' })
    })

    at(timeline.flyAt + timeline.flyMs - 40, () => {
      headerMark.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 90, fill: 'forwards' })
      ignite.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 90, fill: 'forwards' })
    })

    at(timeline.roundAt, () => {
      setRoundPlaying(true)
      if (mode === 'long') {
        round.current?.animate([{ opacity: 0, transform: 'scale(0.94)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 320, easing: ease, fill: 'forwards' })
      }
    })
    for (const step of timeline.countdown) at(timeline.roundAt + step.at, () => setDigits(step.text))

    if (timeline.phoneRiseAt !== null) {
      at(timeline.phoneRiseAt, () => {
        wrap?.animate([{ opacity: 0, transform: 'translate3d(0, 70px, 0)' }, { opacity: 1, transform: 'translate3d(0, 0, 0)' }], { duration: timeline.phoneRiseMs, easing: ease, fill: 'forwards' })
      })
    }
    if (timeline.phoneProgressAt !== null) at(timeline.phoneProgressAt, () => setScreen('progress'))

    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [mode, headerMark])

  // The phone leans towards the pointer on wide screens with a mouse, as in the approved mock-up.
  useEffect(() => {
    const stage = root.current?.closest<HTMLElement>('.auth-stage')
    const device = phone.current
    if (!stage || !device || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    function lean(event: PointerEvent) {
      if (event.pointerType !== 'mouse' || !stage || !device) return
      const box = stage.getBoundingClientRect()
      const x = ((event.clientX - box.left) / box.width) * 2 - 1
      const y = ((event.clientY - box.top) / box.height) * 2 - 1
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        device.style.setProperty('--wi-tilt-y', `${Math.max(-13, Math.min(13, x * 11)).toFixed(2)}deg`)
        device.style.setProperty('--wi-tilt-x', `${Math.max(-8, Math.min(8, -y * 7)).toFixed(2)}deg`)
      })
    }
    function rest() {
      cancelAnimationFrame(frame)
      device?.style.removeProperty('--wi-tilt-y')
      device?.style.removeProperty('--wi-tilt-x')
    }
    stage.addEventListener('pointermove', lean, { passive: true })
    stage.addEventListener('pointerleave', rest)
    return () => {
      cancelAnimationFrame(frame)
      stage.removeEventListener('pointermove', lean)
      stage.removeEventListener('pointerleave', rest)
    }
  }, [mode])

  const finished = digits === '0:00'
  return (
    <div ref={root} className={`welcome-intro is-${mode}`} data-mode={mode} aria-hidden="true">
      <div ref={round} className="wi-round">
        <div className={`wi-round-inner${roundPlaying ? ' is-playing' : ''}`}>
          <div className="wi-timer">
            <div className="wi-ring-box">
              <RoundRing uid={uid} />
              <div className="wi-ring-center">
                <span className="wi-badge">{labels.round}</span>
                <span key={digits} className="wi-digits">{digits}</span>
                <span className="wi-phase">{finished ? labels.phaseEnd : labels.phaseWork}</span>
              </div>
            </div>
          </div>
          <div className="wi-flash">
            <div className="wi-flash-disc" />
            <div className="wi-flash-ring" />
            <div className="wi-sparks">
              {sparks.map((spark, index) => <span key={index} className={`wi-spark${spark.crimson ? ' is-crimson' : ''}`} style={{
                '--wi-spark-mid-x': spark.mid[0], '--wi-spark-mid-y': spark.mid[1],
                '--wi-spark-end-x': spark.end[0], '--wi-spark-end-y': spark.end[1], '--wi-spark-delay': spark.delay,
              } as CSSProperties} />)}
            </div>
          </div>
          <div className="wi-cards">
            <div className="wi-card wi-plan">
              <div className="wi-card-head"><span>{labels.planTitle}</span><b>{labels.planDuration}</b></div>
              <div className="wi-blocks">
                {labels.blocks.map((block) => <div key={block.number} className={`wi-block is-${block.kind}`}>
                  <span className="wi-block-number">{block.number}</span>
                  <span className="wi-block-name">{block.name}</span>
                  <span className="wi-block-spec">{block.spec}</span>
                </div>)}
              </div>
            </div>
            <div className="wi-card wi-chart">
              <div className="wi-card-head"><span>{labels.progressTitle}</span><b className="wi-goal">✓ {labels.progressGoal}</b></div>
              <div className="wi-bars">
                {labels.weeks.map((week, index) => <div key={week.label} className={`wi-bar${index === labels.weeks.length - 1 ? ' is-current' : ''}`}>
                  <div className="wi-bar-track"><div className="wi-bar-fill" style={{ '--wi-bar-height': `${week.height}%`, '--wi-bar-index': index } as CSSProperties} /></div>
                  <span>{week.label}</span>
                </div>)}
                <div className="wi-target" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div ref={phoneWrap} className="wi-phone-wrap">
        <div className="wi-phone-tilt">
          <div ref={phone} className="wi-phone">
            <div className="wi-screen">
              <div className="wi-island" />
              {(['timer', 'progress'] as const).map((name) => <div key={name}
                className={`wi-slide is-${name}${screen === name ? ' is-current' : name === 'timer' ? ' is-under' : ''}`}>
                <div className="wi-status"><span>{labels.statusTime}</span><StatusIcons /></div>
                <img className="wi-shot is-dark" src={`/welcome/${name}-dark.webp`} alt="" width={560} height={1212} loading="lazy" decoding="async" />
                <img className="wi-shot is-light" src={`/welcome/${name}-light.webp`} alt="" width={560} height={1212} loading="lazy" decoding="async" />
              </div>)}
            </div>
          </div>
        </div>
      </div>

      {mode !== 'static' && <div ref={ignite} className="wi-ignite">
        <div ref={igniteInner} className="wi-ignite-inner">
          <IgnitionMark uid={uid} />
        </div>
      </div>}
    </div>
  )
}

const sparks = [
  { mid: ['-58px', '-68px'], end: ['-92px', '-106px'], delay: '0ms', crimson: false },
  { mid: ['66px', '-56px'], end: ['104px', '-88px'], delay: '20ms', crimson: false },
  { mid: ['84px', '24px'], end: ['126px', '38px'], delay: '10ms', crimson: true },
  { mid: ['46px', '78px'], end: ['74px', '118px'], delay: '40ms', crimson: false },
  { mid: ['-52px', '74px'], end: ['-84px', '112px'], delay: '20ms', crimson: true },
  { mid: ['-86px', '12px'], end: ['-128px', '20px'], delay: '0ms', crimson: false },
  { mid: ['8px', '-86px'], end: ['14px', '-126px'], delay: '30ms', crimson: true },
  { mid: ['-14px', '88px'], end: ['-20px', '126px'], delay: '50ms', crimson: false },
] as const

function RoundRing({ uid }: { uid: string }) {
  const gradient = `wi-ring-${uid}`
  return <svg className="wi-ring" viewBox="0 0 240 240" fill="none" focusable="false">
    <defs>
      <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" style={{ stopColor: 'var(--app-ember)' }} />
        <stop offset="0.52" style={{ stopColor: 'var(--app-crimson-hi)' }} />
        <stop offset="1" style={{ stopColor: 'var(--app-crimson)' }} />
      </linearGradient>
      <clipPath id={`${gradient}-r`}><rect x="120" y="0" width="120" height="240" /></clipPath>
      <clipPath id={`${gradient}-l`}><rect x="0" y="0" width="120" height="240" /></clipPath>
    </defs>
    <g>
      {Array.from({ length: 60 }, (_, index) => <line key={index} className={index % 5 === 0 ? 'wi-tick is-major' : 'wi-tick'}
        x1="120" y1={index % 5 === 0 ? 8 : 11} x2="120" y2="17" transform={`rotate(${index * 6} 120 120)`} />)}
    </g>
    <circle className="wi-ring-track" cx="120" cy="120" r="92" strokeWidth="10" />
    <g clipPath={`url(#${gradient}-r)`}>
      <path className="wi-arc is-right" d="M 120 28 A 92 92 0 0 1 120 212" stroke={`url(#${gradient})`} strokeWidth="10" />
    </g>
    <g clipPath={`url(#${gradient}-l)`}>
      <path className="wi-arc is-left" d="M 120 212 A 92 92 0 0 1 120 28" stroke={`url(#${gradient})`} strokeWidth="10" />
    </g>
    <circle className="wi-ring-inner" cx="120" cy="120" r="78" strokeWidth="1" />
    <g className="wi-arc-dot"><rect x="115" y="23" width="10" height="10" transform="rotate(45 120 28)" /></g>
  </svg>
}

function IgnitionMark({ uid }: { uid: string }) {
  const gradient = `wi-mark-${uid}`
  return <div className="wi-mark-wrap">
    <div className="wi-halo" />
    <svg className="wi-mark-svg" viewBox="11 11 78 78" focusable="false">
      <defs>
        <linearGradient id={gradient} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" style={{ stopColor: 'var(--app-brand-mark-start)' }} />
          <stop offset="0.58" style={{ stopColor: 'var(--app-brand-mark-mid)' }} />
          <stop offset="1" style={{ stopColor: 'var(--app-brand-mark-end)' }} />
        </linearGradient>
        <clipPath id={`${gradient}-t`}><path d="M52 25H79L75.5 35.5H68.5V75H58V35.5H48.5Z" /></clipPath>
        <linearGradient id={`${gradient}-sheen`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" style={{ stopColor: 'var(--wi-sheen-light)' }} stopOpacity="0" />
          <stop offset="0.32" style={{ stopColor: 'var(--app-brand-mark-end)' }} stopOpacity="0.58" />
          <stop offset="0.5" style={{ stopColor: 'var(--wi-sheen-light)' }} stopOpacity="0.96" />
          <stop offset="0.68" style={{ stopColor: 'var(--app-brand-mark-end)' }} stopOpacity="0.46" />
          <stop offset="1" style={{ stopColor: 'var(--wi-sheen-light)' }} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path className="wi-cut is-1" d="M48.3 14H53.1L29.1 86H24.3Z" />
      <path className="wi-cut is-2" d="M55.7 14H61.9L37.9 86H31.7Z" />
      <path className="wi-cut is-3" d="M75.7 14H82.7L58.7 86H51.7Z" />
      <path className="wi-part is-c" d="M28 25H47L43.5 35.5H29.5V64.5H48L44.5 75H28L19 66V34Z" />
      <path className="wi-part is-t" fill={`url(#${gradient})`} d="M52 25H72L68.5 35.5V75H58V35.5H48.5Z" />
      <path className="wi-part is-ember" d="M72 25H79L75.5 35.5H68.5Z" />
      <g clipPath={`url(#${gradient}-t)`}>
        <g className="wi-sheen">
          <rect x="64" y="-8" width="15" height="116" fill={`url(#${gradient}-sheen)`} transform="rotate(18.43 71 42)" />
        </g>
      </g>
    </svg>
  </div>
}

function StatusIcons() {
  // Sized like a real iPhone status bar on a 240 px wide screen, drawn on whole pixels so it stays sharp.
  return <span className="wi-status-icons">
    <svg width="10" height="6.4" viewBox="0 0 11 7" focusable="false"><path fill="currentColor" d="M0 4h2v3H0zm3-1h2v4H3zm3-1.5h2V7H6zM9 0h2v7H9z" /></svg>
    <svg width="9" height="6.6" viewBox="0 0 15 11" focusable="false"><path fill="currentColor" d="M7.5 2.2c2.1 0 4 .8 5.5 2.1l1.2-1.3A9.6 9.6 0 0 0 7.5.4 9.6 9.6 0 0 0 .8 3l1.2 1.3a7.8 7.8 0 0 1 5.5-2.1Zm0 3.4c1.2 0 2.3.4 3.1 1.2l1.3-1.3a6.3 6.3 0 0 0-8.8 0l1.3 1.3c.8-.8 1.9-1.2 3.1-1.2Zm0 3.3c-.5 0-1 .2-1.3.5l1.3 1.4 1.3-1.4c-.3-.3-.8-.5-1.3-.5Z" /></svg>
    <svg width="14.5" height="7.25" viewBox="0 0 16 8" focusable="false"><rect x="0.5" y="0.5" width="13" height="7" rx="2" fill="none" stroke="currentColor" strokeOpacity="0.45" /><rect x="2" y="2" width="9" height="4" rx="1" fill="currentColor" /><path fill="currentColor" fillOpacity="0.5" d="M14.5 2.8v2.4c.5-.2.8-.6.8-1.2s-.3-1-.8-1.2Z" /></svg>
  </span>
}
