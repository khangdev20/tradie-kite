import api, { ApiError } from '../../src/services/apiService'
import { TokenStorage } from '../../src/services/tokenStorage'
import { useOfflineQueueStore } from '../../src/hooks/useOfflineQueue'
import { useAuthStore } from '../../src/store/auth.store'
import { pendingJobs } from '../../src/offline/jobs'
import { getLocalJobs, saveLocalJobs } from '../../src/offline/repositories/jobRepository'
import { queuedInvoices, saveOfflineInvoice } from '../../src/offline/repositories/invoiceRepository'
import { saveSnapshot, snapshot, snapshotOwner } from '../../src/offline/snapshots'
import { offlineStorage } from '../../src/offline/storage'
import { queuedPhoto, readPhoto } from '../../src/offline/jobPhotos'

function context(id: string, profileId = 'personal') {
  const profile = { id: profileId, orgId: `${profileId}-org`, orgName: 'Fixture', role: 'owner' as const }
  return { account: { id, firstName: 'Fixture', lastName: 'Tradie' }, profiles: [profile], activeProfile: profile }
}

describe('offline queue session ownership', () => {
  beforeEach(async () => {
    await TokenStorage.clearSession()
    offlineStorage.clearAll()
    useOfflineQueueStore.getState().clearQueue()
    useAuthStore.setState({ tradieId: null, profileContext: null, profileContextCurrent: false, profileNotice: null })
  })

  afterEach(() => jest.restoreAllMocks())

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
    await useOfflineQueueStore.persist.rehydrate()
    const { queue } = useOfflineQueueStore.getState()
    expect(queue[0].payload).toMatchObject({ quoteId: 'q1', items: [{ quantity: 1.5 }, { quantity: 2 }, { quantity: 1.005 }] })
    expect(queuedInvoices(queue)[0]).toMatchObject({ id: draft?.localId, totalCents: 11111 })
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
    await useOfflineQueueStore.persist.rehydrate()
    expect(pending().map(item => item.payload)).toEqual([
      { invoiceId: 'invoice-db', signatureData: 'ink' }, { jobId: 'job-db', notes: 'During' },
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
    const post = jest.spyOn(api, 'post')
      .mockResolvedValueOnce({ success: true, data: { results: [{ status: 'SUCCESS', serverId: 'remote' }] } })
      .mockRejectedValueOnce(new Error('Network lost'))
      .mockResolvedValueOnce({ success: true, data: { results: [{ status: 'SKIPPED', error: 'Already processed' }] } })
    await expect(syncQueue()).resolves.toEqual({ success: false, syncedCount: 1 })
    await useOfflineQueueStore.persist.rehydrate()
    expect(pending()).toHaveLength(1)
    expect(pending()[0]).toMatchObject({ idempotencyKey: key, payload: { invoiceId: 'remote' } })
    await expect(syncQueue()).resolves.toEqual({ success: true, syncedCount: 1 })
    expect(post.mock.calls[1]).toEqual(post.mock.calls[2])
    expect(pending()).toHaveLength(0)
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
    await useOfflineQueueStore.persist.rehydrate()
    expect(queuedPhoto(pending)).toEqual(dataUrl)
    useAuthStore.setState({ profileContext: context('a', 'other') })
    await syncQueue()
    expect(put).toHaveBeenCalledTimes(1)
    useAuthStore.setState({ profileContext: context('a') })
    await expect(syncQueue()).resolves.toEqual({ success: true, syncedCount: 1 })
    expect(post).not.toHaveBeenCalled()
    expect(put.mock.calls[0]).toEqual(put.mock.calls[1])
    expect(queuedPhoto(pending)).toBeUndefined()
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
