import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useWorkoutData } from '@/application/workoutDataContext'
import { workoutDataLabels } from '@/application/workoutDataLabels'
import { getButtonClassName } from '@/components/ui/buttonStyles'
import { calculateSevenDayWeight, calculateWeeklyWeights, hasValidHealthConsent } from '@/domain/profile/bodyWeight'
import type { AthleteProfile, BodyWeight } from '@/domain/profile/profile.types'
import { BodyWeightChart } from './BodyWeightChart'
import { BodyWeightForm } from './BodyWeightForm'
import { WeightClassForm } from './WeightClassForm'
import { ProfileConfirmDialog } from './ProfileConfirmDialog'
import { ProfileDataState } from './ProfileDataState'
import { profileDataUnavailable } from './profileDataUnavailable'
import { profileLabels as labels, measurementCountLabel, profileDateLabel, profileRangeLabel, weightKgLabel } from './profileLabels'
import { BodyWeightMiniChart } from './BodyWeightMiniChart'
import { ProfileDisclosure } from './ProfileDisclosure'
import { profileSettingsLabels as settings } from './profileSettingsLabels'
import { profileWeightConsentSettingsRoute } from './profileRoutes'
import { WeightWithdrawalDialog } from './WeightWithdrawalDialog'

export function BodyWeightSection({ today, profile: progressProfile }: { today: string; profile?: AthleteProfile }) {
  const { bodyWeights, bodyWeightRepository, profileRepository, retryBodyWeights, retryProfile, profile: profileState } = useWorkoutData()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<{ editing: BodyWeight | null } | null>(null)
  const [categoryOpen, setCategoryOpen] = useState(false), [all, setAll] = useState(false)
  const [removing, setRemoving] = useState<BodyWeight | null>(null)
  const [withdrawing, setWithdrawing] = useState(false)
  const profile = progressProfile ?? profileState.items[0]
  const profileUnavailable = profileDataUnavailable(profileState)
  const enabled = !profileUnavailable && profile && hasValidHealthConsent(profile)
  const unavailable = profileDataUnavailable(bodyWeights)
  const summary = calculateSevenDayWeight(bodyWeights.items, today)
  const weeks = (enabled || progressProfile) && !unavailable ? calculateWeeklyWeights(bodyWeights.items, today) : []
  const ordered = [...bodyWeights.items].sort((a, b) => b.date.localeCompare(a.date))
  const dataState = profileUnavailable || (enabled ? unavailable : null)
  const weight = summary.averageKg !== null ? weightKgLabel(summary.averageKg) : summary.latest
    ? `${weightKgLabel(summary.latest.weightKg)} (${profileDateLabel(summary.latest.date)})` : labels.noMeasurements
  const detail = summary.averageKg !== null ? labels.sevenDayAverageCaption(measurementCountLabel(summary.count))
    : summary.latest ? labels.lastWeightFallback : labels.firstWeight
  const details = profile && <>
    {unavailable ? <ProfileDataState state={unavailable} retry={retryBodyWeights} /> : <>
      <div className="space-y-2">
        {summary.averageKg === null ? <>
          <p>{labels.noRecent}</p>
          {summary.latest && <p className="text-sm text-muted">{labels.latestWeight(weightKgLabel(summary.latest.weightKg))} ({profileDateLabel(summary.latest.date)})</p>}
        </> : <>
          <p className="font-display text-2xl font-semibold tabular-nums">{labels.sevenDayAverage(weightKgLabel(summary.averageKg))}</p>
          <p className="text-sm text-muted">{measurementCountLabel(summary.count)} · {profileRangeLabel(summary.start, summary.end)}</p>
        </>}
      </div>
      <div className="space-y-3">
        {profile.weightClassLabel ? <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="break-words">{labels.category}: {profile.weightClassLabel}</p>
          <button type="button" className={getButtonClassName({ variant: 'ghost', size: 'sm' })} onClick={() => setCategoryOpen(true)}>{labels.editCategory}</button>
        </div> : <button type="button" className={getButtonClassName({ variant: 'secondary' })} onClick={() => setCategoryOpen(true)}>{labels.setCategory}</button>}
        {categoryOpen && <WeightClassForm current={profile.weightClassLabel} onClose={() => setCategoryOpen(false)}
          onSave={(weightClassLabel) => profileRepository.save({ ...profile, weightClassLabel, updatedAt: new Date().toISOString() })} />}
        {profileState.hasPendingWrites && <p role="status" className="text-sm text-muted">{workoutDataLabels.pending}</p>}
      </div>
      {progressProfile && <button type="button" className={getButtonClassName()}
        onClick={() => setForm({ editing: null })}>{labels.add}</button>}
      {form && <BodyWeightForm key={form.editing?.date ?? 'new'} today={today} weights={bodyWeights.items} editing={form.editing}
        onSave={(weight) => bodyWeightRepository.save(weight)} onClose={() => setForm(null)} />}
      <BodyWeightChart weeks={weeks} />
      <section aria-label={labels.history} className="space-y-3 border-t border-bd pt-4">
        <h3 className="font-display text-lg font-semibold">{labels.history}</h3>
        {ordered.length === 0 ? <p className="text-sm text-muted">{labels.noWeights}</p> : <ul className="divide-y divide-bd">
          {(all ? ordered : ordered.slice(0, 14)).map((weight) => <li key={weight.date} className="space-y-2 py-3">
            <div className="flex justify-between gap-3 text-sm tabular-nums"><time dateTime={weight.date}>{profileDateLabel(weight.date, true)}</time><span>{weightKgLabel(weight.weightKg)}</span></div>
            <div className="flex gap-2">
              <button type="button" aria-label={labels.measurementAction(labels.edit, profileDateLabel(weight.date, true))} className={getButtonClassName({ variant: 'secondary', size: 'sm' })}
                onClick={() => setForm({ editing: weight })}>{labels.edit}</button>
              <button type="button" aria-label={labels.measurementAction(labels.remove, profileDateLabel(weight.date, true))} className={getButtonClassName({ variant: 'ghost', size: 'sm' })}
                onClick={() => setRemoving(weight)}>{labels.remove}</button>
            </div>
            {bodyWeights.pendingIds.has(weight.date) && <p role="status" className="text-sm text-muted">{workoutDataLabels.pending}</p>}
          </li>)}
        </ul>}
        {!all && ordered.length > 14 && <button type="button" className={getButtonClassName({ variant: 'secondary' })} onClick={() => setAll(true)}>{labels.all}</button>}
      </section>
    </>}
    {removing && <ProfileConfirmDialog title={labels.deleteTitle} description={labels.deleteDescription(profileDateLabel(removing.date, true), weightKgLabel(removing.weightKg))}
      confirm={labels.deleteConfirm} onClose={() => setRemoving(null)} onConfirm={() => bodyWeightRepository.delete(removing.date)} failureMessage={() => labels.saveFailed} />}
    {progressProfile?.healthDataConsent && <div className="space-y-3 border-t border-bd pt-4">
      <p className="text-sm text-muted">{labels.consentSince(profileDateLabel(progressProfile.healthDataConsent.grantedAt, true))}</p>
      <button type="button" disabled={!bodyWeights.complete} className={getButtonClassName({ variant: 'danger', disabled: !bodyWeights.complete })}
        onClick={() => setWithdrawing(true)}>{labels.withdraw}</button>
      {withdrawing && <WeightWithdrawalDialog onClose={() => setWithdrawing(false)} />}
    </div>}
  </>
  if (progressProfile) return details

  return <ProfileDisclosure id="profile-weight" title={labels.weight} icon="weight" open={open} onToggle={() => setOpen(!open)}
    action={enabled && !unavailable && <button type="button" className="profile-quick-add" aria-label={labels.quickAddName}
      onClick={() => { setOpen(true); setForm({ editing: null }) }}><span aria-hidden="true">+</span> {labels.quickAdd}</button>}
    summary={<span className="profile-weight-summary">
      <span>
        <strong>{dataState ? labels[dataState] : enabled ? weight : settings.noWeightConsent}</strong>
        {!dataState && <span className="text-muted">{enabled ? detail : labels.weightConsentHint}</span>}
      </span>
      <BodyWeightMiniChart weeks={weeks} />
    </span>}>
    {profileUnavailable ? <ProfileDataState state={profileUnavailable} retry={retryProfile} /> : enabled ? details : <>
      <p className="text-sm leading-relaxed text-muted">{labels.intro}</p>
      <Link to={profileWeightConsentSettingsRoute} className={getButtonClassName({ variant: 'secondary' })}>{settings.manageConsents}</Link>
      {profileState.hasPendingWrites && <p role="status" className="text-sm text-muted">{workoutDataLabels.pending}</p>}
    </>}
  </ProfileDisclosure>
}
