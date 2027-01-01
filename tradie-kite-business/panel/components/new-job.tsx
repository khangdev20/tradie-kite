'use client'

import { useState } from 'react'
import { Plus } from 'lucide-react'
import { panelJobCreateBodySchema, type PanelJobCreateBody } from '@tradiemate/contracts/panel'
import { usePanelSession } from '../app/panel-session'
import { useCreateJob } from '../lib/queries/facade'
import { businessDay, formatDate, formatDateTime } from '../lib/format'
import { LinkButton } from './action-button'
import { CustomerPicker, type PickedCustomer } from './customer-picker'
import { EntryField, FormDialog, fieldIssues, useIntentKey, type FormIssues } from './form-dialog'
import { SegmentedControl } from './segmented-control'
import { Button } from './ui/button'

type JobProps = {
  customer?: PickedCustomer
  day?: string
  onCreated?: (jobId: string, day: string) => void
}

export function NewJobButton(props: JobProps) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        <Plus className="size-4" aria-hidden="true" />
        New job
      </Button>
      {open && <NewJobForm {...props} onClose={() => setOpen(false)} />}
    </>
  )
}

export function NewJobForm({ customer, day, onCreated, onClose }: JobProps & { onClose: () => void }) {
  const { timezone } = usePanelSession()
  const create = useCreateJob()
  const intentKey = useIntentKey()
  const [mode, setMode] = useState<'existing' | 'new'>('existing')
  const [selected, setSelected] = useState<PickedCustomer | null>(customer ?? null)
  const [issues, setIssues] = useState<FormIssues>({})
  const [review, setReview] = useState<PanelJobCreateBody | null>(null)

  if (!timezone) {
    return (
      <FormDialog
        title="New job"
        submitLabel="Try again"
        pending={false}
        onCancel={onClose}
        onSubmit={() => window.location.reload()}
      >
        <p role="alert" className="text-sm text-destructive">
          We couldn’t check your business time zone. Reload the page before scheduling a job.
        </p>
      </FormDialog>
    )
  }

  if (create.data) {
    const { jobId, scheduledAt } = create.data
    const scheduledDay = businessDay(0, new Date(scheduledAt), timezone)
    return (
      <FormDialog
        title="Job created"
        hideCancel
        dirty={false}
        submitLabel="Done"
        pending={false}
        onCancel={onClose}
        onSubmit={onClose}
      >
        <p role="status" className="text-sm text-foreground">
          {review?.title} is on the schedule for {formatDateTime(scheduledAt, timezone)}. You can assign it now.
        </p>
        <LinkButton href={`/dashboard/schedule?day=${scheduledDay}#job-${jobId}`}>
          View job on schedule
        </LinkButton>
      </FormDialog>
    )
  }

  function submit(data: FormData) {
    if (review) {
      create.mutate({ body: review, idempotencyKey: intentKey(review) }, {
        onSuccess: (result) => {
          if (onCreated) {
            onClose()
            onCreated(result.jobId, review.day)
          }
        },
      })
      return
    }
    const result = panelJobCreateBodySchema.safeParse({
      title: data.get('title'), address: data.get('address'), day: data.get('day'), time: data.get('time'), timezone,
      ...(mode === 'existing' ? { customerId: selected?.id } : {
        customerName: data.get('customerName'), customerPhone: data.get('customerPhone'),
      }),
    })
    if (!result.success) {
      const errors = fieldIssues(result.error)
      if (mode === 'new') delete errors.customerId
      setIssues(errors)
      return
    }
    setIssues({})
    setReview(result.data)
  }

  return (
    <FormDialog
      title={review ? 'Review job' : 'New job'}
      submitLabel={review ? 'Create job' : 'Review job'}
      onCancel={onClose}
      pending={create.isPending}
      error={create.error?.message}
      issues={issues}
      onBack={review ? () => { create.reset(); setReview(null) } : undefined}
      onSubmit={submit}
    >
      <div hidden={!!review} className="space-y-4">
        {!customer && (
          <SegmentedControl
            label="Customer type"
            value={mode}
            onChange={setMode}
            options={[{ label: 'Existing customer', value: 'existing' }, { label: 'New customer', value: 'new' }]}
          />
        )}
        {mode === 'existing' ? (
          <CustomerPicker value={selected} locked={!!customer} error={issues.customerId} onChange={setSelected} />
        ) : (
          <>
            <EntryField label="Customer name" name="customerName" required maxLength={200} error={issues.customerName} />
            <EntryField label="Phone" type="tel" name="customerPhone" required maxLength={20} error={issues.customerPhone} />
          </>
        )}
        <EntryField label="Job title" name="title" required maxLength={200} error={issues.title} />
        <EntryField label="Job address" name="address" required maxLength={500} defaultValue={customer?.address ?? ''} error={issues.address} />
        <div className="grid grid-cols-1 gap-3 min-[370px]:grid-cols-[1.25fr_1fr]">
          <EntryField
            label="Date"
            type="date"
            name="day"
            required
            error={issues.day}
            defaultValue={day ?? businessDay(0, new Date(), timezone)}
          />
          <EntryField label="Time" type="time" name="time" required error={issues.time} />
        </div>
        <p className="text-xs text-muted-foreground">Business time · {timezone}</p>
      </div>
      {review && (
        <div className="space-y-4">
          <dl className="space-y-3 break-words text-sm">
            <div>
              <dt className="text-xs font-medium text-muted-foreground">Customer</dt>
              <dd className="text-foreground">{review.customerName ?? selected?.name} · {review.customerPhone ?? selected?.phone}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground">Job</dt>
              <dd className="font-medium text-foreground">{review.title}</dd>
              <dd className="text-muted-foreground">{review.address}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground">When</dt>
              <dd className="text-foreground">{formatDate(review.day, 'UTC')} at {review.time} · {review.timezone}</dd>
            </div>
          </dl>
          <p className="text-xs text-muted-foreground">Assign the job separately in Schedule.</p>
        </div>
      )}
    </FormDialog>
  )
}
