import { useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { routes } from '@/app/routes'
import { useWorkoutData } from '@/application/workoutDataContext'
import { Button } from '@/components/ui/Button'
import { OverflowMenu } from '@/components/ui/OverflowMenu'
import { getButtonClassName } from '@/components/ui/buttonStyles'
import type { FocusSkill } from '@/domain/focus-skill/focusSkill.types'
import { hasFocusSkillEntries, selectFocusSkillPlans } from '@/domain/focus-skill/focusSkillProgress'
import { progressActionLabels as labels } from './progressLabels'

function useFocusSkillAction(skill: FocusSkill) {
  const { plans, sessions, focusSkills, focusSkillRepository, retry } = useWorkoutData()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const inFlight = useRef(false)
  const ready = plans.status === 'ready' && sessions.status === 'ready' && focusSkills.status === 'ready'
    && plans.invalidDocumentIds.length + sessions.invalidDocumentIds.length + focusSkills.invalidDocumentIds.length === 0
  const used = hasFocusSkillEntries(skill.id, sessions.items)
  const affected = selectFocusSkillPlans(skill.id, plans.items)
  const archived = skill.archivedAt !== null

  /** Restores an archived skill, otherwise archives a used one or deletes an unused one. */
  async function apply(onSaved?: () => void) {
    if (!ready || inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError(false)
    try {
      const now = new Date().toISOString()
      if (archived) await focusSkillRepository.restore(skill.id, now)
      else if (used) await focusSkillRepository.archive(skill.id, now)
      else await focusSkillRepository.deleteUnused(skill.id, now)
      onSaved?.()
      if (!archived) await navigate(routes.progress, { replace: true })
    } catch { setError(true) }
    finally { inFlight.current = false; setBusy(false) }
  }

  return { ready, retry, used, affected, archived, busy, error, setError, inFlight, apply }
}

/** Header ⋯ menu with „Schowaj”/„Usuń” for an active focus skill (owner decision 30C, 16.12.2026). */
export function FocusSkillMenu({ skill }: { skill: FocusSkill }) {
  const { ready, used, affected, busy, error, setError, inFlight, apply } = useFocusSkillAction(skill)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const titleId = useId(), descriptionId = useId()

  function close() {
    if (inFlight.current) return
    dialogRef.current?.close()
    triggerRef.current?.focus()
  }

  return <>
    <OverflowMenu label={labels.moreOptions} triggerRef={triggerRef}>
      <button type="button" role="menuitem" tabIndex={-1} className="text-crimson-ink" disabled={busy || !ready}
        onClick={() => {
          setError(false)
          dialogRef.current?.showModal()
          cancelRef.current?.focus()
        }}>
        <svg aria-hidden="true" className="shrink-0" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d={used ? 'M3 4h18v4H3zM5 8v12h14V8M10 12h4' : 'M3 6h18M9 6V4h6v2m4 0-1 14H6L5 6m5 4v6m4-6v6'} />
        </svg>
        {used ? labels.archive : labels.delete}
      </button>
    </OverflowMenu>
    <dialog ref={dialogRef} aria-labelledby={titleId} aria-describedby={descriptionId}
      onCancel={(event) => { event.preventDefault(); close() }}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return
        const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
        const first = buttons[0], last = buttons.at(-1)
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
      }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-sm overflow-y-auto border border-bd bg-surface p-5 text-ink backdrop:bg-bg/80">
      <h2 id={titleId} className="font-display text-xl font-bold">{used ? labels.archive : labels.delete}</h2>
      <div id={descriptionId} className="mt-3 space-y-3 text-sm leading-relaxed text-muted">
        {!used && <p>{labels.deleteQuestion}</p>}
        {affected.length > 0 ? <>
          <p>{labels.inPlans}</p>
          <ul className="list-inside list-disc">{affected.map((plan) => <li key={plan.id} className="break-words">{plan.nameSnapshot}</li>)}</ul>
          <p>{used ? labels.archivePlans : labels.deletePlans}</p>
        </> : used && <p>{labels.archiveUnused}</p>}
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-crimson-ink">{labels.error}</p>}
      <div className="mt-6 flex flex-col gap-3">
        <Button variant="danger" loading={busy} disabled={busy || !ready} onClick={() => {
          void apply(() => dialogRef.current?.close())
        }}>{used ? affected.length ? labels.archiveAndDetach : labels.archiveShort : labels.deleteShort}</Button>
        <button type="button" ref={cancelRef} className={getButtonClassName({ variant: 'secondary', disabled: busy })} disabled={busy} onClick={close}>{labels.cancel}</button>
      </div>
    </dialog>
  </>
}

/** Bottom of the focus skill page: data status, and „Przywróć” for an archived skill. */
export function FocusSkillActions({ skill }: { skill: FocusSkill }) {
  const { ready, retry, archived, busy, error, apply } = useFocusSkillAction(skill)
  if (ready && !archived) return null
  return <section className="space-y-3 border-t border-bd pt-5">
    {!ready && <p role="status" className="text-sm text-muted">{labels.unavailable} <button type="button" onClick={retry} className="min-h-touch">{labels.retry}</button></p>}
    {archived && <>
      <button type="button" className={getButtonClassName({ variant: 'secondary', disabled: busy || !ready })} disabled={busy || !ready}
        onClick={() => { void apply() }}>{labels.restore}</button>
      <p className="text-sm leading-relaxed text-muted">{labels.restoreHint}</p>
      {error && <p role="alert" className="text-sm text-crimson-ink">{labels.error}</p>}
    </>}
  </section>
}
