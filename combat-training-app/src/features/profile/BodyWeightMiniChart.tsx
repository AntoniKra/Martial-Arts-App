import type { WeeklyWeightPoint } from '@/domain/profile/bodyWeight'
import { miniChartWeekX, selectBodyWeightMiniChart } from './bodyWeightMiniChartData'
import { profileLabels as labels } from './profileLabels'

export function BodyWeightMiniChart({ weeks }: { weeks: readonly WeeklyWeightPoint[] }) {
  const { points, segments } = selectBodyWeightMiniChart(weeks)
  if (!points.length) return null
  const latest = points.at(-1)
  return <span className="profile-mini-chart">
    <svg viewBox="0 0 126 30" role="img" aria-label={labels.weightMiniChart}>
      <line x1="2" y1="28" x2="124" y2="28" stroke="var(--app-border)" />
      {weeks.map(({ weekStart }, index) => <line key={weekStart} x1={miniChartWeekX(index)} x2={miniChartWeekX(index)}
        y1="26" y2="28" stroke="var(--app-border)" />)}
      {segments.map(({ start, end, gap }) => <line key={end.index} x1={start.x} y1={start.y} x2={end.x} y2={end.y}
        stroke="var(--app-muted)" strokeWidth={gap ? 1.1 : 1.75} strokeLinecap="round"
        strokeDasharray={gap ? '2 2.5' : undefined} opacity={gap ? 0.65 : undefined} />)}
      {points.map(({ index, x, y }) => <circle key={index} cx={x} cy={y} r={index === latest?.index ? 2.8 : 1.8}
        fill={index === latest?.index ? 'var(--app-ink)' : 'var(--app-muted)'} />)}
    </svg>
    <span>{labels.weightTwelveWeeks}</span>
  </span>
}
