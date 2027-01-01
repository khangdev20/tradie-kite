import { PanelPage } from '../../../components/panel-page'
import { ComplianceBoard } from './ComplianceBoard'

export const metadata = { title: 'Compliance' }

export default function CompliancePage() {
  return (
    <PanelPage title="Compliance" description="Share verified licences and insurance with a builder. Original files and full document numbers stay private.">
      <ComplianceBoard />
    </PanelPage>
  )
}
