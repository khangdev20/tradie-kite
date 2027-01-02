import { beginJobCommand } from '../../src/offline/jobCommand'
import api, { ApiError } from '../../src/services/apiService'
import { TokenStorage } from '../../src/services/tokenStorage'
import { useOfflineQueueStore } from '../../src/hooks/useOfflineQueue'
import { useAuthStore } from '../../src/store/auth.store'
import { localJob, pendingJobs } from '../../src/offline/jobs'
import { getLocalJobs, saveLocalJobs } from '../../src/offline/repositories/jobRepository'
import { queuedInvoices, saveOfflineInvoice } from '../../src/offline/repositories/invoiceRepository'
import { saveSnapshot, snapshot, snapshotOwner } from '../../src/offline/snapshots'
import { offlineStorage } from '../../src/offline/storage'
import { queuedPhoto, readPhoto, removeUploadedPhoto } from '../../src/offline/jobPhotos'
import { readJobs } from '../../src/services/jobListRead'

function context(id: string, profileId = 'personal') {
  const profile = { id: profileId, orgId: `${profileId}-org`, orgName: 'Fixture', role: 'owner' as const }
  return { account: { id, firstName: 'Fixture', lastName: 'Tradie' }, profiles: [profile], activeProfile: profile }
}

async function restartQueue() {
  // Zustand merges restored values into RAM. Start empty, preserving only the saved bytes.
  const key = 'offline-queue-storage'
  const saved = offlineStorage.getString(key)
  if (!saved) throw new Error('Queue was never persisted')
  useOfflineQueueStore.setState({ queue: [], aliases: {} })
  offlineStorage.set(key, saved)
  await useOfflineQueueStore.persist.rehydrate()
  return useOfflineQueueStore.getState().queue
}

