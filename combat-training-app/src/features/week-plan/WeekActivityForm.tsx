import { Switch } from '@/components/ui/Switch'
import { MultiChoiceChip } from '@/components/ui/MultiChoiceChip'
import { DisciplinePicker } from '@/components/ui/DisciplinePicker'
import { useId, useRef, useState } from 'react'
import type { WeekActivity, Weekday } from '@/domain/week-plan/weekPlan.types'
import type { WorkoutPlan } from '@/domain/workout/workout.types'
import { MANUAL_WORKOUT_PARTS } from '@/domain/workout-session/workoutSession.types'
import { manualPartLabel } from '@/features/manual-workout/manualWorkoutLabels'
import { getButtonClassName } from '@/components/ui/buttonStyles'
import { WEEK_PLAN_CATEGORIES, categoryLabel } from './weekPlanLabels'
import { weekdays } from '@/domain/week-plan/weekdayLabels'
import { scheduleLabels as labels } from './scheduleLabels'
import { createWeekActivities, validateWeekActivity, type WeekActivityDraft, type WeekActivityField } from './validateWeekActivity'
import './weekActivityForm.css'

const input = 'min-h-touch w-full min-w-0 rounded-[2px] border border-bd bg-input px-3 text-base text-ink aria-invalid:border-crimson-ink'
const legend = 'mb-2 text-[11px] font-bold uppercase tracking-wider text-muted'

function FieldError({ message, id }: { message?: string; id: string }) {
  return message ? <p id={id} role="alert" className="mt-1 text-sm text-crimson-ink">{message}</p> : null
}

