import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { expectRetryRecovery } from '../retry-test-helper'
import { ScheduleBoard } from './ScheduleBoard'
import OverviewPage from '../page'

vi.mock('../../panel-session', () => ({
  usePanelSession: () => ({ accountId: 'a', profileId: 'p', orgId: 'o', timezone: 'Australia/Sydney', role: 'owner', expiresAt: '2026-12-04T00:00:00Z' }),
}))

const uuid = (n: string) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`
const schedule = {
  from: '2026-12-03', to: '2026-12-09',
  days: [{
    day: '2026-12-03',
    people: [{
      profileId: uuid('2'), name: 'Dave',
      jobs: [{ jobId: uuid('7'), title: 'Hot water', suburb: 'Paddington', status: 'CONFIRMED', scheduledAt: '2026-12-03T07:30:00Z', customerName: 'Sarah K.', customerPhone: '0431 220 118', notes: 'Dog in yard' }],
    }],
  }],
  unassigned: [{ jobId: uuid('8'), title: 'Outdoor tap', suburb: 'Red Hill', scheduledAt: null, status: 'PENDING', customerName: 'Jen W.', customerPhone: null, notes: null }],
  people: [
    { profileId: uuid('2'), name: 'Dave', role: 'owner', licenceStatus: 'ok', licenceExpiresAt: '2027-06-30T00:00:00Z' },
    { profileId: uuid('3'), name: 'Sam', role: 'tradie', licenceStatus: 'blocked', licenceExpiresAt: '2026-11-01T00:00:00Z' },
  ],
}

function mockFetch(handler: (url: string) => { body?: unknown; status?: number }) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    void init
    const r = handler(url)
    const status = r.status ?? 200
    return { ok: status < 400, status, json: async () => r.body ?? {} }
  })
  vi.stubGlobal('fetch', fn)
  return fn
}
const ok = (body: unknown) => ({ body })
function renderPage(page = <ScheduleBoard />) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}>{page}</QueryClientProvider>)
}
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('Schedule', () => {
  const waiting = { jobId: uuid('4'), title: 'Repair basin', customerName: 'Sample Customer',
    suburb: 'New Farm', version: 3, profileId: null }

  it('requires an explicit appointment and targets the original waiting job, never a new job or assignment', async () => {
    const fn = mockFetch(url => url.includes('/v1/schedule?') ? ok({ ...schedule, unscheduledJobs: [waiting] }) : ok({ ok: true }))
    renderPage()
    const queue = await screen.findByRole('region', { name: 'Waiting to schedule' })
    fireEvent.click(within(queue).getByRole('button', { name: /Set time for Repair basin/ }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Schedule job' }))
    const submit = dialog.getByRole('button', { name: 'Confirm appointment' })
    fireEvent.click(submit)
    expect(await dialog.findByText('Choose a time.')).toBeTruthy()
    expect((dialog.getByLabelText('Time') as HTMLInputElement).value).toBe('')
    expect((dialog.getByRole('option', { name: /Sam/ }) as HTMLOptionElement).disabled).toBe(true)
    expect(fn.mock.calls.some(([, opts]) => opts?.method === 'PATCH')).toBe(false)
    for (const [label, value] of [['Date', '2027-01-14'], ['Time', '13:30'], ['Team member', uuid('2')]]) {
      fireEvent.change(dialog.getByLabelText(label), { target: { value } })
    }
    fireEvent.click(submit)
    await screen.findByText(/Repair basin scheduled with Dave/)
    const writes = fn.mock.calls.filter(([, opts]) => opts?.method && opts.method !== 'GET')
    expect(writes).toHaveLength(1)
    const [url, opts] = writes[0]
    expect(url).toBe(`/v1/jobs/${waiting.jobId}/schedule`)
    expect(opts?.method).toBe('PATCH')
    expect(new Headers(opts?.headers).get('Idempotency-Key')).toBeTruthy()
    expect(new Headers(opts?.headers).get('X-Expected-Profile-Id')).toBe('p')
    expect(JSON.parse(String(opts?.body))).toEqual({
      profileId: uuid('2'), expectedVersion: 3, day: '2027-01-14', time: '13:30', timezone: 'Australia/Sydney',
    })
  })

  it('keeps a stale form visible after another dispatcher schedules the last waiting job', async () => {
    let recorded = false
    mockFetch(url => {
      if (url.includes('/v1/schedule?')) return ok({ ...schedule, unscheduledJobs: recorded ? [] : [waiting] })
      recorded = true
      return { status: 409, body: { error: 'Job changed.' } }
    })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /Set time for Repair basin/ }))
    const dialog = within(await screen.findByRole('dialog'))
    for (const [label, value] of [['Date', '2027-01-14'], ['Time', '13:30'], ['Team member', uuid('2')]]) {
      fireEvent.change(dialog.getByLabelText(label), { target: { value } })
    }
    fireEvent.click(dialog.getByRole('button', { name: 'Confirm appointment' }))
    expect(await dialog.findByText(/This job changed/)).toBeTruthy()
    expect((dialog.getByLabelText('Time') as HTMLInputElement).value).toBe('13:30')
    expect((dialog.getByRole('button', { name: 'Confirm appointment' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('requires an explicit choice for a reviewed conflict and sends only the SMS shown', async () => {
    const job = { ...schedule.days[0].people[0].jobs[0], version: 5, status: 'UPCOMING',
      travel: { minutes: 23, gapMinutes: 10, source: 'route', fromSuburb: 'Red Hill' } }
    const revision = 'a'.repeat(64)
    const fn = mockFetch(url => {
      if (url.endsWith('/preview')) return ok({ ok: true, review: {
        overlap: { revision, count: 1, title: 'Other booking', scheduledAt: job.scheduledAt, durationMinutes: 40 },
        sms: { revision: 'reviewed', suffix: '0118', segments: 1, text: 'Reviewed appointment text' },
      } })
      if (url.endsWith('/assignment')) return ok({ ok: true, notification: 'submitted' })
      return ok({ ...schedule, days: [{ ...schedule.days[0], people: [{ ...schedule.days[0].people[0], jobs: [job] }] }] })
    })
    renderPage()
    expect(await screen.findByText(/Travel time warning/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Hot water.*Not enough travel time/ }))
    fireEvent.change(screen.getByLabelText('Time'), { target: { value: '17:55' } })
    fireEvent.click(screen.getByRole('button', { name: 'Dave' }))
    const dialog = within(screen.getByRole('alertdialog'))
    expect(await dialog.findByText('Reviewed appointment text')).toBeTruthy()
    expect(fn.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false)
    expect((dialog.getByRole('button', { name: 'Save only' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(dialog.getByRole('checkbox', { name: 'Allow this overlap' }))
    fireEvent.click(dialog.getByRole('checkbox', { name: /Send SMS/ }))
    fireEvent.click(dialog.getByRole('button', { name: 'Save and send SMS' }))
    expect(await screen.findByText(/SMS submitted/)).toBeTruthy()
    const writes = fn.mock.calls.filter(([, init]) => init?.method === 'PUT')
    expect(writes).toHaveLength(1)
    expect(JSON.parse(writes[0][1]?.body as string)).toMatchObject({
      expectedVersion: 5, time: '17:55', overrideRevision: revision, notifyCustomer: true, smsRevision: 'reviewed',
    })
  })

  it('invalidates approval when changing the first appointment after a collision', async () => {
    const fn = mockFetch(url => url.includes('/v1/schedule?') ? ok({ ...schedule, unscheduledJobs: [waiting] })
      : { status: 409, body: { error: 'Overlap', code: 'CONFLICT', details: {
        code: 'SCHEDULE_OVERLAP', revision: 'a'.repeat(64), count: 1, title: 'Kitchen tap',
        scheduledAt: '2027-01-14T02:30:00Z', durationMinutes: 30,
      } } })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /Set time for Repair basin/ }))
    const dialog = within(await screen.findByRole('dialog'))
    for (const [label, value] of [['Date', '2027-01-14'], ['Time', '13:30'], ['Team member', uuid('2')]]) {
      fireEvent.change(dialog.getByLabelText(label), { target: { value } })
    }
    fireEvent.click(dialog.getByRole('button', { name: 'Confirm appointment' }))
    const confirm = await dialog.findByRole('button', { name: 'Allow overlap and schedule' }) as HTMLButtonElement
    expect(confirm.disabled).toBe(true)
    fireEvent.click(dialog.getByRole('checkbox', { name: 'Allow this overlap' }))
    expect(confirm.disabled).toBe(false)
    fireEvent.change(dialog.getByLabelText('Time'), { target: { value: '13:50' } })
    await dialog.findByRole('button', { name: 'Confirm appointment' })
    expect(dialog.queryByRole('checkbox')).toBeNull()
    expect(fn.mock.calls.filter(([, init]) => init?.method === 'PATCH')).toHaveLength(1)
  })

  it('filled: role, licence text, day-card customer/phone/notes', async () => {
    mockFetch((url) => (url.includes('/schedule') ? ok(schedule) : ok({})))
    renderPage()
    await waitFor(() => expect(screen.getByText('Outdoor tap, Red Hill')).toBeTruthy())
    // People from the `people` array, including the one with no jobs (ADR-0042 B1).
    expect(screen.getAllByText('Dave').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Sam').length).toBeGreaterThan(0)
    // Role (ADR-0042 B1).
    expect(screen.getByText('Owner')).toBeTruthy()
    // Licence state as text, not colour only (ADR-0042 §3.1). Blocked person reads "Licence expired".
    expect(screen.getByText('Licence expired')).toBeTruthy()
    // Day-card customer + phone + notes (ADR-0042 B1).
    expect(screen.getByText(/Sarah K\. · 0431 220 118/)).toBeTruthy()
    expect(screen.getByText('Dog in yard')).toBeTruthy()
  })

  it('a blocked person cannot be assigned from the keyboard', async () => {
    mockFetch((url) => (url.includes('/schedule') ? ok(schedule) : ok({})))
    renderPage()
    await waitFor(() => expect(screen.getByText('Outdoor tap, Red Hill')).toBeTruthy())
    fireEvent.click(screen.getByText('Outdoor tap, Red Hill'))
    const samButton = screen.getByRole('button', { name: /Sam is blocked/ })
    expect((samButton as HTMLButtonElement).disabled).toBe(true)
  })

  it('assign confirm names person and day, PUTs the day', async () => {
    const fn = mockFetch((url) => {
      if (url.includes('/assignment')) return ok({ ok: true })
      if (url.includes('/schedule')) return ok(schedule)
      return ok({})
    })
    renderPage()
    await waitFor(() => expect(screen.getByText('Outdoor tap, Red Hill')).toBeTruthy())
    fireEvent.click(screen.getByText('Outdoor tap, Red Hill'))
    fireEvent.click(screen.getByRole('button', { name: 'Dave' }))
    const dialog = screen.getByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Assign' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u, i]) => String(u).includes('/assignment') && (i as RequestInit)?.method === 'PUT')
      expect(call).toBeTruthy()
      const body = JSON.parse((call![1] as RequestInit).body as string)
      expect(body.day).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    })
  })

  it('conflict shows the reason and does not move the card', async () => {
    mockFetch((url) => {
      if (url.includes('/assignment')) return { status: 409, body: { error: 'Conflict', code: 'DOCUMENT_BLOCK', details: { reason: 'Licence missing.' } } }
      if (url.includes('/schedule')) return ok(schedule)
      return ok({})
    })
    renderPage()
    await waitFor(() => expect(screen.getByText('Outdoor tap, Red Hill')).toBeTruthy())
    fireEvent.click(screen.getByText('Outdoor tap, Red Hill'))
    fireEvent.click(screen.getByRole('button', { name: 'Dave' }))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Licence missing.'))
    expect(screen.getByText('Outdoor tap, Red Hill')).toBeTruthy()
  })

  it('empty schedule shows an empty day message', async () => {
    mockFetch((url) => (url.includes('/schedule')
      ? ok({ from: '2026-12-03', to: '2026-12-09', days: [{ day: '2026-12-03', people: [] }], unassigned: [], people: [] })
      : ok({})))
    renderPage()
    await screen.findByText('No jobs scheduled this week')
    expect(screen.queryByRole('region', { name: /^(Week|Day|Crew) schedule$/ })).toBeNull()
    expect(screen.queryByText('Every job has someone on it.')).toBeNull()
    expect(screen.queryByRole('region', { name: 'Unassigned jobs' })).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'Day' }))
    expect(screen.getByText('No jobs scheduled for this day')).toBeTruthy()
  })

  it('keeps unassigned work visible independently of an empty schedule', async () => {
    mockFetch(() => ok({ ...schedule, days: [{ day: schedule.from, people: [] }] }))
    renderPage()
    await screen.findByText('No jobs scheduled this week')
    const waiting = screen.getByRole('region', { name: 'Unassigned jobs' })
    fireEvent.click(within(waiting).getByRole('button', { name: /Outdoor tap/ }))
    expect(document.activeElement).toBe(screen.getByLabelText('Day'))
    expect(screen.getByRole('button', { name: 'Dave' })).toBeTruthy()
  })

  it('keeps the weekly agenda assignable on narrow screens without duplicating job targets', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    mockFetch(() => ok(schedule))
    renderPage()
    const job = await screen.findByRole('button', { name: /18:30.*Dave.*Hot water/ })
    expect(screen.queryByRole('region', { name: /^(Week|Day|Crew) schedule$/ })).toBeNull()
    expect(document.getElementById('job-' + uuid('7'))).toBe(job)
    fireEvent.click(job)
    expect(document.activeElement).toBe(screen.getByLabelText('Day'))
    fireEvent.click(screen.getByRole('button', { name: 'Dave' }))
    expect(screen.getByRole('alertdialog', { name: 'Assign this job?' })).toBeTruthy()
  })

  it('error with retry', async () => {
    await expectRetryRecovery(renderPage, {
      '/v1/schedule': [schedule, 'Outdoor tap, Red Hill'],
    })
  })
})

describe('ADR-0156 · Schedule operations', () => {
  const button = (name: string) => screen.getByRole('button', { name })
  const customer = { id: uuid('1'), name: 'Marie Lee', phone: '0411 000 222', suburb: 'Red Hill', source: 'MANUAL', jobsCount: 0, spentCents: 0, lastJobAt: null }
  const job = { jobId: uuid('0'), customerId: customer.id, scheduledAt: '2027-01-05T02:30:00Z' }
  function enterJob() {
    for (const [label, value] of [['Job title', 'Kitchen tap'], ['Job address', '7 George St'], ['Date', '2027-01-05'], ['Time', '13:30']]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } })
    }
    fireEvent.click(button('Review job'))
  }

  it('uses the organisation date, moves across a daylight saving boundary, and returns to today', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-04-03T13:30:00Z')) // 4 Apr in Sydney, 3 Apr in Brisbane
    const requests = mockFetch(url => {
      const params = new URL(url, 'https://panel.test').searchParams
      const from = params.get('from')!
      return ok({ from, to: params.get('to'), days: [{ day: from, people: [] }], unassigned: [], people: [] })
    })
    renderPage()
    await screen.findByText('No jobs scheduled this week')
    const last = () => requests.mock.calls.at(-1)?.[0]
    expect(last()).toContain('from=2027-04-04&to=2027-04-10')
    fireEvent.click(button('Next week'))
    await waitFor(() => expect(last()).toContain('from=2027-04-11&to=2027-04-17'))
    fireEvent.click(button('Previous week'))
    await waitFor(() => expect(last()).toContain('from=2027-04-04&to=2027-04-10'))
    fireEvent.click(screen.getByRole('radio', { name: 'Day' }))
    fireEvent.click(button('Previous day'))
    await waitFor(() => expect(last()).toContain('from=2027-03-28&to=2027-04-03'))
    expect(screen.getByRole('heading', { name: 'Sat, 3 Apr' })).toBeTruthy()
    fireEvent.click(button('Next day'))
    await waitFor(() => expect(last()).toContain('from=2027-04-04&to=2027-04-10'))
    fireEvent.click(button('Next day'))
    expect(screen.getByRole('heading', { name: 'Mon, 5 Apr' })).toBeTruthy()
    fireEvent.click(button('Today'))
    expect(screen.getByRole('heading', { name: 'Sun, 4 Apr' })).toBeTruthy()
  })

  it.each(['Day', 'Week'])('reassigns a scheduled job without dragging from %s view', async (view) => {
    const requests = mockFetch(url => url.includes('/assignment') ? ok({ ok: true }) : ok({
      ...schedule,
      people: [...schedule.people, { ...schedule.people[0], profileId: uuid('9'), name: 'Lin' }],
    }))
    renderPage()
    await screen.findByRole('region', { name: 'Week schedule' })
    fireEvent.click(screen.getByRole('radio', { name: view }))
    fireEvent.click(screen.getByRole('button', { name: /18:30.*Hot water/ }))
    expect(document.activeElement).toBe(screen.getByLabelText('Day'))
    fireEvent.click(button('Lin'))
    expect(within(screen.getByRole('alertdialog')).getByText(/Hot water/)).toBeTruthy()
    fireEvent.click(button('Assign'))
    await waitFor(() => expect(requests.mock.calls.find(([url]) => url.includes('/assignment'))).toBeTruthy())
    const [url, init] = requests.mock.calls.find(([url]) => url.includes('/assignment'))!
    expect(url).toContain('/jobs/' + uuid('7') + '/assignment')
    expect(JSON.parse(init?.body as string)).toEqual({ day: '2026-12-03', profileId: uuid('9') })
  })

  it('creates a job with inline customer details and opens the chosen day without assigning it', async () => {
    const requests = mockFetch(url => {
      if (url === '/v1/jobs') return ok(job)
      if (url.startsWith('/v1/customers')) return ok({ items: [customer], nextCursor: null })
      if (url.includes('2027-01-05')) return ok({
        ...schedule, from: '2027-01-05', to: '2027-01-11', days: [{ day: '2027-01-05', people: [] }],
        unassigned: [{ ...schedule.unassigned[0], ...job, title: 'Kitchen tap' }],
      })
      return ok(schedule)
    })
    renderPage()
    await screen.findByRole('region', { name: 'Week schedule' })
    fireEvent.click(button('New job'))
    fireEvent.click(screen.getByRole('radio', { name: 'New customer' }))
    fireEvent.change(screen.getByLabelText('Customer name'), { target: { value: 'Marie Lee' } })
    fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '0411 000 333' } })
    enterJob()
    fireEvent.click(button('Create job'))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /Kitchen tap.*13:30/ })))
    const saves = requests.mock.calls.filter(([, init]) => init?.method === 'POST')
    expect(saves).toHaveLength(1)
    expect(JSON.parse(saves[0][1]?.body as string)).toEqual({
      title: 'Kitchen tap', address: '7 George St', day: '2027-01-05', time: '13:30', timezone: 'Australia/Sydney',
      customerName: 'Marie Lee', customerPhone: '0411 000 333',
    })
    expect(requests.mock.calls.some(([url]) => url.includes('/assignment'))).toBe(false)
  })

  it('uses the existing customer from Overview, keeps the form after quota errors and reuses the key on retry', async () => {
    let attempts = 0
    const requests = mockFetch(url => {
      if (url === '/v1/jobs') return ++attempts === 1
        ? { status: 403, body: { code: 'PLAN_REQUIRED', error: 'Job limit reached.' } } : ok(job)
      if (url.startsWith('/v1/customers')) return ok({ items: [customer], nextCursor: null })
      return ok({ core: { today: [], recentPayments: [], needsAttention: [], money: null },
        native: { enquiriesNew: 0, enquiriesTotal: 0, viewsLast7Days: 0, sitesLive: 0 } })
    })
    renderPage(<OverviewPage />)
    fireEvent.click(button('New job'))
    fireEvent.click(await screen.findByRole('button', { name: /Marie Lee/ }))
    enterJob()
    fireEvent.click(button('Create job'))
    await screen.findByText('Job limit reached.')
    expect(attempts).toBe(1)
    fireEvent.click(button('Edit'))
    expect(screen.getByDisplayValue('Kitchen tap')).toBeTruthy()
    fireEvent.click(button('Review job'))
    fireEvent.click(button('Create job'))
    await screen.findByRole('link', { name: 'View job on schedule' })
    const saves = requests.mock.calls.filter(([url]) => url === '/v1/jobs')
    expect(saves).toHaveLength(2)
    const keys = saves.map(([, init]) => new Headers(init?.headers).get('Idempotency-Key'))
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/)
    expect(keys[1]).toBe(keys[0])
    expect(JSON.parse(saves[0][1]?.body as string).customerId).toBe(customer.id)
  })
})

describe('ADR-0179 · ChronoKit Schedule views', () => {
  it('switches cleanly between Week, Crew (Resource), Day, and Agenda views with resize disabled', async () => {
    mockFetch((url) => (url.includes('/schedule') ? ok(schedule) : ok({})))
    renderPage()

    // Default desktop Week view uses ChronoKit TimeGridView and disables duration resize handles
    await screen.findByTestId('calendar-week-view')
    expect(screen.queryByRole('separator')).toBeNull()

    // Crew view renders ChronoKit ResourceView with columns for Dave and blocked Sam
    fireEvent.click(screen.getByRole('radio', { name: 'Crew' }))
    expect(screen.getByTestId('calendar-resource-view')).toBeTruthy()
    expect(screen.getByTestId(`resource-header-${uuid('2')}`).textContent).toContain('Dave')
    expect(screen.getByTestId(`resource-header-${uuid('3')}`).textContent).toContain('Sam')
    expect(screen.getByTestId(`resource-header-${uuid('3')}`).textContent).toContain('Licence expired')
    expect(screen.queryByRole('separator')).toBeNull()

    // Day view renders ChronoKit Day TimeGridView
    fireEvent.click(screen.getByRole('radio', { name: 'Day' }))
    expect(screen.getByTestId('calendar-day-view')).toBeTruthy()

    // Agenda view renders ChronoKit AgendaView without a grid role and preserves job-<id> button
    fireEvent.click(screen.getByRole('radio', { name: 'Agenda' }))
    expect(screen.getByTestId('calendar-agenda-view')).toBeTruthy()
    expect(screen.queryByRole('region', { name: /^(Week|Day|Crew) schedule$/ })).toBeNull()
    const agendaJob = screen.getByRole('button', { name: /18:30.*Dave.*Hot water/ })
    expect(agendaJob.id).toBe(`job-${uuid('7')}`)
  })
})
