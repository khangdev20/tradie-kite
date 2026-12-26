import React, { useRef, useState } from 'react'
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
import { InvoicePresets, ItemIcon } from './InvoicePresets'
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
import { calculateGST, formatAUD } from '../../utils/gst'
import api from '../../services/apiService'
import { useNetworkState } from '../../hooks/useNetworkState'

interface LineItem {
  id: string
  description: string
  qty: number
  priceCents: number
}

function BuilderSummary({ subtotal, gst, total }: { subtotal: number; gst: number; total: number }) {
  const styles = useStyles()
  const { scheme } = useTheme()
  const tone = scheme === 'dark' ? 'default' : 'onInverse'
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
      <View style={styles.row} accessible accessibilityLabel={`GST (10%), ${formatAUD(gst)}`}>
        <AppText tone={tone} variant="bodySm">
          GST (10%)
        </AppText>
        <AppText tone={tone} variant="bodySm" weight="500">
          {formatAUD(gst)}
        </AppText>
      </View>
      <View
        style={[styles.row, styles.totalRow]}
        accessible
        accessibilityLabel={`Total, ${formatAUD(total)} including GST`}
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
            incl. GST
          </AppText>
        </View>
      </View>
    </Card>
  )
}

export function InvoiceScreen({ route, navigation }: any) {
  const { jobId } = route.params || {}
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
  const submitting = useRef(false)

  const [items, setItems] = useState<LineItem[]>([])
  const [customDesc, setCustomDesc] = useState('')
  const [customPrice, setCustomPrice] = useState('')
  const [descError, setDescError] = useState<string | undefined>()
  const [priceError, setPriceError] = useState<string | undefined>()
  const [showCustomForm, setShowCustomForm] = useState(false)
  const [loading, setLoading] = useState(false)

  const subtotal = items.reduce((sum, item) => sum + item.priceCents * item.qty, 0)
  const { gst, total } = calculateGST(subtotal)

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
          const nextQty = item.qty + delta
          return { ...item, qty: nextQty < 1 ? 1 : nextQty }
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
      setItems([...items, { id, description: label, qty: 1, priceCents: price }])
    }
  }

  const handleAddCustom = () => {
    const trimmedDesc = customDesc.trim()
    const priceFloat = parseFloat(customPrice.replace(/,/g, '.'))
    let hasError = false

    if (!trimmedDesc) {
      setDescError('Enter a description for this item.')
      hasError = true
    } else {
      setDescError(undefined)
    }

    const priceCents = Math.round(priceFloat * 100)
    if (!Number.isSafeInteger(priceCents) || priceCents <= 0) {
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
    setItems([...items, { id, description: trimmedDesc, qty: 1, priceCents }])

    setCustomDesc('')
    setCustomPrice('')
    closeForm()
  }

  const removeItem = (id: string) => {
    triggerLight()
    setItems(items.filter((item) => item.id !== id))
  }

  const handleGenerateInvoice = async () => {
    if (submitting.current) return
    if (items.length === 0) {
      Alert.alert('No items', 'Please add at least one line item to generate the invoice.')
      return
    }

    const invoicePayload = {
      jobId,
      items: items.map((item) => ({
        description: item.description,
        quantity: item.qty,
        unitPriceCents: item.priceCents,
      })),
    }

    // ADR-0047 interim: block offline create (local invoice persistence is a tracked gap).
    if (!isConnected) {
      Alert.alert('No internet connection', 'Connect to the internet to create an invoice. Nothing was saved.')
      return
    }

    try {
      submitting.current = true
      setLoading(true)
      const res = (await api.post('/invoices', invoicePayload, {
        headers: { 'Idempotency-Key': `invoice:${jobId}` },
      })) as any
      if (res && res.success) {
        navigation.navigate('Signature', {
          invoiceId: res.data.id,
          amountCents: res.data.totalCents,
        })
      }
    } catch (error: any) {
      Alert.alert('Creation Failed', error.message || 'Unable to create invoice.')
    } finally {
      submitting.current = false
      setLoading(false)
    }
  }

  const createLabel = total > 0 ? `Create invoice · ${formatAUD(total)}` : 'Create invoice'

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
              accessibilityHint={`Creates the invoice for ${formatAUD(total)}, then asks the customer to sign`}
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
          <View style={styles.row}>
            <AppText accessibilityRole="header" variant="navTitle">
              Line items
            </AppText>
            <AppText variant="label" tone="muted" accessibilityLiveRegion="polite">
              {items.length} {items.length === 1 ? 'item' : 'items'}
            </AppText>
          </View>
          {!items.length && !showCustomForm ? (
            <Card tone="surface" padding="sm" style={styles.emptyGuide}>
              <AppText variant="bodyStrong">No line items yet</AppText>
              <AppText variant="label" tone="muted">
                Tap a preset below or add a custom item to build this invoice.
              </AppText>
            </Card>
          ) : null}
          {items.map((item) => (
            <Card key={item.id} tone="surface" padding="sm" style={styles.itemCard}>
              <View style={styles.row}>
                <View style={styles.itemInfo}>
                  {!compact ? <ItemIcon description={item.description} /> : null}
                  <View style={styles.flex}>
                    <AppText variant="bodyStrong" weight="600">
                      {item.description}
                    </AppText>
                    <AppText variant="label" tone="muted">
                      {formatAUD(item.priceCents)} each
                    </AppText>
                  </View>
                </View>
                <AppText variant="navTitle" align="right">
                  {formatAUD(item.priceCents * item.qty)}
                </AppText>
              </View>
              <View style={styles.row}>
                <View style={styles.qtyContainer}>
                  <IconButton
                    icon="minus"
                    style={styles.control}
                    hitSlop={0}
                    accessibilityLabel={`Decrease quantity for ${item.description}`}
                    disabled={item.qty <= 1}
                    onPress={() => adjustQty(item.id, -1)}
                  />
                  <AppText
                    variant="bodyStrong"
                    align="center"
                    accessibilityLiveRegion="polite"
                    accessibilityLabel={`Quantity ${item.qty}`}
                    style={styles.qtyText}
                  >
                    {item.qty}
                  </AppText>
                  <IconButton
                    icon="plus"
                    style={styles.control}
                    hitSlop={0}
                    accessibilityLabel={`Increase quantity for ${item.description}`}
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
            </Card>
          ))}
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
                  placeholder="e.g. Copper elbows"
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
                    placeholder="e.g. 15.50"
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
                    style={styles.action}
                    wrapLabel
                    fullWidth={false}
                    onPress={closeForm}
                  />
                  <Button
                    label="Add"
                    variant="primary"
                    size="sm"
                    style={styles.action}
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
          <BuilderSummary subtotal={subtotal} gst={gst} total={total} />
        </ScrollView>
      </Screen>
    </KeyboardAvoidingView>
  )
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  listContent: { paddingVertical: t.space.s, gap: t.space.s },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: t.space.s,
    rowGap: t.space.xs,
  },
  emptyGuide: { gap: t.space.xs },
  itemCard: { gap: t.space.xs, paddingVertical: t.space.s },
  itemInfo: { flexDirection: 'row', alignItems: 'center', gap: t.space.s, flexGrow: 1, flexBasis: '53%' },
  qtyContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: t.colors.hairline,
    borderRadius: t.radius.control,
  },
  qtyText: { minWidth: 36, paddingHorizontal: t.space.xs },
  control: { width: 48, height: 48 },
  addItemButton: {
    flexDirection: 'row',
    gap: t.space.xs,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  pressed: { opacity: 0.7 },
  customForm: { gap: t.space.sm },
  customFormActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: t.space.s },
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
