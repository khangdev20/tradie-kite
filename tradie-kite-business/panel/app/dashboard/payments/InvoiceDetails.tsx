'use client'

import { Button } from '../../../components/ui/button'
import { useState } from 'react'
import type { PanelInvoiceDetail } from '@tradiemate/contracts/panel'
import { usePanelSession } from '../../panel-session'
import { useInvoice, useIssueInvoice, useRemindInvoice, useShareInvoice } from '../../../lib/queries/facade'
import { invoiceStatus } from '../../../lib/adapters/payments'
import { PanelApiError } from '../../../lib/api'
import { formatAUD, formatDate, formatDateTime } from '../../../lib/format'
import { FormDialog, useIntentKey } from '../../../components/form-dialog'
import { SavedLines } from '../../../components/price-lines'
import { CreateLink } from '../../../components/private-link'
import { LoadingState, ErrorState } from '../../../components/states'
import { InvoiceBreakdown } from './InvoiceBreakdown'

export type InvoiceSelection = { id: string; job?: { jobId: string; customerId: string } }
type Step = { name: 'view' } | { name: 'issue' | 'remind' | 'link'; snapshot: PanelInvoiceDetail }

export function InvoiceDetails({ id, job, onClose }: InvoiceSelection & { onClose: () => void }) {
  const timezone = usePanelSession().timezone ?? undefined
  const invoice = useInvoice(id)
  const share = useShareInvoice()
  // The confirmation and the write must reference the same balance, even if
  // background polling finds a new payment while the dialog is open.
  const [step, setStep] = useState<Step>({ name: 'view' })
  const [notice, setNotice] = useState('')
  function back() { setStep({ name: 'view' }) }
  function reload() {
    back()
    void invoice.refetch()
  }

  if (step.name === 'link') {
    const current = step.snapshot
    const receipt = current.status === 'PAID'
    return (
      <CreateLink customerName={current.customerName!} onCancel={back} onReload={reload} onClose={onClose}
        onCreate={async (idempotencyKey) => {
          const result = await share({ id, expectedOutstandingCents: current.outstandingCents, idempotencyKey })
          return { url: result.url, expiry: `Expires ${formatDateTime(result.expiresAt, timezone)}.` }
        }}>
        <p className="break-words">Create a {receipt ? 'receipt' : 'payment'} link for <strong>{current.customerName}</strong> on invoice <strong>{current.number}</strong>?</p>
        <p>{receipt ? 'Paid' : 'Outstanding'} · <strong>{formatAUD(receipt ? current.paidCents : current.outstandingCents)}</strong></p>
        <p>You’ll need to copy and send this link yourself.</p>
      </CreateLink>
    )
  }

  if (step.name !== 'view') {
    return <ConfirmAction action={step.name} invoice={step.snapshot} onCancel={back} onReload={reload}
      onSuccess={message => { setNotice(message); back() }} />
  }

  const matchesJob = !job || (invoice.data?.jobId === job.jobId && invoice.data.customerId === job.customerId)
  const current = invoice.data?.id === id && matchesJob && !invoice.error ? invoice.data : undefined
  const canPay = current && (current.status === 'SENT' || current.status === 'OVERDUE') && current.outstandingCents > 0
  const receipt = current?.status === 'PAID' && current.outstandingCents === 0
  return (
    <FormDialog title="Invoice details" pending={false} dirty={false} hideCancel submitLabel="Done"
      onSubmit={onClose} onCancel={onClose}>
      {notice && <p role="status" className="font-medium">{notice}</p>}
      {invoice.isFetching ? <LoadingState label="Loading invoice" /> : !current ? (
        <ErrorState message="Couldn’t open this invoice." onRetry={reload} />
      ) : (
        <>
          <div className="break-words">
            <h3 className="font-semibold">{current.number} · {invoiceStatus[current.status]?.label}</h3>
            <p>{current.customerName || 'Customer unavailable'}</p>
            {current.jobTitle && <p className="text-[13px] text-tm-os-muted">{current.jobTitle}</p>}
            {current.paidAt && receipt && <p>Paid {formatDate(current.paidAt, timezone)}</p>}
            {current.dueAt && canPay && <p>Due {formatDate(current.dueAt, timezone)}</p>}
          </div>
          {current.approvedLineCount ? (
            <>
              <h3 className="font-medium">Accepted quote</h3>
              <SavedLines items={current.items.slice(0, current.approvedLineCount)} />
              {current.approvedLineCount < current.items.length && (
                <>
                  <h3 className="font-medium">Additional work</h3>
                  <SavedLines items={current.items.slice(current.approvedLineCount)} />
                </>
              )}
            </>
          ) : <SavedLines items={current.items} />}
          <InvoiceBreakdown totals={current}
            balance={current.status !== 'DRAFT' && current.status !== 'VOID' ? current : undefined} />
          {current.status !== 'VOID' && (!current.customerName || !current.customerId) ? (
            <p role="alert">Check the customer before taking any action on this invoice.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {current.status === 'DRAFT' && (
                <Button className="min-h-12!" onClick={() => setStep({ name: 'issue', snapshot: current })}>Issue invoice</Button>
              )}
              {(canPay || receipt) && (
                <Button className="min-h-12!" onClick={() => setStep({ name: 'link', snapshot: current })}>
                  {receipt ? 'Receipt link' : 'Payment link'}
                </Button>
              )}
              {canPay && (
                <Button className="min-h-11!" variant="secondary"
                  onClick={() => setStep({ name: 'remind', snapshot: current })}>Send reminder</Button>
              )}
            </div>
          )}
        </>
      )}
    </FormDialog>
  )
}

function ConfirmAction({ action, invoice, onCancel, onReload, onSuccess }: {
  action: 'issue' | 'remind'
  invoice: PanelInvoiceDetail
  onCancel: () => void
  onReload: () => void
  onSuccess: (message: string) => void
}) {
  const issue = useIssueInvoice()
  const remind = useRemindInvoice()
  const intent = useIntentKey()
  const issuing = action === 'issue'
  const { error, isPending } = issuing ? issue : remind
  const changed = error instanceof PanelApiError && error.status === 409
  // A draft has no outstanding debt until issued.
  const amount = issuing ? invoice.totalCents : invoice.outstandingCents
  function submit() {
    const body = { id: invoice.id, expectedOutstandingCents: amount }
    const input = { ...body, idempotencyKey: intent(body) }
    if (issuing) issue.mutate(input, { onSuccess: () => onSuccess('Invoice issued.') })
    else remind.mutate(input, { onSuccess: () => onSuccess('Reminder submitted.') })
  }
  return (
    <FormDialog title={issuing ? 'Issue this invoice?' : 'Send a payment reminder?'} dirty={false}
      submitLabel={changed ? 'Reload invoice' : issuing ? 'Confirm issue' : 'Confirm reminder'}
      pending={isPending} error={error?.message} onSubmit={changed ? onReload : submit} onCancel={onCancel}>
      <p className="break-words"><strong>{invoice.number}</strong> · {invoice.customerName}</p>
      <p>{issuing ? 'Total' : 'Outstanding'} · <strong>{formatAUD(amount)}</strong></p>
      <p>{issuing
        ? 'This will issue the invoice without messaging the customer.'
        : 'We’ll text this customer a reminder for the outstanding amount.'}</p>
    </FormDialog>
  )
}
