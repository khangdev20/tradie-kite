import React from 'react'
import { Alert, Image, Modal, NativeModules, PermissionsAndroid, Platform } from 'react-native'
import Renderer, { act } from 'react-test-renderer'
import { launchCamera, launchImageLibrary, type ImagePickerResponse } from 'react-native-image-picker'
import { pick } from '@react-native-documents/picker'
import { ActionSheet } from '../../src/components/shared/ActionSheet'
import { JobPhotos } from '../../src/screens/jobs/JobPhotos'
import { i18n } from '../../src/i18n'
import { ApiError } from '../../src/services/apiService'

let mockOwner: string | undefined
let mockFocused = true
let mockOnline = false
let mockSyncing = false
const mockAdd = jest.fn()
const mockSync = jest.fn()
const mockRead = jest.fn()
const mockRemove = jest.fn()
const mockCancel = jest.fn()
const mockQueue: { id: string; action: string; payload: { jobId: string } }[] = []

jest.mock('@react-navigation/native', () => ({ useIsFocused: () => mockFocused }))
jest.mock('../../src/offline/snapshots', () => ({ snapshotOwner: () => mockOwner }))
jest.mock('../../src/offline/jobPhotos', () => ({
  queuedPhoto: () => 'data:image/jpeg;base64,/9j/AA==',
  readPhoto: (...args: unknown[]) => mockRead(...args),
  removeUploadedPhoto: (...args: unknown[]) => mockRemove(...args),
}))
jest.mock('../../src/hooks/useNetworkState', () => ({ useNetworkState: () => ({ isConnected: mockOnline }) }))
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({
    queue: mockQueue, addToQueue: mockAdd, syncQueue: mockSync, syncing: mockSyncing, cancelJobPhoto: mockCancel,
  }),
}))

const camera = jest.mocked(launchCamera)
const library = jest.mocked(launchImageLibrary)
const originalFileReader = global.FileReader
const originalFetch = global.fetch
const max = 3 * 1024 * 1024
const asset = { uri: 'file:///cache/photo.jpg', fileSize: 8, width: 1200, height: 900 }
const reload = jest.fn()
const onRemoved = jest.fn()
const pickerAvailable = jest.fn()
const originalSupport = NativeModules.PhotoPickerSupport
let tree: Renderer.ReactTestRenderer
let data: string
let size: number
const closeBlob = jest.fn()
const read = jest.fn(async () => ({ blob: async () => ({ size, close: closeBlob }) }))

beforeEach(() => {
  jest.clearAllMocks()
  mockOwner = 'snapshot:acct:org:profile:'
  mockFocused = true
  mockOnline = false
  mockSyncing = false
  mockRead.mockResolvedValue('data:image/jpeg;base64,/9j/AA==')
  mockRemove.mockResolvedValue(undefined)
  mockCancel.mockReturnValue('removed')
  mockQueue.length = 0
  mockAdd.mockReturnValue(true)
  mockSync.mockResolvedValue({ success: true, syncedCount: 1 })
  size = 8
  data = '/9j/wAABAgM='
  global.fetch = read as unknown as typeof fetch
  global.FileReader = class {
    result = 'data:image/heic;base64,' + data
    onload?: () => void
    readAsDataURL() { this.onload?.() }
  } as unknown as typeof FileReader
  NativeModules.PhotoPickerSupport = { isAvailable: pickerAvailable.mockResolvedValue(true) }
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(false)
  jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue('granted')
})

afterEach(async () => {
  await act(async () => { tree?.unmount() })
  jest.restoreAllMocks()
  global.fetch = originalFetch
  global.FileReader = originalFileReader
  NativeModules.PhotoPickerSupport = originalSupport
  await i18n.changeLanguage('en-AU')
})

const render = (jobId = 'job', count = 0) => (
  <JobPhotos jobId={jobId} photos={Array.from({ length: count }, (_, i) => 'https://example.test/' + i)}
    reload={reload} onRemoved={onRemoved} />
)
async function mount(count = 0) {
  await act(async () => { tree = Renderer.create(render('job', count)) })
}
const sheet = () => tree.root.findByType(ActionSheet)
const button = (label: string) => tree.root.findAll(n =>
  n.props.accessibilityRole === 'button' && n.props.accessibilityLabel === label && !!n.props.onPress,
)[0]
async function press(label: string) {
  const target = button(label)
  expect(target).toBeDefined()
  await act(async () => { target!.props.onPress() })
}
async function dismissIOS() {
  const modal = sheet().findByType(Modal)
  await act(async () => { await modal.props.onDismiss() })
}
async function choose(label: string) {
  await press('Add photo')
  await press(label)
  if (Platform.OS === 'ios') await dismissIOS()
}

