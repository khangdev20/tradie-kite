'use client'

import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  repeatActionSchema, repeatResultSchema, type RepeatAction, type RepeatResult, type RepeatRow,
} from '@tradiemate/contracts/panel'
import { usePanelSession } from '../../../panel-session'
import { EntryField, FormDialog, useIntentKey } from '../../../../components/form-dialog'
import { Button } from '../../../../components/ui/button'
import { request, PanelApiError } from '../../../../lib/api'
import { scopedKey } from '../../../../lib/queries/keys'
import { formatDate } from '../../../../lib/format'

export const smsState: Record<RepeatRow['state'], string> = {
  ready: 'Ready for SMS', stopped: 'Opted out', no_consent: 'No service SMS consent',
  not_mobile: 'No mobile number', unavailable: 'SMS unavailable', quiet_hours: 'Outside SMS hours',
  sent: 'Reminder submitted', pending: 'Delivery needs review', recent: 'Reminded in the last 24 hours',
  draft: 'Draft', history: 'Completed',
}

export type Selection =
  | { action: 'cycle' | 'schedule'; row: RepeatRow }
  | { action: 'draft' | 'sms'; view: 'due' | 'quiet'; rows: RepeatRow[] }

function reference({ id, revision }: RepeatRow) { return { id, revision } }

function receipt(action: RepeatAction['action'], { changed, skipped, uncertain }: RepeatResult) {
  if (action === 'schedule') return 'Job moved to Waiting to schedule.'
  if (action === 'cycle') return 'Service interval updated.'
  if (action === 'draft') return changed + (changed === 1 ? ' draft created.' : ' drafts created.') + ' Open Drafts to schedule.'
  return [
    changed + (changed === 1 ? ' reminder submitted.' : ' reminders submitted.'),
    skipped ? skipped + ' skipped after final checks.' : '',
    uncertain ? uncertain + ' unconfirmed. Check delivery before contacting these customers again.' : '',
  ].filter(Boolean).join(' ')
}

