import { useWorkoutData } from '@/application/workoutDataContext'
import type { ExerciseRatingSummary } from '@/domain/exercise/exerciseRatingSummary'
import type { WorkoutBlock } from '@/domain/workout/workout.types'
import { getWorkoutBlockLabelPl } from '@/domain/workout/workoutBlockLabels'
import { exerciseLabels, formatExerciseRatingAverage } from '@/features/exercises/exerciseLabels'
import { focusSkillLabels } from '@/features/focus-skills/focusSkillLabels'
import {
  TimelineBlockHeader,
  TimelineBreakMain,
  TimelineExerciseMain,
} from '@/features/workout-builder/components/TimelineParts'
import {
  formatBlockDescriptorGenitive,
  splitTrailingBreaks,
  summarizeBlockTime,
  type PositionedItem,
} from '@/features/workout-builder/utils/timelinePresentation'
import { workoutBuilderLabels as labels } from '@/features/workout-builder/workoutBuilderLabels'

import './workoutTimeline.css'

interface ReadOnlyWorkoutTimelineProps {
  blocks: readonly WorkoutBlock[]
  ratings?: ReadonlyMap<string, ExerciseRatingSummary>
}

/**
 * The builder timeline without menus or add buttons, for plan details and preview.
 * Instructions are shown in the rows because there is no actions panel to hold them.
 */
export function ReadOnlyWorkoutTimeline({ blocks, ratings }: ReadOnlyWorkoutTimelineProps) {
  const { focusSkills } = useWorkoutData()

  function focusSkillName(focusSkillId: string | null): string | undefined {
    if (focusSkillId === null) {
      return undefined
    }

    // A marked exercise keeps its "★" while skills load or when the skill is not on the list.
    return focusSkills.items.find((skill) => skill.id === focusSkillId)?.name ?? focusSkillLabels.title
  }

  function renderItem({ item }: PositionedItem) {
    if (item.type === 'break') {
      return (
        <li key={item.id} className="wb-break-item">
          <TimelineBreakMain breakItem={item} showInstruction />
        </li>
      )
    }

    const rating = item.combinationId === null ? undefined : ratings?.get(item.combinationId)
    const average = rating && rating.average !== null ? formatExerciseRatingAverage(rating.average) : undefined
    const ratingLabel = rating && average !== undefined
      ? exerciseLabels.ratingAverageLabel(item.exerciseNameSnapshot, average, rating.count)
      : undefined

    return (
      <li key={item.id} className="wb-row" aria-label={ratingLabel}>
        <TimelineExerciseMain
          exercise={item}
          focusSkillName={focusSkillName(item.focusSkillId)}
          showInstruction
          action={rating && average !== undefined ? (
            <span aria-hidden="true" className="shrink-0 self-center text-right tabular-nums">
              <strong className="block font-display text-sm leading-tight text-ink">{average}</strong>
              <span className="block text-xs leading-tight text-muted">{exerciseLabels.ratingAverageCount(rating.count)}</span>
            </span>
          ) : undefined}
        />
      </li>
    )
  }

  return (
    <ol className="wb-blocks wb-timeline" aria-label={labels.blocksList}>
      {blocks.map((block, index) => {
        const position = index + 1
        const blockLabel = getWorkoutBlockLabelPl(block.blockType)
        const time = summarizeBlockTime(block)
        const blockDescriptorGenitive = formatBlockDescriptorGenitive(position, blockLabel)
        const { inside, trailing } = splitTrailingBreaks(block.items)

        return (
          <li key={block.id} className="wb-block-entry">
            <section className="wb-block" aria-label={labels.blockHeading(position, blockLabel)}>
              <TimelineBlockHeader position={position} blockLabel={blockLabel} time={time} />
              {block.items.length === 0 ? <p className="wb-block-empty">{labels.emptyBlock}</p> : null}
              {inside.length > 0 ? (
                <ul className="wb-items" aria-label={labels.blockItems(blockDescriptorGenitive)}>
                  {inside.map(renderItem)}
                </ul>
              ) : null}
            </section>

            {trailing.length > 0 ? (
              <ul className="wb-trailing" aria-label={labels.breaksAfterBlock(blockDescriptorGenitive)}>
                {trailing.map(renderItem)}
              </ul>
            ) : null}
          </li>
        )
      })}
    </ol>
  )
}