describe('offline queue session ownership', () => {
  beforeEach(async () => {
    await TokenStorage.clearSession()
    offlineStorage.clearAll()
    useOfflineQueueStore.getState().clearQueue()
    useAuthStore.setState({ tradieId: null, profileContext: null, profileContextCurrent: false, profileNotice: null })
  })

  afterEach(() => jest.restoreAllMocks())

  describe('job photo removal', () => {
    const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAA='
    const name = 'a'.repeat(64) + '.png'
    const key = 'job-photos/personal-org/job/' + name
    const remaining = 'job-photos/personal-org/job/' + 'b'.repeat(64) + '.jpg'
    const owner = 'snapshot:a:personal-org:personal:'
    const job = { id: 'job', title: 'Tap', status: 'UPCOMING', photos: [key, remaining] }
    const response = { success: true, data: { jobId: job.id, name } }
    function activate(profileId = 'personal') {
      const profileContext = context('a', profileId)
      TokenStorage.setProfileContext(profileContext)
      useAuthStore.setState({ tradieId: 'a', profileContext, profileContextCurrent: true })
    }
    beforeEach(() => {
      TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
      activate()
    })

    it('keeps the same job key through a lost response and passes it to offline sync', async () => {
      const command = beginJobCommand(owner, 'retry', 4, 'IN_PROGRESS')
      expect(command).toBeDefined()
      const retry = beginJobCommand(owner, 'retry', 4, 'IN_PROGRESS')
      expect(retry?.key).toBe(command?.key)
      expect(beginJobCommand(owner, 'retry', 4, 'COMMUTING')).toBeUndefined()
      activate('other')
      expect(beginJobCommand(owner, 'retry', 4, 'IN_PROGRESS')).toBeUndefined()
      activate()
      useOfflineQueueStore.getState().addToQueue('UPDATE_STATUS', {
        jobId: 'retry', expectedVersion: 4, status: 'IN_PROGRESS',
      }, retry?.key)
      expect((await restartQueue())[0].idempotencyKey).toBe(command?.key)
      command?.confirmed()
    })

    it('cancels one queued photo offline and keeps the other work through restart', async () => {
      const { addToQueue, cancelJobPhoto } = useOfflineQueueStore.getState()
      addToQueue('ADD_JOB_PHOTO', { jobId: 'job', dataUrl })
      addToQueue('ADD_JOB_PHOTO', { jobId: 'job', dataUrl })
      addToQueue('UPDATE_NOTES', { jobId: 'job', notes: 'keep' })
      const [first, second, notes] = useOfflineQueueStore.getState().queue
      expect(cancelJobPhoto('other', first.id)).toBe('changed')
      expect(cancelJobPhoto('job', notes.id)).toBe('changed')
      activate('other')
      expect(cancelJobPhoto('job', first.id)).toBe('changed')
      activate()
      expect(cancelJobPhoto('job', first.id)).toBe('removed')
      expect(cancelJobPhoto('job', first.id)).toBe('changed')
      expect(await restartQueue()).toEqual([second, notes])
      expect(queuedPhoto(first)).toBeUndefined()
      expect(queuedPhoto(second)).toBe(dataUrl)
    })

    it('never cancels a running upload or treats a completed upload as a local cancellation', async () => {
      const { addToQueue, cancelJobPhoto, syncQueue } = useOfflineQueueStore.getState()
      addToQueue('ADD_JOB_PHOTO', { jobId: 'job', dataUrl })
      const [photo] = useOfflineQueueStore.getState().queue
      let finish!: () => void
      jest.spyOn(api, 'put').mockImplementationOnce(() => new Promise(resolve => {
        finish = () => resolve({ success: true, data: { key } })
      }))
      const sync = syncQueue()
      expect(cancelJobPhoto('job', photo.id)).toBe('syncing')
      expect(queuedPhoto(photo)).toBe(dataUrl)
      finish()
      await sync
      expect(cancelJobPhoto('job', photo.id)).toBe('changed')
      expect(await readPhoto('job', key)).toBe(dataUrl)
    })

    it('drops the confirmed image from both job snapshots and ignores late list and image reads', async () => {
      const other = { ...job, id: 'other', photos: ['other-photo'] }
      await saveLocalJobs([job, other])
      saveSnapshot(owner, 'job:job', { ...job, notes: 'keep' })
      saveSnapshot(owner, 'photo:' + remaining, dataUrl)
      let finishList!: () => void
      let finishImage!: () => void
      jest.spyOn(api, 'get').mockImplementationOnce(() => new Promise(resolve => {
        finishList = () => resolve({ success: true, data: { jobs: [job] } })
      })).mockImplementationOnce(() => new Promise(resolve => {
        finishImage = () => resolve({ success: true, data: { dataUrl } })
      }))
      const list = readJobs()
      const image = readPhoto('job', key)
      const remove = jest.spyOn(api, 'delete').mockResolvedValueOnce(response)
      await removeUploadedPhoto(owner, 'job', key)
      expect(remove).toHaveBeenCalledWith('/jobs/job/photos/' + name, {
        headers: { Authorization: 'Bearer token-a', 'X-Expected-Profile-Id': 'personal', 'Content-Type': undefined },
      })
      finishImage()
      finishList()
      await Promise.all([list, image])
      expect(localJob('job')).toEqual({ ...job, notes: 'keep', photos: [remaining] })
      expect(await getLocalJobs()).toEqual([{ ...job, photos: [remaining] }, other])
      expect(snapshot('photo:' + key)).toBeUndefined()
      expect(snapshot('photo:' + remaining)).toBe(dataUrl)
    })

    it('clears only the original profile’s copy after switching during a request', async () => {
      saveSnapshot(owner, 'job:job', job)
      saveSnapshot(owner, 'photo:' + key, dataUrl)
      jest.spyOn(api, 'delete').mockImplementationOnce(async () => {
        activate('other')
        saveSnapshot(snapshotOwner(), 'job:job', { ...job, photos: ['other-key'] })
        return response
      })
      await removeUploadedPhoto(owner, 'job', key)
      expect(localJob('job')?.photos).toEqual(['other-key'])
      activate()
      expect(localJob('job')?.photos).toEqual([remaining])
      expect(snapshot('photo:' + key)).toBeUndefined()
    })

    it('keeps local data on profile mismatches, invalid paths, locked photos and unexpected responses', async () => {
      saveSnapshot(owner, 'photo:' + key, dataUrl)
      await saveLocalJobs([job])
      const remove = jest.spyOn(api, 'delete').mockRejectedValueOnce(new ApiError('Locked', 409, 'JOB_PHOTO_IN_PROOF'))
        .mockResolvedValueOnce({ success: true, data: { jobId: 'other', name } })
      for (const bad of [key + '/extra', key.replace('org/', 'other/'), key.replace('/job/', '/other/'), 'https://example.test/a']) {
        await expect(removeUploadedPhoto(owner, 'job', bad)).rejects.toThrow()
      }
      useAuthStore.setState({ profileNotice: 'writePaused' })
      await expect(removeUploadedPhoto(owner, 'job', key)).rejects.toMatchObject({ code: 'PROFILE_ENDED' })
      expect(remove).not.toHaveBeenCalled()
      useAuthStore.setState({ profileNotice: null })
      await expect(removeUploadedPhoto(owner, 'job', key)).rejects.toMatchObject({ code: 'JOB_PHOTO_IN_PROOF' })
      await expect(removeUploadedPhoto(owner, 'job', key)).rejects.toThrow('not confirmed')
      expect(snapshot('photo:' + key)).toBe(dataUrl)
      expect(localJob('job')).toEqual(job)
    })
  })

  it('restores profile-local snapshots, redacts private links and rejects late responses after switching business', async () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    TokenStorage.setProfileContext(context('a'))
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a'), profileContextCurrent: true })
    const personal = snapshotOwner()
    await saveLocalJobs([{ id: 'job', title: 'Tap', status: 'UPCOMING' }])
    saveSnapshot(personal, 'customers', [{ id: 'customer', name: 'Alex' }])
    saveSnapshot(personal, 'invoice:x', {
      id: 'invoice', signatureData: 'ink', paymentUrl: 'private', items: [{ description: 'Tap' }],
    })
    useAuthStore.setState({ profileContextCurrent: false })
    saveSnapshot(personal, 'customers', [{ id: 'rebased', name: 'Wrong business' }])
    useAuthStore.setState({ profileContextCurrent: true })
    TokenStorage.setProfileContext(context('a', 'team'))
    expect(await getLocalJobs()).toEqual([])
    expect(snapshot('customers')).toBeUndefined()
    saveSnapshot(personal, 'customers', [{ id: 'late', name: 'Late' }])
    expect(snapshot('customers')).toBeUndefined()
    TokenStorage.setProfileContext(context('a'))
    expect(snapshot('customers')).toEqual([{ id: 'customer', name: 'Alex' }])
    expect(snapshot('invoice:x')).toEqual({ id: 'invoice', items: [{ description: 'Tap' }] })
    expect(await getLocalJobs()).toEqual([{ id: 'job', title: 'Tap', status: 'UPCOMING' }])
  })

  it('keeps local invoice identity separate from materials and refuses duplicate queued cash', () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    TokenStorage.setProfileContext(context('a'))
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a'), profileContextCurrent: true })
    const { addToQueue } = useOfflineQueueStore.getState()
    addToQueue('CREATE_JOB', { title: 'Replace tap', customerName: 'Jo' })
    const jobId = useOfflineQueueStore.getState().queue[0].payload.id
    const draft = saveOfflineInvoice({
      jobId, gstRegistered: true, items: [{ description: 'Brass washer', qty: 1, unitPriceCents: 500 }],
    }, addToQueue)
    expect(queuedInvoices(useOfflineQueueStore.getState().queue)[0]).toMatchObject({
      id: draft?.localId, jobTitle: 'Replace tap', customerName: 'Jo', totalCents: 550,
    })
    const cash = () => addToQueue('RECORD_CASH_PAYMENT', { invoiceId: draft?.localId })
    expect(cash()).toBe(true)
    expect(cash()).toBe(false)
    expect(useOfflineQueueStore.getState().queue.filter(item => item.action === 'RECORD_CASH_PAYMENT')).toHaveLength(1)
  })

  it('keeps quote source, decimal quantities and GST through offline storage and restart', async () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a'), profileContextCurrent: true })
    const draft = saveOfflineInvoice({
      jobId: 'job', quoteId: 'q1', gstRegistered: true,
      items: [
        { description: 'Labour', qty: 1.5, unitPriceCents: 5000 },
        { description: 'Valve', qty: 2, unitPriceCents: 1250 },
        { description: 'Extra pipe', qty: 1.005, unitPriceCents: 100 },
      ],
    }, useOfflineQueueStore.getState().addToQueue)
    expect(draft).toMatchObject({ subtotalCents: 10101, gstCents: 1010, totalCents: 11111 })
    const queue = await restartQueue()
    expect(queue).toHaveLength(1)
    expect(queue[0].payload).toMatchObject({ quoteId: 'q1', items: [{ quantity: 1.5 }, { quantity: 2 }, { quantity: 1.005 }] })
    expect(queuedInvoices(queue)[0]).toMatchObject({ id: draft?.localId, totalCents: 11111 })
  })

  it('replays the original HTTP job key and retains a conflicting cash balance through restart', async () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a'), profileContextCurrent: true })
    const { addToQueue, syncQueue } = useOfflineQueueStore.getState()
    const payload = { title: 'Roof', scheduledAt: '2030-06-15T07:00:00.000Z' }
    addToQueue('CREATE_JOB', payload, 'lost-response')
    addToQueue('CREATE_JOB', payload, 'lost-response')
    const cash = { invoiceId: 'i', expectedAmountCents: 8000 }
    addToQueue('RECORD_CASH_PAYMENT', cash)
    await restartQueue()
    const post = jest.spyOn(api, 'post').mockResolvedValueOnce({ success: true, data: { results: [
      { status: 'SUCCESS', serverId: 'existing' }, { status: 'FAILED', error: 'INVOICE_BALANCE_CHANGED' },
    ] } })
    await expect(syncQueue()).resolves.toEqual({ success: false, syncedCount: 1 })
    expect(post.mock.calls[0][1]).toMatchObject({ queue: [
      { action: 'CREATE_JOB', idempotencyKey: 'lost-response', payload },
      { action: 'RECORD_CASH_PAYMENT', payload: cash },
    ] })
    expect(await restartQueue()).toMatchObject([{ action: 'RECORD_CASH_PAYMENT', payload: cash, retryCount: 1 }])
  })

  it('keeps a remapped cash time for review through restart and sends only unrelated work on retry', async () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a'), profileContextCurrent: true })
    const { addToQueue, syncQueue } = useOfflineQueueStore.getState()
    const invoiceId = 'local-invoice-1'
    addToQueue('CREATE_INVOICE', { invoiceId, jobId: 'job' })
    addToQueue('RECORD_CASH_PAYMENT', { invoiceId, expectedAmountCents: 11000 })
    const { timestamp, idempotencyKey } = useOfflineQueueStore.getState().queue[1]
    const post = jest.spyOn(api, 'post').mockResolvedValueOnce({ success: true, data: { results: [
      { status: 'SUCCESS', serverId: 'remote' }, { status: 'FAILED', error: 'CASH_TIME_REVIEW' },
    ] } })
    await expect(syncQueue()).resolves.toEqual({ success: false, syncedCount: 1 })
    expect(post.mock.calls[0][1]).toMatchObject({ queue: [{}, { payload: { timestamp }, idempotencyKey }] })
    expect(await restartQueue()).toMatchObject([{
      cashTimeReview: true, timestamp, idempotencyKey, payload: { invoiceId: 'remote', expectedAmountCents: 11000 },
    }])
    expect(addToQueue('RECORD_CASH_PAYMENT', { invoiceId })).toBe(false)
    addToQueue('UPDATE_NOTES', { jobId: 'job', notes: 'Other' })
    post.mockResolvedValueOnce({ success: true, data: { results: [{ status: 'SUCCESS' }] } })
    await expect(syncQueue(true)).resolves.toEqual({ success: false, syncedCount: 1 })
    expect(post.mock.calls[1][1]).toMatchObject({ queue: [{ action: 'UPDATE_NOTES' }] })
    await syncQueue()
    expect(post).toHaveBeenCalledTimes(2)
    expect(await restartQueue()).toMatchObject([{ cashTimeReview: true, timestamp, idempotencyKey }])
  })

  it('keeps the original note and latest edit through a conflict, restart and manual sync', async () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a'), profileContextCurrent: true })
    const { addToQueue, syncQueue } = useOfflineQueueStore.getState()
    const jobId = 'same-job'
    addToQueue('UPDATE_NOTES', { jobId, baseNotes: 'Original', notes: 'Draft' })
    addToQueue('UPDATE_NOTES', { jobId, baseNotes: 'Draft', notes: 'Edited' })
    addToQueue('UPDATE_STATUS', { jobId, expectedVersion: 1, status: 'IN_PROGRESS' })
    const post = jest.spyOn(api, 'post').mockImplementationOnce(async () => {
      addToQueue('UPDATE_NOTES', { jobId, baseNotes: 'Edited', notes: '' })
      return { success: true, data: { results: [
        { status: 'FAILED', error: 'NOTES_CONFLICT' }, { status: 'SUCCESS' },
      ] } } as any
    })
    await expect(syncQueue()).resolves.toEqual({ success: false, syncedCount: 1 })
    expect(post.mock.calls[0][1]).toMatchObject({ queue: [
      { payload: { jobId, baseNotes: 'Original', notes: 'Edited' } },
      { action: 'UPDATE_STATUS' },
    ] })
    expect(await restartQueue()).toMatchObject([
      { noteConflict: true, payload: { jobId, baseNotes: 'Original', notes: '' } },
    ])
    addToQueue('UPDATE_NOTES', { jobId, baseNotes: 'Do not rebase', notes: 'Local' })
    await expect(syncQueue(true)).resolves.toEqual({ success: false, syncedCount: 0 })
    expect(post).toHaveBeenCalledTimes(1)
    useAuthStore.setState({ profileContext: context('a', 'other') })
    addToQueue('UPDATE_NOTES', { jobId, baseNotes: '', notes: 'Other' })
    post.mockResolvedValueOnce({ success: true, data: { results: [{ status: 'SUCCESS' }] } })
    await expect(syncQueue()).resolves.toEqual({ success: true, syncedCount: 1 })
    expect(await restartQueue()).toMatchObject([
      { profileId: 'personal', noteConflict: true, payload: { jobId, baseNotes: 'Original', notes: 'Local' } },
    ])
  })

  it('does not promote a later edit to the base of a legacy note or retry a direct conflict', async () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a'), profileContextCurrent: true })
    const { addToQueue, syncQueue } = useOfflineQueueStore.getState()
    addToQueue('UPDATE_NOTES', { jobId: 'job-a', notes: 'Old queue' })
    addToQueue('UPDATE_NOTES', { jobId: 'job-a', baseNotes: 'From server', notes: 'Edited' })
    addToQueue('UPDATE_NOTES', { jobId: 'job-b', baseNotes: '', notes: 'Direct' }, undefined, true)
    const post = jest.spyOn(api, 'post').mockResolvedValueOnce({
      success: true, data: { results: [{ status: 'FAILED', error: 'NOTES_CONFLICT' }] },
    })
    await syncQueue(true)
    const rows = await restartQueue()
    expect(rows.map(row => row.noteConflict)).toEqual([true, true])
    expect(rows[0].payload.baseNotes).toBeUndefined()
    expect(post.mock.calls[0][1]).toMatchObject({ queue: [{ payload: { jobId: 'job-a', notes: 'Edited' } }] })
  })

  it('keeps dependencies and original IDs through partial sync and restart, including edits added mid-request', async () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a'), profileContextCurrent: true })
    const { addToQueue, syncQueue } = useOfflineQueueStore.getState()
    const pending = () => useOfflineQueueStore.getState().queue
    addToQueue('CREATE_JOB', { title: 'Tap', customerId: 'c1' })
    const jobId = pending()[0].payload.id
    addToQueue('UPDATE_STATUS', { jobId, status: 'IN_PROGRESS', expectedVersion: 1 })
    addToQueue('UPDATE_NOTES', { jobId, notes: 'Before' })
    expect(pendingJobs([], pending())[0]).toMatchObject({ id: jobId, status: 'IN_PROGRESS', notes: 'Before', version: 2 })
    const draft = saveOfflineInvoice({
      jobId, gstRegistered: true, items: [{ description: 'Tap', qty: 2, unitPriceCents: 1250 }],
    }, addToQueue)
    expect(queuedInvoices(pending())[0]).toMatchObject({ id: draft?.localId, status: 'DRAFT', totalCents: 2750 })
    addToQueue('SAVE_SIGNATURE', { invoiceId: draft?.localId, signatureData: 'ink' })
    const post = jest.spyOn(api, 'post').mockImplementationOnce(async () => {
      addToQueue('UPDATE_NOTES', { jobId, notes: 'During' })
      return { success: true, data: { results: [
        { status: 'SUCCESS', serverId: 'job-db' }, { status: 'SUCCESS' }, { status: 'SUCCESS' },
        { status: 'SUCCESS', serverId: 'invoice-db' }, { status: 'FAILED' },
      ] } } as any
    }).mockResolvedValueOnce({ success: true, data: { results: [{ status: 'SUCCESS' }, { status: 'SUCCESS' }] } })
    await expect(syncQueue()).resolves.toEqual({ success: false, syncedCount: 4 })
    await restartQueue()
    expect(pending().map(item => item.payload)).toEqual([
      { invoiceId: 'invoice-db', signatureData: 'ink' }, { jobId: 'job-db', notes: 'During', baseNotes: 'Before' },
    ])
    await expect(syncQueue()).resolves.toEqual({ success: true, syncedCount: 2 })
    expect(post).toHaveBeenCalledTimes(2)
    expect(pending()).toHaveLength(0)
    addToQueue('RECORD_CASH_PAYMENT', { invoiceId: draft?.localId })
    expect(pending()[0].payload.invoiceId).toBe('invoice-db')
  })

  it('persists resolved dependencies when a later batch loses its response, then reuses the same key', async () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a'), profileContextCurrent: true })
    const { addToQueue, syncQueue } = useOfflineQueueStore.getState()
    const pending = () => useOfflineQueueStore.getState().queue
    const invoiceId = 'local-invoice-a'
    addToQueue('CREATE_INVOICE', { jobId: 'job-a', invoiceId })
    addToQueue('SAVE_SIGNATURE', { invoiceId, signatureData: 'a'.repeat(240000) })
    const key = pending()[1].idempotencyKey
    expect(key).toMatch(/\S/)
    const post = jest.spyOn(api, 'post')
      .mockResolvedValueOnce({ success: true, data: { results: [{ status: 'SUCCESS', serverId: 'remote' }] } })
      .mockRejectedValueOnce(new Error('Network lost'))
      .mockResolvedValueOnce({ success: true, data: { results: [{ status: 'SKIPPED', error: 'Already processed' }] } })
    await expect(syncQueue()).resolves.toEqual({ success: false, syncedCount: 1 })
    await restartQueue()
    expect(pending()).toHaveLength(1)
    expect(pending()[0]).toMatchObject({ idempotencyKey: key, payload: { invoiceId: 'remote' } })
    await expect(syncQueue()).resolves.toEqual({ success: true, syncedCount: 1 })
    expect(post.mock.calls[1]).toEqual(post.mock.calls[2])
    expect(pending()).toHaveLength(0)
  })

  it('keeps cash behind an unsaved signature across batches, restart and paused retries', async () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a'), profileContextCurrent: true })
    const { addToQueue, syncQueue } = useOfflineQueueStore.getState()
    const invoiceId = 'local-invoice-a'
    addToQueue('CREATE_INVOICE', { jobId: 'job-a', invoiceId })
    addToQueue('SAVE_SIGNATURE', { invoiceId, signatureData: 'a'.repeat(240000) })
    addToQueue('RECORD_CASH_PAYMENT', { invoiceId })
    addToQueue('RECORD_CASH_PAYMENT', { invoiceId: 'other' })
    const sent: string[] = []
    let available = false
    jest.spyOn(api, 'post').mockImplementation(async (_, body: any) => ({
      success: true, data: { results: body.queue.map(({ action, payload }: any) => {
        sent.push(action + ':' + payload.invoiceId)
        if (action === 'CREATE_INVOICE') return { status: 'SUCCESS', serverId: 'remote' }
        return { status: action === 'SAVE_SIGNATURE' && !available ? 'FAILED' : 'SUCCESS' }
      }) },
    }) as any)
    await expect(syncQueue()).resolves.toEqual({ success: false, syncedCount: 2 })
    expect(sent).toEqual(['CREATE_INVOICE:local-invoice-a', 'SAVE_SIGNATURE:remote', 'RECORD_CASH_PAYMENT:other'])
    const restored = await restartQueue()
    expect(restored.map(item => item.action)).toEqual(['SAVE_SIGNATURE', 'RECORD_CASH_PAYMENT'])
    expect(restored[1].payload.invoiceId).toBe('remote')
    for (let i = 0; i < 5; i++) await syncQueue()
    expect(sent).not.toContain('RECORD_CASH_PAYMENT:remote')
    available = true
    await expect(syncQueue(true)).resolves.toEqual({ success: true, syncedCount: 2 })
    expect(sent.slice(-2)).toEqual(['SAVE_SIGNATURE:remote', 'RECORD_CASH_PAYMENT:remote'])
    expect(useOfflineQueueStore.getState().queue).toHaveLength(0)
  })

  it('keeps the invoice and cash queued when completion failed in an earlier batch', async () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a'), profileContextCurrent: true })
    const { addToQueue, syncQueue } = useOfflineQueueStore.getState()
    const invoiceId = 'local-invoice-a'
    jest.spyOn(api, 'get').mockRejectedValue(new Error('offline'))
    addToQueue('UPDATE_STATUS', { jobId: 'job-a', status: 'COMPLETED', expectedVersion: 2 })
    addToQueue('SAVE_SIGNATURE', { invoiceId: 'other', signatureData: 'a'.repeat(240000) })
    addToQueue('CREATE_INVOICE', { jobId: 'job-a', invoiceId })
    addToQueue('RECORD_CASH_PAYMENT', { invoiceId })
    const post = jest.spyOn(api, 'post')
      .mockResolvedValueOnce({ success: true, data: { results: [{ status: 'FAILED', error: 'INVALID_JOB_TRANSITION' }] } })
      .mockResolvedValueOnce({ success: true, data: { results: [{ status: 'SUCCESS' }] } })
    await expect(syncQueue()).resolves.toEqual({ success: false, syncedCount: 1 })
    expect(post).toHaveBeenCalledTimes(2)
    expect((await restartQueue()).map(item => item.action)).toEqual([
      'UPDATE_STATUS', 'CREATE_INVOICE', 'RECORD_CASH_PAYMENT',
    ])
    // A reconnect can check the latest status, but must not replay this completion.
    await expect(syncQueue(true)).resolves.toEqual({ success: false, syncedCount: 0 })
    expect(post).toHaveBeenCalledTimes(2)
    const [held] = await restartQueue()
    expect(held.statusConflict).toBe(true)
    const latest = { id: 'job-a', status: 'UPCOMING', version: 4 }
    expect(useOfflineQueueStore.getState().reviewStatus(held, latest, 'apply')).toBe(false)
    expect(useOfflineQueueStore.getState().reviewStatus(held, latest, 'discard')).toBe(true)
    expect(await restartQueue()).toMatchObject([
      { action: 'CREATE_INVOICE', requiresCompletion: true }, { action: 'RECORD_CASH_PAYMENT' },
    ])
    await syncQueue(true)
    expect(post).toHaveBeenCalledTimes(2)
  })

  it('keeps newer server results visible and reconciles a completed job without writing it twice', async () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a'), profileContextCurrent: true })
    const { addToQueue, syncQueue } = useOfflineQueueStore.getState()
    const data = { id: 'one', status: 'COMPLETED', version: 5, title: 'Tap' }
    addToQueue('UPDATE_STATUS', { jobId: data.id, status: 'COMPLETED', expectedVersion: 2 })
    addToQueue('UPDATE_NOTES', { jobId: data.id, notes: 'Keep draft' }, undefined, true)
    expect(pendingJobs([data], useOfflineQueueStore.getState().queue)).toEqual([{ ...data, notes: 'Keep draft' }])
    const post = jest.spyOn(api, 'post').mockResolvedValueOnce({ success: true,
      data: { results: [{ status: 'FAILED', error: 'JOB_VERSION_CONFLICT' }] } })
    jest.spyOn(api, 'get').mockResolvedValueOnce({ success: true, data })
    await syncQueue()
    expect(await restartQueue()).toMatchObject([{ action: 'UPDATE_NOTES', payload: { notes: 'Keep draft' } }])
    expect(post).toHaveBeenCalledTimes(1)
  })

  it('quarantines unversioned work, keeps other jobs moving and only rekeys on explicit review', async () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a'), profileContextCurrent: true })
    const { addToQueue, syncQueue, reviewStatus } = useOfflineQueueStore.getState()
    const latest = { id: 'one', status: 'UPCOMING', version: 8 }
    addToQueue('UPDATE_STATUS', { jobId: 'one', status: 'IN_PROGRESS' }, 'legacy')
    addToQueue('UPDATE_STATUS', { jobId: 'one', status: 'COMPLETED', expectedVersion: 8 })
    addToQueue('UPDATE_STATUS', { jobId: 'two', status: 'COMPLETED', expectedVersion: 3 })
    const post = jest.spyOn(api, 'post').mockResolvedValueOnce({ success: true, data: { results: [{ status: 'SUCCESS' }] } })
    jest.spyOn(api, 'get').mockResolvedValueOnce({ success: true, data: latest })
    await syncQueue()
    expect((post.mock.calls[0][1] as any).queue.map((item: any) => item.payload.jobId)).toEqual(['two'])
    const [held] = await restartQueue()
    expect(held).toMatchObject({ idempotencyKey: 'legacy', statusConflict: true })
    useAuthStore.setState({ profileContext: context('a', 'other') })
    expect(reviewStatus(held, latest, 'apply')).toBe(false)
    useAuthStore.setState({ profileContext: context('a') })
    expect(reviewStatus(held, latest, 'apply')).toBe(true)
    const [retry] = await restartQueue()
    expect(retry.idempotencyKey).not.toBe('legacy')
    expect(retry.payload.expectedVersion).toBe(8)
  })

  it('reports paused work and edits made during a request until every change is confirmed', async () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a'), profileContextCurrent: true })
    const { addToQueue, syncQueue } = useOfflineQueueStore.getState()
    addToQueue('UPDATE_NOTES', { jobId: 'job-a', notes: 'Saved' })
    const post = jest.spyOn(api, 'post').mockResolvedValue({ success: true, data: { results: [{ status: 'FAILED' }] } })
    for (let i = 0; i < 5; i++) await syncQueue()
    await expect(syncQueue()).resolves.toEqual({ success: false, syncedCount: 0 })
    expect(post).toHaveBeenCalledTimes(5)
    post.mockImplementationOnce(async () => {
      addToQueue('UPDATE_NOTES', { jobId: 'job-a', notes: 'Latest' })
      return { success: true, data: { results: [{ status: 'SUCCESS' }] } } as any
    })
    await expect(syncQueue(true)).resolves.toEqual({ success: false, syncedCount: 1 })
    expect(useOfflineQueueStore.getState().queue[0].payload.notes).toBe('Latest')
    post.mockResolvedValueOnce({ success: true, data: { results: [{ status: 'SUCCESS' }] } })
    await expect(syncQueue(true)).resolves.toEqual({ success: true, syncedCount: 1 })
  })

  it('does not restore local IDs from a late response after an explicit discard', async () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a'), profileContextCurrent: true })
    const { addToQueue, syncQueue, clearAccountQueue } = useOfflineQueueStore.getState()
    addToQueue('CREATE_JOB', { title: 'Tap' })
    jest.spyOn(api, 'post').mockImplementationOnce(async () => {
      clearAccountQueue('a')
      return { success: true, data: { results: [{ status: 'SUCCESS', serverId: 'server-job' }] } } as any
    })
    await expect(syncQueue()).resolves.toEqual({ success: false, syncedCount: 0 })
    expect(useOfflineQueueStore.getState()).toMatchObject({ aliases: {}, queue: [] })
  })

  it('keeps local records on incomplete acknowledgements and stops sending after a profile switch', async () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a'), profileContextCurrent: true })
    const { addToQueue, syncQueue } = useOfflineQueueStore.getState()
    addToQueue('CREATE_JOB', { title: 'Tap' })
    addToQueue('SAVE_SIGNATURE', { invoiceId: 'remote', signatureData: 'a'.repeat(240000) })
    const post = jest.spyOn(api, 'post').mockImplementationOnce(async () => {
      useAuthStore.setState({ profileContext: context('a', 'team') })
      return { success: true, data: { results: [{ status: 'SUCCESS' }] } } as any
    })
    await expect(syncQueue()).resolves.toEqual({ success: false, syncedCount: 0 })
    expect(post).toHaveBeenCalledTimes(1)
    expect(useOfflineQueueStore.getState().queue).toHaveLength(2)
  })

  it('keeps photos out of sync JSON and restores them after a failed upload or app restart', async () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    TokenStorage.setProfileContext(context('a'))
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a'), profileContextCurrent: true })
    const { addToQueue, syncQueue } = useOfflineQueueStore.getState()
    const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAA='
    const key = 'job-photos/personal-org/job/' + 'a'.repeat(64) + '.png'
    addToQueue('ADD_JOB_PHOTO', { jobId: 'job', dataUrl })
    const [pending] = useOfflineQueueStore.getState().queue
    expect(queuedPhoto(pending)).toEqual(dataUrl)
    expect(offlineStorage.getString('offline-queue-storage')).not.toContain(dataUrl)
    const post = jest.spyOn(api, 'post')
    const put = jest.spyOn(api, 'put')
      .mockRejectedValueOnce(new ApiError('Unavailable', 503))
      .mockResolvedValueOnce({ success: true, data: { key } })
    await expect(syncQueue()).resolves.toEqual({ success: false, syncedCount: 0 })
    const restored = await restartQueue()
    expect(restored).toHaveLength(1)
    expect(restored[0]).toMatchObject({ id: pending.id, action: 'ADD_JOB_PHOTO', payload: { jobId: 'job' } })
    expect(queuedPhoto(restored[0])).toEqual(dataUrl)
    useAuthStore.setState({ profileContext: context('a', 'other') })
    await syncQueue()
    expect(put).toHaveBeenCalledTimes(1)
    useAuthStore.setState({ profileContext: context('a') })
    await expect(syncQueue()).resolves.toEqual({ success: true, syncedCount: 1 })
    expect(post).not.toHaveBeenCalled()
    expect(put.mock.calls[0]).toEqual(put.mock.calls[1])
    expect(queuedPhoto(restored[0])).toBeUndefined()
    expect(await readPhoto('job', key)).toEqual(dataUrl)
    expect(useOfflineQueueStore.getState().queue).toHaveLength(0)
  })

  it('keeps expired and unowned actions and replays only the signed-in account’s actions', async () => {
    const { addToQueue, syncQueue } = useOfflineQueueStore.getState()
    expect(addToQueue('CREATE_JOB', { title: 'Unscoped' })).toBe(false)
    useOfflineQueueStore.setState({
      queue: [{ id: 'legacy', idempotencyKey: 'legacy', action: 'CREATE_JOB', payload: { title: 'Legacy' }, timestamp: '2026-12-04T00:00:00Z' }],
    })
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a'), profileContextCurrent: true })
    addToQueue('CREATE_JOB', { title: 'Account A' })
    const originalKey = useOfflineQueueStore.getState().queue[1].idempotencyKey
    const post = jest.spyOn(api, 'post')
      .mockRejectedValueOnce(new ApiError('Expired', 401, 'UNAUTHORIZED'))
      .mockRejectedValueOnce(new ApiError('Profile changed', 409, 'PROFILE_ENDED'))
      .mockResolvedValue({ success: true, data: { results: [{ status: 'SUCCESS', serverId: 'remote-job' }] } })

    await expect(syncQueue()).resolves.toEqual({ success: false, syncedCount: 0 })
    expect(useOfflineQueueStore.getState().queue).toHaveLength(2)
    expect(useOfflineQueueStore.getState().queue[1].retryCount).toBeUndefined()

    TokenStorage.activateSession({ tradieId: 'b', token: 'token-b' })
    await expect(syncQueue()).resolves.toEqual({ success: true, syncedCount: 0 })
    expect(post).toHaveBeenCalledTimes(1)

    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a-new' })
    useAuthStore.setState({ profileContextCurrent: false })
    await expect(syncQueue()).resolves.toEqual({ success: false, syncedCount: 0 })
    expect(post).toHaveBeenCalledTimes(1)
    useAuthStore.setState({ profileContextCurrent: true, profileContext: context('a', 'team') })
    await expect(syncQueue()).resolves.toEqual({ success: true, syncedCount: 0 })
    expect(post).toHaveBeenCalledTimes(1)
    useAuthStore.setState({ profileContext: context('a') })
    await expect(syncQueue()).resolves.toEqual({ success: false, syncedCount: 0 })
    expect(useOfflineQueueStore.getState().queue[1].retryCount).toBeUndefined()
    await expect(syncQueue()).resolves.toEqual({ success: true, syncedCount: 1 })
    expect(post).toHaveBeenLastCalledWith('/sync', {
      orgId: 'personal-org',
      profileId: 'personal',
      queue: [expect.objectContaining({ idempotencyKey: originalKey })],
    }, { headers: { Authorization: 'Bearer token-a-new', 'X-Expected-Profile-Id': 'personal' } })
    expect(useOfflineQueueStore.getState().queue).toHaveLength(1)
    expect(useOfflineQueueStore.getState().queue[0].tradieId).toBeUndefined()
  })

  it('coalesces profile refreshes for one session and pauses sync after a refused write', async () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    useAuthStore.setState({ tradieId: 'a', profileContext: context('a', 'team'), profileContextCurrent: true })
    const get = jest.spyOn(api, 'get').mockResolvedValue({ success: true, data: context('a') })
    const first = useAuthStore.getState().refreshProfileContext('changed')
    const second = useAuthStore.getState().refreshProfileContext('writePaused')
    expect(second).toBe(first)
    await first
    expect(get).toHaveBeenCalledTimes(1)
    expect(useAuthStore.getState()).toMatchObject({
      profileContextCurrent: true, profileNotice: 'writePaused', profileContext: context('a'),
    })
    const { addToQueue, syncQueue } = useOfflineQueueStore.getState()
    addToQueue('CREATE_JOB', { title: 'Account A' })
    const post = jest.spyOn(api, 'post')
    await expect(syncQueue()).resolves.toEqual({ success: false, syncedCount: 0 })
    expect(post).not.toHaveBeenCalled()
    expect(useOfflineQueueStore.getState().queue).toHaveLength(1)
  })

  it('discards a profile response from an earlier login', async () => {
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
    useAuthStore.setState({ tradieId: 'a' })
    jest.spyOn(api, 'get').mockImplementation(async () => {
      TokenStorage.activateSession({ tradieId: 'b', token: 'token-b' })
      useAuthStore.setState({ tradieId: 'b', profileContext: context('b'), profileContextCurrent: true })
      return { success: true, data: context('a') }
    })
    await useAuthStore.getState().refreshProfileContext()
    expect(useAuthStore.getState().profileContext).toEqual(context('b'))
  })
})
