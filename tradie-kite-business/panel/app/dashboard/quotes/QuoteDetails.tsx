'use client'

import { Button } from '../../../components/ui/button'
import { useState } from 'react'
import type { PanelQuoteDetail } from '@tradiemate/contracts/panel'
import { useQuote, useShareQuote } from '../../../lib/queries/facade'
import { formatAUD, formatDate } from '../../../lib/format'
import { FormDialog } from '../../../components/form-dialog'
import { SavedLines } from '../../../components/price-lines'
import { CreateLink } from '../../../components/private-link'
import { LoadingState, ErrorState } from '../../../components/states'
import { QuoteDraft } from './QuoteDraft'

const decisions = {
  draft: 'Draft', sent: 'Awaiting response', accepted: 'Accepted', declined: 'Declined', expired: 'Expired',
} as const

type Step = { name: 'view' } | { name: 'edit' | 'share'; snapshot: PanelQuoteDetail }

export function QuoteDetails({ id, onClose }: { id: string; onClose: () => void }) {
  const quote = useQuote(id)
  const share = useShareQuote()
  // Capture the version the user actually opened. A refetch must never silently
  // advance the version they are editing or confirming for a customer.
  const [step, setStep] = useState<Step>({ name: 'view' })

  function reload() {
    setStep({ name: 'view' })
    void quote.refetch()
  }

  if (step.name === 'edit') {
    return (
      <QuoteDraft initial={step.snapshot} gstRegistered={step.snapshot.gstRegistered}
        onCancel={() => setStep({ name: 'view' })} onReload={reload} onSaved={reload} />
    )
  }

  if (step.name === 'share') {
    const current = step.snapshot
    return (
      <CreateLink customerName={current.customerName} onCancel={() => setStep({ name: 'view' })}
        onClose={onClose} onReload={reload} onCreate={async (idempotencyKey) => {
          const result = await share({ id, updatedAt: current.updatedAt, idempotencyKey })
          return { url: result.url, expiry: `Valid through ${formatDate(result.validUntil, 'UTC')}.` }
        }}>
        <p className="break-words">Create a private link for <strong>{current.customerName}</strong> to review a quote for <strong>{formatAUD(current.totalCents)}</strong>?</p>
        <p>{current.validUntil
          ? `The original expiry stays at ${formatDate(current.validUntil, 'UTC')}.`
          : 'The quote becomes read-only when you create the link.'} You’ll need to copy and send the link yourself.</p>
      </CreateLink>
    )
  }

  const current = quote.data?.id === id && !quote.error ? quote.data : undefined
  return (
    <FormDialog title="Quote details" pending={false} dirty={false} hideCancel submitLabel="Done" onSubmit={onClose} onCancel={onClose}>
      {quote.isFetching ? <LoadingState label="Loading quote" /> : !current ? (
        <ErrorState message="Couldn’t open this quote." onRetry={reload} />
      ) : (
        <>
          <div className="break-words">
            <p className="text-[13px] font-medium text-tm-os-muted">{decisions[current.status]}</p>
            <h3 className="mt-1 font-semibold">{current.customerName}</h3>
            {current.jobId && <p>Linked job · {current.jobTitle || 'Untitled job'}</p>}
            {current.validUntil && <p className="mt-1 text-[13px] text-tm-os-muted">
              {current.status === 'expired' ? 'Expired' : 'Valid through'} {formatDate(current.validUntil, 'UTC')}
            </p>}
          </div>
          <SavedLines items={current.items} />
          <dl className="space-y-1 tabular-nums">
            <div className="flex flex-wrap justify-between gap-2 text-tm-os-muted"><dt>GST</dt><dd>{formatAUD(current.gstCents)}</dd></div>
            <div className="flex flex-wrap justify-between gap-2 font-semibold"><dt>Total (AUD)</dt><dd>{formatAUD(current.totalCents)}</dd></div>
          </dl>
          {(current.status === 'draft' || current.status === 'sent') && (
            <div className="flex flex-wrap gap-2">
              {current.status === 'draft' && (
                <Button variant="secondary" className="min-h-11!" onClick={() => setStep({ name: 'edit', snapshot: current })}>Edit draft</Button>
              )}
              <Button className="min-h-12!" onClick={() => setStep({ name: 'share', snapshot: current })}>
                {current.status === 'sent' ? 'Create another link' : 'Create link'}
              </Button>
            </div>
          )}
        </>
      )}
    </FormDialog>
  )
}
