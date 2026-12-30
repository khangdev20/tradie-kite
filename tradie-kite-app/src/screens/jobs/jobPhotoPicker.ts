import { NativeModules, PermissionsAndroid, Platform } from 'react-native'
import { launchCamera, launchImageLibrary, type Asset, type ImagePickerResponse } from 'react-native-image-picker'

export type PhotoSource = 'camera' | 'library'
export type PhotoIssue = 'cameraDenied' | 'cameraBlocked' | 'cameraUnavailable' | 'libraryUnavailable' | 'invalidPhoto'
type Result = { dataUrl: string } | { issue: PhotoIssue } | undefined

const maxBytes = 3 * 1024 * 1024
const photoOptions = {
  mediaType: 'photo',
  assetRepresentationMode: 'compatible',
  maxWidth: 2048,
  maxHeight: 2048,
  quality: 0.8,
  includeExtra: false,
} as const

async function cameraPermission(isCurrent: () => boolean) {
  // iOS asks as part of launchCamera. Android requires the app to ask because
  // the document scanner already declares CAMERA in our manifest.
  if (Platform.OS !== 'android') return
  const permission = PermissionsAndroid.PERMISSIONS.CAMERA
  if (await PermissionsAndroid.check(permission) || !isCurrent()) return
  const status = await PermissionsAndroid.request(permission)
  if (status === PermissionsAndroid.RESULTS.GRANTED) return
  return status === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ? 'cameraBlocked' : 'cameraDenied'
}

async function readPhotoData(asset: Asset) {
  if (!asset.uri || !/^(file|content):\/\//.test(asset.uri)) return
  if ((asset.fileSize ?? 0) > maxBytes || (asset.width ?? 0) <= 0 || (asset.height ?? 0) <= 0) return
  // Check the converted file before allocating base64. A HEIC filename or MIME
  // type can survive conversion to JPEG, so use the output bytes for the API.
  const blob = await (await fetch(asset.uri)).blob()
  try {
    if (!blob.size || blob.size > maxBytes) return
    const bytes = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onerror = reject
      reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
      reader.readAsDataURL(blob)
    })
    if (blob.size > 3 && bytes.startsWith('/9j/')) return `data:image/jpeg;base64,${bytes}`
    if (blob.size > 8 && bytes.startsWith('iVBORw0KGgo')) return `data:image/png;base64,${bytes}`
  } finally {
    if ('close' in blob && typeof blob.close === 'function') blob.close()
  }
}

export async function pickJobPhoto(source: PhotoSource, isCurrent: () => boolean): Promise<Result> {
  const unavailable = source === 'camera' ? 'cameraUnavailable' : 'libraryUnavailable'
  let result: ImagePickerResponse
  try {
    if (source === 'camera') {
      const issue = await cameraPermission(isCurrent)
      if (issue) return { issue }
    } else if (Platform.OS === 'android' && !(await NativeModules.PhotoPickerSupport?.isAvailable())) {
      return { issue: 'libraryUnavailable' }
    }
    if (!isCurrent()) return
    result = source === 'camera'
      ? await launchCamera({ ...photoOptions, cameraType: 'back', saveToPhotos: false })
      : await launchImageLibrary({ ...photoOptions, selectionLimit: 1 })
  } catch {
    return { issue: unavailable }
  }
  if (result.didCancel || !isCurrent()) return
  if (result.errorCode === 'permission' && source === 'camera') return { issue: 'cameraBlocked' }
  if (result.errorCode) return { issue: unavailable }
  const asset = result.assets?.[0]
  const dataUrl = asset && await readPhotoData(asset).catch(() => undefined)
  return dataUrl ? { dataUrl } : { issue: 'invalidPhoto' }
}
