import { MultiChoiceChip } from '@/components/ui/MultiChoiceChip'
import { ChoiceTile } from '@/components/ui/ChoiceTile'
import { DisciplinePicker } from '@/components/ui/DisciplinePicker'
import { RouteScreenHeader } from '@/components/ScreenHeader'
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import type { DisciplineKey } from '@/domain/discipline/discipline.types'
import type { FocusSkill } from '@/domain/focus-skill/focusSkill.types'
import { MANUAL_WORKOUT_PARTS, type ManualWorkoutSession, type WorkoutSession } from '@/domain/workout-session/workoutSession.types'
import { manualDraftParts } from '@/domain/workout-session/manualWorkoutParts'
import { MAX_MANUAL_SPARRING_ROUNDS } from '@/domain/workout-session/workoutSessionLimits'
import { changeManualParts, changeManualSparringRounds, countManualSparringRounds, createManualWorkoutDraft, findManualWorkoutDuplicate, latestManualWorkout,
  applyPreviousManualWorkout, manualFocusPlace, validateManualWorkout, MANUAL_SPARRING_INTENSITIES,
  type ManualWorkoutDraft, type ManualWorkoutErrors, type ManualWorkoutValues } from '@/domain/workout-session/manualWorkoutEntry'
import { calculateWorkoutDate } from '@/domain/workout-session/workoutSessionDefinitions'
import { calendarDaysBetween } from '@/domain/workout-session/rpeRecall'
import { shiftCalendarDate } from '@/domain/week-plan/weekCalendar'
import { DISCIPLINE_LABELS_PL } from '@/domain/discipline/disciplineLabels'
import { Button } from '@/components/ui/Button'
import { useInvalidFieldFocus } from '@/components/ui/useInvalidFieldFocus'
import { getButtonClassName } from '@/components/ui/buttonStyles'
import { UnsavedPlanChangesGuard } from '@/features/workout-builder/components/UnsavedPlanChangesGuard'
import { FeedbackIcon } from '@/features/workout-feedback/FeedbackIcon'
import { FocusCard } from '@/features/workout-feedback/FocusCard'
import { findPreviousAssessment } from '@/domain/focus-skill/previousAssessment'
import { workoutFeedbackLabels } from '@/features/workout-feedback/workoutFeedbackLabels'
import { WEEK_PLAN_CATEGORIES, categoryLabel } from '@/features/week-plan/weekPlanLabels'
import { workoutSessionName } from '@/features/workouts/utils/workoutSessionPresentation'
import { manualCategoryDescriptions, manualFocusErrorLabels, manualPartLabel, manualPartsLabel, manualWorkoutLabels as labels } from './manualWorkoutLabels'
import { LazyWellbeingWorkoutLine } from '@/features/wellbeing/LazyWellbeingWorkoutLine'
import { hasPerformanceObserver, reportPerformanceEvent } from '@/application/performance/performanceEvents'
import type { ClubWorkoutPrefill } from '@/domain/week-plan/clubWorkoutPrefill'
import { AddFocusSkill } from '@/features/focus-skills/AddFocusSkill'
import { ManualRpeScale } from './ManualRpeScale'
import './manualWorkoutForm.css'

const inputClass = 'mt-2 block min-h-touch w-full border border-bd bg-input p-3 text-base text-ink'
const groupClass = 'min-w-0 space-y-3 border-b border-bd pb-5'
const legendClass = 'mb-2 font-display text-base font-extrabold text-ink'
const durationPresets = [45, 60, 75, 90, 120]
const minMinutes = 1
const maxMinutes = 480
const noteLimit = 1000
const shortDate = new Intl.DateTimeFormat('pl-PL', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })

function reportSaveClick() {
  if (hasPerformanceObserver()) reportPerformanceEvent({ type: 'save-click', at: performance.now() })
}

function FieldError({ message, id }: { message?: string; id: string }) {
  return message ? <p id={id} role="alert" className="mt-2 text-sm text-crimson-ink">{message}</p> : null
}

