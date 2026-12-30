import React, { useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, Alert, Pressable, ScrollView, View, useWindowDimensions } from 'react-native'
import { usePreventRemove } from '@react-navigation/native'
import SignatureCanvas from 'react-native-signature-canvas'
import { AppText, Button, NavHeader, Screen, ScreenFooter, makeStyles, useTheme } from '@tradiemate/ui-native'
import api from '../../services/apiService'
import { useAppTranslation } from '../../i18n'
import { useNetworkState } from '../../hooks/useNetworkState'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { snapshotOwner } from '../../offline/snapshots'
import type { SignatureParams } from '../../app/navigation/types'

function formatAud(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`
}

export function SignatureScreen({ route, navigation }: any) {
  const { t } = useAppTranslation()
  const styles = useStyles()
  const { width, fontScale } = useWindowDimensions()
  const { colors } = useTheme()
  const {
    invoiceId: originalId,
    amountCents = 0,
    gstCents,
    customerName,
    jobTitle,
    items,
    ...context
  } = (route?.params ?? {}) as SignatureParams
  const { isConnected } = useNetworkState()
  const { addToQueue, resolveId } = useOfflineQueue()
  const invoiceId = resolveId?.(originalId) ?? originalId

  const [owner] = useState(snapshotOwner)
  const collect = () => {
    if (owner === snapshotOwner()) {
      navigation.navigate('Payment', { ...context, customerName, jobTitle, invoiceId, amountCents, gstCents })
    }
  }

  const canvasRef = useRef<any>(null)
  const saving = useRef(false)
  const [loading, setLoading] = useState(false)
  const [hasSigned, setHasSigned] = useState(false)

  const confirming = useRef(false)
  usePreventRemove((hasSigned || loading) && owner === snapshotOwner(), ({ data }) => {
    if (owner !== snapshotOwner()) return navigation.dispatch(data.action)
    if (confirming.current || saving.current) return
    confirming.current = true
    const keep = () => { confirming.current = false }
    Alert.alert(t('fieldInvoice.inkPrompt'), t('fieldInvoice.inkWarning'), [
      { text: t('fieldInvoice.keepInk'), style: 'cancel', onPress: keep },
      { text: t('fieldInvoice.discardInk'), style: 'destructive', onPress: () => {
        if (!confirming.current || owner !== snapshotOwner() || saving.current) return
        confirming.current = false
        navigation.dispatch(data.action)
      } },
    ], { cancelable: true, onDismiss: keep })
  })

  const handleEnd = () => {
    setHasSigned(true)
  }

  const handleClear = () => {
    canvasRef.current?.clearSignature()
    setHasSigned(false)
  }

  const handleConfirm = () => {
    if (hasSigned && !saving.current) canvasRef.current?.readSignature()
  }

  const handleOK = async (signature: string) => {
    if (saving.current || owner !== snapshotOwner()) return
    if (!hasSigned || !signature.trim()) {
      Alert.alert('Details Required', 'Please draw a signature first.')
      return
    }

    const payload = {
      invoiceId,
      signatureData: signature,
      timestamp: new Date().toISOString(),
    }

    saving.current = true
    setLoading(true)
    try {
      if (!isConnected || invoiceId.startsWith('local-invoice-')) {
        if (!addToQueue('SAVE_SIGNATURE', payload)) {
          Alert.alert('Signature not queued', 'Open your organisation profile before saving a signature offline.')
          return
        }
        handleClear()
        Alert.alert('Offline Signature', 'Signature queued for sync. You can record cash offline.', [
          {
            text: 'OK',
            onPress: collect,
          },
        ])
        return
      }

      const res = (await api.patch(`/invoices/${invoiceId}/signature`, payload)) as any
      if (!res?.success) throw new Error('Unable to update signature.')
      if (owner !== snapshotOwner()) return
      handleClear()
      AccessibilityInfo.announceForAccessibility('Signature saved')
      collect()
    } catch (err: any) {
      Alert.alert('Save Failed', err?.message || 'Unable to update signature.')
    } finally {
      saving.current = false
      setLoading(false)
    }
  }

  const webStyle = useMemo(
    () => `
      html, body { margin: 0; padding: 0; background-color: ${colors.surface}; }
      .m-signature-pad { border: none; box-shadow: none; margin: 0; background-color: ${colors.surface}; height: 100%; }
      .m-signature-pad--body { border: none; background-color: ${colors.surface}; height: 100%; }
      .m-signature-pad--body canvas { border-radius: 20px; }
      .m-signature-pad--footer { display: none; }
    `,
    [colors.surface],
  )

  return (
    <Screen
      scroll={false}
      contentStyle={width < 360 ? styles.narrow : undefined}
      header={
        <NavHeader title="Customer Signature" divider={false}
          onLeadingPress={() => navigation.goBack()}
          actionLabel={t('fieldInvoice.later')} actionDisabled={loading} onActionPress={() => navigation.goBack()} />
      }
      footer={
        <ScreenFooter>
          <Button
            label="Done"
            size="sm"
            wrapLabel
            style={styles.action}
            onPress={handleConfirm}
            disabled={!hasSigned || loading}
            loading={loading}
          />
        </ScreenFooter>
      }
    >
      <View style={styles.content}>
        <ScrollView style={styles.summary} contentContainerStyle={styles.summaryBody} showsVerticalScrollIndicator>
          {fontScale > 1.3 ? (
            <AppText variant="stat" tabular>
              {formatAud(amountCents)}
            </AppText>
          ) : null}
          <AppText variant="label" tone="muted">
            {context.paidCents
              ? `${customerName || 'Customer'} agrees to pay the balance for`
              : customerName ? `${customerName} agrees to pay for` : 'Customer agrees to pay for'}
          </AppText>
          <View style={styles.summaryHead}>
            <AppText variant="subtitle" style={styles.jobTitle}>
              {jobTitle || 'Invoice payment'}
            </AppText>
            {fontScale <= 1.3 ? (
              <AppText variant="stat" tabular>
                {formatAud(amountCents)}
              </AppText>
            ) : null}
          </View>
          {Array.isArray(items) && items.length > 0 ? (
            <View style={styles.lineItems}>
              {items.map((item, idx) => (
                <View key={`${item.description}-${idx}`} style={styles.lineRow}>
                  <AppText variant="label" tone="muted" style={styles.lineDesc}>
                    {item.quantity !== undefined ? `${item.quantity} × ` : ''}{item.description}
                  </AppText>
                  <AppText variant="label" tone="muted" tabular>
                    {formatAud(item.amountCents)}
                  </AppText>
                </View>
              ))}
              {gstCents !== undefined && (
                <View style={styles.lineRow}>
                  <AppText variant="label" tone="muted" style={styles.lineDesc}>GST</AppText>
                  <AppText variant="label" tone="muted" tabular>{formatAud(gstCents)}</AppText>
                </View>
              )}
              {context.paidCents ? (
                <View style={styles.lineRow}>
                  <AppText variant="label" tone="muted" style={styles.lineDesc}>{t('collect.received')}</AppText>
                  <AppText variant="label" tone="muted" tabular>−{formatAud(context.paidCents)}</AppText>
                </View>
              ) : null}
            </View>
          ) : null}
          <Pressable accessibilityRole="button" accessibilityLabel={t('fieldInvoice.review')}
            accessibilityHint={t('fieldInvoice.reviewHint')} disabled={loading}
            onPress={() => navigation.goBack()} style={({ pressed }) => [styles.review, pressed && styles.pressed]}>
            <AppText variant="label" weight="600" tone="accent">
              {t('fieldInvoice.review')}{context.invoiceNumber ? ' · ' + context.invoiceNumber : ''}
            </AppText>
          </Pressable>
        </ScrollView>
        <View style={styles.toolbar}>
          <AppText variant="bodyStrong" style={styles.lineDesc}>
            Signature
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear signature"
            accessibilityState={{ disabled: loading }}
            disabled={loading}
            onPress={handleClear}
            style={({ pressed }) => [styles.clearBtn, pressed && styles.pressed]}
          >
            <AppText variant="bodySm" tone="accent" weight="500">
              Clear
            </AppText>
          </Pressable>
        </View>
        <View
          style={styles.padCard}
          pointerEvents={loading ? 'none' : 'auto'}
          accessible
          accessibilityLabel={t('signature.pad')}
          accessibilityValue={{ text: t(hasSigned ? 'signature.signed' : 'signature.empty') }}
          accessibilityHint={t('signature.hint')}
          accessibilityState={{ disabled: loading }}
        >
          <SignatureCanvas
            ref={canvasRef}
            onOK={handleOK}
            onEmpty={() => {
              setHasSigned(false)
              Alert.alert('Details Required', 'Please draw a signature first.')
            }}
            onEnd={handleEnd}
            webviewProps={{ accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' }}
            penColor={colors.ink}
            backgroundColor={colors.surface}
            descriptionText="Sign above the line"
            clearText="Clear"
            confirmText="Done"
            webStyle={webStyle}
          />
          <View style={styles.baselineWrap} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={styles.baseline} />
            <AppText variant="caption" tone="subtle">
              Sign above the line
            </AppText>
          </View>
        </View>
      </View>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  narrow: { paddingHorizontal: t.space.m },
  content: {
    flex: 1,
    paddingTop: t.space.xs,
    paddingBottom: t.space.m,
  },
  summary: {
    maxHeight: '40%',
    flexGrow: 0,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairline,
  },
  summaryBody: { paddingVertical: t.space.sm },
  review: { minHeight: 48, justifyContent: 'center' },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space.s, height: 52 },
  summaryHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: t.space.sm,
    marginTop: t.space.xs,
  },
  jobTitle: {
    flexGrow: 1,
    flexBasis: 136,
  },
  lineItems: {
    marginTop: t.space.s,
    gap: t.space.xs,
  },
  lineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: t.space.s,
  },
  lineDesc: {
    flex: 1,
  },
  padCard: {
    position: 'relative',
    flex: 1,
    minHeight: 96,
    borderRadius: t.radius.card,
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    overflow: 'hidden',
  },
  baselineWrap: {
    position: 'absolute',
    left: t.space.l,
    right: t.space.l,
    bottom: t.space.ml,
  },
  baseline: {
    height: 1,
    backgroundColor: t.colors.hairlineStrong,
    marginBottom: t.space.sm,
  },

  clearBtn: {
    minWidth: 48,
    minHeight: t.size.touch,
    paddingHorizontal: t.space.m,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
  action: { minHeight: 48 },
}))