it('keeps the two sources separate, waits for iOS dismissal, and accepts only the first tap', async () => {
  await mount()
  camera.mockResolvedValueOnce({ assets: [asset] })
  await press('Add photo')
  expect(sheet().props.options.map((o: { label: string }) => o.label)).toEqual(['Take photo', 'Choose from library'])
  expect(button('Add photo')!.props.accessibilityHint).toContain('library')
  const capture = button('Take photo')!
  const other = button('Choose from library')!
  await act(async () => { capture.props.onPress(); other.props.onPress() })
  expect(camera).not.toHaveBeenCalled()
  expect(sheet().props.visible).toBe(false)
  await dismissIOS()
  expect(camera).toHaveBeenCalledTimes(1)
  expect(camera).toHaveBeenCalledWith(expect.objectContaining({
    mediaType: 'photo', cameraType: 'back', saveToPhotos: false, includeExtra: false, quality: 0.8,
  }))
  expect(library).not.toHaveBeenCalled()
  expect(pick).not.toHaveBeenCalled()
  expect(mockAdd).toHaveBeenCalledTimes(1)
  expect(mockAdd).toHaveBeenCalledWith('ADD_JOB_PHOTO', { jobId: 'job', dataUrl: 'data:image/jpeg;base64,' + data })
  expect(mockSync).not.toHaveBeenCalled()
  expect(closeBlob).toHaveBeenCalledTimes(1)
})

it('keeps single-selection PNG under the size limit and syncs online without asking for camera access', async () => {
  jest.replaceProperty(Platform, 'OS', 'android')
  mockOnline = true
  size = max
  data = 'iVBORw0KGgoAAAANSUhEUg=='
  library.mockResolvedValueOnce({ assets: [{ ...asset, type: 'image/png', fileSize: max }] })
  await mount()
  await choose('Choose from library')
  expect(pickerAvailable).toHaveBeenCalledTimes(1)
  expect(library).toHaveBeenCalledWith(expect.objectContaining({
    selectionLimit: 1, mediaType: 'photo', assetRepresentationMode: 'compatible', maxWidth: 2048, maxHeight: 2048,
  }))
  expect(PermissionsAndroid.check).not.toHaveBeenCalled()
  expect(PermissionsAndroid.request).not.toHaveBeenCalled()
  expect(mockAdd).toHaveBeenCalledWith('ADD_JOB_PHOTO', { jobId: 'job', dataUrl: 'data:image/png;base64,' + data })
  expect(mockSync).toHaveBeenCalledTimes(1)
})

it.each(['denied', 'never_ask_again'] as const)('offers the library when camera permission is %s', async status => {
  jest.replaceProperty(Platform, 'OS', 'android')
  jest.mocked(PermissionsAndroid.request).mockResolvedValueOnce(status)
  await mount()
  await choose('Take photo')
  expect(PermissionsAndroid.request).toHaveBeenCalledWith(PermissionsAndroid.PERMISSIONS.CAMERA)
  expect(camera).not.toHaveBeenCalled()
  expect(mockAdd).not.toHaveBeenCalled()
  expect(sheet().props.visible).toBe(true)
  expect(!!button('Open Settings')).toBe(status === 'never_ask_again')
  expect(button('Take photo')).toBeUndefined()
  library.mockResolvedValueOnce({ assets: [asset] })
  await press('Choose from library')
  expect(PermissionsAndroid.request).toHaveBeenCalledTimes(1)
  expect(mockAdd).toHaveBeenCalledTimes(1)
})

it('does not prompt or open a camera after the business changes during the permission check', async () => {
  jest.replaceProperty(Platform, 'OS', 'android')
  jest.mocked(PermissionsAndroid.check).mockImplementationOnce(async () => {
    mockOwner = 'snapshot:acct:new-org:new-profile:'
    return false
  })
  await mount()
  await choose('Take photo')
  expect(PermissionsAndroid.request).not.toHaveBeenCalled()
  expect(camera).not.toHaveBeenCalled()
  expect(mockAdd).not.toHaveBeenCalled()
})

