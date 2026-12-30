import React, { useMemo } from 'react'
import { Alert, Share, useWindowDimensions, View } from 'react-native'
import { AppText, Button, makeStyles } from '@tradiemate/ui-native'
import Svg, { Path, Rect } from 'react-native-svg'
import qrcode from 'qrcode-generator'
import api from '../../services/apiService'

export async function invoiceLink(invoiceId: string): Promise<string> {
  const response = await api.post('/payments/invoice-link', { invoiceId })
  const url = response?.data?.url
  if (typeof url !== 'string' || !/^https?:\/\/[^\s/#]+\/invoice#[a-zA-Z0-9_-]{43}$/.test(url)) {
    throw new Error('Could not get a valid link. Please try again.')
  }
  return url
}

export type ShareOutcome = 'cancelled' | 'linkFailed' | 'unconfirmed'

export async function shareInvoiceLink(invoiceId: string, paid: boolean, canShare?: () => boolean): Promise<ShareOutcome | undefined> {
  try {
    const url = await invoiceLink(invoiceId)
    if (canShare && !canShare()) return
    const result = await Share.share({ message: `View your ${paid ? 'receipt' : 'invoice'} on TradieKite.\n${url}` })
    if (result?.action === Share.dismissedAction) {
      if (!canShare) Alert.alert('Sharing cancelled', 'You can share a new link from the invoice at any time.')
      return 'cancelled'
    }
    // The system share sheet does not verify delivery to the customer.
    return 'unconfirmed'
  } catch {
    if (!canShare) Alert.alert('Couldn’t share the link', 'Check your connection and try sharing again from the invoice.')
    return 'linkFailed'
  }
}

// Compute the QR entirely on device. The private link must never go to an image service.
export function InvoiceLink({ url, readOnly, onBack }: { url: string; readOnly: boolean; onBack: () => void }) {
  const { width } = useWindowDimensions()
  const styles = useStyles()
  const qrCode = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(url)
    qr.make()
    const size = qr.getModuleCount()
    let path = ''
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        if (qr.isDark(row, col)) path += `M${col} ${row}h1v1h-1z`
      }
    }
    return { path, size }
  }, [url])
  const { path, size } = qrCode
  const side = Math.max(2, Math.floor(Math.min(width - 108, 270) / (size + 8))) * (size + 8)
  return (
    <View style={styles.box}>
      <View accessible accessibilityRole="image" accessibilityLabel="Invoice QR code. You can also share the link below.">
        <Svg width={side} height={side} viewBox={`-4 -4 ${size + 8} ${size + 8}`}>
          <Rect x={-4} y={-4} width={size + 8} height={size + 8} fill="white" />
          <Path d={path} fill="black" />
        </Svg>
      </View>
      <AppText variant="bodySm" align="center" tone="muted">Scan to open the invoice. Share only with your customer.</AppText>
      <Button label="Share invoice link" disabled={readOnly} icon="share" wrapLabel variant="secondary"
        onPress={() => Share.share({ message: `View your invoice on TradieKite.\n${url}` }).catch(() => Alert.alert('Couldn’t open sharing'))} />
      <Button label="Other ways to pay" disabled={readOnly} variant="text" wrapLabel onPress={onBack} />
    </View>
  )
}

const useStyles = makeStyles(t => ({
  box: { alignItems: 'center', gap: t.space.s },
}))
