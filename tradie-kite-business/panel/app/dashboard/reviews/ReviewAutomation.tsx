'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { MessageSquareText, Settings2 } from 'lucide-react'
import { isGoogleReviewUrl, reviewSettingsSchema, type ReviewSettings } from '@tradiemate/contracts/panel'
import { usePanelSession } from '../../panel-session'
import { SwitchField } from '../../../components/form-controls'
import { EntryField, FormDialog, useIntentKey } from '../../../components/form-dialog'
import { Button } from '../../../components/ui/button'
import { Card } from '../../../components/ui/card'
import { request } from '../../../lib/api'

const path = '/v1/settings/review-requests'

function EditRequests({ current, close }: { current: ReviewSettings; close: () => void }) {
  const { profileId } = usePanelSession()
  const [enabled, setEnabled] = useState(current.enabled)
  const [url, setUrl] = useState(current.googleReviewUrl ?? '')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const intent = useIntentKey()
  const googleReviewUrl = url.trim() || null
  const valid = !googleReviewUrl || (googleReviewUrl.length <= 512 && isGoogleReviewUrl(googleReviewUrl))
  const dirty = enabled !== current.enabled || googleReviewUrl !== current.googleReviewUrl
  async function save() {
    const body = { enabled, googleReviewUrl, revision: current.revision }
    setPending(true)
    try {
      await request(path, { method: 'POST', headers: { 'X-Expected-Profile-Id': profileId }, body: JSON.stringify(body) },
        { schema: reviewSettingsSchema, idempotencyKey: intent(body) })
      close()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update invitations. Try again.')
    } finally { setPending(false) }
  }
  return (
    <FormDialog title="Review invitations" submitLabel="Save changes" pending={pending} dirty={dirty} error={error}
      onSubmit={save} onCancel={close} disabled={!dirty || !valid || (enabled && !current.ready)}>
      <SwitchField className="[&_[role=switch]]:relative [&_[role=switch]]:mr-1.5 [&_[role=switch]]:after:absolute [&_[role=switch]]:after:-inset-x-2 [&_[role=switch]]:after:-inset-y-3.5"
        label="Auto-ask for review" checked={enabled} onChange={setEnabled} disabled={!current.ready && !enabled}
        description="Send one SMS 48 hours after a job invoice is paid in full. Earlier payments are excluded." />
      <EntryField label="Google review link (optional)" name="google" value={url} type="url" autoComplete="off"
        onChange={event => setUrl(event.target.value)} maxLength={512}
        error={valid ? undefined : 'Use a direct HTTPS Google review or Google Maps place link.'}
        hint="Leave blank to collect reviews in TradieKite. Google reviews stay on Google." />
      <div className="space-y-2 rounded-lg bg-muted/60 p-4 text-sm">
        <p>Only customers who text <strong>START REVIEW SMS</strong> to your business line are eligible. A reply of STOP cancels invitations.</p>
        <p>Sending hours are 8 am to 7 pm ({current.timezone}). Requests due outside this window wait until morning.</p>
      </div>
      {!!current.pending && <p className="text-sm">Saving changes cancels all {current.pending} pending invitations.</p>}
      {!current.ready && <p className="text-sm">Sending requires a verified two-way line and an online review worker.</p>}
    </FormDialog>
  )
}

export function ReviewAutomation() {
  const { orgId, profileId, role } = usePanelSession()
  const [editing, setEditing] = useState<ReviewSettings>()
  const query = useQuery({
    queryKey: ['review-requests', orgId, profileId], enabled: role === 'owner', refetchInterval: 60000,
    queryFn: () => request<ReviewSettings>(path, { headers: { 'X-Expected-Profile-Id': profileId } }, { schema: reviewSettingsSchema }),
  })
  if (role !== 'owner') return null
  if (query.isPending) return <p role="status">Loading review settings…</p>
  const data = query.data
  if (!data) return <div role="alert">Could not load invitations. <Button variant="outline" onClick={() => query.refetch()}>Retry</Button></div>
  const status = !data.enabled ? 'Off' : data.ready ? 'On' : 'Paused'
  return (
    <Card className="gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="rounded-lg bg-success-container p-2 text-success-container-foreground"><MessageSquareText className="size-5" aria-hidden /></span>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold">Auto-ask for review</h2>
              <span role="status" className={status === 'On' ? 'rounded-full bg-success-container px-2.5 py-0.5 text-xs font-medium text-success-container-foreground' : 'rounded-full bg-surface-container px-2.5 py-0.5 text-xs font-medium text-muted-foreground'}>{status}</span>
            </div>
            <p className="text-sm text-muted-foreground">Invite opted-in customers to review on {data.googleReviewUrl ? 'Google' : 'TradieKite'} 48 hours after payment.</p>
          </div>
        </div>
        <Button variant="outline" onClick={() => setEditing(data)}><Settings2 aria-hidden />Manage invitations</Button>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 border-t pt-4 text-sm">
        <span>{data.pending} pending</span>
        <span>{data.submitted} submitted</span>
        {!!data.uncertain && <span>{data.uncertain} awaiting confirmation · no automatic retry</span>}
        {!data.ready && <span className="text-muted-foreground">Sending unavailable. Check the SMS line and worker.</span>}
      </div>
      {editing && <EditRequests current={editing} close={() => { setEditing(undefined); void query.refetch() }} />}
    </Card>
  )
}