it('discards already-read bytes when the business changes before enqueue', async () => {
  library.mockResolvedValueOnce({ assets: [asset] })
  read.mockImplementationOnce(async () => {
    mockOwner = 'snapshot:acct:new-org:new-profile:'
    return { blob: async () => ({ size, close: closeBlob }) }
  })
  await mount()
  await choose('Choose from library')
  expect(closeBlob).toHaveBeenCalled()
  expect(mockAdd).not.toHaveBeenCalled()
})

it.each([
  { ...asset, uri: 'https://example.test/photo.jpg' },
  { ...asset, fileSize: max + 1 },
  { ...asset, width: 0 },
])('rejects non-local, oversized or undecodable picker output before reading it (%#)', async file => {
  library.mockResolvedValueOnce({ assets: [file] })
  await mount()
  await choose('Choose from library')
  expect(read).not.toHaveBeenCalled()
  expect(mockAdd).not.toHaveBeenCalled()
  expect(sheet().props.subtitle).toMatch(/JPEG or PNG/)
})

it('offers capture on devices without Android Photo Picker, never falling back to Files', async () => {
  jest.replaceProperty(Platform, 'OS', 'android')
  pickerAvailable.mockResolvedValueOnce(false)
  await mount()
  await choose('Choose from library')
  expect(library).not.toHaveBeenCalled()
  expect(pick).not.toHaveBeenCalled()
  expect(sheet().props.subtitle).toMatch(/photo library is unavailable/)
  jest.mocked(PermissionsAndroid.check).mockResolvedValueOnce(true)
  camera.mockResolvedValueOnce({ didCancel: true })
  await press('Take photo')
  expect(PermissionsAndroid.request).not.toHaveBeenCalled()
  expect(camera).toHaveBeenCalledTimes(1)
  expect(mockAdd).not.toHaveBeenCalled()
  expect(sheet().props.visible).toBe(false)
})

it.each(['camera_unavailable', 'permission'] as const)('handles iOS camera error %s without an upload', async errorCode => {
  camera.mockResolvedValueOnce({ errorCode })
  await mount()
  await choose('Take photo')
  expect(button('Choose from library')).toBeDefined()
  expect(!!button('Open Settings')).toBe(errorCode === 'permission')
  expect(PermissionsAndroid.request).not.toHaveBeenCalled()
  await press('Cancel')
  await dismissIOS()
  expect(library).not.toHaveBeenCalled()
  expect(mockAdd).not.toHaveBeenCalled()
  expect(Alert.alert).not.toHaveBeenCalled()
  expect(button('Add photo')!.props.accessibilityState.busy).toBe(false)
})

it.each([
  ['oversized output', max + 1, '/9j/AAAA'],
  ['unconverted HEIC', 18, 'AAAAGGZ0eXBoZWlj'],
  ['a damaged JPEG', 3, '/9j/'],
  ['a renamed GIF', 10, 'R0lGODlhAQABAIA='],
] as const)('rejects %s and allows a retry', async (_, fileSize, bytes) => {
  size = fileSize
  data = bytes
  library.mockResolvedValueOnce({ assets: [{ ...asset, type: 'image/jpeg' }] })
  await mount()
  await choose('Choose from library')
  expect(mockAdd).not.toHaveBeenCalled()
  expect(closeBlob).toHaveBeenCalled()
  expect(sheet().props.subtitle).toMatch(/JPEG or PNG up to 3 MB/)
  expect(button('Take photo')).toBeDefined()
  expect(button('Choose from library')).toBeDefined()
})

it.each(['profile', 'job', 'blur', 'unmount', 'full'] as const)('drops a late photo after %s', async change => {
  let finish!: (response: ImagePickerResponse) => void
  library.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  await mount()
  await press('Add photo')
  await press('Choose from library')
  const dismiss = sheet().findByType(Modal).props.onDismiss!
  let picking!: Promise<void>
  await act(async () => { picking = dismiss() as unknown as Promise<void> })
  expect(library).toHaveBeenCalled()
  await act(async () => {
    if (change === 'profile') mockOwner = 'snapshot:acct:different-org:second-profile:'
    if (change === 'job') tree.update(render('second-job'))
    if (change === 'blur') { mockFocused = false; tree.update(render()) }
    if (change === 'unmount') tree.unmount()
    if (change === 'full') tree.update(render('job', 12))
  })
  await act(async () => {
    finish({ assets: [asset] })
    await picking
  })
  expect(mockAdd).not.toHaveBeenCalled()
  expect(read).not.toHaveBeenCalled()
  expect(Alert.alert).not.toHaveBeenCalled()
})

