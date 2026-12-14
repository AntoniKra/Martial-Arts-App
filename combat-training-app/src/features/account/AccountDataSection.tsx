import { useState } from 'react'
import { AccountExportButtons } from './AccountExportButtons'
import { accountLabels as labels } from './accountLabels'
import { ProfileDisclosure } from '@/features/profile/ProfileDisclosure'

export function AccountDataSection({ health }: { health: boolean }) {
  const [expanded, setExpanded] = useState(false)
  return <ProfileDisclosure title={labels.title} icon="data" summary={null} open={expanded} onToggle={() => setExpanded(!expanded)}>
      <p className="text-sm leading-relaxed text-muted">{labels.intro}</p>
      <AccountExportButtons health={health} />
  </ProfileDisclosure>
}
