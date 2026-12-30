'use client'

import { Button } from '../../../components/ui/button'
import { FieldLabel } from '../../../components/ui/field'
import { Input } from '../../../components/ui/input'
import { useState } from 'react'
import { cn, focusRing } from '@tradiemate/ui'
import {
  panelInvoicePreviewBodySchema, type PanelInvoiceJob, type PanelInvoiceJobDetail,
} from '@tradiemate/contracts/panel'
import { z } from 'zod'
import { usePanelSession } from '../../panel-session'
import { useCreateInvoice, useInvoiceJob, useInvoiceJobs, usePreviewInvoice } from '../../../lib/queries/facade'
import { PanelApiError } from '../../../lib/api'
import { formatAUD, formatDate } from '../../../lib/format'
import { useCustomerSearch } from '../../../components/customer-picker'
import { FormDialog, EntryField, useIntentKey, type FormIssues } from '../../../components/form-dialog'
import { PriceLines, SavedLines, editableLine, lineIssue, priceInput } from '../../../components/price-lines'
import { ErrorState, LoadingState } from '../../../components/states'
import { LoadMore } from '../../../components/load-more'
import { InvoiceBreakdown } from './InvoiceBreakdown'

type DraftActions = { onCancel: () => void; onOpen: (invoiceId: string, job: PanelInvoiceJob) => void }

export function InvoiceDraft({ onCancel, onOpen }: DraftActions) {
  const [selected, setSelected] = useState<PanelInvoiceJob>()
  const { query, setQuery, search, searching } = useCustomerSearch()
  const jobs = useInvoiceJobs(search)

  if (selected) return (
    <PrepareJob selected={selected} onCancel={onCancel} onOpen={onOpen} onBack={() => setSelected(undefined)} />
  )
  return (
    <FormDialog title="New invoice" submitLabel="Close" hideCancel pending={false} dirty={false}
      onCancel={onCancel} onSubmit={onCancel}>
      <EntryField type="search" label="Search jobs" placeholder="Job title or customer" maxLength={200}
        value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => {
          if (event.key === 'Enter') event.preventDefault()
        }} />
      <p className="text-[13px] text-tm-os-muted">Choose a completed job or reopen its existing invoice.</p>
      {searching || jobs.isLoading ? <LoadingState label="Searching jobs" />
        : jobs.error ? <ErrorState message={jobs.error.message} onRetry={() => jobs.refetch()} />
          : !jobs.items.length ? <p role="status">No matching jobs with a linked customer.</p>
            : <ul className="divide-y divide-tm-os-line">
              {jobs.items.map(job => (
                <li key={job.jobId}>
                  <Button unstyled type="button" className={cn('block min-h-12 w-full rounded-sm py-3 text-left break-words hover:bg-tm-os-row-hover', focusRing)}
                    onClick={() => job.invoiceId ? onOpen(job.invoiceId, job) : setSelected(job)}>
                    <span className="block font-medium">{job.invoiceId ? 'Open invoice for' : 'Choose'} {job.title}</span>
                    <span className="block text-[13px] text-tm-os-muted">{job.customerName}</span>
                  </Button>
                </li>
              ))}
            </ul>}
      {!searching && jobs.hasNextPage && <LoadMore loaded={jobs.items.length} noun="jobs" hasMore
        loading={jobs.isFetchingNextPage} onLoadMore={() => { void jobs.fetchNextPage() }} />}
    </FormDialog>
  )
}

function PrepareJob({ selected, onOpen, onBack, onCancel }: DraftActions & {
  selected: PanelInvoiceJob
  onBack: () => void
}) {
  const detail = useInvoiceJob(selected.jobId)
  const job = detail.data
  const match = job?.jobId === selected.jobId && job.customerId === selected.customerId
  if (match) {
    return <EditDraft initial={job} onCancel={onCancel} onOpen={onOpen} onBack={onBack} />
  }
  return (
    <FormDialog title="Check job" submitLabel="Choose another job" pending={false} dirty={false}
      onCancel={onCancel} onSubmit={onBack}>
      {detail.isLoading ? <LoadingState label="Checking job" />
        : <ErrorState message="Couldn’t confirm this job and customer." onRetry={() => detail.refetch()} />}
    </FormDialog>
  )
}