it('counts pending photos against the limit and refreshes once after sync', async () => {
  mockQueue.push({ action: 'ADD_JOB_PHOTO', id: 'photo', payload: { jobId: 'job' } })
  await mount(11)
  expect(button('Add photo')).toBeUndefined()
  expect(button('Job photo 12 of 12, waiting to sync')).toBeDefined()
  expect(tree.root.findAllByType(Image)).toHaveLength(12)
  mockOnline = true
  mockQueue.length = 0
  await act(async () => { tree.update(render('job', 12)) })
  expect(reload).toHaveBeenCalledTimes(1)
  expect(button('Job photo 12 of 12')).toBeDefined()
  expect(button('Add photo')).toBeUndefined()
})

it('localises the sheet and cancels from Back without starting either picker', async () => {
  await i18n.changeLanguage('zh-Hans')
  await mount()
  await press('添加照片')
  expect(button('拍照')).toBeDefined()
  expect(button('从相册选择')).toBeDefined()
  expect(button('取消')).toBeDefined()
  await act(async () => { sheet().findByType(Modal).props.onRequestClose?.() })
  await dismissIOS()
  expect(camera).not.toHaveBeenCalled()
  expect(library).not.toHaveBeenCalled()
  expect(mockAdd).not.toHaveBeenCalled()
})

