'use client'

import { useState } from 'react'
import {
  panelInvoicePreviewBodySchema, type PanelInvoiceJob, type PanelInvoiceJobDetail,
} from '@tradiemate/contracts/panel'
import { z } from 'zod'
import { usePanelSession } from '../../panel-session'
import { useCreateInvoice, useInvoiceJob, useInvoiceJobs, usePreviewInvoice } from '../../../lib/queries/facade'
import { PanelApiError } from '../../../lib/api'
import { formatAUD, formatDate } from '../../../lib/format'
import { useDebouncedSearch } from '../../../lib/use-debounced-search'
import { FormDialog, EntryField, useIntentKey, type FormIssues } from '../../../components/form-dialog'
import { LoadMore } from '../../../components/load-more'
import { DocumentLines } from '../../../components/price-book'
import { SavedLines, editableLine, lineIssue, priceInput } from '../../../components/price-lines'
import { ErrorState, LoadingState } from '../../../components/states'
import { Button } from '../../../components/ui/button'
import { InvoiceBreakdown } from './InvoiceBreakdown'

type DraftActions = { onCancel: () => void; onOpen: (invoiceId: string, job: PanelInvoiceJob) => void }

export function InvoiceDraft({ onCancel, onOpen }: DraftActions) {
  const [selected, setSelected] = useState<PanelInvoiceJob>()
  const { query, setQuery, search, searching } = useDebouncedSearch()
  const jobs = useInvoiceJobs(search)

  if (selected) {
    return <PrepareJob selected={selected} onCancel={onCancel} onOpen={onOpen} onBack={() => setSelected(undefined)} />
  }

  return (
    <FormDialog
      title="New invoice"
      submitLabel="Close"
      hideCancel
      pending={false}
      dirty={false}
      onCancel={onCancel}
      onSubmit={onCancel}
    >
      <EntryField
        type="search"
        label="Search jobs"
        placeholder="Job title or customer"
        maxLength={200}
        value={query}
        onChange={event => setQuery(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter') event.preventDefault()
        }}
      />
      <p className="text-xs text-muted-foreground">Choose a completed job or reopen its existing invoice.</p>
      {searching || jobs.isLoading ? (
        <LoadingState label="Searching jobs" />
      ) : jobs.error ? (
        <ErrorState message={jobs.error.message} onRetry={() => jobs.refetch()} />
      ) : !jobs.items.length ? (
        <p role="status" className="text-sm text-muted-foreground">No matching jobs with a linked customer.</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {jobs.items.map(job => (
            <li key={job.jobId}>
              <button
                type="button"
                className="block min-h-12 w-full px-3 py-3 text-left break-words transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                onClick={() => job.invoiceId ? onOpen(job.invoiceId, job) : setSelected(job)}
              >
                <span className="block text-sm font-medium text-foreground">
                  {job.invoiceId ? 'Open invoice for' : 'Choose'} {job.title}
                </span>
                <span className="block text-xs text-muted-foreground">{job.customerName}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!searching && jobs.hasNextPage && (
        <LoadMore
          loaded={jobs.items.length}
          noun="jobs"
          hasMore
          loading={jobs.isFetchingNextPage}
          onLoadMore={() => { void jobs.fetchNextPage() }}
        />
      )}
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
    <FormDialog
      title="Check job"
      submitLabel="Choose another job"
      pending={false}
      dirty={false}
      onCancel={onCancel}
      onSubmit={onBack}
    >
      {detail.isLoading ? (
        <LoadingState label="Checking job" />
      ) : (
        <ErrorState message="Couldn’t confirm this job and customer." onRetry={() => detail.refetch()} />
      )}
    </FormDialog>
  )
}

function EditDraft({ initial, onCancel, onOpen, onBack }: DraftActions & {
  initial: PanelInvoiceJobDetail
  onBack: () => void
}) {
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
  const existing = conflict
    ? z.object({ code: z.literal('INVOICE_ALREADY_EXISTS'), invoiceId: z.string().uuid() }).safeParse(error.details).data
    : undefined
  const invoiceId = job.invoiceId ?? existing?.invoiceId ?? (error && initial.invoiceId)

  function edit() {
    preview.reset()
    create.reset()
  }

  function reload() {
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
      <FormDialog
        title="Invoice already exists"
        pending={false}
        dirty={false}
        submitLabel="Open invoice"
        onCancel={onCancel}
        onSubmit={() => onOpen(invoiceId, job)}
      >
        <p className="break-words text-sm text-foreground">
          An invoice already exists for {job.title} · {job.customerName}.
        </p>
      </FormDialog>
    )
  }

  if (!job.hasAbn) {
    return (
      <FormDialog
        title="ABN required"
        pending={false}
        dirty={false}
        submitLabel="Choose another job"
        onCancel={onCancel}
        onSubmit={onBack}
      >
        <p role="alert" className="text-sm text-destructive">
          Add a valid ABN to your business profile before creating an invoice.
        </p>
      </FormDialog>
    )
  }

  const heading = (
    <div className="space-y-0.5 break-words text-sm">
      <h3 className="text-base font-semibold text-foreground">{job.title}</h3>
      <p className="text-foreground">{job.customerName}</p>
      <p className="text-xs text-muted-foreground">
        ABN on file · {job.gstRegistered ? 'GST registered' : 'Not registered for GST'}
      </p>
    </div>
  )

  if (preview.isSuccess) {
    const body = { ...preview.variables, expectedTotalCents: preview.data.totalCents }
    const extras = body.items.slice(approved.length)
    return (
      <FormDialog
        title="Review invoice"
        submitLabel={conflict ? 'Reload job' : 'Create draft'}
        dirty
        pending={create.isPending}
        error={create.error?.message}
        onCancel={onCancel}
        onBack={conflict ? undefined : edit}
        onSubmit={conflict
          ? reload
          : () => create.mutate({ body, idempotencyKey: intent(body) }, { onSuccess: saved => onOpen(saved.id, job) })}
      >
        {heading}
        {quote && (
          <div className="space-y-2">
            <h3 className="text-sm font-medium text-foreground">Accepted quote</h3>
            <SavedLines items={approved} />
          </div>
        )}
        {extras.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-medium text-foreground">{quote ? 'Additional work' : 'Invoice lines'}</h3>
            <SavedLines items={extras} />
          </div>
        )}
        <InvoiceBreakdown totals={preview.data} />
        <p className="text-xs text-muted-foreground">
          Creating this draft assigns an invoice number. You can review it again before issuing it.
        </p>
      </FormDialog>
    )
  }

  return (
    <FormDialog
      title="Prepare invoice"
      submitLabel={conflict ? 'Reload job' : 'Review invoice'}
      pending={preview.isPending}
      onSubmit={conflict ? reload : review}
      onCancel={onCancel}
      dirty={dirty}
      issues={issues}
      error={preview.error?.message ?? issues.items}
    >
      {heading}
      {reloaded && (
        <p role="status" className="text-xs font-medium text-foreground">
          Check the latest job details and your prices before reviewing again.
        </p>
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          if (!dirty || window.confirm('Discard your unsaved changes and choose another job?')) onBack()
        }}
      >
        Change job
      </Button>

      {acceptedQuotes.length > 1 && (
        <div
          role="radiogroup"
          tabIndex={-1}
          aria-labelledby="accepted-quotes"
          aria-required="true"
          aria-invalid={!!issues.quoteId}
          aria-describedby={issues.quoteId ? 'quote-error' : undefined}
          className="min-w-0 space-y-2 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <h3 id="accepted-quotes" className="text-sm font-medium text-foreground">Choose an accepted quote</h3>
          {acceptedQuotes.map((item, index) => (
            <label
              key={item.id}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md border px-3 py-2"
            >
              <input
                type="radio"
                name="quote"
                value={item.id}
                required
                checked={quoteId === item.id}
                className="size-4 shrink-0 accent-primary"
                onChange={() => { setQuoteId(item.id); setIssues({}); preview.reset() }}
              />
              <span className="min-w-0 break-words text-sm">
                <span className="block font-medium text-foreground">
                  Quote {index + 1} · {formatAUD(item.totalCents)}
                  {item.createdAt && ` · ${formatDate(item.createdAt, timezone)}`}
                </span>
                <span className="text-xs text-muted-foreground">{item.items[0]?.description}</span>
              </span>
            </label>
          ))}
          {issues.quoteId && <p id="quote-error" className="text-xs font-medium text-destructive">{issues.quoteId}</p>}
        </div>
      )}

      {quote && (
        <div className="space-y-2">
          <h3 className="text-sm font-medium text-foreground">Accepted quote · {formatAUD(quote.totalCents)}</h3>
          <SavedLines items={approved} />
          <h3 className="pt-1 text-sm font-medium text-foreground">Additional work</h3>
        </div>
      )}

      {(quote || !acceptedQuotes.length) && (
        <div className="space-y-3">
          {job.gstRegistered && <p className="text-xs text-muted-foreground">Enter prices before GST.</p>}
          <DocumentLines
            gstRegistered={job.gstRegistered}
            onInserted={() => setIssues({})}
            lines={lines}
            setLines={setLines}
            issues={issues}
            showKind={false}
            min={quote ? 0 : 1}
            max={100 - approved.length}
          />
        </div>
      )}
    </FormDialog>
  )
}