function DuplicateDialog({ duplicate, onCancel, onConfirm }: {
  duplicate: WorkoutSession; onCancel: () => void; onConfirm: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const id = useId()
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
    cancel.current?.focus()
  }, [])
  function dismiss() {
    dialog.current?.close()
    onCancel()
  }
  return <dialog ref={dialog} aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`}
    onCancel={(event) => { event.preventDefault(); dismiss() }}
    className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-sm space-y-4 overflow-y-auto border border-bd bg-surface p-5 text-ink backdrop:bg-bg/80">
    <h2 id={`${id}-title`} className="font-display text-xl font-bold">{labels.duplicateTitle}</h2>
    <div id={`${id}-description`} className="space-y-3 text-sm leading-relaxed">
      <p>{labels.duplicate(workoutSessionName(duplicate))}</p><p className="text-muted">{labels.duplicateHint}</p>
    </div>
    <Button className="w-full" onClick={onConfirm}>{labels.confirmDuplicate}</Button>
    <button ref={cancel} type="button" className={getButtonClassName({ variant: 'secondary', className: 'w-full' })} onClick={dismiss}>{labels.returnToEntry}</button>
  </dialog>
}

export function ManualWorkoutForm({ original, sessions, skills, skillsStatus, onRetrySkills, onSave, returnTo, prefill, defaultDisciplineKey }: {
  prefill?: ClubWorkoutPrefill
  defaultDisciplineKey?: DisciplineKey | null
  original?: ManualWorkoutSession; sessions: readonly WorkoutSession[]; skills: readonly FocusSkill[]
  skillsStatus: 'loading' | 'ready' | 'error'; onRetrySkills: () => void
  onSave: (values: ManualWorkoutValues, skillsAvailable: boolean) => Promise<void>; returnTo: string
}) {
  const navigate = useNavigate()
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const today = calculateWorkoutDate(new Date().toISOString(), timezone)
  const yesterday = shiftCalendarDate(today, -1)
  const oldestDate = shiftCalendarDate(today, -7)
  const [initial, setInitial] = useState(() => {
    const latest = [...sessions].sort((a, b) => b.workoutDate.localeCompare(a.workoutDate)
      || (b.source === 'manual' ? b.createdAt : b.startedAt).localeCompare(a.source === 'manual' ? a.createdAt : a.startedAt))[0]
    const draft = createManualWorkoutDraft(today, defaultDisciplineKey ?? latest?.disciplineKey ?? '', original)
    return !original && prefill ? changeManualParts({ ...draft, workoutDate: prefill.workoutDate, disciplineKey: prefill.disciplineKey, durationMinutes: prefill.durationMinutes }, prefill.parts) : draft
  })
  const [draft, setDraft] = useState(initial)
  const [awaitingDefault, setAwaitingDefault] = useState(!original && !prefill && !defaultDisciplineKey)
  if (awaitingDefault && defaultDisciplineKey) {
    setAwaitingDefault(false)
    setInitial({ ...initial, disciplineKey: defaultDisciplineKey })
    setDraft({ ...draft, disciplineKey: defaultDisciplineKey })
  }
  const [customDate, setCustomDate] = useState(false)
  const [errors, setErrors] = useState<ManualWorkoutErrors>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [duplicate, setDuplicate] = useState<WorkoutSession | null>(null)
  const [copied, setCopied] = useState<Partial<Record<'disciplineKey' | 'durationMinutes' | 'parts', boolean>>>({})
  const [sparringAnnouncement, setSparringAnnouncement] = useState('')
  const sparringSection = useRef<HTMLElement>(null)
  const { form, requestInvalidFieldFocus } = useInvalidFieldFocus<HTMLFormElement>()
  const restoreSubmitFocus = useRef(false)
  const allowLeave = useRef(false)
  const busy = useRef(false)
  const id = useId()
  useLayoutEffect(() => {
    if (duplicate || !restoreSubmitFocus.current) return
    restoreSubmitFocus.current = false
    form.current?.querySelector<HTMLButtonElement>('button[type="submit"]')?.focus()
  }, [duplicate, form])
  const activeSkills = skills.filter((skill) => skill.archivedAt === null)
  const listedSkills = [...activeSkills, ...skills.filter((skill) => skill.archivedAt !== null && draft.focusRatings.some((rating) => rating.focusSkillId === skill.id))]
  const daysAgo = calendarDaysBetween(draft.workoutDate, today)
  const isOtherDate = customDate || (draft.workoutDate !== today && draft.workoutDate !== yesterday)
  const previous = latestManualWorkout(sessions)
  const minutes = draft.durationMinutes === '' ? null : Number(draft.durationMinutes)
  const totalSparringRounds = countManualSparringRounds(draft.sparringRounds)
  const hasUnknownSparringRounds = Object.values(draft.sparringRounds).includes(null)
  function set<K extends keyof ManualWorkoutDraft>(key: K, value: ManualWorkoutDraft[K]) {
    if (key === 'disciplineKey') setAwaitingDefault(false)
    setDraft((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
    setCopied((current) => ({ ...current, [key]: false }))
  }
  const copiedLabel = (key: keyof typeof copied) => copied[key] ? <span className="ml-2 text-xs font-normal text-muted">{labels.copied}</span> : null
  const errorId = (key: string) => `${id}-${key}-error`
  const invalidProps = (key: keyof ManualWorkoutDraft) => ({ 'aria-invalid': !!errors[key], 'aria-describedby': errors[key] ? errorId(key) : undefined })
  function stepDuration(step: -5 | 5) {
    const next = minutes === null ? 60 : Math.min(maxMinutes, Math.max(minMinutes, minutes + step))
    set('durationMinutes', String(next))
  }

  async function save(confirmDuplicate = false) {
    if (busy.current) return
    if (!original) reportSaveClick()
    const available = skillsStatus === 'ready'
    const result = validateManualWorkout({ ...draft, focusRatings: available ? draft.focusRatings : original?.focusRatings ?? [] },
      calculateWorkoutDate(new Date().toISOString(), timezone), original?.workoutDate, original)
    if (!result.ok) {
      setErrors(result.errors)
      requestInvalidFieldFocus()
      return
    }
    const found = findManualWorkoutDuplicate(result.values, sessions, original)
    setErrors({})
    if (found && !confirmDuplicate) { setDuplicate(found); return }
    setDuplicate(null); setSaveError(false); setSaving(true); busy.current = true
    try {
      await onSave(result.values, available)
      allowLeave.current = true
      await navigate(returnTo)
    } catch { setSaveError(true) } finally { busy.current = false; setSaving(false) }
  }
  function submit(event: FormEvent) { event.preventDefault(); void save() }
  return <UnsavedPlanChangesGuard isDirty={JSON.stringify(draft) !== JSON.stringify(initial)} allowLeaveRef={allowLeave} description={labels.discard}>
    <div className="mx-auto w-full max-w-xl space-y-6 px-4 py-5">
      <RouteScreenHeader title={original ? labels.editTitle : labels.title} fallback={returnTo} disabled={saving} />
      <form ref={form} onSubmit={submit} noValidate aria-label={labels.title} className="space-y-6">
        <fieldset disabled={saving} className="min-w-0 space-y-5">
          {!original && previous && <div className="manual-control-card space-y-2 text-sm">
            <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="font-display text-xs font-extrabold tracking-wide text-ember-ink uppercase">{labels.previous}</p>
              <p className="mt-1">{DISCIPLINE_LABELS_PL[previous.disciplineKey]} · {previous.durationSeconds / 60} {labels.minuteUnit} · {previous.parts ? manualPartsLabel(previous.parts).toLocaleLowerCase('pl') : categoryLabel(previous.category)}</p></div>
            <Button variant="secondary" onClick={() => {
              setAwaitingDefault(false)
              setDraft((current) => applyPreviousManualWorkout(current, previous))
              setCopied({ disciplineKey: true, durationMinutes: true, parts: manualDraftParts(previous).length > 0 }); setErrors({})
              const hasSparring = manualDraftParts(previous).includes('sparring')
              setSparringAnnouncement(hasSparring ? labels.sparringOpened : '')
              if (hasSparring && !draft.parts.includes('sparring')) requestAnimationFrame(() => sparringSection.current?.focus())
            }}>{labels.usePrevious}</Button></div>
            {!previous.parts && previous.category === 'mixed' && <p className="text-muted">{labels.legacyPartsHint}</p>}
          </div>}
          <fieldset className={groupClass} {...invalidProps('workoutDate')}>
            <legend className={legendClass}>{labels.date}</legend>
            <div role="radiogroup" aria-label={labels.chooseDate} className="grid grid-cols-3 gap-2">
              {[[today, labels.today], [yesterday, labels.yesterday]].map(([date, label]) => <ChoiceTile key={date} name={`${id}-date-mode`} value={date}
                checked={!isOtherDate && draft.workoutDate === date} ariaLabel={label} className="manual-date-tile"
                onChange={() => { setCustomDate(false); set('workoutDate', date) }}>
                <span>{label}</span><span aria-hidden="true" className="font-sans text-[11px] font-medium tabular-nums text-muted normal-case">{shortDate.format(new Date(date))}</span>
              </ChoiceTile>)}
              <ChoiceTile name={`${id}-date-mode`} value="other" checked={isOtherDate} className="manual-date-tile" onChange={() => setCustomDate(true)}>
                {labels.otherDate}
              </ChoiceTile>
            </div>
            {isOtherDate && <label className="manual-control-card flex items-center gap-3 text-sm font-semibold">
              {labels.date}<input type="date" min={original && original.workoutDate < oldestDate ? original.workoutDate : oldestDate} max={today} value={draft.workoutDate}
                {...invalidProps('workoutDate')} onChange={(event) => set('workoutDate', event.target.value)} className="min-h-touch min-w-0 flex-1 border border-bd bg-input px-2 text-base font-normal text-ink" />
            </label>}
            <FieldError message={errors.workoutDate} id={errorId('workoutDate')} />
          </fieldset>
          <fieldset className={groupClass} {...invalidProps('disciplineKey')} tabIndex={errors.disciplineKey ? -1 : undefined}>
            <legend className={legendClass}>{labels.discipline}{copiedLabel('disciplineKey')}</legend>
            <DisciplinePicker label={labels.discipline} value={draft.disciplineKey || null} onChange={(value) => set('disciplineKey', value)} />
            <FieldError message={errors.disciplineKey} id={errorId('disciplineKey')} />
          </fieldset>
          <fieldset aria-label={labels.category} className={groupClass} {...invalidProps('parts')} tabIndex={errors.parts ? -1 : undefined}>
            <legend className={legendClass}>{labels.category}{copiedLabel('parts')}</legend>
            <div className="flex items-start justify-between gap-2"><p className="text-sm text-muted">{labels.partsHint}</p>
              {draft.parts.length > 0 && <span className="manual-badge shrink-0">{labels.selectedParts(draft.parts.length)}</span>}
            </div>
            {original && !original.parts && original.category === 'mixed' && <p className="text-sm text-muted">{labels.legacyPartsHint}</p>}
            <div className="grid grid-cols-2 gap-2">{MANUAL_WORKOUT_PARTS.map((part) => <MultiChoiceChip key={part} checked={draft.parts.includes(part)} className="manual-part-tile" aria-controls={part === 'sparring' ? `${id}-sparring` : undefined}
                onChange={() => {
                  const selected = !draft.parts.includes(part)
                  setDraft((current) => changeManualParts(current, selected ? [...current.parts, part] : current.parts.filter((value) => value !== part), original))
                  setCopied((current) => ({ ...current, parts: false })); setErrors({})
                  if (part === 'sparring') {
                    setSparringAnnouncement(selected ? labels.sparringOpened : labels.sparringClosed)
                    if (selected) requestAnimationFrame(() => sparringSection.current?.focus())
                  }
                }}>
              <span className="manual-part-name">{manualPartLabel(part)}</span><span className="manual-part-description">{manualCategoryDescriptions[part]}</span>
            </MultiChoiceChip>)}</div><FieldError message={errors.parts} id={errorId('parts')} />
          </fieldset>
          <fieldset className={groupClass} {...invalidProps('durationMinutes')} tabIndex={errors.durationMinutes ? -1 : undefined}>
            <legend className={legendClass}>{labels.duration}{copiedLabel('durationMinutes')}</legend>
            <div className="manual-control-card space-y-3">
              <div className="grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2 sm:grid-cols-[56px_minmax(0,1fr)_56px]">
                <button type="button" aria-label={labels.decreaseDuration} disabled={minutes !== null && minutes <= minMinutes}
                  className="manual-step-button motion-press" onClick={() => stepDuration(-5)}>−5</button>
                <div className="min-w-0 text-center">
                  <div className="inline-flex items-baseline gap-1 border-b-2 border-ember px-1">
                    <input type="number" min={minMinutes} max={maxMinutes} step={1} inputMode="numeric" aria-label={labels.minutes} placeholder="—"
                      value={draft.durationMinutes} onChange={(event) => set('durationMinutes', event.target.value)} {...invalidProps('durationMinutes')} className="manual-duration-input" />
                    <span aria-hidden="true" className="font-display text-xs font-extrabold tracking-wide text-muted uppercase">{labels.minuteUnit}</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-tight text-muted">{labels.durationHint}</p>
                </div>
                <button type="button" aria-label={labels.increaseDuration} disabled={minutes !== null && minutes >= maxMinutes}
                  className="manual-step-button motion-press" onClick={() => stepDuration(5)}>+5</button>
              </div>
              <div role="group" aria-label={labels.durationPresets} className="grid grid-cols-5 gap-1.5">
                {durationPresets.map((preset) => <button key={preset} type="button" aria-label={labels.durationPreset(preset)} aria-pressed={minutes === preset}
                  className="manual-duration-preset motion-press" onClick={() => set('durationMinutes', String(preset))}>
                  <span>{preset}</span>{' '}<span className="font-sans text-[10px] font-medium text-muted">{labels.minuteUnit}</span>
                </button>)}
              </div>
            </div>
            <FieldError message={errors.durationMinutes} id={errorId('durationMinutes')} />
          </fieldset>
          <fieldset className={groupClass} {...invalidProps('rpe')} tabIndex={errors.rpe ? -1 : undefined}>
            <legend className={legendClass}>{labels.rpe}</legend><div className="flex items-start justify-between gap-2"><p className="text-sm text-muted">{labels.rpeHint}</p><span className="shrink-0 text-xs text-muted">{labels.rpeRange}</span></div>
            <ManualRpeScale value={draft.rpe} onChange={(value) => set('rpe', value)} disabled={saving} />
            <LazyWellbeingWorkoutLine date={draft.workoutDate} variant="form" />
            {daysAgo >= 3 && <div role="note" className="manual-control-card manual-recall flex items-start gap-2.5">
              <FeedbackIcon kind="clock" className="mt-0.5 shrink-0 text-ember-ink" />
              <div><p className="font-display text-sm font-extrabold text-ember-ink">{labels.recallTitle(daysAgo)}</p><p className="mt-1 text-xs leading-relaxed text-muted">{labels.recall(daysAgo)}</p></div>
            </div>}
            <FieldError message={errors.rpe} id={errorId('rpe')} />
          </fieldset>
          <p className="sr-only" role="status">{sparringAnnouncement}</p>
          <section aria-labelledby={`${id}-focus`} {...invalidProps('focusRatings')} className={groupClass}>
            <div className="flex items-baseline justify-between gap-2"><h2 id={`${id}-focus`} className={legendClass}>{labels.focus}</h2><span className="text-xs text-muted">{labels.optional}</span></div>
            <p className="text-sm text-muted">{labels.focusHint}</p>
            {skillsStatus === 'loading' ? <p role="status" className="text-sm text-muted">{labels.skillsLoading}</p>
              : skillsStatus === 'error' ? <div className="space-y-2"><p role="alert" className="text-sm text-muted">{labels.skillsError}</p><Button variant="secondary" onClick={onRetrySkills}>{labels.retry}</Button></div>
                : <>
                  {!listedSkills.length && !draft.focusRatings.length && <p className="text-sm text-muted">{labels.noSkills}</p>}
                  {listedSkills.map((skill) => {
                    const selected = draft.focusRatings.some((rating) => rating.focusSkillId === skill.id)
                    const repeated = errors[`focus-${skill.id}`] === 'duplicate'
                    return <MultiChoiceChip key={skill.id} checked={selected} disabled={!selected && draft.focusRatings.length >= 3} className="manual-skill-tile"
                        aria-invalid={repeated || undefined} aria-describedby={repeated ? errorId(`focus-${skill.id}`) : undefined}
                        onChange={() => set('focusRatings', selected ? draft.focusRatings.filter((rating) => rating.focusSkillId !== skill.id)
                          : [...draft.focusRatings, { workoutItemId: null, focusSkillId: skill.id, skillNameSnapshot: skill.name,
                            criterionSnapshot: skill.criterion, blockType: manualFocusPlace(draft.category), assessment: null, correction: null, previousCorrectionCheck: null }])}>{skill.name}</MultiChoiceChip>
                  })}
                  {draft.focusRatings.map((rating, index) => {
                    const errorCode = errors[`focus-${rating.focusSkillId}`]
                    const error = errorCode ? manualFocusErrorLabels[errorCode] : undefined
                    const correctionInvalid = errorCode === 'invalidCorrection'
                    const firstRating = draft.focusRatings.findIndex((entry) => entry.focusSkillId === rating.focusSkillId) === index
                    const focusErrorId = errorId(firstRating ? `focus-${rating.focusSkillId}` : `repeat-focus-${index}-${rating.focusSkillId}`)
                    return <div key={firstRating ? rating.focusSkillId : `${rating.focusSkillId}-${index}`}>
                      <FocusCard session={{ id: original?.id ?? 'new-manual-entry', workoutDate: draft.workoutDate }} rating={rating} skills={skills} first
                        previousAssessment={findPreviousAssessment({ id: original?.id ?? 'new-manual-entry', workoutDate: draft.workoutDate, createdAt: original?.createdAt }, rating.focusSkillId, rating.criterionSnapshot, sessions)}
                        correctionLabel={labels.newCorrection} error={correctionInvalid ? error : undefined}
                        assessmentErrorId={errorCode === 'missingAssessment' ? focusErrorId : undefined}
                        onChange={(value) => { set('focusRatings', draft.focusRatings.map((current) => current.focusSkillId === value.focusSkillId ? value : current)); setErrors({}) }}>
                        {(original?.focusRatings.some((saved) => saved.focusSkillId === rating.focusSkillId) || draft.category === 'mixed' || draft.category === 'conditioning') && <label className="block text-sm font-semibold">
                          {labels.place}<select value={rating.blockType ?? ''} aria-invalid={errorCode === 'missingPlace' || undefined}
                            aria-describedby={errorCode === 'missingPlace' ? focusErrorId : undefined} onChange={(event) => {
                            const blockType = WEEK_PLAN_CATEGORIES.find((value) => value !== 'mixed' && value === event.target.value)
                            set('focusRatings', draft.focusRatings.map((value) => value.focusSkillId === rating.focusSkillId ? { ...value, blockType: blockType && blockType !== 'mixed' ? blockType : null } : value))
                            setErrors({})
                          }} className={inputClass}>
                            <option value="">{labels.choosePlace}</option>{WEEK_PLAN_CATEGORIES.filter((value) => value !== 'mixed').map((value) => <option key={value} value={value}>{categoryLabel(value)}</option>)}
                          </select>
                        </label>}
                      </FocusCard>
                      {!correctionInvalid && (errorCode !== 'duplicate' || firstRating) && <FieldError message={error} id={focusErrorId} />}
                    </div>
                  })}
                  <div className="flex justify-center"><AddFocusSkill label={labels.addFocus} /></div>
                </>}
            <FieldError message={errors.focusRatings} id={errorId('focusRatings')} />
          </section>
          <section id={`${id}-sparring`} ref={sparringSection} tabIndex={-1} hidden={!draft.parts.includes('sparring')} aria-label={labels.sparring} className={groupClass}>
            {draft.parts.includes('sparring') && <>
              <div role="group" aria-labelledby={`${id}-sparring-title`} {...invalidProps('sparringRounds')}
                tabIndex={errors.sparringRounds ? -1 : undefined} className="manual-control-card space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id={`${id}-sparring-title`} aria-label={labels.sparring} className="font-display text-xs font-extrabold tracking-wide text-crimson-ink uppercase">{labels.sparringTitle}</h2>
                  {!hasUnknownSparringRounds && <span className={`manual-badge tabular-nums ${totalSparringRounds > 0 ? 'manual-badge-accent' : ''}`}>
                    {totalSparringRounds > 0 ? labels.rounds(totalSparringRounds) : labels.sparringMinimum}
                  </span>}
                </div>
                <div className="space-y-2">{MANUAL_SPARRING_INTENSITIES.map((intensity) => {
                  const rounds = draft.sparringRounds[intensity]
                  const name = labels.sparringIntensities[intensity]
                  const count = rounds === null ? labels.unknownRounds : labels.sparringRoundCount(rounds)
                  const { description } = workoutFeedbackLabels.sparringOptions[intensity]
                  return <div key={intensity} className={`manual-sparring-row${rounds && rounds > 0 ? ' is-active' : ''}`}>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5"><p className="font-display text-xs font-extrabold tracking-wide text-ink uppercase">{name}</p>
                        {rounds !== null && rounds > 0 && <span className="manual-badge manual-badge-ember tabular-nums">{labels.rounds(rounds)}</span>}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted first-letter:uppercase">{description}.</p>
                      {rounds === null && <p className="mt-1 text-xs text-muted">{labels.unknownRounds}</p>}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button type="button" aria-label={labels.removeSparringRound(name, count)} className="manual-step-button motion-press size-11"
                        disabled={rounds === null || rounds === 0} onClick={() => set('sparringRounds', changeManualSparringRounds(draft.sparringRounds, intensity, -1))}>−</button>
                      <span className="w-7 text-center font-display text-xl font-extrabold tabular-nums">{rounds ?? '—'}</span>
                      <button type="button" aria-label={labels.addSparringRound(name, count)} className="manual-step-button motion-press size-11"
                        disabled={rounds === MAX_MANUAL_SPARRING_ROUNDS} onClick={() => set('sparringRounds', changeManualSparringRounds(draft.sparringRounds, intensity, 1))}>+</button>
                    </div>
                  </div>
                })}</div>
                <div className="space-y-1 border-t border-[var(--app-border-faint)] pt-2 text-xs">
                  <p role="status" className="font-semibold tabular-nums">{labels.totalSparringRounds(hasUnknownSparringRounds ? null : totalSparringRounds)}</p>
                  {!hasUnknownSparringRounds && totalSparringRounds === 0 && <p className="text-muted">{labels.sparringHint}</p>}
                </div>
              </div>
              <FieldError message={errors.sparringRounds} id={errorId('sparringRounds')} />
            </>}
          </section>
          <div>
            <div className="flex items-baseline justify-between gap-2"><label htmlFor={`${id}-note`} className={legendClass}>{labels.note}</label><span className="text-xs text-muted">{labels.optional}</span></div>
            <textarea id={`${id}-note`} rows={3} maxLength={noteLimit} value={draft.note} placeholder={labels.notePlaceholder}
              {...invalidProps('note')} onChange={(event) => set('note', event.target.value)} className={`${inputClass} mt-0 resize-y rounded-sm font-normal placeholder:text-muted`} />
            <div className="mt-2 flex justify-between gap-2 text-xs text-muted"><span>{labels.notePrivacy}</span><span className="shrink-0 tabular-nums">{draft.note.length} / {noteLimit}</span></div>
            <FieldError message={errors.note} id={errorId('note')} />
          </div>
        </fieldset>
        {saveError && <p role="alert" className="text-sm text-crimson-ink">{labels.saveError}</p>}
        <Button type="submit" loading={saving} size="lg" className="w-full">{labels.save}</Button>
        <Button variant="ghost" disabled={saving} className="w-full" onClick={() => { void navigate(returnTo) }}>{labels.cancel}</Button>
      </form>
    </div>
    {duplicate && <DuplicateDialog duplicate={duplicate} onCancel={() => { restoreSubmitFocus.current = true; setDuplicate(null) }} onConfirm={() => { void save(true) }} />}
  </UnsavedPlanChangesGuard>
}
