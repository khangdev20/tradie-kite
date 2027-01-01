'use client'

import { useState } from 'react'
import { FormDialog, useIntentKey } from '../../../components/form-dialog'
import { Button } from '../../../components/ui/button'
import { PanelApiError } from '../../../lib/api'
import type { QuotesSummary } from '../../../lib/api/facade'
import { formatAUD } from '../../../lib/format'
import { useNudgeQuotes } from '../../../lib/queries/facade'

type Batch = { revision: string; recipients: NonNullable<QuotesSummary['nudgeRecipients']> }
const unavailable = {
  setup: 'Reminders need a verified two-way SMS number.',
  preferences: 'We couldn’t check SMS permissions. Try again later.',
  hours: 'Reminders are available from 8 am to 7 pm in business time.',
}

export function NudgeQuotes({ summary, hasOpenQuotes }: { summary?: QuotesSummary; hasOpenQuotes: boolean }) {
  const nudge = useNudgeQuotes()
  const [review, setReview] = useState<Batch | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const intent = useIntentKey()
  const recipients = summary?.nudgeRecipients
  const revision = summary?.nudgeRevision
  const batch = revision && recipients?.length && recipients.length === summary?.nudgeEligibleCount &&
    !summary.nudgeUnavailable ? { revision, recipients } : null
  const conflict = nudge.error instanceof PanelApiError &&
    (nudge.error.details as { code?: string } | undefined)?.code === 'NUDGE_GROUP_CHANGED'
  const changed = review && !nudge.isPending && (conflict || review.revision !== batch?.revision)
  const sent = nudge.data?.nudged
  const chosen = review?.recipients.filter(item => selected.includes(item.quoteId)) ?? []
  const segments = chosen.reduce((sum, item) => sum + item.segments, 0)
  const hint = summary?.nudgeUnavailable ? unavailable[summary.nudgeUnavailable]
    : 'No reminders due. Only customers who opted in to quote reminders are eligible.'

  if (!hasOpenQuotes && !batch && !review && sent == null) return null

  return (
    <div className="flex max-w-full flex-col items-start sm:items-end">
      <Button
        type="button"
        variant="outline"
        disabled={!batch || nudge.isPending}
        aria-describedby={!batch && sent == null ? 'nudge-availability' : undefined}
        onClick={() => { nudge.reset(); setSelected([]); setReview(batch) }}
      >
        Nudge open quotes
      </Button>
      {!batch && sent == null && (
        <p id="nudge-availability" className="mt-2 max-w-sm text-xs text-muted-foreground sm:text-right">{hint}</p>
      )}
      <p role="status" className="mt-2 max-w-sm text-xs font-medium text-foreground empty:hidden">
        {sent != null && (sent === selected.length
          ? `${sent} reminder${sent === 1 ? '' : 's'} submitted.`
          : `${sent} submitted. ${selected.length - sent} skipped due to SMS preferences or sending limits.`)}
      </p>
      {review && (
        <FormDialog
          title="Review quote reminders"
          submitLabel="Send nudges"
          pending={nudge.isPending}
          dirty={false}
          disabled={!!changed || !chosen.length}
          onCancel={() => setReview(null)}
          error={changed
            ? 'The reminder list changed. Some reminders may already have been submitted. Cancel and review the latest list.'
            : nudge.error?.message}
          onSubmit={() => {
            const body = { nudgeRevision: review.revision, quoteIds: chosen.map(row => row.quoteId) }
            nudge.mutate({ ...body, idempotencyKey: intent(body) }, { onSuccess: () => setReview(null) })
          }}
        >
          <p className="text-sm">
            Choose the quotes to follow up by SMS. Each was sent over 72 hours ago. Up to two reminders per quote, at least 72 hours apart.
          </p>
          <ul aria-label="Recipients" className="space-y-3">
            {review.recipients.map(item => {
              const checked = selected.includes(item.quoteId)
              return (
                <li key={item.quoteId} className={checked ? 'rounded-lg border border-primary bg-primary-container/40' : 'rounded-lg border border-border'}>
                  <label className="flex min-h-11 cursor-pointer items-start gap-3 p-3 text-sm">
                    <input
                      type="checkbox" checked={checked} disabled={!!changed}
                      className="mt-0.5 size-5 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2"
                      onChange={() => setSelected(ids => checked ? ids.filter(id => id !== item.quoteId) : [...ids, item.quoteId])}
                    />
                    <span className="min-w-0 flex-1 break-words">
                      <span className="flex flex-wrap justify-between gap-x-2 font-medium">
                        <span>{item.customerName}</span>
                        <span className="text-xs text-muted-foreground">Mobile ending {item.phoneEnding}</span>
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">{item.reference} · {item.jobTitle}</span>
                      <span className="mt-1 block font-medium tabular-nums">
                        {item.startingPrice && 'From '}AUD {formatAUD(item.totalCents)}{' '}
                        <span className="text-xs font-normal">
                          {item.startingPrice ? `GST ${formatAUD(item.gstCents)}` : item.gstCents ? 'incl. GST' : 'no GST'}
                        </span>
                      </span>
                    </span>
                  </label>
                  <div className="mx-3 border-t py-3 text-xs">
                    <p className="font-medium text-muted-foreground">SMS preview · {item.segments} segment{item.segments === 1 ? '' : 's'}</p>
                    <p className="mt-1 break-words leading-5">{item.message}</p>
                  </div>
                </li>
              )
            })}
          </ul>
          <p role="status" aria-live="polite" className="text-sm font-medium">
            {chosen.length} of {review.recipients.length} reminders selected · {segments} SMS segment{segments === 1 ? '' : 's'}
          </p>
        </FormDialog>
      )}
    </div>
  )
}
