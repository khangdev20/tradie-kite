'use client'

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
import { Alert, AlertDescription } from '../../../components/ui/alert'
import { Button } from '../../../components/ui/button'
import { InvoiceBreakdown } from './InvoiceBreakdown'

export type InvoiceSelection = { id: string; job?: { jobId: string; customerId: string } }
type Step = { name: 'view' } | { name: 'issue' | 'remind' | 'link'; snapshot: PanelInvoiceDetail }

export function InvoiceDetails({ id, job, onClose }: InvoiceSelection & { onClose: () => void }) {
  const timezone = usePanelSession().timezone ?? undefined
  const invoice = useInvoice(id)
  const share = useShareInvoice()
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
      <CreateLink
        customerName={current.customerName!}
        onCancel={back}
        onReload={reload}
        onClose={onClose}
        onCreate={async (idempotencyKey) => {
          const result = await share({ id, expectedOutstandingCents: current.outstandingCents, idempotencyKey })
          return { url: result.url, expiry: `Expires ${formatDateTime(result.expiresAt, timezone)}.` }
        }}
      >
        <p className="break-words text-sm text-foreground">
          Create a {receipt ? 'receipt' : 'payment'} link for <strong>{current.customerName}</strong> on invoice{' '}
          <strong>{current.number}</strong>?
        </p>
        <p className="text-sm text-foreground">
          {receipt ? 'Paid' : 'Outstanding'} · <strong>{formatAUD(receipt ? current.paidCents : current.outstandingCents)}</strong>
        </p>
        <p className="text-sm text-muted-foreground">You’ll need to copy and send this link yourself.</p>
      </CreateLink>
    )
  }

  if (step.name !== 'view') {
    return (
      <ConfirmAction
        action={step.name}
        invoice={step.snapshot}
        amount={step.name === 'issue' ? step.snapshot.totalCents - step.snapshot.paidCents : step.snapshot.outstandingCents}
        showTotal={!step.snapshot.paidCents}
        onCancel={back}
        onReload={reload}
        onSuccess={message => { setNotice(message); back() }}
      />
    )
  }

  const matchesJob = !job || (invoice.data?.jobId === job.jobId && invoice.data.customerId === job.customerId)
  const current = invoice.data?.id === id && matchesJob && !invoice.error ? invoice.data : undefined
  const canPay = current && (current.status === 'SENT' || current.status === 'OVERDUE') && current.outstandingCents > 0
  const receipt = current?.status === 'PAID' && current.outstandingCents === 0

  return (
    <FormDialog
      title="Invoice details"
      pending={false}
      dirty={false}
      hideCancel
      submitLabel="Done"
      onSubmit={onClose}
      onCancel={onClose}
    >
      {notice && (
        <Alert role="status">
          <AlertDescription className="font-medium text-foreground">{notice}</AlertDescription>
        </Alert>
      )}
      {invoice.isFetching ? (
        <LoadingState label="Loading invoice" />
      ) : !current ? (
        <ErrorState message="Couldn’t open this invoice." onRetry={reload} />
      ) : (
        <div className="space-y-4">
          <div className="space-y-1 break-words text-sm">
            <h3 className="text-base font-semibold text-foreground">
              {current.number} · {invoiceStatus[current.status]?.label}
            </h3>
            <p className="text-foreground">{current.customerName || 'Customer unavailable'}</p>
            {current.jobTitle && <p className="text-xs text-muted-foreground">{current.jobTitle}</p>}
            {current.paidAt && receipt && <p className="text-xs text-muted-foreground">Paid {formatDate(current.paidAt, timezone)}</p>}
            {current.dueAt && canPay && <p className="text-xs text-muted-foreground">Due {formatDate(current.dueAt, timezone)}</p>}
          </div>

          {current.approvedLineCount ? (
            <div className="space-y-3">
              <h3 className="text-sm font-medium text-foreground">Accepted quote</h3>
              <SavedLines items={current.items.slice(0, current.approvedLineCount)} />
              {current.approvedLineCount < current.items.length && (
                <>
                  <h3 className="text-sm font-medium text-foreground">Additional work</h3>
                  <SavedLines items={current.items.slice(current.approvedLineCount)} />
                </>
              )}
            </div>
          ) : (
            <SavedLines items={current.items} />
          )}

          <InvoiceBreakdown
            totals={current}
            balance={current.status === 'DRAFT' && current.paidCents > 0
              ? { paidCents: current.paidCents, outstandingCents: current.totalCents - current.paidCents }
              : current.status !== 'DRAFT' && current.status !== 'VOID' ? current : undefined}
          />

          {current.status !== 'VOID' && (!current.customerName || !current.customerId) ? (
            <Alert variant="destructive">
              <AlertDescription>Check the customer before taking any action on this invoice.</AlertDescription>
            </Alert>
          ) : (
            <div className="flex flex-wrap gap-2 pt-1">
              {current.status === 'DRAFT' && (
                <Button type="button" onClick={() => setStep({ name: 'issue', snapshot: current })}>
                  Issue invoice
                </Button>
              )}
              {(canPay || receipt) && (
                <Button type="button" onClick={() => setStep({ name: 'link', snapshot: current })}>
                  {receipt ? 'Receipt link' : 'Payment link'}
                </Button>
              )}
              {canPay && (
                <Button type="button" variant="outline" onClick={() => setStep({ name: 'remind', snapshot: current })}>
                  Send reminder
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </FormDialog>
  )
}

export function ConfirmAction({ action, invoice, onCancel, onReload, onSuccess, amount, showTotal }: {
  action: 'issue' | 'remind'
  invoice: Pick<PanelInvoiceDetail, 'id' | 'number' | 'customerName'>
  amount: number
  showTotal?: boolean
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

  function submit() {
    const body = { id: invoice.id, expectedOutstandingCents: amount }
    const input = { ...body, idempotencyKey: intent(body) }
    if (issuing) issue.mutate(input, { onSuccess: () => onSuccess('Invoice issued.') })
    else remind.mutate(input, { onSuccess: () => onSuccess('Reminder submitted.') })
  }

  return (
    <FormDialog
      title={issuing ? 'Issue this invoice?' : 'Send a payment reminder?'}
      dirty={false}
      submitLabel={changed ? 'Reload invoice' : issuing ? 'Confirm issue' : 'Confirm reminder'}
      pending={isPending}
      error={error?.message}
      onSubmit={changed ? onReload : submit}
      onCancel={onCancel}
    >
      <p className="break-words text-sm text-foreground">
        <strong>{invoice.number}</strong> · {invoice.customerName}
      </p>
      <p className="text-sm text-foreground">
        {issuing && showTotal ? 'Total' : 'Outstanding'} · <strong>{formatAUD(amount)}</strong>
      </p>
      <p className="text-sm text-muted-foreground">
        {issuing
          ? 'This will issue the invoice without messaging the customer.'
          : 'We’ll text this customer a reminder for the outstanding amount.'}
      </p>
    </FormDialog>
  )
}
