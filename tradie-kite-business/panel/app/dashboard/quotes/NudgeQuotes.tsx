'use client'

import { useState } from 'react'
import { FormDialog, useIntentKey } from '../../../components/form-dialog'
import { Button } from '../../../components/ui/button'
import { PanelApiError } from '../../../lib/api'
import type { QuotesSummary } from '../../../lib/api/facade'
import { useNudgeQuotes } from '../../../lib/queries/facade'

type Batch = { revision: string; recipients: NonNullable<QuotesSummary['nudgeRecipients']> }

export function NudgeQuotes({ summary, hasOpenQuotes }: { summary?: QuotesSummary; hasOpenQuotes: boolean }) {
  const nudge = useNudgeQuotes()
  const [review, setReview] = useState<Batch | null>(null)
  const intent = useIntentKey()
  const recipients = summary?.nudgeRecipients
  const revision = summary?.nudgeRevision
  const batch = revision && recipients?.length && recipients.length === summary?.nudgeEligibleCount
    ? { revision, recipients } : null
  const conflict = nudge.error instanceof PanelApiError &&
    (nudge.error.details as { code?: string } | undefined)?.code === 'NUDGE_GROUP_CHANGED'
  const changed = review && !nudge.isPending && (conflict || review.revision !== batch?.revision)
  const sent = nudge.data?.nudged

  if (!hasOpenQuotes && !batch && !review && sent == null) return null

  return (
    <div className="flex max-w-full flex-col items-start sm:items-end">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!batch || nudge.isPending}
        aria-describedby={summary?.nudgeEligibleCount === 0 ? 'nudge-availability' : undefined}
        onClick={() => { nudge.reset(); setReview(batch) }}
      >
        Nudge open quotes
      </Button>
      {summary?.nudgeEligibleCount === 0 && sent == null && (
        <p id="nudge-availability" className="mt-1 text-xs text-muted-foreground">No quotes are due for a reminder.</p>
      )}
      <p role="status" className="mt-2 text-xs font-medium text-emerald-800 empty:hidden">
        {sent != null && `${sent} reminder${sent === 1 ? '' : 's'} submitted.`}
      </p>
      {review && (
        <FormDialog
          title="Review quote reminders"
          submitLabel="Send nudges"
          pending={nudge.isPending}
          dirty={false}
          disabled={!!changed}
          onCancel={() => setReview(null)}
          error={changed
            ? 'The reminder list changed. Some reminders may already have been submitted. Cancel and review the latest names.'
            : nudge.error?.message}
          onSubmit={() => nudge.mutate(
            { nudgeRevision: review.revision, idempotencyKey: intent(review.revision) },
            { onSuccess: () => setReview(null) },
          )}
        >
          <p className="text-sm text-foreground">
            Send <strong>{review.recipients.length} reminder{review.recipients.length === 1 ? '' : 's'}</strong> by text?
          </p>
          <p className="text-xs text-muted-foreground">
            Each quote is still valid, has been waiting more than three days and had no reminder in the past three days.
          </p>
          <ol aria-label="Recipients" className="list-inside list-decimal divide-y border-y text-sm">
            {review.recipients.map(item => (
              <li key={item.quoteId} className="break-words py-2.5">{item.customerName}</li>
            ))}
          </ol>
        </FormDialog>
      )}
    </div>
  )
}
