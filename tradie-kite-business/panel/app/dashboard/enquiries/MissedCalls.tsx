'use client'

import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { missedCallsSchema, panelCustomerCreatedSchema, type MissedCalls } from '@tradiemate/contracts/panel'
import { PhoneMissed } from 'lucide-react'
import { Button } from '../../../components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '../../../components/ui/dialog'
import { useState } from 'react'
import { usePanelSession } from '../../panel-session'
import { request } from '../../../lib/api'
import { scopedKey } from '../../../lib/queries/keys'
import { formatDateTime } from '../../../lib/format'

type Call = MissedCalls['items'][number]
export function MissedCalls({ onOpen }: { onOpen: (call: Call, quote: boolean) => void }) {
  const [open, setOpen] = useState(false)
  const { orgId, profileId, timezone } = usePanelSession()
  const client = useQueryClient()
  const calls = useQuery({
    enabled: open, queryKey: scopedKey(orgId, profileId, 'missed-calls'),
    queryFn: () => request('/v1/inbox/calls', { headers: { 'X-Expected-Profile-Id': profileId } }, { schema: missedCallsSchema }),
  })
  const convert = useMutation({
    mutationFn: ({ call }: { call: Call; quote: boolean }) =>
      request(`/v1/inbox/calls/${call.id}/enquiry`, { method: 'POST', headers: { 'X-Expected-Profile-Id': profileId } },
        { schema: panelCustomerCreatedSchema }),
    onSuccess: (_, { call, quote }) => {
      for (const key of ['enquiries', 'overview', 'missed-calls']) void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, key) })
      setOpen(false)
      onOpen(call, quote)
    },
  })
  return <Dialog open={open} onOpenChange={next => { if (!convert.isPending) { convert.reset(); setOpen(next) } }}>
    <DialogTrigger asChild><Button variant="outline" size="sm"><PhoneMissed aria-hidden="true" />Missed calls</Button></DialogTrigger>
    <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-xl">
      <DialogHeader><DialogTitle>Missed calls</DialogTitle>
        <DialogDescription>Confirmed messages for your profile expire after 7 days. Either action moves the message to Enquiries before you confirm the quote or job.</DialogDescription>
      </DialogHeader>
      {calls.isLoading && <p role="status">Loading messages…</p>}
      {calls.error && <p role="alert">{calls.error.message} <Button variant="outline" onClick={() => void calls.refetch()}>Retry</Button></p>}
      {calls.data && !calls.data.items.length && <p className="text-sm">No confirmed messages yet.</p>}
      <ul className="divide-y">{calls.data?.items.map(call => <li className="space-y-2 py-4 text-sm" key={call.id}>
        <p className="font-medium">{call.name} · {call.suburb}</p>
        <p className="text-muted-foreground">{call.phone} · {formatDateTime(call.confirmedAt, timezone ?? undefined)}</p>
        <p className="break-words">{call.message}</p>
        {call.preferredTime && <p>Preferred time · {call.preferredTime}</p>}
        <div className="flex flex-wrap gap-2">
          <Button className="min-h-11" disabled={convert.isPending} onClick={() => convert.mutate({ call, quote: true })}>Prepare quote</Button>
          <Button className="min-h-11" disabled={convert.isPending} variant="outline" onClick={() => convert.mutate({ call, quote: false })}>Review job</Button>
        </div>
      </li>)}</ul>
      {convert.error && <p role="alert">{convert.error.message}</p>}
      <div className="text-sm text-muted-foreground">
        {calls.data && <p>{calls.data.textBackEnabled
          ? 'Automatic SMS replies are on for eligible callers. Opening a message never sends a text.'
          : 'Automatic SMS replies are off. No texts are sent when you open a message.'}</p>}
        <Link className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4"
          href="/dashboard/settings/sms">SMS &amp; Automations</Link>
      </div>
    </DialogContent>
  </Dialog>
}
