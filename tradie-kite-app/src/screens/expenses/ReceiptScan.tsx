import React, { useCallback, useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, BackHandler, Image, Pressable, View } from 'react-native'
import { format, parseISO } from 'date-fns'
import { AppText, Button, Icon, makeStyles } from '@tradiemate/ui-native'
import type { ReceiptSuggestion } from '@tradiemate/contracts'
import api from '../../services/apiService'
import { imageScanningAvailable } from '../../services/imageScanning'
import { formatAUD } from '../../utils/gst'
import { receiptBlob, type Receipt } from './receipts'

type Field = 'supplier' | 'spentOn' | 'amountCents'
type Props = {
  receipt: Receipt
  profileId: string
  navigation: { addListener?(event: 'blur', close: () => void): () => void }
  onApply: (values: Partial<Pick<ReceiptSuggestion, Field>>) => void
}
const endpoint = '/earnings/expenses/receipt-scan'

export function ReceiptScan({ receipt, profileId, navigation, onApply }: Props) {
  const styles = useStyles()
  const [allowed, setAllowed] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [result, setResult] = useState<ReceiptSuggestion>()
  const [selected, setSelected] = useState<Field[]>([])
  const pending = useRef<AbortController | null>(null)
  const trigger = useRef<View>(null)
  const [focused, setFocused] = useState(false)
  const reviewing = busy || !!result

  const cancel = useCallback((focus = true) => {
    pending.current?.abort()
    pending.current = null
    setBusy(false)
    setResult(undefined)
    setSelected([])
    setNotice('')
    if (focus) requestAnimationFrame(() => {
      if (!trigger.current) return
      trigger.current.focus()
      AccessibilityInfo.sendAccessibilityEvent(trigger.current, 'focus')
    })
  }, [])

  useEffect(() => {
    if (!imageScanningAvailable()) return
    const controller = new AbortController()
    api.get(endpoint, { timeout: 3000, signal: controller.signal, headers: { 'X-Expected-Profile-Id': profileId } })
      .then(response => { if (!controller.signal.aborted) setAllowed(response.data?.canScan === true) })
      .catch(() => { /* Keep normal attachment available. */ })
    const unsubscribe = navigation.addListener?.('blur', () => cancel(false))
    return () => {
      controller.abort()
      unsubscribe?.()
      pending.current?.abort()
      pending.current = null
    }
  }, [cancel, profileId, navigation])

  useEffect(() => {
    if (!reviewing) return
    const back = BackHandler.addEventListener('hardwareBackPress', () => { cancel(); return true })
    return () => back.remove()
  }, [reviewing, cancel])

  async function scan() {
    if (!imageScanningAvailable() || !loaded || pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setNotice('')
    setBusy(true)
    const timeout = setTimeout(() => controller.abort(), 15000)
    const { signal } = controller
    try {
      const image = await receiptBlob(receipt, signal)
      if (signal.aborted) throw new Error()
      const response = await api.post(endpoint, image, { signal, timeout: 15000, headers: {
        'X-Expected-Profile-Id': profileId, 'Content-Type': 'application/octet-stream',
        'X-OCR-Consent': 'openai', 'Idempotency-Key': 'scan:' + Date.now() + ':' + Math.random().toString(36).slice(2),
      } })
      const data: ReceiptSuggestion = response.data
      if (!data?.amountCents || !Number.isSafeInteger(data.amountCents) || data.amountCents <= 0 ||
          (data.spentOn && Number.isNaN(parseISO(data.spentOn).getTime())) || signal.aborted) throw new Error()
      if (pending.current !== controller) return
      setResult(data)
      AccessibilityInfo.announceForAccessibility('Receipt ready to review. No changes saved.')
    } catch {
      if (pending.current === controller) setNotice('Couldn’t read this receipt. Choose a clearer image or enter the details manually.')
    } finally {
      clearTimeout(timeout)
      if (pending.current === controller) {
        pending.current = null
        setBusy(false)
      }
    }
  }

  if (!allowed) return null
  const fields: [Field, string, string | null][] = result ? [
    ['amountCents', 'Total', result.amountCents ? formatAUD(result.amountCents) : null],
    ['supplier', 'Supplier', result.supplier],
    ['spentOn', 'Date', result.spentOn ? format(parseISO(result.spentOn), 'd MMM yyyy') : null],
  ] : []
  return (
    <View style={styles.block} onAccessibilityEscape={() => cancel()}>
      <AppText variant="bodyStrong" accessibilityRole="header">Check receipt</AppText>
      <Image source={{ uri: receipt.uri }} resizeMode="contain" style={styles.image} accessible
        accessibilityLabel="Selected receipt preview" onLoad={() => setLoaded(true)}
        onError={() => { setLoaded(false); setNotice('Preview unavailable. Enter details manually.') }} />
      {!reviewing && <>
        <AppText variant="label" tone="muted">Send this image to OpenAI to read amounts, supplier and date. Use test receipts only.</AppText>
        <Pressable ref={trigger} accessibilityRole="button" accessibilityLabel="Send receipt to OpenAI"
          accessibilityState={{ disabled: !loaded }} disabled={!loaded} onPress={scan}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          style={[styles.action, focused && styles.focus]}>
          <AppText tone={loaded ? 'accent' : 'muted'} variant="bodyStrong">Send receipt to OpenAI</AppText>
        </Pressable>
      </>}
      {busy && <AppText accessibilityLiveRegion="polite">Reading receipt…</AppText>}
      {result && <>
        {result.possibleDuplicate && <AppText accessibilityRole="alert" tone="danger" variant="bodyStrong">
          Possible duplicate. Check Expenses before saving again.
        </AppText>}
        <AppText variant="label">Select values to replace in the form. Check each against the image.</AppText>
        {fields.map(([field, label, value]) => {
          const checked = selected.includes(field)
          if (!value) return <AppText key={field} variant="label">{label} unclear · Enter manually</AppText>
          return <Pressable key={field} accessibilityRole="checkbox" accessibilityLabel={label + ' ' + value}
            accessibilityState={{ checked }} style={styles.option}
            onPress={() => setSelected(prev => prev.includes(field) ? prev.filter(k => k !== field) : [...prev, field])}>
            <View style={styles.box}>{checked && <Icon name="check" size={16} />}</View>
            <AppText variant="body" style={styles.grow}>{label} · {value}</AppText>
          </Pressable>
        })}
        <AppText variant="label" tone="muted">
          {result.printedGstCents == null ? 'GST not clear' : 'Printed GST ' + formatAUD(result.printedGstCents)} · Choose GST separately
        </AppText>
        <Button label="Use selected values" disabled={!selected.length} wrapLabel onPress={() => {
          onApply(Object.fromEntries(selected.map(k => [k, result[k]])))
          cancel()
          AccessibilityInfo.announceForAccessibility('Form updated. Review the expense before saving.')
        }} />
      </>}
      {reviewing && <Button label="Cancel scan" variant="text" onPress={() => cancel()} />}
      {!!notice && <AppText variant="label" accessibilityRole="alert">{notice}</AppText>}
    </View>
  )
}

const useStyles = makeStyles(t => ({
  block: { gap: t.space.s },
  image: { height: 230, width: '100%' },
  option: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: t.space.s },
  box: { width: 22, height: 22, borderWidth: 1, borderRadius: 5, borderColor: t.colors.accentText,
    alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  action: { minHeight: 48, borderWidth: 2, borderColor: 'transparent', borderRadius: 12,
    backgroundColor: t.colors.ctaTint, padding: t.space.s, justifyContent: 'center', alignItems: 'center' },
  focus: { borderColor: t.colors.accentText },
}))
