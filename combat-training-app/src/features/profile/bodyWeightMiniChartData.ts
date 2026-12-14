import type { WeeklyWeightPoint } from '@/domain/profile/bodyWeight'

export const miniChartWeekX = (index: number) => 5 + index * 10.5

export function selectBodyWeightMiniChart(weeks: readonly WeeklyWeightPoint[]) {
  const values = weeks.flatMap(({ averageKg }, index) => averageKg === null ? [] : [{ index, averageKg }])
  if (!values.length) return { points: [], segments: [] }

  const minimum = Math.min(...values.map(({ averageKg }) => averageKg))
  const maximum = Math.max(...values.map(({ averageKg }) => averageKg))
  const padding = Math.max(0.25, (maximum - minimum) * 0.25)
  const low = minimum - padding, span = maximum + padding - low
  const points = values.map(({ index, averageKg }) => ({ index, x: miniChartWeekX(index), y: 24 - (averageKg - low) / span * 19 }))
  const segments = points.slice(1).map((end, index) => {
    const start = points[index]
    return { start, end, gap: end.index - start.index > 1 }
  })
  return { points, segments }
}
