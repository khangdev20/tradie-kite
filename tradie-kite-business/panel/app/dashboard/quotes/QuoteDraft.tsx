'use client'

import { Button } from '../../../components/ui/button'
import { FieldLabel } from '../../../components/ui/field'
import { NativeSelect } from '../../../components/ui/native-select'
import { useState } from 'react'
import { panelQuoteDraftSchema, type PanelQuoteDetail } from '@tradiemate/contracts/panel'
import { CustomerPicker, type PickedCustomer } from '../../../components/customer-picker'
import { FormDialog, useIntentKey, type FormIssues } from '../../../components/form-dialog'
import { PriceLines, editableLine, priceInput, lineIssue } from '../../../components/price-lines'
import { ErrorState, LoadingState } from '../../../components/states'
import { LoadMore } from '../../../components/load-more'
import { useCustomerJobs, useSaveQuote } from '../../../lib/queries/facade'
import { PanelApiError } from '../../../lib/api'
import { formatDateTime } from '../../../lib/format'
import { usePanelSession } from '../../panel-session'

function QuoteJob({ customerId, value, onChange, initial }: {
  customerId: string
  value: string
  onChange: (value: string) => void
  initial?: PanelQuoteDetail
}) {
  const { timezone } = usePanelSession()
  const jobs = useCustomerJobs(customerId)
  const upcoming = jobs.items.filter(job => job.status === 'UPCOMING')
  return (
    <div>
      <FieldLabel unstyled className="block text-[13px] font-medium text-tm-os-muted">
        Job (optional)
        <NativeSelect value={value} onChange={event => onChange(event.target.value)}
          className="mt-1.5 block w-full">
          <option value="">No linked job</option>
          {value && !upcoming.some(job => job.jobId === value) && (
            <option value={value}>{initial?.jobTitle || 'Current job'}</option>
          )}
          {upcoming.map(job => <option key={job.jobId} value={job.jobId}>
            {job.title}{job.scheduledAt && ` · ${formatDateTime(job.scheduledAt, timezone ?? undefined)}`}
          </option>)}
        </NativeSelect>
      </FieldLabel>
      {jobs.isLoading && <LoadingState label="Loading jobs" rows={1} />}
      {jobs.error && <ErrorState message={jobs.error.message} onRetry={() => jobs.refetch()} />}
      {jobs.hasNextPage && <LoadMore loaded={jobs.items.length} noun="jobs" hasMore
        loading={jobs.isFetchingNextPage} onLoadMore={() => { void jobs.fetchNextPage() }} />}
    </div>
  )
}

export function QuoteDraft({ initial, onSaved, onCancel, onReload, gstRegistered }: {
  initial?: PanelQuoteDetail
  onSaved: (id: string) => void
  onCancel: () => void
  onReload?: () => void
  gstRegistered?: boolean
}) {
  const [customer, setCustomer] = useState<PickedCustomer | null>(initial ? {
    id: initial.customerId, name: initial.customerName, phone: '', suburb: null,
  } : null)
  const [jobId, setJobId] = useState(initial?.jobId ?? '')
  const [lines, setLines] = useState(() => initial?.items.map(editableLine) ?? [editableLine()])
  const [issues, setIssues] = useState<FormIssues>({})
  const save = useSaveQuote()
  const intent = useIntentKey()
  const conflict = !!initial && save.error instanceof PanelApiError && save.error.status === 409 &&
    (save.error.details as { code?: string } | undefined)?.code !== 'QUOTE_JOB_UNAVAILABLE'
  const changed = customer?.id !== initial?.customerId || jobId !== (initial?.jobId ?? '') ||
    JSON.stringify(lines) !== JSON.stringify(initial?.items.map(editableLine) ?? [editableLine()])

  function submit() {
    const result = panelQuoteDraftSchema.safeParse({ customerId: customer?.id, jobId: jobId || null, items: lines.map(priceInput) })
    if (!result.success) {
      const errors: FormIssues = {}
      for (const issue of result.error.issues) {
        errors[issue.path.join('.')] = issue.path[0] === 'customerId' ? 'Choose a customer.' : lineIssue(String(issue.path[2]))
      }
      setIssues(errors)
      return
    }
    setIssues({})
    save.mutate({
      draft: result.data, idempotencyKey: intent(result.data),
      ...(initial ? { id: initial.id, updatedAt: initial.updatedAt } : {}),
    }, { onSuccess: result => onSaved(result.id) })
  }

  return (
    <FormDialog title={initial ? 'Edit draft' : 'New quote'} submitLabel="Save draft" pending={save.isPending}
      error={conflict ? undefined : save.error?.message} issues={issues} onCancel={onCancel}
      dirty={changed} disabled={conflict} onSubmit={submit}>
      <CustomerPicker value={customer} error={issues.customerId} onChange={next => { setCustomer(next); setJobId('') }} />
      {customer && <QuoteJob customerId={customer.id} value={jobId} onChange={setJobId} initial={initial} />}
      <PriceLines lines={lines} setLines={setLines} issues={issues} />
      <p className="text-[13px] text-tm-os-muted">
        {gstRegistered ? 'Enter prices before GST. ' : ''}Saving calculates the total. You can review it before creating a link.
      </p>
      {conflict && (
        <div role="alert" className="break-words text-[13px] text-tm-danger-text">
          <p>{save.error?.message} Your edits are still here.</p>
          <Button variant="secondary" className="mt-2 min-h-11!" onClick={() => {
            if (window.confirm('Discard your edits and open the latest quote?')) onReload?.()
          }}>Reopen quote</Button>
        </div>
      )}
    </FormDialog>
  )
}
