'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link2, Lock, MessageSquare, ReceiptText } from 'lucide-react'
import { receivablesSchema, type Receivables as Balances } from '@tradiemate/contracts/panel'
import { usePanelSession } from '../../panel-session'
import { request } from '../../../lib/api'
import { formatAUD, formatDate, formatDateTime } from '../../../lib/format'
import { scopedKey } from '../../../lib/queries/keys'
import { useShareInvoice } from '../../../lib/queries/facade'
import { PanelPage } from '../../../components/panel-page'
import { CreateLink } from '../../../components/private-link'
import { ErrorState, LoadingState } from '../../../components/states'
import { StatusBadge } from '../../../components/status-badge'
import { Button } from '../../../components/ui/button'
import { Card } from '../../../components/ui/card'
import { ConfirmAction } from './InvoiceDetails'

type Balance = Balances['items'][number]

export function Receivables() {
  const { orgId, profileId, timezone } = usePanelSession()
  const zone = timezone ?? undefined
  const [overdue, setOverdue] = useState(false)
  const [pages, setPages] = useState<string[]>([])
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState<{ row: Balance; action: 'remind' | 'link' } | null>(null)
  const share = useShareInvoice()
  const cursor = pages.at(-1)
  const params = new URLSearchParams({ limit: '25' })
  if (overdue) params.set('overdue', 'true')
  if (cursor) params.set('cursor', cursor)
  const list = useQuery({
    queryKey: scopedKey(orgId, profileId, 'receivables', overdue, cursor),
    queryFn: () => request<Balances>('/v1/payments/receivables?' + params, {
      headers: { 'X-Expected-Profile-Id': profileId },
    }, { schema: receivablesSchema }),
  })
  const next = list.data?.nextCursor
  const close = () => setDialog(null)
  const reload = () => { close(); void list.refetch() }
  const selected = dialog?.row

  return (
    <PanelPage
      title="Accounts receivable"
      description="Outstanding invoices in AUD, including GST where applicable."
      badge={<StatusBadge tone="info">Manager Role · Collection Only</StatusBadge>}
    >
      <div className="flex items-start gap-2.5 rounded-lg border border-border bg-surface-container px-4 py-3 text-sm text-foreground">
        <Lock className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
        <p>Business-wide revenue totals, Stripe bank payouts, profit margins, and BAS reports are restricted to the <strong>Owner</strong> account.</p>
      </div>
      {selected && (dialog.action === 'link' ? (
        <CreateLink customerName={selected.customerName!} onCancel={close} onClose={close} onReload={reload}
          onCreate={async idempotencyKey => {
            const result = await share({ id: selected.id, expectedOutstandingCents: selected.owedCents, idempotencyKey })
            return { url: result.url, expiry: 'Expires ' + formatDateTime(result.expiresAt, zone) + '.' }
          }}>
          <p className="break-words text-sm">Create a payment link for <strong>{selected.customerName}</strong> on {selected.number}?</p>
          <p className="text-sm">Outstanding · <strong>{formatAUD(selected.owedCents)}</strong></p>
          <p className="text-sm text-muted-foreground">Copy and send the link yourself. No SMS will be sent.</p>
        </CreateLink>
      ) : (
        <ConfirmAction action="remind" invoice={selected} amount={selected.owedCents}
          onCancel={close} onReload={reload} onSuccess={message => { setNotice(message); close() }} />
      ))}
      <Card className="gap-0 overflow-hidden py-0">
        <div role="group" aria-label="Invoice filter" className="flex flex-wrap gap-2 border-b p-4">
          {[false, true].map(value => (
            <Button key={String(value)} aria-pressed={value === overdue} variant={value === overdue ? 'secondary' : 'ghost'}
              className="min-h-11" onClick={() => { setPages([]); setOverdue(value); setNotice('') }}>
              {value ? 'Overdue only' : 'All outstanding'}
            </Button>
          ))}
        </div>
        <div role="status" className="empty:hidden px-5 pt-4 text-sm font-medium">{notice}</div>
        {list.isPending ? <LoadingState label="Loading outstanding invoices" /> : list.error ? (
          <ErrorState message={list.error.message} onRetry={() => list.refetch()} />
        ) : list.data.items.length === 0 ? (
          <p role="status" className="p-6 text-sm text-muted-foreground">{overdue ? 'No overdue invoices.' : 'No open balances.'}</p>
        ) : (
          <ul className="divide-y">
            {list.data.items.map(row => (
              <li key={row.id} className="grid items-center gap-4 p-5 text-sm sm:grid-cols-2 xl:grid-cols-[1fr_0.85fr_1fr_auto]">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="rounded-full bg-muted p-2.5"><ReceiptText aria-hidden className="size-4" /></span>
                  <div className="min-w-0 break-words">
                    <p className="font-medium">{row.customerName || 'Customer unavailable'}</p>
                    <p className="text-xs text-muted-foreground">{row.number}</p>
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold tabular-nums">{formatAUD(row.owedCents)}</p>
                  <p className={row.overdue ? 'text-xs font-medium text-destructive' : 'text-xs text-muted-foreground'}>
                    {row.overdue ? 'Overdue' : row.dueAt ? 'Due' : 'No due date'}
                    {row.dueAt && ' · ' + formatDate(row.dueAt, zone)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Last reminder</p>
                  <p>{row.lastRemindedAt ? formatDateTime(row.lastRemindedAt, zone) : 'None sent'}</p>
                </div>
                <div role="group" aria-label={'Actions for ' + row.number} className="flex flex-wrap gap-2">
                  <Button variant="outline" className="min-h-11" disabled={!row.customerName}
                    onClick={() => { setNotice(''); setDialog({ row, action: 'link' }) }}>
                    <Link2 aria-hidden /> Payment link
                  </Button>
                  <Button variant="outline" className="min-h-11" disabled={!row.canRemind}
                    onClick={() => { setNotice(''); setDialog({ row, action: 'remind' }) }}>
                    <MessageSquare aria-hidden /> Send reminder
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {(cursor || next) && (
          <div className="flex justify-end gap-2 border-t p-4">
            <Button variant="outline" className="min-h-11" disabled={!cursor} onClick={() => setPages(pages.slice(0, -1))}>Previous</Button>
            <Button variant="outline" className="min-h-11" disabled={!next} onClick={() => next && setPages([...pages, next])}>Next</Button>
          </div>
        )}
      </Card>
    </PanelPage>
  )
}
