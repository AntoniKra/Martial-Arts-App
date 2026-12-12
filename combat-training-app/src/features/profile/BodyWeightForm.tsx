import { useId, useRef, useState } from 'react'
import type { BodyWeight } from '@/domain/profile/profile.types'
import { getButtonClassName } from '@/components/ui/buttonStyles'
import { useInvalidFieldFocus } from '@/components/ui/useInvalidFieldFocus'
import { profileLabels as labels, profileDateLabel, weightKgLabel } from './profileLabels'
import { validateBodyWeightForm, type BodyWeightErrors } from './validateWeightForms'

export const profileInputClass = 'mt-2 block min-h-touch w-full border border-bd bg-input px-3 py-2 text-ink'

export function BodyWeightForm({ today, weights, editing, onSave, onClose }: {
  today: string; weights: readonly BodyWeight[]; editing: BodyWeight | null
  onSave: (weight: BodyWeight) => Promise<void>; onClose: () => void
}) {
  const id = useId()
  const { form, requestInvalidFieldFocus } = useInvalidFieldFocus<HTMLFormElement>()
  const [date, setDate] = useState(editing?.date ?? today)
  const [input, setInput] = useState(editing?.weightKg.toFixed(1).replace('.', ',') ?? '')
  const [busy, setBusy] = useState(false), [saveError, setSaveError] = useState(false)
  const [errors, setErrors] = useState<BodyWeightErrors>({})
  const pending = useRef(false)
  const existing = weights.find((entry) => entry.date === date)
  async function save() {
    if (pending.current) return
    const result = validateBodyWeightForm(date, input, today)
    setSaveError(false)
    if (!result.ok) {
      setErrors(result.errors)
      requestInvalidFieldFocus()
      return
    }
    const now = new Date().toISOString()
    pending.current = true; setBusy(true); setErrors({})
    try { await onSave({ date, weightKg: result.weightKg, createdAt: existing?.createdAt ?? now, updatedAt: now }); onClose() }
    catch { setSaveError(true); pending.current = false; setBusy(false) }
  }
  return <form ref={form} noValidate aria-label={editing ? `${labels.edit}: ${profileDateLabel(editing.date)}` : labels.add}
    onSubmit={(event) => { event.preventDefault(); void save() }} className="space-y-4 border border-bd bg-elevated p-4">
    <p className="text-sm leading-relaxed text-muted">{labels.instruction}</p>
    <label className="block text-sm">{labels.date}<input type="date" required value={date} max={today} disabled={busy || !!editing}
      aria-invalid={!!errors.date} aria-describedby={errors.date ? `${id}-date-error` : undefined}
      onChange={(event) => { setDate(event.target.value); setErrors({ ...errors, date: undefined }) }} className={profileInputClass} /></label>
    <label className="block text-sm">{labels.kilograms}<input type="text" inputMode="decimal" required value={input} disabled={busy}
      aria-invalid={!!errors.weightKg} aria-describedby={errors.weightKg ? `${id}-weight-error` : undefined}
      onChange={(event) => { setInput(event.target.value); setErrors({ ...errors, weightKg: undefined }) }} className={profileInputClass} /></label>
    {existing && <p role="status" className="text-sm">{labels.existingWeight(weightKgLabel(existing.weightKg))}</p>}
    {(errors.date || errors.weightKg) && <p role="alert" className="text-sm text-crimson-ink">
      {errors.date && <span id={`${id}-date-error`}>{errors.date}</span>}
      {errors.date && errors.weightKg && ' '}
      {errors.weightKg && <span id={`${id}-weight-error`}>{errors.weightKg}</span>}
    </p>}
    {saveError && <p id={`${id}-save-error`} role="alert" className="text-sm text-crimson-ink">{labels.saveFailed}</p>}
    <div className="flex flex-wrap gap-2">
      <button type="submit" disabled={busy} className={getButtonClassName({ disabled: busy })}>{busy ? labels.saving : labels.saveWeight}</button>
      <span role="status" className="sr-only">{busy ? labels.saving : ''}</span>
      <button type="button" disabled={busy} className={getButtonClassName({ variant: 'secondary', disabled: busy })} onClick={onClose}>{labels.cancel}</button>
    </div>
  </form>
}
