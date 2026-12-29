import React, { useEffect, useRef, useState } from 'react'
import {
  AccessibilityInfo,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { useAppTranslation } from '../../i18n'
import { InvoiceNoteDraft } from './InvoiceNoteDraft'
import { hasUnsavedNotes } from '../jobs/useJobNotes'
import type { ManualItem } from './draftLines'
import { InvoicePresets, ItemIcon } from './InvoicePresets'
import { AcceptedQuote, readInvoiceQuotes, type InvoiceQuote } from './AcceptedQuote'
import {
  useTheme,
  makeStyles,
  Screen,
  ScreenFooter,
  NavHeader,
  Card,
  Button,
  TextField,
  Icon,
  BRAND_01A,
  IconButton,
  AppText,
  useHaptics,
  useScrollHeader,
} from '@tradiemate/ui-native'
import { calculateGST, formatAUD, lineAmountCents, parseQuantity } from '../../utils/gst'
import api from '../../services/apiService'
import { useNetworkState } from '../../hooks/useNetworkState'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { saveOfflineInvoice } from '../../offline/repositories/invoiceRepository'
import { saveSnapshot, snapshot, snapshotOwner } from '../../offline/snapshots'
import { useAuthStore } from '../../store/auth.store'
import type { SessionProfile } from '../../services/tokenStorage'
import type { SignatureParams } from '../../app/navigation/types'

interface LineItem extends ManualItem {
  id: string
}

interface InvoiceSettings {
  gstRegistered: boolean
  hasAbn: boolean
  canSuggestInvoiceLines?: boolean
}

function BuilderSummary({
  subtotal, gst, total, gstRegistered,
}: ReturnType<typeof calculateGST> & { gstRegistered: boolean }) {
  const styles = useStyles()
  const { scheme } = useTheme()
  const tone = scheme === 'dark' ? 'default' : 'onInverse'
  const gstLabel = gstRegistered ? 'GST (10%)' : 'GST'
  return (
    <Card style={styles.summary}>
      <View style={styles.row} accessible accessibilityLabel={`Subtotal, ${formatAUD(subtotal)}`}>
        <AppText tone={tone} variant="bodySm">
          Subtotal
        </AppText>
        <AppText tone={tone} variant="bodySm" weight="500">
          {formatAUD(subtotal)}
        </AppText>
      </View>
      <View style={styles.row} accessible accessibilityLabel={`${gstLabel}, ${formatAUD(gst)}`}>
        <AppText tone={tone} variant="bodySm">
          {gstLabel}
        </AppText>
        <AppText tone={tone} variant="bodySm" weight="500">
          {formatAUD(gst)}
        </AppText>
      </View>
      <View
        style={[styles.row, styles.totalRow]}
        accessible
        accessibilityLabel={`Total, ${formatAUD(total)}, ${gstRegistered ? 'including GST' : 'no GST'}`}
      >
        <View style={styles.totalLabel}>
          <AppText variant="navTitle" tone={tone}>
            Total
          </AppText>
          <Svg
            width={64}
            height={12}
            viewBox="0 0 64 12"
            accessible={false}
            importantForAccessibility="no-hide-descendants"
          >
            <Path
              d="M1 1v10h60V1M7 7v4m6-4v4m6-4v4m6-4v4m6-8v8m6-4v4m6-4v4m6-4v4m6-4v4"
              fill="none"
              stroke={BRAND_01A.gold}
              strokeWidth={1.4}
            />
          </Svg>
        </View>
        <View style={styles.totalAmount}>
          <AppText variant="title" tone={tone} align="right">
            {formatAUD(total)}
          </AppText>
          <AppText variant="caption" tone={tone} align="right">
            {gstRegistered ? 'incl. GST' : 'No GST'}
          </AppText>
        </View>
      </View>
    </Card>
  )
}

export function InvoiceScreen({ route, navigation }: any) {
  const profile = useAuthStore(state => state.profileContext?.activeProfile)
  const jobId = route.params?.jobId
  const draft = __DEV__ && route.name === 'InvoiceBuilder' ? route.params?.draftFromNotes : undefined
  const switched = !!draft && draft.profileId !== profile?.id
  useEffect(() => {
    if (switched) navigation.goBack()
  }, [switched, navigation])
  if (switched) return null
  return (
    <InvoiceBuilder
      key={`${snapshotOwner()}:${profile?.role}:${jobId}`}
      profile={profile}
      originalJobId={jobId}
      draft={draft}
      navigation={navigation}
    />
  )
}

function InvoiceBuilder({ originalJobId, profile, navigation, draft }: {
  originalJobId: string
  draft?: { hasNotes: boolean }
  profile?: SessionProfile | null
  navigation: { addListener?(name: 'blur', onBlur: () => void): () => void; goBack(): void; navigate(screen: 'Signature', params: SignatureParams): void }
}) {
  const { t } = useAppTranslation()
  const { resolveId, addToQueue, queue = [] } = useOfflineQueue()
  const jobId = resolveId?.(originalJobId) ?? originalJobId
  const { colors } = useTheme()
  const styles = useStyles()
  const scrollHeader = useScrollHeader()
  const { isConnected } = useNetworkState()
  const { triggerLight } = useHaptics()
  const nextId = useRef(1)
  const { width, fontScale } = useWindowDimensions()
  const compact = width < 360 * fontScale
  const scroll = useRef<ScrollView>(null)
  const formLayout = useRef({ y: 0, height: 0, priceY: 0, viewport: 0 })
  const description = useRef<TextInput>(null)
  const priceInput = useRef<TextInput>(null)
  const addButton = useRef<View>(null)
  const focusItem = useRef<string | null>(null)
  const submitting = useRef(false)
  const submission = useRef<{ request: string; key: string } | null>(null)

  const [items, setItems] = useState<LineItem[]>([])
  const [quotes, setQuotes] = useState<InvoiceQuote[]>([])
  const [missingQuoteCache, setMissingQuoteCache] = useState(false)
  const [choice, setChoice] = useState<string>()
  const quote = quotes.length === 1 ? quotes[0] : quotes.find(candidate => candidate.id === choice)
  const needsChoice = quotes.length > 0 && !quote
  const [customDesc, setCustomDesc] = useState('')
  const [customPrice, setCustomPrice] = useState('')
  const [descError, setDescError] = useState<string | undefined>()
  const [priceError, setPriceError] = useState<string | undefined>()
  const [showCustomForm, setShowCustomForm] = useState(false)
  const [loading, setLoading] = useState(false)
  const [settings, setSettings] = useState<InvoiceSettings | null>(null)
  const [settingsError, setSettingsError] = useState(false)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    setSettings(null)
    setSettingsError(false)
    setMissingQuoteCache(false)
    const remoteJob = jobId && !jobId.startsWith('local-job-')
    const cacheKey = `invoice-quotes:${profile?.role}:${jobId}`
    if (!isConnected) {
      try {
        const cached = remoteJob ? snapshot(cacheKey) : []
        setQuotes(readInvoiceQuotes(cached))
        setMissingQuoteCache(cached === undefined && profile?.role !== 'tradie')
        setSettings(snapshot<InvoiceSettings>('invoice-settings') ?? null)
      } catch {
        setSettingsError(true)
      }
      return
    }
    const owner = snapshotOwner()
    async function loadSettings() {
      try {
        const response = await api.get('/invoices/settings', {
          params: remoteJob ? { jobId } : undefined,
          headers: profile?.id ? { 'X-Expected-Profile-Id': profile.id } : undefined,
        })
        const data = response?.data
        if (typeof data?.gstRegistered !== 'boolean' || typeof data?.hasAbn !== 'boolean') {
          throw new Error('Invalid invoice settings')
        }
        if (active && owner === snapshotOwner()) {
          const issuer = { gstRegistered: data.gstRegistered, hasAbn: data.hasAbn }
          const approved = remoteJob ? readInvoiceQuotes(data.acceptedQuotes) : []
          saveSnapshot(owner, 'invoice-settings', issuer)
          if (remoteJob) saveSnapshot(owner, cacheKey, approved)
          setQuotes(approved)
          setSettings({ ...issuer, canSuggestInvoiceLines: !!remoteJob && data.canSuggestInvoiceLines === true })
        }
      } catch {
        if (active) setSettingsError(true)
      }
    }
    loadSettings()
    return () => { active = false }
  }, [isConnected, jobId, profile?.id, profile?.role, retry])

  const pendingSync = hasUnsavedNotes(jobId) || queue.some(row =>
      (row.action === 'UPDATE_NOTES' || row.action === 'UPDATE_STATUS' || row.action === 'CREATE_INVOICE') &&
        (resolveId?.(row.payload.jobId) ?? row.payload.jobId) === jobId)
  const canDraft = isConnected && profile?.id && settings?.hasAbn && settings.canSuggestInvoiceLines &&
    !needsChoice && !pendingSync
  // Consume this intent once. A settings refresh or a retry must not reopen a cancelled selector.
  const [autoOpenDraft, setAutoOpenDraft] = useState(!!draft)
  useEffect(() => {
    if (autoOpenDraft && canDraft && !loading) setAutoOpenDraft(false)
  }, [autoOpenDraft, canDraft, loading])
  const draftNotice = __DEV__ && draft && !canDraft && !settingsError && (settings || !isConnected)
    ? !isConnected || pendingSync ? t('aiInvoice.sync')
      : !settings?.hasAbn ? t('aiInvoice.abn')
      : needsChoice ? t('aiInvoice.chooseQuote')
      : !draft.hasNotes ? t('aiInvoice.noNotes') : t('aiInvoice.manual')
    : undefined
  const applyDraft = (selectedLines: ManualItem[]) => {
    if (submitting.current) return
    const added = selectedLines.map(row => ({ ...row, id: 'item-' + nextId.current++ }))
    focusItem.current = added[0].id
    setItems(prev => [...prev, ...added])
  }

  // Keep accepted work separate so adding the same preset never alters the agreement.
  const lines = [
    ...(quote?.items ?? []).map(({ description: label, quantity, unitPriceCents }) => ({
      description: label, quantity, unitPriceCents,
    })),
    ...items.map(item => ({
      description: item.description, quantity: parseQuantity(item.qty) ?? 0, unitPriceCents: item.priceCents,
      ...(item.unit ? { unit: item.unit } : {}),
    })),
  ]
  const invalidQuantity = lines.some(line => !line.quantity)
  const subtotal = lines.reduce((sum, line) => sum + lineAmountCents(line.quantity, line.unitPriceCents), 0)
  const totals = settings && !invalidQuantity && !needsChoice ? calculateGST(subtotal, settings.gstRegistered) : null
  const tooLarge = !!totals && totals.total > 2147483647

  // Keep the active field and its validation message above the pinned action.
  const revealField = () => {
    const { y, height, priceY, viewport } = formLayout.current
    if (!showCustomForm || !viewport) return
    if (priceInput.current?.isFocused()) {
      const offset = Math.min(priceY, Math.max(0, height - viewport))
      scroll.current?.scrollTo({ y: y + offset, animated: false })
    } else if (description.current?.isFocused()) {
      scroll.current?.scrollTo({ y, animated: false })
    }
  }

  const closeForm = () => {
    setShowCustomForm(false)
    setDescError(undefined)
    setPriceError(undefined)
    requestAnimationFrame(() => {
      if (addButton.current) {
        addButton.current.focus()
        AccessibilityInfo.sendAccessibilityEvent(addButton.current, 'focus')
      }
    })
  }

  const adjustQty = (id: string, delta: number) => {
    triggerLight()
    setItems((prevItems) =>
      prevItems.map((item) => {
        if (item.id === id) {
          const next = Math.round((parseQuantity(item.qty) ?? 0) * 1000) + delta * 1000
          return next > 0 && next <= 9999999999 ? { ...item, qty: String(next / 1000) } : item
        }
        return item
      }),
    )
  }

  const addItem = (label: string, price: number) => {
    // A custom line may have the same description as a preset but a different unit price.
    const existing = items.find((item) => item.description === label && item.priceCents === price)
    if (existing) {
      adjustQty(existing.id, 1)
    } else {
      triggerLight()
      const id = `item-${nextId.current++}`
      setItems([...items, { id, description: label, qty: '1', priceCents: price }])
    }
  }

  const handleAddCustom = () => {
    const trimmedDesc = customDesc.trim()
    // Decimal keyboards may use a comma. Reject partial parses such as "15.50.2".
    const price = customPrice.trim().replace(',', '.')
    const validFormat = /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(price)
    let hasError = false

    if (!trimmedDesc) {
      setDescError('Enter a description for this item.')
      hasError = true
    } else {
      setDescError(undefined)
    }

    const priceCents = Math.round(Number(price) * 100)
    if (!validFormat && price) {
      setPriceError('Use a price like 15.50.')
      hasError = true
    } else if (priceCents > 2147483647) {
      setPriceError('Enter a smaller price.')
      hasError = true
    } else if (!Number.isSafeInteger(priceCents) || priceCents <= 0) {
      setPriceError('Enter a price greater than $0.')
      hasError = true
    } else {
      setPriceError(undefined)
    }

    if (hasError) {
      if (!trimmedDesc) description.current?.focus()
      else priceInput.current?.focus()
      return
    }

    const id = `item-${nextId.current++}`
    setItems([...items, { id, description: trimmedDesc, qty: '1', priceCents }])

    setCustomDesc('')
    setCustomPrice('')
    closeForm()
  }

  const removeItem = (id: string) => {
    triggerLight()
    setItems(items.filter((item) => item.id !== id))
  }

  const handleGenerateInvoice = async () => {
    if (submitting.current || needsChoice || invalidQuantity || tooLarge) return
    if (lines.length === 0) {
      Alert.alert('No items', 'Please add at least one line item to generate the invoice.')
      return
    }

    const signatureItems = lines.map(({ description: label, quantity, unitPriceCents }) => ({
      description: label, quantity, amountCents: lineAmountCents(quantity, unitPriceCents),
    }))

    if (!isConnected || jobId?.startsWith('local-job-')) {
      if (!settings?.hasAbn) {
        Alert.alert('No internet connection', 'Connect to verify your business invoice settings. Nothing was saved.')
        return
      }
      try {
        submitting.current = true
        const saved = saveOfflineInvoice({
          jobId, gstRegistered: settings.gstRegistered, quoteId: quote?.id,
          items: lines.map(({ quantity, ...line }) => ({ ...line, qty: quantity })),
        }, addToQueue)
        if (!saved) {
          Alert.alert('Invoice not saved', 'Check for a pending draft in Offline & sync and confirm your active profile.')
          return
        }
        navigation.navigate('Signature', {
          invoiceId: saved.localId, amountCents: saved.totalCents, gstCents: saved.gstCents,
          items: signatureItems,
        })
      } catch {
        Alert.alert('Invoice not saved', 'Check your device storage and try again.')
      } finally {
        submitting.current = false
      }
      return
    }
    if (!settings?.hasAbn || !totals) return
    const invoicePayload = {
      jobId,
      ...(quote && { quoteId: quote.id }),
      expectedGstRegistered: settings.gstRegistered,
      items: lines,
    }

    // Replay a lost response, but a new draft after voiding needs its own key.
    const request = JSON.stringify(invoicePayload)
    if (submission.current?.request !== request) {
      submission.current = { request, key: `invoice:${jobId}:${Date.now()}:${Math.random().toString(36).slice(2, 10)}` }
    }

    try {
      submitting.current = true
      setLoading(true)
      const res = (await api.post('/invoices', invoicePayload, {
        headers: {
          'Idempotency-Key': submission.current.key,
          ...(profile?.id && { 'X-Expected-Profile-Id': profile.id }),
        },
      })) as any
      if (res && res.success) {
        if (res.data.totalCents !== totals.total || res.data.gstCents !== totals.gst) {
          Alert.alert('Check invoice total', 'The invoice was created with a different total. Open it in Invoices before signing or collecting payment.')
          return
        }
        navigation.navigate('Signature', {
          invoiceId: res.data.id,
          amountCents: res.data.totalCents,
          gstCents: res.data.gstCents,
          items: signatureItems,
        })
      }
    } catch (error: any) {
      if (['INVOICE_GST_CHANGED', 'INVOICE_ABN_REQUIRED', 'INVOICE_QUOTE_CHANGED'].includes(error.code)) {
        setRetry((value) => value + 1)
      }
      Alert.alert('Creation Failed', error.message || 'Unable to create invoice.')
    } finally {
      submitting.current = false
      setLoading(false)
    }
  }

  const createLabel = totals?.total && !tooLarge ? `Create invoice · ${formatAUD(totals.total)}` : 'Create invoice'

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <Screen
        header={
          <NavHeader
            title="Invoice"
            divider="onScroll"
            scrolled={scrollHeader.scrolled}
            onLeadingPress={() => navigation.goBack()}
          />
        }
        footer={
          <ScreenFooter>
            <Button
              label={createLabel}
              accessibilityLabel="Create invoice"
              accessibilityHint={!lines.length ? 'Add at least one item first.' : totals ? `Creates the invoice for ${formatAUD(totals.total)}, then asks the customer to sign` : undefined}
              disabled={!settings?.hasAbn || !lines.length || needsChoice || invalidQuantity || tooLarge || loading}
              onPress={handleGenerateInvoice}
              variant="primary"
              size="md"
              wrapLabel
              style={styles.action}
              loading={loading}
            />
          </ScreenFooter>
        }
      >
        <ScrollView
          ref={scroll}
          onScroll={scrollHeader.onScroll}
          scrollEventThrottle={scrollHeader.scrollEventThrottle}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onLayout={(event) => {
            formLayout.current.viewport = event.nativeEvent.layout.height
            revealField()
          }}
        >
          {missingQuoteCache && settings && (
            <AppText variant="label" tone="muted" accessibilityLiveRegion="polite">
              No saved quote for this job. Reconnect to check for accepted work before adding items.
            </AppText>
          )}
          {settings && quotes.length > 0 && (
            <AcceptedQuote choices={quotes} selected={quote} onSelect={setChoice} gstRegistered={settings.gstRegistered} />
          )}
          <View style={styles.row}>
            <AppText accessibilityRole="header" variant="navTitle" style={styles.itemsHeading}>
              {quotes.length ? 'Additional work' : 'Line items'}
            </AppText>
            <AppText variant="label" tone="muted" accessibilityLiveRegion="polite">
              {items.length} {items.length === 1 ? 'item' : 'items'}
            </AppText>
          </View>
          {draftNotice && <AppText variant="label" tone="muted" accessibilityLiveRegion="polite">{draftNotice}</AppText>}
          {canDraft && !loading ? (
            <InvoiceNoteDraft initialOpen={autoOpenDraft} jobId={jobId} profileId={profile.id} key={profile.id + ':' + jobId + ':' + quote?.id}
              quotes={quotes} quote={quote} items={items} gstRegistered={settings.gstRegistered}
              navigation={navigation} onApply={applyDraft} onRefresh={() => setRetry(n => n + 1)} />
          ) : null}
          {!quotes.length && !items.length && !showCustomForm && !canDraft && !draft ? (
            <Card tone="surface" padding="sm" style={styles.emptyGuide}>
              <AppText variant="bodyStrong">No line items yet</AppText>
              <AppText variant="label" tone="muted">
                Tap a preset below or add a custom item to build this invoice.
              </AppText>
            </Card>
          ) : null}
          {items.map((item) => {
            const qty = parseQuantity(item.qty)
            return (
              <Card key={item.id} tone="surface" padding="sm" style={styles.itemCard}>
                <View style={styles.row}>
                  <View style={[styles.itemInfo, compact && styles.wideItem]}>
                    {!compact ? <ItemIcon description={item.description} /> : null}
                    <View style={styles.flex}>
                      <AppText variant="bodyStrong" weight="600">
                        {item.description}
                      </AppText>
                      <AppText variant="label" tone="muted">
                        {formatAUD(item.priceCents)} {item.unit && item.unit !== 'each' ? 'per ' + item.unit : 'each'}
                      </AppText>
                    </View>
                  </View>
                  <AppText variant="navTitle" align="right">
                    {qty ? formatAUD(lineAmountCents(qty, item.priceCents)) : '—'}
                  </AppText>
                </View>
                <View style={styles.row}>
                  <View style={styles.qtyContainer}>
                    <IconButton
                      icon="minus"
                      style={styles.control}
                      hitSlop={0}
                      accessibilityLabel={`Decrease quantity for ${item.description}`}
                      disabled={!qty || qty <= 1}
                      onPress={() => adjustQty(item.id, -1)}
                    />
                    <TextInput
                      ref={node => {
                        if (node && item.id === focusItem.current) {
                          focusItem.current = null
                          requestAnimationFrame(() => {
                            node.focus()
                            AccessibilityInfo.sendAccessibilityEvent(node, 'focus')
                          })
                        }
                      }}
                      accessibilityLabel={`Quantity for ${item.description}`}
                      accessibilityHint="Enter up to three decimal places"
                      keyboardType="decimal-pad"
                      selectTextOnFocus
                      returnKeyType="done"
                      value={item.qty}
                      onChangeText={value => setItems(prev => prev.map(row =>
                        row.id === item.id ? { ...row, qty: value } : row))}
                      style={styles.qtyText}
                    />
                    <IconButton
                      icon="plus"
                      style={styles.control}
                      hitSlop={0}
                      accessibilityLabel={`Increase quantity for ${item.description}`}
                      disabled={!qty || qty > 9999998.999}
                      onPress={() => adjustQty(item.id, 1)}
                    />
                  </View>
                  <IconButton
                    icon="trash"
                    style={styles.control}
                    accessibilityLabel={`Remove ${item.description}`}
                    color={colors.dangerText}
                    onPress={() => removeItem(item.id)}
                  />
                </View>
                {!qty && (
                  <AppText variant="label" accessibilityRole="alert">
                    Enter a positive quantity with up to 3 decimal places, for example 1.5.
                  </AppText>
                )}
              </Card>
            )
          })}
          {showCustomForm ? (
            <View
              onLayout={(e) => {
                formLayout.current.y = e.nativeEvent.layout.y
                formLayout.current.height = e.nativeEvent.layout.height
                revealField()
              }}
              onAccessibilityEscape={closeForm}
            >
              <Card tone="surface" padding="sm" style={styles.customForm}>
                <TextField
                  ref={description}
                  autoFocus
                  label="Description"
                  placeholder="Copper elbows"
                  autoCapitalize="sentences"
                  submitBehavior="submit"
                  value={customDesc}
                  error={descError}
                  onFocus={revealField}
                  returnKeyType="next"
                  onSubmitEditing={() => priceInput.current?.focus()}
                  onChangeText={(value) => {
                    setCustomDesc(value)
                    if (descError) setDescError(undefined)
                  }}
                />
                <View
                  onLayout={(event) => {
                    formLayout.current.priceY = event.nativeEvent.layout.y
                    revealField()
                  }}
                >
                  <TextField
                    ref={priceInput}
                    onFocus={revealField}
                    label="Price ($)"
                    placeholder="15.50"
                    hint={settings?.gstRegistered ? 'Unit price before GST' : 'Unit price'}
                    value={customPrice}
                    error={priceError}
                    keyboardType="decimal-pad"
                    returnKeyType="done"
                    onSubmitEditing={handleAddCustom}
                    onChangeText={(value) => {
                      setCustomPrice(value)
                      if (priceError) setPriceError(undefined)
                    }}
                  />
                </View>
                <View style={styles.customFormActions}>
                  <Button
                    label="Cancel"
                    variant="secondary"
                    size="sm"
                    style={styles.itemAction}
                    wrapLabel
                    fullWidth={false}
                    onPress={closeForm}
                  />
                  <Button
                    label="Add"
                    variant="primary"
                    size="sm"
                    style={styles.itemAction}
                    wrapLabel
                    fullWidth={false}
                    onPress={handleAddCustom}
                  />
                </View>
              </Card>
            </View>
          ) : (
            <Pressable
              ref={addButton}
              accessibilityLabel="Add item"
              accessibilityRole="button"
              style={({ pressed }) => [styles.addItemButton, pressed && styles.pressed]}
              onPress={() => setShowCustomForm(true)}
            >
              <Icon name="plus" size={19} color={colors.accentText} />
              <AppText variant="bodyStrong" tone="accent" weight="600">
                Add item
              </AppText>
            </Pressable>
          )}
          <InvoicePresets onAdd={addItem} />
          {tooLarge ? <AppText accessibilityRole="alert">Reduce the amount before creating this invoice.</AppText>
            : settings && totals && <BuilderSummary {...totals} gstRegistered={settings.gstRegistered} />}
          {settings?.hasAbn && (!isConnected || jobId?.startsWith('local-job-')) ? (
            <AppText variant="label" tone="muted">
              Using saved tax settings. This draft will be numbered after sync.
            </AppText>
          ) : null}
          {!settings?.hasAbn && (
            <Card>
              <AppText accessibilityLiveRegion="polite">
                {!isConnected ? 'Connect to the internet to check your invoice total.'
                  : settingsError ? 'Could not load your business invoice settings.'
                    : settings ? 'Verify your business ABN before creating an invoice.'
                      : 'Checking your business invoice settings…'}
              </AppText>
              {(settingsError || settings) && (
                <Button label="Try again" variant="secondary" onPress={() => setRetry((value) => value + 1)} />
              )}
            </Card>
          )}
        </ScrollView>
      </Screen>
    </KeyboardAvoidingView>
  )
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  listContent: { paddingVertical: t.space.m, gap: t.space.sm },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: t.space.s,
    rowGap: t.space.xs,
  },
  itemsHeading: { flexGrow: 1 },
  emptyGuide: { gap: t.space.xs },
  itemCard: { gap: t.space.xs, paddingVertical: t.space.s },
  itemInfo: { flexDirection: 'row', alignItems: 'center', gap: t.space.s, flexGrow: 1, flexBasis: '53%' },
  wideItem: { flexBasis: '100%' },
  qtyContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: t.colors.hairline,
    borderRadius: t.radius.control,
  },
  qtyText: {
    minWidth: 64, minHeight: 48, maxWidth: 130, textAlign: 'center',
    color: t.colors.text, fontSize: 16, fontWeight: '600', paddingHorizontal: t.space.xs,
  },
  control: { width: 48, height: 48 },
  addItemButton: {
    flexDirection: 'row',
    gap: t.space.xs,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  pressed: { opacity: 0.7 },
  customForm: { padding: t.space.m, gap: t.space.m },
  customFormActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: t.space.s },
  itemAction: { minHeight: 48, flexGrow: 1, flexBasis: 96 },
  action: { minHeight: 48, paddingHorizontal: t.space.sm },
  summary: {
    backgroundColor: t.scheme === 'dark' ? t.colors.surface : t.colors.inverse,
    padding: t.space.m,
    gap: t.space.xs,
  },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: t.scheme === 'dark' ? t.colors.hairline : t.colors.textMuted,
    marginTop: t.space.s,
    paddingTop: t.space.s,
  },
  totalAmount: { marginLeft: 'auto' },
  totalLabel: { gap: t.space.s },
}))
