'use client'

import { useState } from 'react'
import { panelQuoteDraftSchema, quoteAlternatives, quoteDeposit, quoteGroupNames, quoteGroups, type PanelQuoteDetail } from '@tradiemate/contracts/panel'
import { ListPlus } from 'lucide-react'
import { CustomerPicker, type PickedCustomer } from '../../../components/customer-picker'
import { FormDialog, useIntentKey, type FormIssues } from '../../../components/form-dialog'
import { LoadMore } from '../../../components/load-more'
import { DocumentLines } from '../../../components/price-book'
import { editableLine, priceInput, unitPriceCents, lineIssue } from '../../../components/price-lines'
import { ErrorState, LoadingState } from '../../../components/states'
import { Alert, AlertDescription } from '../../../components/ui/alert'
import { Button } from '../../../components/ui/button'
import { Input } from '../../../components/ui/input'
import { Label } from '../../../components/ui/label'
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select'
import { useCustomerJobs, useSaveQuote } from '../../../lib/queries/facade'
import { PanelApiError } from '../../../lib/api'
import { formatAUD, formatDateTime } from '../../../lib/format'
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
    <div className="space-y-1.5">
      <Label htmlFor="quote-linked-job">Job (optional)</Label>
      <NativeSelect
        id="quote-linked-job"
        value={value}
        onChange={event => onChange(event.target.value)}
        className="w-full"
      >
        <NativeSelectOption value="">No linked job</NativeSelectOption>
        {value && !upcoming.some(job => job.jobId === value) && (
          <NativeSelectOption value={value}>{initial?.jobTitle || 'Current job'}</NativeSelectOption>
        )}
        {upcoming.map(job => (
          <NativeSelectOption key={job.jobId} value={job.jobId}>
            {job.title}{job.scheduledAt && ` · ${formatDateTime(job.scheduledAt, timezone ?? undefined)}`}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {jobs.isLoading && <LoadingState label="Loading jobs" rows={1} />}
      {jobs.error && <ErrorState message={jobs.error.message} onRetry={() => jobs.refetch()} />}
      {jobs.hasNextPage && (
        <LoadMore
          loaded={jobs.items.length}
          noun="jobs"
          hasMore
          loading={jobs.isFetchingNextPage}
          onLoadMore={() => { void jobs.fetchNextPage() }}
        />
      )}
    </div>
  )
}

export function QuoteDraft({ initial, onSaved, onCancel, onReload, gstRegistered, depositsAvailable = initial?.depositsAvailable }: {
  initial?: PanelQuoteDetail
  onSaved: (id: string) => void
  onCancel: () => void
  onReload?: () => void
  depositsAvailable?: boolean
  gstRegistered?: boolean
}) {
  const [customer, setCustomer] = useState<PickedCustomer | null>(initial ? {
    id: initial.customerId, name: initial.customerName, phone: '', suburb: null,
  } : null)
  const [jobId, setJobId] = useState(initial?.jobId ?? '')
  const [lines, setLines] = useState(() => initial?.items.map(editableLine) ?? [editableLine()])
  const originalType = initial?.depositPercentBps ? 'percent' : initial?.depositCents ? 'fixed' : 'none'
  const originalValue = ((initial?.depositPercentBps || initial?.depositCents || 0) / 100).toFixed(2)
  const [depositType, setDepositType] = useState<string>(originalType)
  const [depositValue, setDepositValue] = useState(originalType === 'none' ? '' : originalValue)
  const [issues, setIssues] = useState<FormIssues>({})
  const save = useSaveQuote()
  const intent = useIntentKey()
  const conflict = !!initial && save.error instanceof PanelApiError && save.error.status === 409 &&
    !['QUOTE_JOB_UNAVAILABLE', 'DEPOSIT_UNAVAILABLE'].includes((save.error.details as { code?: string } | undefined)?.code ?? '')
  const changed = depositType !== originalType || (depositType !== 'none' && depositValue !== originalValue) ||
    customer?.id !== initial?.customerId || jobId !== (initial?.jobId ?? '') ||
    JSON.stringify(lines) !== JSON.stringify(initial?.items.map(editableLine) ?? [editableLine()])

  const items = lines.map(line => ({
    ...priceInput(line),
    ...(line.scope === 'optional' ? { isOptional: true } : line.scope ? { optionGroup: line.scope } : {}),
  }))
  const priced = items.map(item => ({
    ...item, lineTotalCents: Math.round(Math.round(item.quantity * 1000) * item.unitPriceCents / 1000),
  }))
  const packages = quoteAlternatives(priced, !!gstRegistered)
  const amount = unitPriceCents(depositValue)
  const deposit = depositType === 'fixed' ? { depositCents: amount }
    : depositType === 'percent' ? { depositPercentBps: amount } : {}
  const validDeposit = depositType === 'none' || (depositsAvailable && amount > 0 &&
    (depositType === 'percent' ? amount <= 10000 : amount >= 50))
  const empty = lines.length === 1 && JSON.stringify(lines[0]) === JSON.stringify(editableLine(undefined, lines[0].key))
  const canOffer = packages.length === 0 && (empty || lines.length <= 47)

  function addPackages() {
    const key = Math.max(...lines.map(line => line.key)) + 1
    const additions = quoteGroups.map((scope, i) => ({ ...editableLine(undefined, key + i), scope }))
    setLines([...(empty ? [] : lines), ...additions])
    requestAnimationFrame(() => document.getElementById(`scope-${key}`)?.focus())
    setIssues({})
  }

  function submit() {
    if (!validDeposit) {
      setIssues({ deposit: !depositsAvailable ? 'Remove the deposit or reconnect Stripe and verify your ABN.'
        : depositType === 'percent' ? 'Enter 0.01 to 100, with up to two decimal places.'
          : 'Enter at least $0.50, with up to two decimal places.' })
      return
    }
    const result = panelQuoteDraftSchema.safeParse({ customerId: customer?.id, jobId: jobId || null, items, ...deposit })
    if (!result.success) {
      const errors: FormIssues = {}
      for (const issue of result.error.issues) {
        if (issue.path[0] === 'depositCents' || issue.path[0] === 'depositPercentBps') {
          errors.deposit = 'Check the deposit amount.'
          continue
        }
        if (issue.path.length === 1 && issue.path[0] === 'items') {
          errors.items = packages.length === 1
            ? 'Use at least two different packages, or change the package lines to Required work.'
            : 'Include required work or at least two packages before offering extras.'
          continue
        }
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
    <FormDialog
      wide
      title={initial ? 'Edit draft' : 'New quote'}
      submitLabel="Save draft"
      pending={save.isPending}
      error={conflict ? undefined : save.error?.message}
      issues={issues}
      onCancel={onCancel}
      dirty={changed}
      disabled={conflict}
      onSubmit={submit}
    >
      {initial?.fromEnquiry ? (
        <p className="text-sm">{initial.customerName} · {initial.jobTitle || 'Linked to enquiry'}</p>
      ) : (
        <>
          <CustomerPicker value={customer} error={issues.customerId} onChange={next => { setCustomer(next); setJobId('') }} />
          {customer && <QuoteJob customerId={customer.id} value={jobId} onChange={setJobId} initial={initial} />}
        </>
      )}
      <div className="space-y-2">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="quote-deposit">Deposit on acceptance</Label>
            <NativeSelect id="quote-deposit" className="w-full" value={depositType}
              disabled={!depositsAvailable && depositType === 'none'}
              aria-describedby="deposit-note" onChange={e => {
                setDepositType(e.target.value)
                setDepositValue('')
                setIssues({})
              }}>
              <NativeSelectOption value="none">No deposit</NativeSelectOption>
              <NativeSelectOption value="percent">Percentage</NativeSelectOption>
              <NativeSelectOption value="fixed">Fixed amount</NativeSelectOption>
            </NativeSelect>
          </div>
          {depositType !== 'none' && <div className="space-y-1.5">
            <Label htmlFor="deposit-amount">{depositType === 'percent' ? 'Deposit (%)' : 'Deposit (AUD)'}</Label>
            <Input id="deposit-amount" inputMode="decimal" value={depositValue} onChange={e => setDepositValue(e.target.value)}
              aria-invalid={!!issues.deposit} aria-describedby={issues.deposit ? 'deposit-error deposit-note' : 'deposit-note'} />
          </div>}
        </div>
        <p id="deposit-note" className="text-xs text-muted-foreground">
          {!depositsAvailable ? 'Deposits require a verified ABN and Stripe card payments.'
            : depositType !== 'none' && 'Acceptance creates one draft invoice. The deposit counts towards the selected total, including any GST.'}
        </p>
        {issues.deposit && <p id="deposit-error" role="alert" className="text-sm text-destructive">{issues.deposit}</p>}
      </div>
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Quote items</h3>
          {canOffer && <Button type="button" variant="outline" onClick={addPackages}>
            <ListPlus aria-hidden="true" />Offer Good / Better / Best
          </Button>}
        </div>
        <p className="text-sm text-muted-foreground">
          Required work is included in every price. Customers choose one package and can add optional extras.
        </p>
        {packages.length > 0 && <div role="status" className="space-y-2 text-sm">
          <div className="grid gap-2 min-[420px]:grid-cols-3">
            {packages.map(({ optionGroup, totalCents }) => (
              <div key={optionGroup} className="rounded-lg border bg-muted/40 px-3 py-2">
                <p className="text-xs text-muted-foreground">{quoteGroupNames[optionGroup]}</p>
                <p className="font-semibold tabular-nums">{Number.isSafeInteger(totalCents) && gstRegistered != null
                  ? formatAUD(totalCents) : '—'}</p>
                {validDeposit && depositType !== 'none' && gstRegistered != null && Number.isSafeInteger(totalCents) &&
                  <p className="text-xs">Deposit {formatAUD(quoteDeposit(totalCents, deposit.depositCents, deposit.depositPercentBps))}</p>}
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            AUD · {gstRegistered == null ? 'GST status unavailable' : gstRegistered ? 'GST included' : 'No GST'} · Excludes optional extras
          </p>
        </div>}
        {issues.items && <p id="quote-scope-error" role="alert" className="text-sm text-destructive">{issues.items}</p>}
      </div>
      <DocumentLines quote lines={lines} setLines={setLines} issues={issues}
        gstRegistered={gstRegistered} onInserted={() => setIssues({})} />
      <p className="text-xs text-muted-foreground">
        {gstRegistered ? 'Enter prices before GST. ' : ''}Saving calculates the total. You can review it before creating a link.
      </p>
      {conflict && (
        <Alert variant="destructive">
          <AlertDescription className="space-y-2 break-words">
            <p>{save.error?.message} Your edits are still here.</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (window.confirm('Discard your edits and open the latest quote?')) onReload?.()
              }}
            >
              Reopen quote
            </Button>
          </AlertDescription>
        </Alert>
      )}
    </FormDialog>
  )
}
