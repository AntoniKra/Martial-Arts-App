import { useId, useState, type ReactNode } from 'react'
import { useAccountSettings } from '@/application/settings/useAccountSettings'
import { useDefaultDiscipline } from '@/application/settings/useDefaultDiscipline'
import { DisclosureChevron } from '@/components/ui/DisclosureChevron'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { getButtonClassName } from '@/components/ui/buttonStyles'
import { DISCIPLINE_LABELS_PL, getDisciplineLabelPl } from '@/domain/discipline/disciplineLabels'
import type { DisciplineKey } from '@/domain/discipline/discipline.types'
import { REST_WARNING_VALUES, ROUND_WARNING_VALUES } from '@/domain/workout-playback/workoutEndWarning'
import { WORKOUT_PREPARATION_OPTIONS } from '@/features/workout-player/workoutPreparation'
import { workoutPlayerLabels } from '@/features/workout-player/workoutPlayerLabels'
import { ProfileSettingsSection } from './ProfileSettingsSection'
import { ProfileIcon } from './ProfileIcon'
import { profileSettingsLabels as labels } from './profileSettingsLabels'
import { useWorkoutSignalPreview } from './useWorkoutSignalPreview'

const disciplineOptions = [
  ...(Object.keys(DISCIPLINE_LABELS_PL) as DisciplineKey[]).map((value) => ({
    value, label: getDisciplineLabelPl(value), icon: <span aria-hidden="true" className="profile-discipline-mark" data-discipline={value} />,
  })),
  { value: null, label: labels.noDefaultDiscipline },
]

const timeLabel = (value: number | null) => value === null ? labels.off : `${value} s`
const roundOptions = ROUND_WARNING_VALUES.map((value) => ({ value, label: timeLabel(value) }))
const restOptions = REST_WARNING_VALUES.map((value) => ({ value, label: timeLabel(value) }))

function TrainingRow({ title, summary, children, stacked = false }: {
  title: string; summary: ReactNode; children: ReactNode; stacked?: boolean
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return <div className="profile-training-row">
    <h3>
      <button type="button" className={`profile-training-toggle${stacked ? ' profile-training-stacked' : ''}`}
        aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span>{title}</span>{summary}<DisclosureChevron />
      </button>
    </h3>
    <div id={id} hidden={!open} className="profile-training-content">{children}</div>
  </div>
}

export function TrainingSettings() {
  const { settings: { preparationSeconds, endWarnings }, updateSettings } = useAccountSettings()
  const { defaultDisciplineKey, setDefaultDisciplineKey } = useDefaultDiscipline()
  const { play, playback } = useWorkoutSignalPreview()
  return <ProfileSettingsSection title={labels.training} icon="training" id="profile-training" divided>
    <TrainingRow title={labels.defaultDiscipline} summary={<span className="profile-badge">
      {defaultDisciplineKey && <span aria-hidden="true" className="profile-discipline-mark" data-discipline={defaultDisciplineKey} />}
      {defaultDisciplineKey ? getDisciplineLabelPl(defaultDisciplineKey) : labels.noDefaultDiscipline}
    </span>}>
      <SegmentedControl textCase="normal" ariaLabel={labels.defaultDiscipline} className="profile-discipline-options"
        options={disciplineOptions} value={defaultDisciplineKey} onChange={setDefaultDisciplineKey} />
      <p className="text-sm leading-relaxed text-muted">{labels.defaultDisciplineHint}</p>
    </TrainingRow>
    <TrainingRow stacked title={labels.trainingSignals} summary={<span className="profile-signal-chips tabular-nums">
      <span>{labels.preparationChip}<strong> · {timeLabel(preparationSeconds)}</strong></span>
      <span>{labels.roundChip}<strong> · {timeLabel(endWarnings.roundSeconds)}</strong></span>
      <span>{labels.restChip}<strong> · {timeLabel(endWarnings.restSeconds)}</strong></span>
    </span>}>
      <SegmentedControl textCase="normal" label={workoutPlayerLabels.preparationSetting} options={WORKOUT_PREPARATION_OPTIONS}
        value={preparationSeconds} onChange={(value) => updateSettings({ preparationSeconds: value })} />
      <SegmentedControl textCase="normal" label={labels.roundWarning} options={roundOptions}
        value={endWarnings.roundSeconds} onChange={(roundSeconds) => updateSettings({ endWarnings: { roundSeconds } })} />
      <SegmentedControl textCase="normal" label={labels.restWarning} options={restOptions}
        value={endWarnings.restSeconds} onChange={(restSeconds) => updateSettings({ endWarnings: { restSeconds } })} />
      <p className="text-sm leading-relaxed text-muted">{labels.trainingHint}</p>
      <div className="profile-signal-preview">
        <div>
          <p className="text-sm font-semibold">{labels.previewSignalsTitle}</p>
          <p className="text-sm text-muted">{labels.previewSignalsHint}</p>
        </div>
        <button type="button" onClick={play} className={getButtonClassName({ variant: 'secondary' })}>
          <ProfileIcon name="sound" />{labels.previewSignals}
        </button>
      </div>
      {playback && <p role="status" className="text-sm text-muted">{playback === 'playing' ? labels.previewSignalsPlaying : labels.previewSignalsFinished}</p>}
    </TrainingRow>
  </ProfileSettingsSection>
}
