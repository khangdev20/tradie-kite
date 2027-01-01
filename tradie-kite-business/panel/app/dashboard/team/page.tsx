import Link from 'next/link'
import { PanelPage } from '../../../components/panel-page'
import { Button } from '../../../components/ui/button'
import { TeamDirectory } from './TeamDirectory'

export const metadata = { title: 'Team & Licences' }

export default function TeamPage() {
  return (
    <PanelPage
      title="Team & Licences"
      description="Crew profiles, shared licence readiness, invitations, and 24-hour on-site join codes."
      actions={
        <Button asChild variant="outline" className="min-h-11">
          <Link href="/dashboard/compliance">Open compliance</Link>
        </Button>
      }
    >
      <TeamDirectory />
    </PanelPage>
  )
}
