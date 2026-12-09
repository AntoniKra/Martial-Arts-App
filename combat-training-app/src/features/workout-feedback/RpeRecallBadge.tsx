import { rpeLabels } from './rpeLabels'

export function RpeRecallBadge() {
  return <span className="text-xs text-muted">
    <span aria-hidden="true">{rpeLabels.recallBadge}</span><span className="sr-only">{rpeLabels.recallBadgeDescription}</span>
  </span>
}