export function WeekActivityForm({ initial, defaultDay, recurring, plans, onSave }: {
  initial?: WeekActivity; defaultDay: Weekday | null; recurring: boolean; plans: readonly WorkoutPlan[]
  onSave: (items: WeekActivity[], repeat: boolean) => Promise<void>; onCancel: () => void
}) {
  const id = useId()
  const form = useRef<HTMLFormElement>(null)
  const planDescriptionId = `${id}-plan-description`
  const [draft, setDraft] = useState<WeekActivityDraft>(() => ({
    kind: initial?.kind ?? (defaultDay === null ? 'own' : 'club'),
    days: initial?.day !== undefined && initial.day !== null ? [initial.day] : defaultDay === null ? [] : [defaultDay],
    anyDay: defaultDay === null, disciplineKey: initial?.kind === 'club' ? initial.disciplineKey : 'boxing',
    startTime: initial?.kind === 'club' ? initial.startTime : '', endTime: initial?.kind === 'club' ? initial.endTime : '',
    parts: initial?.kind === 'club' ? initial.parts : [], clubName: initial?.kind === 'club' ? initial.clubName ?? '' : '',
    category: initial?.kind === 'own' ? initial.category : 'bag',
    workoutPlanId: initial?.kind === 'own' ? initial.workoutPlanId : null,
    planNameSnapshot: initial?.kind === 'own' ? initial.planNameSnapshot : null,
  }))
  const [repeat, setRepeat] = useState(false)
  const [attemptedSave, setAttemptedSave] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [saving, setSaving] = useState(false)
  const errors = attemptedSave ? validateWeekActivity(draft) : {}
  const fieldId = (field: WeekActivityField) => `${id}-${field}`
  const errorId = (field: WeekActivityField) => `${fieldId(field)}-error`
  const invalidProps = (field: WeekActivityField, descriptionId?: string) => ({
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': [errors[field] ? errorId(field) : undefined, descriptionId].filter(Boolean).join(' ') || undefined,
  })

  function set<K extends keyof WeekActivityDraft>(key: K, value: WeekActivityDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
    setSaveError(false)
  }
  return <form ref={form} noValidate aria-label={labels.form} className="flex flex-col gap-2.5 pb-[env(safe-area-inset-bottom,0px)]" onSubmit={(event) => {
    event.preventDefault()
    if (saving) return
    setAttemptedSave(true)
    setSaveError(false)
    if (Object.keys(validateWeekActivity(draft)).length) {
      requestAnimationFrame(() => {
        const invalid = form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
        const control = invalid?.querySelector<HTMLInputElement>('input') ?? invalid
        control?.focus()
      })
      return
    }
    const items = createWeekActivities(draft, () => initial?.id ?? crypto.randomUUID())
    setSaving(true)
    void onSave(items, repeat).catch(() => setSaveError(true)).finally(() => setSaving(false))
  }}>
    <fieldset disabled={saving} className="contents">
      <div className="grid grid-cols-2 border border-bd" role="group" aria-label={labels.activityKind}>
        {(['club', 'own'] as const).map((kind) => <button key={kind} type="button" aria-pressed={draft.kind === kind}
          className={`min-h-touch px-2 text-[13px] font-semibold ${draft.kind === kind ? 'bg-elevated shadow-[inset_0_-2px_0_var(--app-crimson)]' : 'text-muted'}`}
          onClick={() => set('kind', kind)}>{labels[kind]}</button>)}
      </div>
      {defaultDay === null && draft.kind === 'club' && <div>
        <label htmlFor={fieldId('days')} className="block text-sm">{labels.days}</label>
        <select id={fieldId('days')} className={input} required {...invalidProps('days')} value={draft.days[0] ?? ''} onChange={(event) => {
          const day = weekdays.find(({ day }) => String(day) === event.target.value)?.day
          set('days', day === undefined ? [] : [day])
        }}><option value="">{labels.selectDay}</option>{weekdays.map(({ day, name }) => <option key={day} value={day}>{name}</option>)}</select>
        <FieldError message={errors.days} id={errorId('days')} />
      </div>}
      {draft.kind === 'club' && <fieldset className="aria-invalid:outline aria-invalid:outline-crimson-ink" {...invalidProps('disciplineKey')}>
        <legend className={legend}>{labels.discipline}</legend>
        <DisciplinePicker label={labels.discipline} value={draft.disciplineKey || null} onChange={(value) => set('disciplineKey', value)} />
        <FieldError message={errors.disciplineKey} id={errorId('disciplineKey')} />
      </fieldset>}
      {draft.kind === 'own' && <>
        <label className="space-y-1 text-sm">{labels.category}<select className={input} value={draft.category} onChange={(event) => {
          const category = WEEK_PLAN_CATEGORIES.find((category) => category === event.target.value)
          if (category) set('category', category)
        }}>{WEEK_PLAN_CATEGORIES.map((category) => <option key={category} value={category}>{categoryLabel(category)}</option>)}</select></label>
        <label className="space-y-1 text-sm">{labels.linkedPlan}<select className={input} {...invalidProps('workoutPlanId', planDescriptionId)} value={draft.workoutPlanId ?? ''} onChange={(event) => {
          const plan = plans.find((plan) => plan.id === event.target.value)
          setDraft((current) => ({ ...current, workoutPlanId: plan?.id ?? null, planNameSnapshot: plan?.nameSnapshot ?? null }))
          setSaveError(false)
        }}><option value="">{labels.noPlan}</option>{draft.workoutPlanId && !plans.some((plan) => plan.id === draft.workoutPlanId) && <option value={draft.workoutPlanId}>{draft.planNameSnapshot}</option>}
          {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.nameSnapshot}</option>)}</select></label>
        <FieldError message={errors.workoutPlanId} id={errorId('workoutPlanId')} />
        <p id={planDescriptionId} className="break-words text-[13px] text-muted">{draft.planNameSnapshot ? `${labels.savedName}: ${draft.planNameSnapshot}` : labels.noPlan}</p>
      </>}
      {draft.kind === 'club' && <>
        <div className="grid min-w-0 grid-cols-2 gap-2">
          {(['startTime', 'endTime'] as const).map((field) => <div key={field} className="min-w-0">
            <label htmlFor={fieldId(field)} className="mb-1 block text-sm text-muted">{field === 'startTime' ? labels.from : labels.to}</label>
            <div className="relative">
              <input type="time" id={fieldId(field)} required value={draft[field]} data-empty={draft[field] === ''}
                className={`week-activity-time peer block appearance-none ${input}`} {...invalidProps(field)}
                onChange={(event) => set(field, event.target.value)} />
              {!draft[field] && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-base text-muted peer-focus:hidden">{labels.timePlaceholder}</span>}
            </div>
            <FieldError message={errors[field]} id={errorId(field)} />
          </div>)}
        </div>
        <fieldset><legend className={legend}>{labels.parts} {labels.optional}</legend>
          <div className="flex flex-wrap gap-1.5">{MANUAL_WORKOUT_PARTS.map((part) => <MultiChoiceChip as="button" key={part} aria-pressed={draft.parts.includes(part)} onClick={() => set('parts', draft.parts.includes(part) ? draft.parts.filter((entry) => entry !== part) : [...draft.parts, part])}>{manualPartLabel(part)}</MultiChoiceChip>)}</div>
        </fieldset>
        <div>
          <label className="space-y-1 text-sm text-muted">{labels.clubName} {labels.optional}<input type="text" maxLength={100} value={draft.clubName} placeholder={labels.clubPlaceholder} className={input} {...invalidProps('clubName')} onChange={(event) => set('clubName', event.target.value)} /></label>
          <FieldError message={errors.clubName} id={errorId('clubName')} />
        </div>
      </>}
      {!recurring && <Switch checked={repeat} onChange={(event) => setRepeat(event.target.checked)} description={labels.repeatHint} className="border-t border-bd pt-2.5">{labels.repeat}</Switch>}
    </fieldset>
    {saveError && <p role="alert" className="text-sm text-crimson-ink">{labels.failed}</p>}
    <button type="submit" disabled={saving} className={getButtonClassName({ disabled: saving, className: 'min-h-[52px] w-full tracking-wider' })}>{labels.save}</button>
  </form>
}
