import Link from 'next/link'
import { PanelPage } from '../../../components/panel-page'
import { Button } from '../../../components/ui/button'
import { SettingsForms } from './SettingsForms'

export const metadata = { title: 'Settings & Activity' }

export default function SettingsPage() {
  return (
    <PanelPage
      title="Settings & Activity"
      description="Business profile, default invoice payment terms, current session, and your 12-month immutable audit trail."
      actions={
        <Button asChild variant="outline" className="min-h-11">
          <Link href="/dashboard/settings/sms">SMS &amp; Automations</Link>
        </Button>
      }
    >
      <SettingsForms />
    </PanelPage>
  )
}
