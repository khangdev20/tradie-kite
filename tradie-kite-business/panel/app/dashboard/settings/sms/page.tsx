'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock3, MessageSquareText, ShieldCheck } from 'lucide-react'
import { smsSettingsSchema, type SmsSettingsWrite } from '@tradiemate/contracts/panel'
import { usePanelSession } from '../../../panel-session'
import { ConfirmDialog } from '../../../../components/confirm'
import { useIntentKey } from '../../../../components/form-dialog'
import { PanelPage } from '../../../../components/panel-page'
import { Button } from '../../../../components/ui/button'
import { Card, CardContent } from '../../../../components/ui/card'
import { Switch } from '../../../../components/ui/switch'
import { request } from '../../../../lib/api'
import { scopedKey } from '../../../../lib/queries/keys'

const path = '/v1/settings/missed-call-sms'
const reasons = {
  paused: 'Automated replies are paused for this service. Your team can still review missed calls.',
  configuration: 'The phone line, sender and opt-out service must be verified before sending.',
  request_link: 'Enable your request link in Enquiries before turning on replies.',
  timezone: 'A valid business time zone is required before sending.',
  preferences: 'Text preferences could not be verified. Sending is paused.',
}

export default function SmsSettingsPage() {
  const { orgId, profileId, role, orgName } = usePanelSession()
  const client = useQueryClient()
  const key = scopedKey(orgId, profileId, 'missed-call-sms')
  const intent = useIntentKey()
  const headers = { 'X-Expected-Profile-Id': profileId }
  const toggle = useRef<HTMLButtonElement>(null)
  const [pending, setPending] = useState<SmsSettingsWrite | null>(null)
  const query = useQuery({ queryKey: key, queryFn: () => request(path, { headers }, { schema: smsSettingsSchema }) })
  const settings = query.data
  const close = () => {
    setPending(null)
    requestAnimationFrame(() => toggle.current?.focus())
  }
  const save = useMutation({
    mutationFn: (body: SmsSettingsWrite) => request(path, { method: 'POST', headers, body: JSON.stringify(body) },
      { idempotencyKey: intent(body), schema: smsSettingsSchema }),
    onSuccess: data => {
      client.setQueryData(key, data)
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'missed-calls') })
      close()
    },
    onError: () => { close(); void query.refetch() },
  })
  const blocked = !settings || role !== 'owner' || (!settings.enabled && !!settings.reason) || query.isError
  const state = settings?.active ? 'On' : settings?.enabled ? 'Paused' : 'Off'
  return (
    <PanelPage title="SMS & Automations" description="Manage automatic replies to missed calls for your business."
      actions={<Button asChild variant="outline" className="min-h-11"><Link href="/dashboard/enquiries">Open enquiries</Link></Button>}>
      {query.isPending && <p role="status">Checking text preferences…</p>}
      {query.isError && <div role="alert" className="text-sm">Couldn’t check text preferences. <Button className="min-h-11"
        variant="outline" onClick={() => void query.refetch()}>Try again</Button></div>}
      {settings && !query.isError && <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card className="min-w-0">
          <CardContent className="space-y-5">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-semibold" id="text-back">Missed-call text-back</h2>
              <div className="flex shrink-0 items-center gap-1">
                <span className="text-sm font-medium" role="status">{save.isPending ? 'Saving…' : state}</span>
                <Switch ref={toggle} checked={settings.enabled} disabled={blocked}
                  aria-disabled={blocked || save.isPending} aria-labelledby="text-back" aria-describedby="sms-rules sms-status"
                  className="relative mx-1.5 after:absolute after:-inset-x-1.5 after:-inset-y-3.5 motion-reduce:transition-none"
                  onCheckedChange={enabled => {
                    if (save.isPending || blocked) return
                    save.reset()
                    const body = { enabled, revision: settings.revision }
                    if (enabled) setPending(body)
                    else save.mutate(body)
                  }} />
              </div>
            </div>
            <p className="text-sm text-muted-foreground" id="sms-rules">
              Send a request link when a caller can’t connect or hangs up early. Only callers who have explicitly opted in are eligible. SMS charges may apply.
            </p>
            <div id="sms-status" className="space-y-2 text-sm" aria-live="polite">
              {role !== 'owner' && <p>Only the business owner can change this setting.</p>}
              {settings.reason && <p className="rounded-lg bg-muted p-3">{reasons[settings.reason]}</p>}
              {save.error && <p role="alert" className="text-destructive">{save.error.message} Check the current setting and try again.</p>}
            </div>
            <div className="space-y-2 border-t pt-5">
              <h3 className="flex items-center gap-2 text-sm font-medium"><MessageSquareText size={16} aria-hidden="true" />Message preview</h3>
              <p className="break-words rounded-lg border border-border bg-surface-container p-4 text-sm leading-relaxed">
                {orgName || 'Your business'}: Sorry we missed your call. Tell us what you need: [request link]<br />
                {settings.oneWay ? 'Replies not supported. Opt out any time: [unsubscribe link]' : 'Reply STOP to opt out.'}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="space-y-5 text-sm">
            <section className="space-y-2" aria-labelledby="sms-hours">
              <h2 id="sms-hours" className="flex items-center gap-2 font-semibold"><Clock3 size={17} aria-hidden="true" />Sending limits</h2>
              <p>One text per number every 24 hours.</p>
              <p className="break-words text-muted-foreground">{settings.timezone ?? 'Time zone unavailable'}</p>
            </section>
            <section className="space-y-2 border-t pt-5" aria-labelledby="sms-consent">
              <h2 id="sms-consent" className="flex items-center gap-2 font-semibold"><ShieldCheck size={17} aria-hidden="true" />Consent and opt-outs</h2>
              <p className="leading-relaxed">Automated texts only send between 08:00 and 19:00 local business time. Org-wide STOP opt-outs are honoured permanently and override CSV imports.</p>
              <p className="leading-relaxed text-muted-foreground">Callers can opt in by texting <strong>START MISSED CALL SMS</strong> to your verified line. A missed call alone never gives permission.</p>
            </section>
          </CardContent>
        </Card>
      </div>}
      <ConfirmDialog open={!!pending} title="Turn on missed-call replies?" confirmLabel="Turn on replies"
        pending={save.isPending} onCancel={close} onConfirm={() => { if (pending) save.mutate(pending) }}>
        <p>Eligible callers will get one automatic text with your request link, at most once in 24 hours. SMS charges may apply.</p>
        <p>Previous missed calls won’t be sent a reply. You can turn this off at any time.</p>
      </ConfirmDialog>
    </PanelPage>
  )
}
