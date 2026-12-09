import { useId } from 'react'

export type EmblemIcon = 'check' | 'alert' | 'lock' | 'offline' | 'loading'
export type EmblemTone = 'success' | 'danger' | 'neutral'

interface ActionEmblemProps {
  icon: EmblemIcon
  tone: EmblemTone
  /** Share of the ring drawn, 0–100; 100 draws once on arrival, smaller values stay as a segment. */
  arc: number
  spinning?: boolean
}

// The 60-tick bezel of the round timer from the welcome intro; every fifth tick is major.
const ticks = Array.from({ length: 60 }, (_, index) => {
  const angle = ((index * 6 - 90) * Math.PI) / 180
  const major = index % 5 === 0
  const inner = major ? 106 : 110
  return {
    major,
    x1: 120 + inner * Math.cos(angle), y1: 120 + inner * Math.sin(angle),
    x2: 120 + 116 * Math.cos(angle), y2: 120 + 116 * Math.sin(angle),
  }
})

function Icon({ icon }: { icon: EmblemIcon }) {
  switch (icon) {
    case 'check': return <path className="ae-icon is-draw" pathLength={100} d="M-25 1 -8 18 26 -17" />
    case 'alert': return <><path className="ae-icon" d="M0 -27V5" /><rect className="ae-fill" x={-4.5} y={13} width={9} height={9} /></>
    case 'lock': return <>
      <path className="ae-icon is-thin" d="M-19 -3H19V27H-19Z" />
      <path className="ae-icon is-thin" d="M-11 -3V-14A11 11 0 0 1 11 -14V-3" />
      <rect className="ae-fill" x={-3} y={8} width={6} height={9} />
    </>
    case 'offline': return <>
      <path className="ae-icon is-thin" d="M-30 -8A44 44 0 0 1 30 -8M-19 4A28 28 0 0 1 19 4M-8 16A12 12 0 0 1 8 16" />
      <path className="ae-icon is-thin is-strike" d="M-28 -26 28 30" />
    </>
    case 'loading': return <g>
      <rect className="ae-dot" x={-21} y={-4} width={8} height={8} />
      <rect className="ae-dot" x={-4} y={-4} width={8} height={8} />
      <rect className="ae-dot" x={13} y={-4} width={8} height={8} />
    </g>
  }
}

/** Decorative status ring; the screen states the same status in its badge and heading. */
export function ActionEmblem({ icon, tone, arc, spinning = false }: ActionEmblemProps) {
  const gradientId = `ae-grad-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const full = arc >= 100
  return (
    <div className="auth-action-emblem" data-tone={tone}>
      <div className="ae-halo" />
      <svg viewBox="0 0 240 240" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" style={{ stopColor: 'var(--app-brand-mark-start)' }} />
            <stop offset="0.55" style={{ stopColor: 'var(--app-brand-mark-mid)' }} />
            <stop offset="1" style={{ stopColor: 'var(--app-brand-mark-end)' }} />
          </linearGradient>
        </defs>
        {ticks.map((tick, index) => (
          <line key={index} className={tick.major ? 'ae-tick is-major' : 'ae-tick'}
            x1={tick.x1.toFixed(2)} y1={tick.y1.toFixed(2)} x2={tick.x2.toFixed(2)} y2={tick.y2.toFixed(2)} />
        ))}
        <circle className="ae-track" cx={120} cy={120} r={96} />
        {arc > 0 && <g className={spinning ? 'ae-spin' : undefined}>
          <circle className={full ? 'ae-arc is-draw' : 'ae-arc'} cx={120} cy={120} r={96} pathLength={100}
            stroke={tone === 'danger' ? 'var(--app-crimson-ink)' : `url(#${gradientId})`}
            strokeDasharray={full ? '100' : `${arc} ${100 - arc}`} transform="rotate(-90 120 120)" />
        </g>}
        <circle className="ae-core" cx={120} cy={120} r={74} />
        <g transform="translate(120 120)"><Icon icon={icon} /></g>
      </svg>
    </div>
  )
}
