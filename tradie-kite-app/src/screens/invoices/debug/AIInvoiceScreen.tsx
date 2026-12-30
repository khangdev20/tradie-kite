import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AccessibilityInfo, FlatList, Pressable, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { AppText, Button, Icon, NavHeader, Screen, makeStyles, useTheme } from '@tradiemate/ui-native'
import type { InvoicesStackParamList } from '../../../app/navigation/types'
import { useNetworkState } from '../../../hooks/useNetworkState'
import { useOfflineQueue } from '../../../hooks/useOfflineQueue'
import { useRefreshAfterSync } from '../../../hooks/useRefreshAfterSync'
import { useScreenRead } from '../../../hooks/useScreenRead'
import { useAppTranslation } from '../../../i18n'
import { snapshotOwner } from '../../../offline/snapshots'
import api from '../../../services/apiService'
import { readInvoices } from '../../../services/invoiceListRead'
import { readCompletedJobs } from '../../../services/jobListRead'
import { useAuthStore } from '../../../store/auth.store'

type Props = NativeStackScreenProps<InvoicesStackParamList, 'AIInvoice'>

type JobCheck = {
  success: boolean
  data: { id: string; status: string; invoice: unknown; notes?: string | null }
}

async function readUnbilledJobs() {
  const owner = snapshotOwner()
  const [jobs, invoices] = await Promise.all([readCompletedJobs(), readInvoices()])
  if (!owner || owner !== snapshotOwner()) throw new Error('Profile changed')
  const billed = new Set(invoices.filter(row => row.status !== 'VOID').map(row => row.jobId))
  return jobs.filter(job => job.status === 'COMPLETED' && !billed.has(job.id))
    .map(({ id, title, customerName, suburb }) => ({ id, title, customerName, suburb }))
}

