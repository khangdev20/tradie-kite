'use client'

import { useState } from 'react'
import { quoteAlternatives, quoteGroupNames, quoteReference, type PanelQuoteDetail } from '@tradiemate/contracts/panel'
import { useQuote, useShareQuote, useMarkQuoteSent } from '../../../lib/queries/facade'
import { usePanelSession } from '../../panel-session'
import { formatAUD, formatDate, formatDateTime } from '../../../lib/format'
import { FormDialog, useIntentKey } from '../../../components/form-dialog'
import { SavedLines } from '../../../components/price-lines'
import { CreateLink } from '../../../components/private-link'
import { LoadingState, ErrorState } from '../../../components/states'
import { StatusBadge } from '../../../components/status-badge'
import { Button } from '../../../components/ui/button'
import { JobScheduleLink } from '../../../components/job-schedule-link'
import { Switch } from '../../../components/ui/switch'
import { QuoteDraft } from './QuoteDraft'

const decisions = {
  draft: 'Draft', sent: 'Awaiting response', accepted: 'Accepted', declined: 'Declined', expired: 'Expired',
} as const

function hasChoices(quote: PanelQuoteDetail) {
  return quote.status !== 'accepted' && quote.items.some(item => item.isOptional || item.optionGroup)
}

function QuoteItems({ quote }: { quote: PanelQuoteDetail }) {
  const { items, gstRegistered } = quote
  const extras = items.filter(item => item.isOptional)
  const common = items.filter(item => !item.isOptional && !item.optionGroup)
  const chosen = items.find(item => item.optionGroup)?.optionGroup
  if (!hasChoices(quote)) {
    return (
      <>
        {chosen && <p className="text-sm font-semibold">Selected package · {quoteGroupNames[chosen]}</p>}
        <SavedLines items={items} />
      </>
    )
  }
  const options = quoteAlternatives(items.map(item => ({ ...item, lineTotalCents: item.lineTotalCents ?? 0 })), !!gstRegistered)
  return (
    <div className="space-y-4 text-sm">
      <p className="text-muted-foreground">AUD · {gstRegistered ? 'Package prices include GST. Line prices are ex GST.' : 'No GST.'}</p>
      {common.length > 0 && <div className="space-y-2">
        <h4 className="font-semibold">Required work</h4>
        <SavedLines items={common} />
      </div>}
      {options.map(({ optionGroup, totalCents }) => (
        <div key={optionGroup} className="space-y-2">
          <h4 className="flex flex-wrap justify-between gap-1 font-semibold">
            <span>{quoteGroupNames[optionGroup]}</span><span>{formatAUD(totalCents)}</span>
          </h4>
          <SavedLines items={items.filter(item => item.optionGroup === optionGroup)} />
        </div>
      ))}
      {extras.length > 0 && <div className="space-y-2">
        <h4 className="font-semibold">Optional extras</h4>
        <SavedLines items={extras} />
      </div>}
    </div>
  )
}

type Step = { name: 'view' } | { name: 'edit' | 'share' | 'mark'; snapshot: PanelQuoteDetail }

