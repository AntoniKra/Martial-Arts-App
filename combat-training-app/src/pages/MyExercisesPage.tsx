import { useId, useMemo, useRef, useState } from 'react'
import { RouteScreenHeader } from '@/components/ScreenHeader'
import { useWorkoutData } from '@/application/workoutDataContext'
import { workoutDataLabels } from '@/application/workoutDataLabels'
import { routes } from '@/app/routes'
import { Button } from '@/components/ui/Button'
import { ChoiceTile } from '@/components/ui/ChoiceTile'
import { CollapsibleCard } from '@/components/ui/CollapsibleCard'
import { SearchIcon } from '@/components/ui/SearchIcon'
import type { DisciplineKey } from '@/domain/discipline/discipline.types'
import { DISCIPLINE_LABELS_PL } from '@/domain/discipline/disciplineLabels'
import { exerciseIsReferenced, selectExerciseSections, type PersonalExercise } from '@/domain/exercise/exercise'
import { summarizeExerciseRatings } from '@/domain/exercise/exerciseRatingSummary'
import { ExerciseDeleteDialog } from '@/features/exercises/ExerciseDeleteDialog'
import { ExerciseForm } from '@/features/exercises/ExerciseForm'
import { MyExerciseCard } from '@/features/exercises/MyExerciseCard'
import { exerciseLabels as labels } from '@/features/exercises/exerciseLabels'
import { filterMyExercises } from '@/features/exercises/myExerciseList'
import type { ExerciseDefinition } from '@/features/exercises/validateExerciseDefinition'
import '@/features/exercises/myExercises.css'

const initial: ExerciseDefinition = { namePl: '', type: 'drill', disciplines: ['boxing'], blockTypes: ['technique'],
  defaultConfiguration: { mode: 'rounds', roundCount: 3, roundDurationSeconds: 180, restBetweenRoundsSeconds: 60 } }
const disciplines = Object.keys(DISCIPLINE_LABELS_PL) as DisciplineKey[]

