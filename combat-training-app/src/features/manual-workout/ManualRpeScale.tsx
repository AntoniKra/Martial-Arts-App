import { useId } from 'react'
import { SegmentedScale } from '@/components/SegmentedScale'
import { rpeLabels } from '@/features/workout-feedback/rpeLabels'
import { manualWorkoutLabels as labels } from './manualWorkoutLabels'

export function ManualRpeScale({ value, onChange, disabled }: {
  value: number | null; onChange: (value: number) => void; disabled: boolean
}) {
  const hintId = useId()
  const description = value === null ? labels.rpeEmpty : rpeLabels.descriptions[value] || rpeLabels.between[value]
  return <div className="manual-control-card space-y-3">
    <div className="flex items-center gap-3.5 border-b border-[var(--app-border-faint)] pb-3">
      <p aria-hidden="true" className="min-w-[58px] shrink-0 font-display leading-none font-extrabold tabular-nums">
        <span className={`text-[40px] ${value === null ? 'text-muted' : 'text-ink'}`}>{value ?? '—'}</span><span className="text-sm text-muted">/10</span>
      </p>
      <div className={`min-w-0 border-l-2 pl-3 ${value === null ? 'border-bd' : 'border-ember'}`}>
        <p className="font-display text-base leading-tight font-extrabold">{description}</p>
        <p id={hintId} className="mt-0.5 text-xs text-muted">{value === null ? labels.rpeSelect : labels.rpeAdjust}</p>
      </div>
    </div>
    <SegmentedScale value={value} onChange={onChange} min={0} max={10} disabled={disabled} label={rpeLabels.scale}
      valueText={value === null ? rpeLabels.noSelection : `${value} · ${description}`} describedBy={hintId} className="manual-rpe-slider h-[60px] items-end">
      {Array.from({ length: 11 }, (_, index) => <span key={index} aria-hidden="true"
        className={`manual-rpe-bar${index === value ? ' is-current' : value !== null && index < value ? ' is-filled' : ''}`}
        style={{ height: `${42 + index * 5.8}%` }}>{index}</span>)}
    </SegmentedScale>
    <div aria-hidden="true" className="flex justify-between gap-2 text-xs text-muted"><span>{rpeLabels.lowAnchor}</span><span>{labels.rpeHighAnchor}</span></div>
  </div>
}
