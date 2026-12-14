import { describe, expect, it } from 'vitest'
import { calculateWeeklyWeights } from '@/domain/profile/bodyWeight'
import { selectBodyWeightMiniChart } from './bodyWeightMiniChartData'

const today = '2026-12-12'
const measurement = (date: string, weightKg: number) => ({ date, weightKg, createdAt: `${date}T10:00:00Z`, updatedAt: `${date}T10:00:00Z` })

describe('selectBodyWeightMiniChart', () => {
  it('omits measurements outside the twelve weeks and after today', () => {
    const weeks = calculateWeeklyWeights([measurement('2026-09-20', 70), measurement('2026-12-13', 80)], today)
    expect(selectBodyWeightMiniChart(weeks)).toEqual({ points: [], segments: [] })
  })

  it('places one point at its calendar position without a line', () => {
    const weeks = calculateWeeklyWeights([measurement('2026-09-21', 75)], today)
    expect(selectBodyWeightMiniChart(weeks)).toEqual({ points: [{ index: 0, x: 5, y: 14.5 }], segments: [] })
  })

  it('uses the weekly average and distinguishes adjacent weeks from missing weeks', () => {
    const weeks = calculateWeeklyWeights([
      measurement('2026-11-16', 75), measurement('2026-11-18', 77),
      measurement('2026-11-23', 78), measurement('2026-12-12', 78),
    ], today)
    const { points, segments } = selectBodyWeightMiniChart(weeks)
    expect(points.map(({ index }) => index)).toEqual([8, 9, 11])
    expect(points[0].y).toBeGreaterThan(points[1].y)
    expect(points[1].y).toBe(points[2].y)
    expect(segments).toEqual([
      { start: points[0], end: points[1], gap: false },
      { start: points[1], end: points[2], gap: true },
    ])
  })
})