export function AIInvoiceScreen({ navigation }: Props) {
  const { t } = useAppTranslation()
  const styles = useStyles()
  const { colors } = useTheme()
  const profileId = useAuthStore(state => state.profileContext?.activeProfile?.id)
  const { queue, resolveId } = useOfflineQueue()
  const { isConnected } = useNetworkState()
  const load = useCallback(() => isConnected && profileId ? readUnbilledJobs() : Promise.resolve([]),
    [isConnected, profileId])
  const read = useScreenRead(navigation, load)
  useRefreshAfterSync(queue.length, read)
  const queued = new Set(queue.filter(row => row.action === 'CREATE_INVOICE')
    .map(row => resolveId(row.payload.jobId)))
  // A queued manual invoice can arrive while the detail check is in flight.
  const currentQueue = useRef(queued)
  useLayoutEffect(() => { currentQueue.current = queued })
  const jobs = read.data?.filter(job => !queued.has(job.id)) ?? []
  const [checking, setChecking] = useState<string>()
  const [notice, setNotice] = useState('')
  const [focused, setFocused] = useState<string>()
  const sample = useRef<View>(null)
  const rows = useRef(new Map<string, View>())
  const restore = useRef<string | undefined>(undefined)
  const pending = useRef<AbortController | null>(null)

  useEffect(() => {
    function cancel() {
      pending.current?.abort()
      pending.current = null
    }
    setChecking(undefined)
    setNotice('')
    const blur = navigation.addListener('blur', cancel)
    const focus = navigation.addListener('focus', () => {
      setChecking(undefined)
      setNotice('')
      const target = restore.current === 'sample' ? sample.current : rows.current.get(restore.current ?? '')
      restore.current = undefined
      if (target) requestAnimationFrame(() => {
        target.focus()
        AccessibilityInfo.sendAccessibilityEvent(target, 'focus')
      })
    })
    return () => { cancel(); blur(); focus(); restore.current = undefined }
  }, [navigation, profileId, isConnected])

  async function choose(jobId: string) {
    if (!isConnected || !profileId || pending.current || queued.has(jobId)) return
    const owner = snapshotOwner()
    const controller = new AbortController()
    pending.current = controller
    setChecking(jobId)
    setNotice('')
    try {
      const response = await api.get<unknown, JobCheck>('/jobs/' + jobId, { signal: controller.signal, timeout: 8000,
        headers: { 'X-Expected-Profile-Id': profileId } })
      if (controller.signal.aborted || owner !== snapshotOwner()) return
      if (response.success !== true) throw new Error('Job unavailable')
      const job = response.data
      if (currentQueue.current.has(jobId) || job?.id !== jobId || job.status !== 'COMPLETED' || job.invoice !== null) {
        setNotice(t('aiInvoice.changed'))
        read.retry()
        return
      }
      const selected = read.data?.find(row => row.id === jobId)
      navigation.navigate('InvoiceBuilder', {
        jobId, jobTitle: selected?.title, customerName: selected?.customerName ?? undefined,
        draftFromNotes: { profileId, hasNotes: !!job.notes?.trim() },
      })
    } catch {
      if (!controller.signal.aborted && owner === snapshotOwner()) setNotice(t('aiInvoice.error'))
    } finally {
      if (pending.current === controller) {
        pending.current = null
        setChecking(undefined)
      }
    }
  }

  const status = !isConnected ? t('aiInvoice.offline')
    : read.failed || !profileId ? t('aiInvoice.unavailable')
    : read.pending && !jobs.length ? t('aiInvoice.loading')
    : !jobs.length ? t('aiInvoice.empty') : t('aiInvoice.pick')

  return (
    <Screen header={<NavHeader title={t('aiInvoice.title')} leadingLabel={t('aiInvoice.back')}
      onLeadingPress={navigation.goBack} />}>
      <FlatList
        data={isConnected && !read.failed ? jobs : []}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.content}
        onAccessibilityEscape={navigation.goBack}
        ListHeaderComponent={
          <View style={styles.header}>
            <Pressable ref={sample} accessibilityRole="button" accessibilityLabel={t('aiInvoice.sample')}
              accessibilityHint={t('aiInvoice.sampleHint')}
              onFocus={() => setFocused('sample')} onBlur={() => setFocused(undefined)}
              onPress={() => {
                pending.current?.abort()
                restore.current = 'sample'
                navigation.navigate('AIInvoiceSample')
              }}
              style={({ pressed }) => [styles.row, styles.sample, focused === 'sample' && styles.focus, pressed && styles.pressed]}>
              <Icon name="document" size={22} color={colors.ctaTintText} />
              <View style={styles.labels}>
                <AppText variant="bodyStrong" tone="accent">{t('aiInvoice.sample')}</AppText>
                <AppText variant="label" tone="muted">{t('aiInvoice.sampleHint')}</AppText>
              </View>
              <Icon name="chevronRight" size={18} color={colors.ctaTintText} />
            </Pressable>
            <AppText variant="navTitle" accessibilityRole="header">{t('aiInvoice.jobs')}</AppText>
            <AppText variant="label" tone="muted" accessibilityLiveRegion="polite">{status}</AppText>
            {!!notice && <AppText variant="label" tone="danger" accessibilityRole="alert">{notice}</AppText>}
            {isConnected && read.failed && <Button label={t('aiInvoice.retry')} onPress={read.retry} variant="secondary" />}
          </View>
        }
        renderItem={({ item }) => {
          const info = [item.customerName, item.suburb].filter(Boolean).join(' · ')
          const busy = checking === item.id
          return (
            <Pressable ref={node => {
              if (node) rows.current.set(item.id, node)
              else rows.current.delete(item.id)
            }} accessibilityRole="button" accessibilityLabel={[item.title, busy ? t('aiInvoice.checking') : info].filter(Boolean).join(', ')}
              accessibilityState={{ disabled: !!checking, busy }}
              onFocus={() => setFocused(item.id)} onBlur={() => setFocused(undefined)}
              disabled={!!checking} onPress={() => {
                restore.current = item.id
                choose(item.id)
              }}
              style={({ pressed }) => [styles.row, styles.job, focused === item.id && styles.focus, pressed && styles.pressed]}>
              <View style={styles.labels}>
                <AppText variant="bodyStrong">{item.title}</AppText>
                {(busy || !!info) && <AppText variant="label" tone="muted">
                  {busy ? t('aiInvoice.checking') : info}
                </AppText>}
              </View>
              <Icon name="chevronRight" size={18} color={colors.textMuted} />
            </Pressable>
          )
        }}
      />
    </Screen>
  )
}

const useStyles = makeStyles(t => ({
  content: { paddingTop: t.space.sm, paddingBottom: t.space.xxl },
  header: { gap: t.space.xs, paddingBottom: t.space.s },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm, minHeight: 56, paddingVertical: t.space.sm },
  labels: { flex: 1, gap: t.space.xs },
  sample: { backgroundColor: t.colors.ctaTint, padding: t.space.m, marginBottom: t.space.m, borderRadius: 14 },
  job: { borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  focus: { outlineWidth: 2, outlineColor: t.colors.accentText },
  pressed: { opacity: 0.72 },
}))
