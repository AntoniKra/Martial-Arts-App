import { MultiChoiceChip } from '@/components/ui/MultiChoiceChip'
import { FormCloseConfirmation } from '@/components/FormCloseConfirmation'
import { ScreenHeader } from '@/components/ScreenHeader'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { useInvalidFieldFocus } from '@/components/ui/useInvalidFieldFocus'
import { EXERCISE_TYPES } from '@/domain/exercise/exercise'
import { DISCIPLINE_LABELS_PL } from '@/domain/discipline/disciplineLabels'
import type { DisciplineKey } from '@/domain/discipline/discipline.types'
import { getWorkoutBlockLabelPl, WORKOUT_BLOCK_TYPES } from '@/domain/workout/workoutBlockLabels'
import { validateExerciseDefinition, type ExerciseDefinition, type ExerciseDefinitionErrors } from './validateExerciseDefinition'
import { exerciseLabels as labels } from './exerciseLabels'

const inputClass = 'mt-1 block min-h-touch w-full border border-bd bg-input px-3 py-2 text-base text-ink'
const disciplines = Object.keys(DISCIPLINE_LABELS_PL) as DisciplineKey[]

export function ExerciseForm({ initial, existing = false, onSave, onCancel, fullScreen = false }: {
  initial: ExerciseDefinition; existing?: boolean; fullScreen?: boolean
  onSave: (value: ExerciseDefinition) => Promise<void>; onCancel: () => void
}) {
  const id = useId()
  const { form, requestInvalidFieldFocus } = useInvalidFieldFocus<HTMLFormElement>()
  const name = useRef<HTMLInputElement>(null)
  const busy = useRef(false)
  const [value, setValue] = useState(initial)
  const [errors, setErrors] = useState<ExerciseDefinitionErrors>({})
  const [saveError, setSaveError] = useState(false)
  const [saving, setSaving] = useState(false)
  useEffect(() => { name.current?.focus() }, [])
  const [confirmClose, setConfirmClose] = useState(false)
  function close() {
    if (JSON.stringify(value) !== JSON.stringify(initial)) setConfirmClose(true)
    else onCancel()
  }
  const configuration = value.defaultConfiguration
  function invalidProps(field: keyof ExerciseDefinitionErrors) {
    const error = errors[field]
    return { 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? `${id}-${error}` : undefined }
  }
  function numberField(field: keyof ExerciseDefinitionErrors, label: string, current: number, update: (number: number) => void) {
    return <label className="block text-sm font-semibold">{label}<input type="text" inputMode="numeric" value={Number.isNaN(current) ? '' : current}
      {...invalidProps(field)} onChange={(event) => update(/^\d+$/.test(event.target.value) ? Number(event.target.value) : Number.NaN)} className={inputClass} /></label>
  }
  function changeMode(mode: string) {
    setValue({ ...value, defaultConfiguration: mode === 'continuous' ? { mode: 'continuous', durationSeconds: 300 }
      : { mode: 'rounds', roundCount: 3, roundDurationSeconds: 180, restBetweenRoundsSeconds: 60 } })
    setErrors((current) => {
      const next = { ...current }
      delete next.durationSeconds
      delete next.roundCount
      delete next.roundDurationSeconds
      delete next.restBetweenRoundsSeconds
      return next
    })
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current) return
    const errors = validateExerciseDefinition(value)
    setSaveError(false)
    setErrors(errors)
    if (Object.keys(errors).length) { requestInvalidFieldFocus(); return }
    busy.current = true; setSaving(true)
    try { await onSave({ ...value, namePl: value.namePl.trim() }) }
    catch { setSaveError(true) }
    finally { busy.current = false; setSaving(false) }
  }
  const messages = [...new Set(Object.values(errors))]
  return <form ref={form} aria-label={existing ? labels.edit : labels.create} onSubmit={(event) => void submit(event)} noValidate className="space-y-4 border border-bd bg-surface p-4">
    <ScreenHeader headingLevel={fullScreen ? 1 : 2} title={existing ? labels.edit : labels.create} onBack={close} disabled={saving} />
    <fieldset disabled={saving} className="min-w-0 space-y-4">
      <label htmlFor={`${id}-name`} className="block text-sm font-semibold">{labels.name}</label>
      <input ref={name} id={`${id}-name`} value={value.namePl} maxLength={100} required className={inputClass} {...invalidProps('namePl')}
        onChange={(event) => setValue({ ...value, namePl: event.target.value })} />
      <label className="block text-sm font-semibold">{labels.type}<select disabled={existing} value={value.type} className={inputClass} {...invalidProps('type')}
        onChange={(event) => { const type = EXERCISE_TYPES.find((type) => type === event.target.value); if (type) setValue({ ...value, type }) }}>
        {EXERCISE_TYPES.map((type) => <option key={type} value={type}>{labels.types[type]}</option>)}
      </select></label>
      {existing && <p className="text-sm text-muted">{labels.identity}</p>}
      <fieldset className="min-w-0" {...invalidProps('disciplines')}><legend className="text-sm font-semibold">{labels.disciplines}</legend>
        <div className="flex flex-wrap gap-2">{disciplines.map((key) => <MultiChoiceChip key={key} {...invalidProps('disciplines')} checked={value.disciplines.includes(key)} onChange={(event) => setValue({ ...value,
            disciplines: event.target.checked ? [...value.disciplines, key] : value.disciplines.filter((entry) => entry !== key) })}>{DISCIPLINE_LABELS_PL[key]}</MultiChoiceChip>)}</div>
      </fieldset>
      <fieldset className="min-w-0" {...invalidProps('blockTypes')}><legend className="text-sm font-semibold">{labels.blocks}</legend>
        <div className="flex flex-wrap gap-2">{WORKOUT_BLOCK_TYPES.map((key) => <MultiChoiceChip key={key} {...invalidProps('blockTypes')} checked={value.blockTypes.includes(key)} onChange={(event) => setValue({ ...value,
            blockTypes: event.target.checked ? [...value.blockTypes, key] : value.blockTypes.filter((entry) => entry !== key) })}>{getWorkoutBlockLabelPl(key)}</MultiChoiceChip>)}</div>
      </fieldset>
      <fieldset className="min-w-0 space-y-3"><legend className="mb-2 text-sm font-semibold">{labels.defaults}</legend>
        <label className="block text-sm font-semibold">{labels.mode}<select value={configuration.mode} className={inputClass} onChange={(event) => changeMode(event.target.value)}>
          <option value="rounds">{labels.rounds}</option><option value="continuous">{labels.continuous}</option>
        </select></label>
        {configuration.mode === 'rounds' ? <>
          {numberField('roundCount', labels.roundCount, configuration.roundCount, (roundCount) => setValue({ ...value, defaultConfiguration: { ...configuration, roundCount } }))}
          {numberField('roundDurationSeconds', labels.work, configuration.roundDurationSeconds, (roundDurationSeconds) => setValue({ ...value, defaultConfiguration: { ...configuration, roundDurationSeconds } }))}
          {numberField('restBetweenRoundsSeconds', labels.rest, configuration.restBetweenRoundsSeconds, (restBetweenRoundsSeconds) => setValue({ ...value, defaultConfiguration: { ...configuration, restBetweenRoundsSeconds } }))}
        </> : numberField('durationSeconds', labels.duration, configuration.durationSeconds, (durationSeconds) => setValue({ ...value, defaultConfiguration: { ...configuration, durationSeconds } }))}
      </fieldset>
      {(messages.length > 0 || saveError) && <div role="alert" className="space-y-1 text-sm text-crimson-ink">
        {messages.map((message) => <p key={message} id={`${id}-${message}`}>{labels[message]}</p>)}
        {saveError && <p id={`${id}-save-error`}>{labels.error}</p>}
      </div>}
      <div className="flex flex-wrap gap-2"><Button type="submit" loading={saving}>{labels.save}</Button><Button type="button" variant="ghost" onClick={close}>{labels.cancel}</Button></div>
    </fieldset>
    {confirmClose && <FormCloseConfirmation onCancel={() => setConfirmClose(false)} onDiscard={onCancel} />}
  </form>
}