export function Component() {
  const { exercises, plans, sessions, focusSkills, exerciseRepository, retryExercises } = useWorkoutData()
  const [editor, setEditor] = useState<{ exercise: PersonalExercise | null; initial: ExerciseDefinition } | null>(null)
  const [query, setQuery] = useState('')
  const [discipline, setDiscipline] = useState<DisciplineKey | null>(null)
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const inFlight = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const filterId = useId()
  const ready = exercises.status === 'ready' && exercises.invalidDocumentIds.length === 0
  const actionsDisabled = !ready || busy
  const referencesReady = plans.status === 'ready' && sessions.status === 'ready' && focusSkills.status === 'ready'
    && plans.invalidDocumentIds.length === 0 && sessions.invalidDocumentIds.length === 0 && focusSkills.invalidDocumentIds.length === 0
  const historyReady = sessions.status === 'ready' && sessions.complete && sessions.invalidDocumentIds.length === 0
  const ratings = useMemo(() => historyReady ? summarizeExerciseRatings(sessions.items) : undefined, [historyReady, sessions.items])
  const filtered = filterMyExercises(exercises.items, query, discipline)
  const { all: active } = selectExerciseSections(filtered)
  const activeCount = exercises.items.filter((exercise) => exercise.archivedAt === null).length
  const archived = filtered.filter((exercise) => exercise.archivedAt !== null)
    .sort((a, b) => a.namePl.localeCompare(b.namePl, 'pl'))
  const confirmExercise = archived.find((exercise) => exercise.id === confirmId)

  function focusHeading() { requestAnimationFrame(() => heading.current?.focus()) }
  function closeEditor() { setEditor(null); focusHeading() }
  function isReferenced(exercise: PersonalExercise) {
    return !referencesReady || exerciseIsReferenced(exercise.id, plans.items, sessions.items, focusSkills.items)
  }
  function clearFilters() {
    setQuery('')
    setDiscipline(null)
    search.current?.focus()
  }
  async function action(run: () => Promise<void>) {
    if (inFlight.current) return
    inFlight.current = true; setBusy(true); setError(false)
    try { await run(); setConfirmId(null) } catch { setError(true) } finally { inFlight.current = false; setBusy(false) }
  }
  async function save(value: ExerciseDefinition) {
    const now = new Date().toISOString()
    const exercise: PersonalExercise = editor?.exercise ? { ...editor.exercise, ...value, updatedAt: now }
      : { ...value, id: crypto.randomUUID(), archivedAt: null, favorite: false, lastUsedAt: null, createdAt: now, updatedAt: now }
    await exerciseRepository.save(exercise)
    closeEditor()
  }
  function card(exercise: PersonalExercise) {
    const isArchived = exercise.archivedAt !== null
    const referenced = isArchived && isReferenced(exercise)
    const copy = { label: labels.newFrom, run: () => setEditor({ exercise: null, initial: exercise }) }
    const changeArchive = {
      label: isArchived ? labels.restore : labels.archive,
      run: () => void action(() => {
        const now = new Date().toISOString()
        return exerciseRepository.setArchived(exercise.id, isArchived ? null : now, now)
      }),
    }
    const actions = isArchived ? [changeArchive, copy] : [
      { label: labels.edit, run: () => setEditor({ exercise, initial: exercise }) }, copy, changeArchive,
    ]
    const remove = { label: labels.remove, danger: true, disabled: exercises.fromCache, run: () => { setError(false); setConfirmId(exercise.id) } }
    return <MyExerciseCard key={exercise.id} exercise={exercise} disabled={actionsDisabled} pending={exercises.pendingIds.has(exercise.id)}
      referenced={referenced} ratingSummary={ratings?.get(exercise.id)} actions={isArchived && !referenced ? [...actions, remove] : actions} />
  }

  return <div className={editor ? 'space-y-5 px-4 py-6 md:px-0' : 'mx-auto w-full max-w-2xl space-y-3 px-4 pt-3 pb-6 md:px-0'}>
    {!editor && <RouteScreenHeader title={labels.title} fallback={routes.workouts} headingRef={heading} />}
    {exercises.status === 'loading' && <p role="status">{labels.loading}</p>}
    {exercises.status === 'error' && <p role="alert">{labels.loadError}</p>}
    {exercises.invalidDocumentIds.length > 0 && <p role="alert">{labels.invalid}</p>}
    {(exercises.status === 'error' || exercises.invalidDocumentIds.length > 0) && <Button onClick={retryExercises}>{labels.retry}</Button>}
    {exercises.hasPendingWrites && <p role="status" className="text-sm text-muted">{workoutDataLabels.pending}</p>}
    {editor ? <ExerciseForm key={editor.exercise?.id ?? 'new'} initial={editor.initial} existing={editor.exercise !== null} onSave={save} onCancel={closeEditor} fullScreen /> : <>
      <div className="relative flex items-center">
        <span className="pointer-events-none absolute start-3 text-muted"><SearchIcon size={18} /></span>
        <input ref={search} type="search" value={query} aria-label={labels.search} placeholder={labels.search}
          onChange={(event) => setQuery(event.target.value)}
          className="my-exercise-search min-h-touch w-full rounded-sm border border-bd bg-input ps-10 pe-11 text-base" />
        {query && <button type="button" aria-label={labels.clearSearch} className="my-exercise-icon-button absolute end-0"
          onClick={() => { setQuery(''); search.current?.focus() }}><span aria-hidden="true">✕</span></button>}
      </div>
      <fieldset className="my-exercise-filter-strip">
        <legend className="sr-only">{labels.disciplineFilter}</legend>
        <ChoiceTile name={filterId} value="all" checked={discipline === null} onChange={() => setDiscipline(null)}>{labels.allCategoriesShort}</ChoiceTile>
        {disciplines.map((key) => <ChoiceTile key={key} name={filterId} value={key} checked={discipline === key} onChange={() => setDiscipline(key)}>
          <span aria-hidden="true" className="my-exercise-swatch" data-discipline={key} />{DISCIPLINE_LABELS_PL[key]}
        </ChoiceTile>)}
      </fieldset>
      <button type="button" disabled={actionsDisabled} onClick={() => setEditor({ exercise: null, initial })}
        className="my-exercise-create motion-press flex min-h-[50px] w-full items-center justify-center gap-2 rounded-sm border border-dashed border-bd bg-surface px-3 py-2 font-display text-sm font-bold">
        <svg aria-hidden="true" className="shrink-0 text-ember-ink" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
          <path d="M12 5v14M5 12h14" />
        </svg>
        {labels.create}
      </button>
      {active.length > 0 && <>
        <div className="flex justify-between gap-2 px-0.5 font-display text-[11px] font-extrabold tracking-wider text-muted uppercase">
          <span>{labels.listHeading}</span><span className="tabular-nums">{labels.resultCount(active.length, activeCount)}</span>
        </div>
        <ul aria-label={labels.title} className="space-y-2">{active.map(card)}</ul>
      </>}
      {ready && active.length === 0 && archived.length === 0 &&
        <div className="flex flex-col items-center gap-2 rounded-sm border border-bd bg-surface px-4 py-6 text-center text-sm text-muted">
          <span className="grid size-12 place-items-center rounded-sm border border-bd bg-elevated text-ember-ink">
            {exercises.items.length > 0 ? <SearchIcon size={24} minus /> :
              <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="4" width="18" height="16" rx="1" /><path d="M8 9h8m-8 4h5" />
              </svg>}
          </span>
          <p role="status">{exercises.items.length === 0 ? labels.empty : labels.noResults}</p>
          {exercises.items.length > 0 && <Button variant="ghost" onClick={clearFilters}>{labels.clearFilters}</Button>}
        </div>}
      <CollapsibleCard title={labels.archived} description={String(archived.length)}>
        <ul className="space-y-2">{archived.map(card)}</ul>
      </CollapsibleCard>
      {confirmExercise && <ExerciseDeleteDialog name={confirmExercise.namePl} busy={busy} error={error}
        blocked={!ready || exercises.fromCache || isReferenced(confirmExercise)}
        onCancel={() => { setConfirmId(null); setError(false) }}
        onConfirm={() => void action(async () => { await exerciseRepository.deleteUnused(confirmExercise.id); focusHeading() })} />}
    </>}
    {error && !confirmExercise && <p role="alert" className="text-sm text-crimson-ink">{labels.error}</p>}
  </div>
}
