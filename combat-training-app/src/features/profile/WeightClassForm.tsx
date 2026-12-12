import { useId, useRef, useState } from 'react'
import { getButtonClassName } from '@/components/ui/buttonStyles'
import { useInvalidFieldFocus } from '@/components/ui/useInvalidFieldFocus'
import { profileInputClass } from './BodyWeightForm'
import { profileLabels as labels } from './profileLabels'
import { validateWeightClassForm } from './validateWeightForms'

export function WeightClassForm({ current, onSave, onClose }: {
  current: string | null; onSave: (label: string | null) => Promise<void>; onClose: () => void
}) {
  const id = useId()
  const { form, requestInvalidFieldFocus } = useInvalidFieldFocus<HTMLFormElement>()
  const [input, setInput] = useState(current ?? ''), [busy, setBusy] = useState(false)
  const [validationError, setValidationError] = useState<string | null>(null), [saveError, setSaveError] = useState(false)
  const pending = useRef(false)
  async function save() {
    if (pending.current) return
    const result = validateWeightClassForm(input)
    setSaveError(false)
    if (!result.ok) {
      setValidationError(result.errors.weightClassLabel)
      requestInvalidFieldFocus()
      return
    }
    pending.current = true; setBusy(true); setValidationError(null)
    try { await onSave(result.label); onClose() } catch { setSaveError(true); setBusy(false); pending.current = false }
  }
  const hintId = `${id}-hint`, errorId = `${id}-error`
  return <form ref={form} aria-label={labels.categoryInput} onSubmit={(event) => { event.preventDefault(); void save() }} className="space-y-3 border border-bd bg-elevated p-4">
    <label className="block text-sm">{labels.categoryInput}<input type="text" value={input} disabled={busy}
      onChange={(event) => { setInput(event.target.value); setValidationError(null) }} aria-invalid={!!validationError}
      aria-describedby={validationError ? `${hintId} ${errorId}` : hintId} className={profileInputClass} /></label>
    <p id={hintId} className="text-xs text-muted">{labels.categoryHint}</p>
    {validationError && <p id={errorId} role="alert" className="text-sm text-crimson-ink">{validationError}</p>}
    {saveError && <p id={`${id}-save-error`} role="alert" className="text-sm text-crimson-ink">{labels.saveFailed}</p>}
    <div className="flex flex-wrap gap-2">
      <button type="submit" disabled={busy} className={getButtonClassName({ disabled: busy })}>{busy ? labels.saving : labels.saveCategory}</button>
      <span role="status" className="sr-only">{busy ? labels.saving : ''}</span>
      <button type="button" disabled={busy} className={getButtonClassName({ variant: 'secondary', disabled: busy })} onClick={onClose}>{labels.cancel}</button>
    </div>
  </form>
}
