import { errorCodes, isErrorWithCode, pick, types } from '@react-native-documents/picker'
import { Linking } from 'react-native'
import api from '../../services/apiService'

export type Receipt = { name: string; uri: string; mime?: string }
const maxBytes = 5 * 1024 * 1024

export async function chooseReceipt(): Promise<Receipt | undefined> {
  try {
    const [file] = await pick({ type: [types.images, types.pdf], allowMultiSelection: false })
    if (!file) return
    if ((file.size ?? 0) > maxBytes) throw new Error('Choose a file up to 5 MB.')
    if (file.type && !['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'].includes(file.type)) {
      throw new Error('Choose a JPEG, PNG or PDF receipt.')
    }
    return { uri: file.uri, name: file.name ?? 'Receipt', mime: file.type ?? undefined }
  } catch (err) {
    if (isErrorWithCode(err) && err.code === errorCodes.OPERATION_CANCELED) return
    throw err
  }
}

export async function receiptBlob(receipt: Receipt, signal?: AbortSignal) {
  const blob = await (await fetch(receipt.uri, { signal })).blob()
  if (!blob.size || blob.size > maxBytes) throw new Error('Choose a file up to 5 MB.')
  return blob
}

export async function attachReceipt(expenseId: string, receipt: Receipt, headers: Record<string, string>) {
  const blob = await receiptBlob(receipt)
  await api.put(`/earnings/expenses/${expenseId}/receipt`, blob, {
    headers: { ...headers, 'Content-Type': 'application/octet-stream' },
  })
}

export async function openPrivateFile(url: unknown) {
  if (typeof url !== 'string' || !url.startsWith('https://')) throw new Error('The file is unavailable.')
  await Linking.openURL(url)
}