export function QuoteDetails({ id, onClose }: { id: string; onClose: () => void }) {
  const quote = useQuote(id)
  const { timezone } = usePanelSession()
  const share = useShareQuote()
  const mark = useMarkQuoteSent()
  const intent = useIntentKey()
  const [auto, setAuto] = useState(false)
  const [step, setStep] = useState<Step>({ name: 'view' })

  function reload() {
    setStep({ name: 'view' })
    void quote.refetch()
  }

  if (step.name === 'edit') {
    return (
      <QuoteDraft
        initial={step.snapshot}
        gstRegistered={step.snapshot.gstRegistered}
        onCancel={() => setStep({ name: 'view' })}
        onReload={reload}
        onSaved={reload}
      />
    )
  }

  if (step.name === 'mark') {
    const current = step.snapshot
    const payload = { id, updatedAt: current.updatedAt,
      ...(auto !== !!current.autoNudgeEnabled && { autoNudgeEnabled: auto }) }
    return (
      <FormDialog
        title={current.sentAt ? 'SMS reminders' : 'Confirm external send'}
        pending={mark.isPending}
        dirty={false}
        error={mark.error?.message}
        submitLabel={current.sentAt ? 'Save reminders' : 'Mark as sent'}
        onCancel={reload}
        onSubmit={() => mark.mutate({ ...payload, idempotencyKey: intent(payload) }, { onSuccess: reload })}
      >
        {current.sentAt ? <p className="break-words text-sm">{current.customerName} · {quoteReference(id)} · {formatAUD(current.totalCents)}</p> : <>
        <p className="break-words text-sm">Have you sent quote <strong>{quoteReference(id)}</strong> {hasChoices(current) ? 'from' : 'for'} AUD {formatAUD(current.totalCents)} to <strong>{current.customerName}</strong>?</p>
        <p className="text-sm text-muted-foreground">
          Only confirm after sharing the link with the customer. This records the first send now and starts the 72-hour wait for reminders. It won’t send a message.
        </p>
        </>}
        <div className="space-y-1 rounded-lg border p-3">
          <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-medium">
            Automatic SMS reminders
            <Switch checked={auto} onCheckedChange={setAuto} aria-describedby="reminders-help"
              disabled={!current.autoNudgeAvailable && !current.autoNudgeEnabled} />
          </label>
          <p id="reminders-help" className="text-xs leading-5 text-muted-foreground">
            After 3 and 7 days without a decision, between 8 am and 7 pm in business time. Requires customer consent.
            Two reminders maximum, including manual sends. SMS charges may apply.
          </p>
          {!current.autoNudgeAvailable && <p className="text-xs text-muted-foreground">
            Paused until a verified two-way SMS line and the reminder worker are available.
          </p>}
        </div>
      </FormDialog>
    )
  }

  if (step.name === 'share') {
    const current = step.snapshot
    return (
      <CreateLink
        customerName={current.customerName}
        onCancel={() => setStep({ name: 'view' })}
        onClose={onClose}
        onReload={reload}
        onCreate={async (idempotencyKey) => {
          const result = await share({ id, updatedAt: current.updatedAt, idempotencyKey })
          return { url: result.url, expiry: `Valid through ${formatDate(result.validUntil, 'UTC')}.` }
        }}
      >
        <p className="break-words text-sm text-foreground">
          Create a private link for <strong>{current.customerName}</strong> to review a quote {hasChoices(current) ? 'from' : 'for'}{' '}
          <strong>{formatAUD(current.totalCents)}</strong>?
        </p>
        <p className="text-sm text-muted-foreground">
          {current.validUntil
            ? `The original expiry stays at ${formatDate(current.validUntil, 'UTC')}.`
            : 'The quote becomes read-only when you create the link.'}{' '}
          Send the link yourself.{!current.sentAt && ' Then reopen this quote and choose Mark as sent.'}
        </p>
      </CreateLink>
    )
  }

  const current = quote.data?.id === id && !quote.error ? quote.data : undefined
  return (
    <FormDialog
      title="Quote details"
      pending={false}
      dirty={false}
      hideCancel
      submitLabel="Done"
      onSubmit={onClose}
      onCancel={onClose}
    >
      {quote.isFetching ? (
        <LoadingState label="Loading quote" />
      ) : !current ? (
        <ErrorState message="Couldn’t open this quote." onRetry={reload} />
      ) : (
        <div className="space-y-4">
          <div className="space-y-1 break-words">
            <StatusBadge tone={current.status === 'accepted' ? 'positive' : current.status === 'declined' ? 'danger' : 'neutral'}>
              {current.status === 'sent' && !current.sentAt ? 'Send not confirmed' : decisions[current.status]}
            </StatusBadge>
            <h3 className="pt-1 text-base font-semibold text-foreground">{current.customerName}</h3>
            <p className="text-xs text-muted-foreground">{quoteReference(id)}</p>
            {current.sentAt && (
              <p role="status" className="text-sm text-foreground">
                Sent {formatDateTime(current.sentAt, timezone ?? undefined)} · {current.nudgeCount ?? 0} of 2 reminders
              </p>
            )}
            {current.jobId && (
              <p className="text-sm text-foreground">Linked job · {current.jobTitle || 'Untitled job'}</p>
            )}
            {current.jobId && current.jobStatus === 'UPCOMING' && (
              <JobScheduleLink id={current.jobId} scheduledAt={current.jobScheduledAt ?? null} />
            )}
            {current.validUntil && (
              <p className="text-xs text-muted-foreground">
                {current.status === 'expired' ? 'Expired' : 'Valid through'} {formatDate(current.validUntil, 'UTC')}
              </p>
            )}
          </div>
          {!!current.depositCents && (
            <div className="rounded-lg border bg-muted/40 p-3 text-sm">
              <p className="font-semibold">
                {current.depositPaid ? 'Deposit paid' : current.status === 'accepted' ? 'Deposit pending' : 'Deposit on acceptance'}
                {current.depositPercentBps ? ` · ${current.depositPercentBps / 100}%` : ''}
              </p>
              <p>{current.depositPercentBps && hasChoices(current) ? 'From ' : ''}{formatAUD(current.depositCents)}
                {current.status === 'accepted' && ' · Applied to the invoice once paid'}</p>
            </div>
          )}
          <QuoteItems quote={current} />
          <dl className="space-y-1.5 text-sm tabular-nums">
            <div className="flex flex-wrap justify-between gap-2 text-muted-foreground">
              <dt>GST</dt>
              <dd>{formatAUD(current.gstCents)}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 font-semibold text-foreground">
              <dt>{hasChoices(current) ? 'Starting price (AUD)' : 'Total (AUD)'}</dt>
              <dd>{formatAUD(current.totalCents)}</dd>
            </div>
          </dl>
          {(current.status === 'draft' || current.status === 'sent') && (
            <div className="flex flex-wrap gap-2 pt-1">
              {current.status === 'draft' && (
                <Button type="button" variant="outline" onClick={() => setStep({ name: 'edit', snapshot: current })}>
                  Edit draft
                </Button>
              )}
              {current.status === 'sent' && !current.sentAt && current.validUntil && (
                <Button type="button" onClick={() => { mark.reset(); setAuto(false); setStep({ name: 'mark', snapshot: current }) }}>
                  Mark as sent
                </Button>
              )}
              {current.status === 'sent' && current.sentAt && (current.nudgeCount ?? 0) < 2 && (
                <Button type="button" variant="outline" onClick={() => {
                  mark.reset()
                  setAuto(!!current.autoNudgeEnabled)
                  setStep({ name: 'mark', snapshot: current })
                }}>
                  SMS reminders · {current.autoNudgeEnabled ? current.autoNudgeAvailable ? 'On' : 'Paused' : 'Off'}
                </Button>
              )}
              <Button type="button" variant={current.status === 'sent' ? 'outline' : 'default'} onClick={() => setStep({ name: 'share', snapshot: current })}>
                {current.status === 'sent' ? 'Create another link' : 'Create link'}
              </Button>
            </div>
          )}
        </div>
      )}
    </FormDialog>
  )
}
