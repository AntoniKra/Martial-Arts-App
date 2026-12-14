import type { AccountService } from '@/application/account/accountService'
import { useDefaultDiscipline } from '@/application/settings/useDefaultDiscipline'
import { getDisciplineLabelPl } from '@/domain/discipline/disciplineLabels'
import { profileLabels as labels } from './profileLabels'
import { profileInitials } from './profileInitials'
import { signInMethodsLabel } from './signInMethodsLabel'
import { ProfileIcon } from './ProfileIcon'

export function AthleteCard({ email, service, category }: { email: string; service?: AccountService; category?: string | null }) {
  const { defaultDisciplineKey } = useDefaultDiscipline()
  const initials = profileInitials(service?.googleDisplayName, email)
  const method = service && signInMethodsLabel(service.providers)
  return <section aria-label={labels.athlete} className="profile-card profile-athlete">
    <div className="profile-identity">
      <span className="profile-avatar" aria-hidden="true">{initials}</span>
      <div className="min-w-0">
        <p className="profile-email">{email}</p>
        {method && <p className="text-muted">{method}</p>}
      </div>
    </div>
    {(category || defaultDisciplineKey) && <div className="profile-badges">
      {category && <span className="profile-badge"><ProfileIcon name="weight" size={11} />{labels.categoryBadge(category)}</span>}
      {defaultDisciplineKey && <span className="profile-badge"><span aria-hidden="true" className="profile-discipline-mark" data-discipline={defaultDisciplineKey} />{getDisciplineLabelPl(defaultDisciplineKey)}</span>}
    </div>}
  </section>
}