describe('removing a job photo', () => {
  const key = (letter: string) => 'job-photos/org/job/' + letter.repeat(64) + '.jpg'
  const photos = [key('a'), key('b'), key('c')]
  const pending = { id: 'waiting', action: 'ADD_JOB_PHOTO', payload: { jobId: 'job' } }
  const grid = (items = photos) => (
    <JobPhotos key="job" jobId="job" photos={items} reload={reload} onRemoved={onRemoved} />
  )
  const open = async (online = true) => {
    mockOnline = online
    await act(async () => { tree = Renderer.create(grid()) })
    await press('Job photo 2 of 3')
  }
  const confirmation = () => jest.mocked(Alert.alert).mock.calls.at(-1)![2]!
  const confirm = async () => {
    await act(async () => { await confirmation()[1].onPress?.() })
  }

  it('keeps the image after Cancel and removes the confirmed key once even if the list reorders', async () => {
    await open()
    await press('Remove from job')
    expect(confirmation().map(b => b.style)).toEqual(['cancel', 'destructive'])
    await act(async () => { confirmation()[0].onPress?.() })
    expect(mockRemove).not.toHaveBeenCalled()
    await press('Remove from job')
    const action = confirmation()[1]
    await act(async () => { tree.update(grid([key('b'), key('c')])) })
    await act(async () => { await Promise.all([action.onPress?.(), action.onPress?.()]) })
    expect(mockRemove).toHaveBeenCalledTimes(1)
    expect(mockRemove).toHaveBeenCalledWith(mockOwner, 'job', key('b'))
    expect(onRemoved).toHaveBeenCalledWith(key('b'))
    expect(mockCancel).not.toHaveBeenCalled()
    expect(button('Remove from job')).toBeUndefined()
  })

  it('allows cancellation of just the waiting copy offline and never deletes a remote duplicate', async () => {
    mockQueue.push(pending)
    await mount()
    await press('Job photo 1 of 1, waiting to sync')
    await press('Remove from job')
    expect(jest.mocked(Alert.alert).mock.calls[0][1]).toContain('only copy')
    await confirm()
    expect(mockCancel).toHaveBeenCalledWith('job', 'waiting')
    expect(mockRemove).not.toHaveBeenCalled()
    expect(onRemoved).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('reopens a slot at the 12-photo limit only after the server confirms removal', async () => {
    mockOnline = true
    const full = Array.from({ length: 12 }, (_, i) => key(i.toString(16)))
    await act(async () => { tree = Renderer.create(grid(full)) })
    expect(button('Add photo')).toBeUndefined()
    await press('Job photo 6 of 12')
    await press('Remove from job')
    mockRemove.mockRejectedValueOnce(new Error('connection lost'))
    await confirm()
    expect(button('Add photo')).toBeUndefined()
    expect(onRemoved).not.toHaveBeenCalled()
    await press('Remove from job')
    await confirm()
    expect(onRemoved).toHaveBeenCalledWith(full[5])
    await act(async () => { tree.update(grid(full.filter(k => k !== full[5]))) })
    expect(button('Job photo 11 of 11')).toBeDefined()
    library.mockResolvedValueOnce({ assets: [asset] })
    await choose('Choose from library')
    expect(mockAdd).toHaveBeenCalledWith('ADD_JOB_PHOTO', { jobId: 'job', dataUrl: 'data:image/jpeg;base64,' + data })
  })

  it('keeps the preview after dismissing the native alert and allows reopening after Back', async () => {
    jest.replaceProperty(Platform, 'OS', 'android')
    await open()
    await press('Remove from job')
    await act(async () => { jest.mocked(Alert.alert).mock.calls.at(-1)![3]?.onDismiss?.() })
    expect(button('Remove from job')).toBeDefined()
    const preview = tree.root.findAllByType(Modal).find(modal => modal.props.visible)!
    await act(async () => { preview.props.onRequestClose() })
    expect(button('Remove from job')).toBeUndefined()
    await press('Job photo 2 of 3')
    await press('Remove from job')
    await confirm()
    expect(mockRemove).toHaveBeenCalledTimes(1)
    expect(onRemoved).toHaveBeenCalledWith(key('b'))
  })

  it('requires a fresh selection if the queued item syncs during confirmation', async () => {
    mockQueue.push(pending)
    mockOnline = true
    await mount()
    await press('Job photo 1 of 1, waiting to sync')
    await press('Remove from job')
    mockQueue.length = 0
    await act(async () => { tree.update(grid([key('b')])) })
    await confirm()
    expect(mockCancel).not.toHaveBeenCalled()
    expect(mockRemove).not.toHaveBeenCalled()
  })

  it('does not offer cancellation while the upload is in progress', async () => {
    mockQueue.push(pending)
    mockSyncing = true
    await mount()
    await press('Job photo 1 of 1, waiting to sync')
    expect(button('Remove from job')!.props.disabled).toBe(true)
    expect(Alert.alert).not.toHaveBeenCalled()
  })

  it.each(['profile', 'offline', 'unmount', 'blur', 'gone'] as const)('ignores an old confirmation after %s', async change => {
    await open()
    await press('Remove from job')
    await act(async () => {
      if (change === 'profile') mockOwner = 'snapshot:acct:other:other:'
      if (change === 'offline') mockOnline = false
      if (change === 'blur') mockFocused = false
      if (change === 'unmount') tree.unmount()
      else tree.update(grid(change === 'gone' ? [key('a')] : photos))
    })
    await confirm()
    expect(mockRemove).not.toHaveBeenCalled()
    expect(onRemoved).not.toHaveBeenCalled()
  })

  it('keeps uploaded photos offline and supports retry after a failed request', async () => {
    await open(false)
    expect(button('Remove from job')!.props.disabled).toBe(true)
    mockOnline = true
    await act(async () => { tree.update(grid()) })
    mockRemove.mockRejectedValueOnce(new Error('network unavailable'))
    await press('Remove from job')
    await confirm()
    expect(onRemoved).not.toHaveBeenCalled()
    expect(button('Remove from job')!.props.disabled).toBe(false)
    await press('Remove from job')
    await confirm()
    expect(onRemoved).toHaveBeenCalledTimes(1)
  })

  it('can reach a broken image, offers retry and explains a locked completion photo', async () => {
    mockRead.mockRejectedValue(new Error('image not loaded'))
    await open()
    expect(button('Retry Job photo 2 of 3')).toBeDefined()
    mockRemove.mockRejectedValueOnce(new ApiError('protected', 409, 'JOB_PHOTO_IN_PROOF'))
    await press('Remove from job')
    await confirm()
    expect(button('Remove from job')!.props.disabled).toBe(true)
    expect(JSON.stringify(tree.toJSON())).toContain('part of the completion proof')
    expect(onRemoved).not.toHaveBeenCalled()
  })
})