function EditDraft({ initial, onCancel, onOpen, onBack }: DraftActions & {
  initial: PanelInvoiceJobDetail
  onBack: () => void
}) {
  // Keep the chosen customer, registration and quote lines stable while editing.
  // Core rechecks these both at preview and before assigning the invoice number.
  const [job, setJob] = useState(initial)
  const [reloaded, setReloaded] = useState(false)
  const { acceptedQuotes } = job
  const initialQuote = acceptedQuotes.length === 1 ? acceptedQuotes[0]?.id : undefined
  const [quoteId, setQuoteId] = useState(initialQuote)
  const quote = acceptedQuotes.find(item => item.id === quoteId)
  const approved = quote?.items ?? []
  const [lines, setLines] = useState(() => acceptedQuotes.length ? [] : [editableLine()])
  const [issues, setIssues] = useState<FormIssues>({})
  const preview = usePreviewInvoice()
  const create = useCreateInvoice()
  const intent = useIntentKey()
  const timezone = usePanelSession().timezone ?? undefined
  const dirty = quoteId !== initialQuote || JSON.stringify(lines) !== JSON.stringify(acceptedQuotes.length ? [] : [editableLine()])
  const error = create.error ?? preview.error
  const conflict = error instanceof PanelApiError && error.status === 409
  const existing = conflict ? z.object({ code: z.literal('INVOICE_ALREADY_EXISTS'), invoiceId: z.string().uuid() }).safeParse(error.details).data : undefined
  const invoiceId = job.invoiceId ?? existing?.invoiceId ?? (error && initial.invoiceId)

  function edit() {
    preview.reset()
    create.reset()
  }

  function reload() {
    // Conflict handlers refresh the job query. Only adopt the refreshed snapshot
    // once the owner explicitly returns to the form, keeping unsaved extras.
    const choices = initial.acceptedQuotes
    setJob(initial)
    setQuoteId(choices.some(item => item.id === quoteId) ? quoteId : choices.length === 1 ? choices[0]?.id : undefined)
    if (!choices.length && !lines.length) setLines([editableLine()])
    setIssues({})
    setReloaded(true)
    edit()
  }

  function review() {
    if (acceptedQuotes.length && !quote) {
      setIssues({ quoteId: 'Choose an accepted quote.' })
      return
    }
    const result = panelInvoicePreviewBodySchema.safeParse({
      jobId: job.jobId, customerId: job.customerId, expectedGstRegistered: job.gstRegistered,
      ...(quote ? { quoteId: quote.id } : {}),
      items: [...approved, ...lines.map(priceInput)].map(({ description, quantity, unitPriceCents }) => (
        { description, quantity, unitPriceCents }
      )),
    })
    if (!result.success) {
      const errors: FormIssues = {}
      for (const { path } of result.error.issues) {
        const index = Number(path[1]) - approved.length
        if (index >= 0) errors[`items.${index}.${String(path[2])}`] = lineIssue(String(path[2]))
        else errors.items = 'Check the accepted quote and enter up to 100 lines in total.'
      }
      setIssues(errors)
      return
    }
    setIssues({})
    preview.mutate(result.data)
  }

  if (invoiceId) {
    return (
      <FormDialog title="Invoice already exists" pending={false} dirty={false} submitLabel="Open invoice"
        onCancel={onCancel} onSubmit={() => onOpen(invoiceId, job)}>
        <p className="break-words">An invoice already exists for {job.title} · {job.customerName}.</p>
      </FormDialog>
    )
  }
  if (!job.hasAbn) {
    return (
      <FormDialog title="ABN required" pending={false} dirty={false} submitLabel="Choose another job"
        onCancel={onCancel} onSubmit={onBack}>
        <p role="alert">Add a valid ABN to your business profile before creating an invoice.</p>
      </FormDialog>
    )
  }

  const heading = (
    <div className="break-words">
      <h3 className="font-semibold">{job.title}</h3>
      <p>{job.customerName}</p>
      <p className="mt-1 text-[13px] text-tm-os-muted">ABN on file · {job.gstRegistered ? 'GST registered' : 'Not registered for GST'}</p>
    </div>
  )
  if (preview.isSuccess) {
    const body = { ...preview.variables, expectedTotalCents: preview.data.totalCents }
    const extras = body.items.slice(approved.length)
    return (
      <FormDialog title="Review invoice" submitLabel={conflict ? 'Reload job' : 'Create draft'} dirty pending={create.isPending}
        error={create.error?.message} onCancel={onCancel} onBack={conflict ? undefined : edit}
        onSubmit={conflict ? reload : () => create.mutate({ body, idempotencyKey: intent(body) }, { onSuccess: saved => onOpen(saved.id, job) })}>
        {heading}
        {quote && <><h3 className="font-medium">Accepted quote</h3><SavedLines items={approved} /></>}
        {extras.length > 0 && (
          <>
            <h3 className="font-medium">{quote ? 'Additional work' : 'Invoice lines'}</h3>
            <SavedLines items={extras} />
          </>
        )}
        <InvoiceBreakdown totals={preview.data} />
        <p>Creating this draft assigns an invoice number. You can review it again before issuing it.</p>
      </FormDialog>
    )
  }
  return (
    <FormDialog title="Prepare invoice" submitLabel={conflict ? 'Reload job' : 'Review invoice'} pending={preview.isPending}
      onSubmit={conflict ? reload : review} onCancel={onCancel} dirty={dirty} issues={issues} error={preview.error?.message ?? issues.items}>
      {heading}
      {reloaded && <p role="status">Check the latest job details and your prices before reviewing again.</p>}
      <Button variant="secondary" className="min-h-11!" onClick={() => {
        if (!dirty || window.confirm('Discard your unsaved changes and choose another job?')) onBack()
      }}>Change job</Button>
      {acceptedQuotes.length > 1 && (
        <div role="radiogroup" tabIndex={-1} aria-labelledby="accepted-quotes" aria-required="true"
          aria-invalid={!!issues.quoteId} aria-describedby={issues.quoteId ? 'quote-error' : undefined}
          className={cn('min-w-0 rounded-sm', focusRing)}>
          <h3 id="accepted-quotes" className="font-medium">Choose an accepted quote</h3>
          {acceptedQuotes.map((item, index) => (
            <FieldLabel unstyled key={item.id} className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-tm-os-line py-2">
              <Input unstyled type="radio" name="quote" value={item.id} required checked={quoteId === item.id}
                className={cn('size-5 shrink-0 accent-tm-cta', focusRing)}
                onChange={() => { setQuoteId(item.id); setIssues({}); preview.reset() }} />
              <span className="min-w-0 break-words">
                <span className="block">Quote {index + 1} · {formatAUD(item.totalCents)}{item.createdAt && ` · ${formatDate(item.createdAt, timezone)}`}</span>
                <span className="text-[13px] text-tm-os-muted">{item.items[0]?.description}</span>
              </span>
            </FieldLabel>
          ))}
          {issues.quoteId && <p id="quote-error" className="text-tm-danger-text">{issues.quoteId}</p>}
        </div>
      )}
      {quote && (
        <>
          <h3 className="font-medium">Accepted quote · {formatAUD(quote.totalCents)}</h3>
          <SavedLines items={approved} />
          <h3 className="font-medium">Additional work</h3>
        </>
      )}
      {(quote || !acceptedQuotes.length) && (
        <>
          {job.gstRegistered && <p className="text-[13px] text-tm-os-muted">Enter prices before GST.</p>}
          <PriceLines lines={lines} setLines={setLines} issues={issues} showKind={false} min={quote ? 0 : 1} max={100 - approved.length} />
        </>
      )}
    </FormDialog>
  )
}