export function RepeatDialog({ selection, close, done }: {
  selection: Selection; close: () => void; done: (message: string) => void
}) {
  const { orgId, profileId } = usePanelSession()
  const client = useQueryClient()
  const key = useIntentKey()
  const [issue, setIssue] = useState('')
  const [remove, setRemove] = useState(false)
  const [ids, setIds] = useState<string[]>([])
  const sms = selection.action === 'sms'
  const eligible = (row: RepeatRow) => sms ? row.state === 'ready' : row.canDraft
  const rows = 'rows' in selection ? selection.rows : []
  const allowed = rows.filter(eligible)
  const chosen = allowed.filter(row => ids.includes(row.id))
  const segments = chosen.reduce((sum, row) => sum + row.segments, 0)
  const invalidate = (name: string) => client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, name) })
  const save = useMutation({
    retry: false, networkMode: 'always',
    mutationFn: (body: RepeatAction) => request<RepeatResult>('/v1/insights/repeat', {
      method: 'POST', headers: { 'X-Expected-Profile-Id': profileId }, body: JSON.stringify(body),
    }, { schema: repeatResultSchema, idempotencyKey: key(body), timeoutMs: sms ? 90_000 : 15_000 }),
    onSuccess: (result, body) => {
      if (body.action === 'schedule' || body.action === 'draft') {
        for (const name of ['schedule', 'overview', 'customers', 'customer', 'customer-jobs']) void invalidate(name)
      }
      void invalidate('repeat')
      done(receipt(body.action, result))
    },
  })
  const stale = save.error instanceof PanelApiError && save.error.status === 409 &&
    (save.error.details as { code?: string } | undefined)?.code === 'REPEAT_CHANGED'
  function submit(form: FormData) {
    if (stale) {
      void invalidate('repeat')
      close()
      return
    }
    setIssue('')
    if ('rows' in selection) {
      save.mutate({ action: selection.action, view: selection.view, rows: chosen.map(reference) })
    } else if (selection.action === 'schedule') {
      save.mutate({ action: 'schedule', ...reference(selection.row) })
    } else {
      const result = repeatActionSchema.safeParse({
        action: 'cycle', ...reference(selection.row),
        cycle: remove ? null : { service: form.get('service'), days: Number(form.get('days')) },
      })
      if (!result.success) return setIssue('Enter a service name and a whole number of days from 1 to 3,650.')
      save.mutate(result.data)
    }
  }
  const submitLabel = stale ? 'Refresh list' : selection.action === 'cycle' ? remove ? 'Remove interval' : 'Save interval'
    : selection.action === 'schedule' ? 'Confirm move' : sms ? 'Send SMS' : 'Create drafts'
  const title = selection.action === 'cycle' ? 'Service interval' : selection.action === 'schedule'
    ? 'Move to Waiting to schedule?' : sms ? 'Review service reminders' : 'Review job drafts'

  return (
    <FormDialog title={title} submitLabel={submitLabel} pending={save.isPending} onSubmit={submit} onCancel={close}
      disabled={'rows' in selection && !chosen.length && !stale} error={issue || save.error?.message}
      wide={'rows' in selection} dirty={selection.action === 'cycle' ? undefined : false}>
      {'row' in selection ? (
        <>
          <p className="break-words text-sm"><strong>{selection.row.customer}</strong> · {selection.row.title}</p>
          {selection.action === 'schedule' ? (
            <p className="text-sm">The job will appear in Schedule without a time or date. No message will be sent.</p>
          ) : (
            <>
              <EntryField name="service" label="Service name" required disabled={remove} maxLength={80}
                defaultValue={selection.row.service ?? selection.row.title.slice(0, 80)}
                hint="If other jobs use this service, use a new name to change its interval." />
              <EntryField name="days" label="Repeat every (days)" type="number" required disabled={remove}
                min={1} max={3650} step={1} defaultValue={selection.row.days ?? 365} />
              {selection.row.days && (
                <label className="flex min-h-11 items-center gap-3 text-sm">
                  <input type="checkbox" checked={remove} onChange={e => setRemove(e.target.checked)} />
                  Remove the interval from this job
                </label>
              )}
            </>
          )}
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {sms ? 'Check each message and choose one service per mobile. Only customers who opted in can receive SMS.'
              : 'Each draft uses one job from your plan. No booking or message will be sent.'}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p role="status" className="font-medium">
              {chosen.length} selected{sms && ' · ' + segments + (segments === 1 ? ' SMS segment' : ' SMS segments')}
            </p>
            <Button type="button" variant="outline" className="min-h-11" disabled={!allowed.length}
              onClick={() => setIds(chosen.length === allowed.length ? [] : allowed.map(row => row.id))}>
              {allowed.length && chosen.length === allowed.length ? 'Clear selection' : 'Select eligible'}
            </Button>
          </div>
          <ul className="divide-y rounded-lg border">
            {rows.map(row => (
              <li key={row.id}>
                <label className="flex min-h-11 items-start gap-3 p-4 text-sm">
                  <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary" disabled={!eligible(row)}
                    checked={ids.includes(row.id)} onChange={event => setIds(event.target.checked
                      ? [...ids, row.id] : ids.filter(id => id !== row.id))} />
                  <span className="min-w-0 space-y-1 break-words">
                    <span className="block font-medium">{row.customer}{sms && row.phoneSuffix && ' · •••• ' + row.phoneSuffix}</span>
                    <span className="block text-xs text-muted-foreground">
                      {row.service || row.title}{row.service && ' · Due ' + formatDate(row.dueOn, 'UTC')}
                      {!eligible(row) && ' · ' + smsState[row.state]}
                    </span>
                    {sms && row.sms && (
                      <>
                        <span className="block whitespace-pre-line">{row.sms}</span>
                        <span className="block text-xs text-muted-foreground">{row.segments} SMS {row.segments === 1 ? 'segment' : 'segments'}</span>
                      </>
                    )}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
    </FormDialog>
  )
}
