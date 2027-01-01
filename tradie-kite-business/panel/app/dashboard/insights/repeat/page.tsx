'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CalendarDays, FilePlus2, MessageSquare, Repeat2, Search } from 'lucide-react'
import { repeatBoardSchema, type RepeatBoard, type RepeatQuery } from '@tradiemate/contracts/panel'
import { PanelPage } from '../../../../components/panel-page'
import { ErrorState, LoadingState } from '../../../../components/states'
import { Button } from '../../../../components/ui/button'
import { Card } from '../../../../components/ui/card'
import { Input } from '../../../../components/ui/input'
import { usePanelSession } from '../../../panel-session'
import { scopedKey } from '../../../../lib/queries/keys'
import { request } from '../../../../lib/api'
import { formatDate } from '../../../../lib/format'
import { RepeatDialog, type Selection, smsState } from './RepeatDialog'

const views = {
  due: ['Due soon', 'Overdue services and work due in the next 60 days. Set service intervals in Completed jobs.'],
  quiet: ['Quiet customers', 'Up to 20 of your highest-spending customers with no new work in the last 12 months.'],
  history: ['Completed jobs', 'Set an interval on a completed job to track the next service for that customer.'],
  drafts: ['Drafts', 'Move a draft to Waiting to schedule when the customer is ready to book.'],
} as const

export default function RepeatWork() {
  const { orgId, profileId } = usePanelSession()
  const [view, setView] = useState<RepeatQuery['view']>('due')
  const [page, setPage] = useState(1)
  const [q, setSearch] = useState('')
  const [selection, setSelection] = useState<Selection>()
  const [notice, setNotice] = useState('')
  const params = new URLSearchParams({ view, page: String(page) })
  if (q.trim()) params.set('q', q.trim())
  const board = useQuery({
    queryKey: scopedKey(orgId, profileId, 'repeat', params.toString()),
    queryFn: () => request<RepeatBoard>('/v1/insights/repeat?' + params, {
      headers: { 'X-Expected-Profile-Id': profileId },
    }, { schema: repeatBoardSchema }),
    gcTime: 0,
  })
  const data = !board.error && board.data
  const batch = view === 'due' || view === 'quiet'
  function switchView(next: RepeatQuery['view']) {
    setView(next)
    setPage(1)
    setSearch('')
    setNotice('')
  }
  function open(action: Selection) {
    setNotice('')
    setSelection(action)
  }
  return (
    <PanelPage title="Repeat work" actions={
      view === 'drafts' ? (
        <Button variant="outline" className="min-h-11" asChild><Link href="/dashboard/schedule"><CalendarDays aria-hidden /> Schedule</Link></Button>
      ) : batch && data && data.rows.length ? (
        <>
          <Button variant="outline" className="min-h-11" onClick={() => open({ action: 'draft', view, rows: data.rows })}>
            <FilePlus2 aria-hidden /> Review drafts
          </Button>
          <Button variant="outline" className="min-h-11" onClick={() => open({ action: 'sms', view, rows: data.rows })}>
            <MessageSquare aria-hidden /> Review SMS
          </Button>
        </>
      ) : null
    }>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div role="group" aria-label="Work lists" className="flex flex-wrap gap-1 rounded-lg border border-border bg-card p-1">
          {(Object.keys(views) as RepeatQuery['view'][]).map(key => (
            <Button key={key} variant={key === view ? 'secondary' : 'ghost'} aria-pressed={key === view}
              className="min-h-11 px-3" onClick={() => switchView(key)}>{views[key][0]}</Button>
          ))}
        </div>
        <div className="relative w-full sm:w-72">
          <Search aria-hidden className="absolute left-3 top-3.5 size-4 text-muted-foreground" />
          <Input type="search" className="min-h-11 pl-9" maxLength={100} aria-label="Search customers or work"
            placeholder="Search customers or work" value={q} onChange={e => { setPage(1); setSearch(e.target.value) }} />
        </div>
      </div>
      <p role="status" className="empty:hidden text-sm font-medium">{notice}</p>
      <Card className="gap-0 py-0">
        <div className="space-y-1 border-b p-5">
          <h2 className="text-base font-semibold">{views[view][0]}</h2>
          <p className="text-sm text-muted-foreground">{views[view][1]}</p>
        </div>
        {board.error ? <ErrorState message={board.error.message} onRetry={() => board.refetch()} />
          : !data ? <LoadingState label="Loading repeat work" />
          : !data.rows.length ? (
            <div className="space-y-4 p-6 text-sm">
              <p role="status">{q || page > 1 ? 'No matches on this page.' : 'No work in this list yet.'}</p>
              {view === 'due' && !q && <Button variant="outline" onClick={() => switchView('history')}>Find a completed job</Button>}
            </div>
          ) : (
            <ul className="divide-y">
              {data.rows.map(row => (
                <li key={row.id} className="grid items-center gap-4 break-words p-5 text-sm sm:grid-cols-2 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,0.9fr)]">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="rounded-full bg-muted p-2.5"><Repeat2 aria-hidden className="size-4" /></span>
                    <div className="min-w-0 space-y-1">
                      <p className="font-medium">{row.customer}</p>
                      <p className="text-xs text-muted-foreground">{view === 'quiet' ? 'Last job ' : row.title + ' · '}{view === 'drafts' && 'Created '}{formatDate(row.lastOn, 'UTC')}</p>
                    </div>
                  </div>
                  <div className="min-w-0 space-y-1">
                    <p>{row.service || (row.days ? row.title : view === 'history' ? 'No interval' : 'Customer follow-up')}</p>
                    {row.days && <p className="text-xs text-muted-foreground">Every {row.days} {row.days === 1 ? 'day' : 'days'}</p>}
                  </div>
                  <div className="space-y-1 lg:text-right">
                    {batch ? (
                      <>
                        {view === 'due' && row.dueOn && <p className="font-medium">
                          {row.dueOn < data.today ? 'Overdue' : 'Due'} · {formatDate(row.dueOn, 'UTC')}
                        </p>}
                        <p className="text-xs text-muted-foreground">{smsState[row.state]}</p>
                      </>
                    ) : view === 'history' ? (
                      <Button variant="outline" className="min-h-11" onClick={() => open({ action: 'cycle', row })}>
                        {row.days ? 'Edit interval' : 'Set interval'}
                      </Button>
                    ) : (
                      <Button variant="outline" className="min-h-11" onClick={() => open({ action: 'schedule', row })}>Move to schedule</Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        {(page > 1 || (data && data.hasMore)) && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t p-4">
            <span className="mr-auto text-sm">Page {page}</span>
            <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <Button variant="outline" disabled={!data || !data.hasMore} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        )}
      </Card>
      {batch && <p className="text-sm text-muted-foreground">
        Customers can text START SERVICE SMS to your two-way number to opt in. Reminders are available from 8 am to 7 pm
        {data && ' (' + data.timezone + ')'}, once per mobile in 24 hours.
      </p>}
      {selection && <RepeatDialog selection={selection} close={() => setSelection(undefined)}
        done={message => { setSelection(undefined); setNotice(message) }} />}
    </PanelPage>
  )
}
