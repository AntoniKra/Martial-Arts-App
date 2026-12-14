import { afterEach, describe, expect, it, vi } from 'vitest'
import { readLegacyAccountSettings } from './readLegacyAccountSettings'

function useStoredValues(values: Record<string, string>) {
  vi.stubGlobal('localStorage', { getItem: (key: string) => values[key] ?? null })
}

const defaults = {
  themeMode: 'system', preparationSeconds: 10, endWarnings: { roundSeconds: 10, restSeconds: 10 }, defaultDisciplineKey: null,
}

afterEach(() => vi.unstubAllGlobals())

describe('read legacy account settings', () => {
  it.each([5, 10, 15, 30])('migrates %i seconds from a previously stored text value', (seconds) => {
    useStoredValues({ 'combat-training.preparationSeconds': String(seconds) })
    expect(readLegacyAccountSettings()).toEqual({ ...defaults, preparationSeconds: seconds })
  })

  it('migrates the cached theme and independent warnings as numbers or null', () => {
    useStoredValues({
      'combat-training.theme': 'light',
      'combat-training.endWarnings': '{"round":"30","rest":"off"}',
      'combat-training.endWarningEnabled': 'false',
    })
    expect(readLegacyAccountSettings()).toEqual({
      ...defaults, themeMode: 'light', endWarnings: { roundSeconds: 30, restSeconds: null },
    })
  })

  it('preserves the older single switch when the independent settings are absent', () => {
    useStoredValues({ 'combat-training.endWarningEnabled': 'false' })
    expect(readLegacyAccountSettings()).toEqual({ ...defaults, endWarnings: { roundSeconds: null, restSeconds: 10 } })
  })

  it.each(['invalid', '{"round":"5"}', '{"round":5,"rest":"10"}', '{"round":"5","rest":"30"}'])(
    'falls back to defaults for invalid legacy warnings %s', (warnings) => {
      useStoredValues({ 'combat-training.theme': 'invalid', 'combat-training.preparationSeconds': '05', 'combat-training.endWarnings': warnings })
      expect(readLegacyAccountSettings()).toEqual(defaults)
    },
  )

  it('uses the defaults when storage is unavailable', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('Storage unavailable') } })
    expect(readLegacyAccountSettings()).toEqual(defaults)
  })
})
