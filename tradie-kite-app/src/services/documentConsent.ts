import { Alert } from 'react-native'
import api from './apiService'
import { imageScanningAvailable } from './imageScanning'

// A new choice for each new file. Never forward these headers to the storage URL.
export async function documentHeaders(profileId: string | undefined, docType: string, mime: string, size?: number | null) {
  const headers: Record<string, string> = profileId ? { 'X-Expected-Profile-Id': profileId } : {}
  if (!imageScanningAvailable()) return headers
  if (!profileId || docType === 'OTHER' || !['image/jpeg', 'image/png', 'image/webp'].includes(mime) ||
      (size ?? 0) > 5 * 1024 * 1024) return headers
  try {
    const result = await api.get('/documents/ocr-settings', { headers, timeout: 3000 })
    if (result.data?.canScan !== true) return headers
  } catch { return headers }
  return new Promise<Record<string, string> | null>(resolve => {
    Alert.alert('Read this image with OpenAI?',
      'Use test images only. OpenAI can read the document number and expiry date. A person will still review the upload.',
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
        { text: 'Upload only', onPress: () => resolve(headers) },
        { text: 'Send to OpenAI', onPress: () => resolve({ ...headers, 'X-OCR-Consent': 'openai' }) },
      ], { cancelable: true, onDismiss: () => resolve(null) })
  })
}
