import { Group } from '../../components/shared/Group'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, FlatList, Pressable, RefreshControl, Share, View, useWindowDimensions } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { AppText, Button, EmptyState, Avatar, NavHeader, Screen, ScreenFooter, makeStyles } from '@tradiemate/ui-native'
import type { InvoicesStackParamList } from '../../app/navigation/types'
import { MoneyPair } from '../../components/shared/MoneyTotal'
import { ReadStatus } from '../../components/shared/ReadStatus'
import { useScreenRead } from '../../hooks/useScreenRead'
import { useAppTranslation } from '../../i18n'
import { useAuthStore } from '../../store/auth.store'
import { formatAUD } from '../../utils/gst'
import { QuoteEditor } from './QuoteEditor'
import { issueLink, readQuote, readQuotes, type QuoteSummary } from './quotes'

type Props = NativeStackScreenProps<InvoicesStackParamList, 'Quote'>
type Navigation = Props['navigation']

export function QuoteScreen({ navigation, route }: Props) {
  const { tradieId, profileContext } = useAuthStore()
  const owner = JSON.stringify([tradieId, profileContext?.activeProfile?.id])
  const params = route.params
  if (!params) return <QuoteList key={owner} navigation={navigation} />
  if ('create' in params) {
    return <QuoteEditor key={owner} navigation={navigation} gstRegistered={params.gstRegistered} />
  }
  return <QuoteDetail key={owner} navigation={navigation} id={params.quoteId} edit={params.edit} />
}

function QuoteStatus({ quote, tinted = false }: { quote: QuoteSummary; tinted?: boolean }) {
  const { t, language } = useAppTranslation()
  const { status, validUntil } = quote
  const date = status === 'sent' && validUntil
    ? new Date(`${validUntil}T12:00:00`).toLocaleDateString(language, { day: 'numeric', month: 'short', year: 'numeric' })
    : null
  return (
    <AppText variant="label" weight="500" tone={tinted ? 'ctaTint' : status === 'accepted' ? 'accent' : 'muted'}>
      {t(`quotes.${status}`)}{date ? ` · ${t('quotes.valid', { date })}` : ''}
    </AppText>
  )
}

function expiryKey(quote: QuoteSummary) {
  return JSON.stringify([quote.customerName, quote.totalCents, quote.validUntil])
}

function QuoteList({ navigation }: { navigation: Navigation }) {
  const { t, language } = useAppTranslation()
  const { fontScale } = useWindowDimensions()
  const styles = useStyles()
  const read = useScreenRead(navigation, readQuotes)
  const data = read.data
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const dates = React.useMemo(() => new Intl.DateTimeFormat(language, {
    day: 'numeric', month: 'short', year: 'numeric',
  }), [language])
  const summary = React.useMemo(() => {
    const totals = { sent: 0, accepted: 0 }
    // Only show both dates when creation days distinguish otherwise identical sent quotes.
    const creationDays = new Map<string, Set<number>>()
    for (const quote of data?.rows ?? []) {
      if (quote.status === 'sent' || quote.status === 'accepted') totals[quote.status] += quote.totalCents
      if (quote.status !== 'sent' || !quote.validUntil) continue
      const key = expiryKey(quote)
      const days = creationDays.get(key) ?? new Set<number>()
      days.add(new Date(quote.createdAt).setHours(0, 0, 0, 0))
      creationDays.set(key, days)
    }
    return { totals, creationDays }
  }, [data])
  return (
    <Screen
      key={fontScale}
      header={<NavHeader title={t('quotes.title')} onLeadingPress={navigation.goBack} />}
      footer={data ? (
        <ScreenFooter>
          <Button
            label={t('quotes.create')}
            wrapLabel
            onPress={() => navigation.push('Quote', { create: true, gstRegistered: data.gstRegistered })}
          />
        </ScreenFooter>
      ) : null}
    >
      <FlatList
        contentContainerStyle={styles.quotes}
        data={data?.rows}
        onRefresh={read.onRefresh}
        refreshing={read.refreshing}
        keyExtractor={item => item.id}
        ListHeaderComponent={
          <>
            <ReadStatus label={t('quotes.list')} read={read} saved={!!data} />
            {data?.rows.length ? (
              <MoneyPair
                plain
                first={{ label: t('quotes.sent'), amount: formatAUD(summary.totals.sent) }}
                second={{ label: t('quotes.accepted'), amount: formatAUD(summary.totals.accepted) }}
              />
            ) : null}
          </>
        }
        ListEmptyComponent={data && !read.failed ? (
          <EmptyState title={t('quotes.empty')} message={t('quotes.emptyHelp')} />
        ) : null}
        renderItem={({ item }) => {
          const amount = formatAUD(item.totalCents)
          const status = t(`quotes.${item.status}`)
          const created = t('quotes.created', { date: dates.format(new Date(item.createdAt)) })
          const valid = item.status === 'sent' && item.validUntil
            ? t('quotes.valid', { date: dates.format(new Date(`${item.validUntil}T12:00:00`)) })
            : null
          const showBoth = valid && (summary.creationDays.get(expiryKey(item))?.size ?? 0) > 1
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={[item.customerName, amount, status, valid, created].filter(Boolean).join(', ')}
              accessibilityHint={t('quotes.open')}
              onFocus={() => setFocusedId(item.id)}
              onBlur={() => setFocusedId(null)}
              onPress={() => navigation.push('Quote', { quoteId: item.id })}
              style={({ pressed }) => [styles.listRow, focusedId === item.id && styles.focus, pressed && styles.pressed]}
            >
              <View style={styles.listLine}>
                <AppText variant="navTitle">{item.customerName}</AppText>
                <AppText variant="navTitle" tabular style={styles.end}>{amount}</AppText>
              </View>
              <View style={styles.listLine}>
                <AppText variant="label" weight="500" style={[styles.state, item.status === 'accepted' && styles.accepted]} tone={item.status === 'accepted' ? 'accent' : 'muted'}>
                  {status}
                </AppText>
                <AppText variant="caption" tone="muted" style={styles.end}>{valid ?? created}</AppText>
              </View>
              {showBoth ? <AppText variant="caption" tone="muted" align="right">{created}</AppText> : null}
            </Pressable>
          )
        }}
      />
    </Screen>
  )
}

function QuoteDetail({ navigation, id, edit }: { navigation: Navigation; id: string; edit?: boolean }) {
  const { t } = useAppTranslation()
  const styles = useStyles()
  const read = useScreenRead(navigation, useCallback(() => readQuote(id), [id]))
  const quote = read.data
  const [sharing, setSharing] = useState(false)
  const [failed, setFailed] = useState(false)
  const busy = useRef(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  if (edit && quote?.status === 'draft') {
    return <QuoteEditor navigation={navigation} quote={quote} gstRegistered={quote.gstRegistered} />
  }

  async function share() {
    if (!quote || busy.current || !mounted.current) return
    busy.current = true
    setSharing(true)
    setFailed(false)
    try {
      const url = await issueLink(quote)
      if (!mounted.current || !navigation.isFocused()) return
      const introduction = t('quotes.message', { amount: formatAUD(quote.totalCents) })
      await Share.share({ message: `${introduction}\n${url}` })
    } catch {
      if (mounted.current) setFailed(true)
    } finally {
      busy.current = false
      if (mounted.current) {
        setSharing(false)
        // Issuing a link locks the draft even if the system share sheet was dismissed.
        read.retry()
      }
    }
  }

  function confirmShare() {
    if (quote?.status !== 'draft') return share()
    Alert.alert(t('quotes.confirm'), t('quotes.lock', { name: quote.customerName }), [
      { text: t('quotes.cancel'), style: 'cancel' },
      { text: t('quotes.continue'), onPress: share },
    ])
  }

  const draft = quote?.status === 'draft'
  const canShare = draft || quote?.status === 'sent'
  const jobId = quote?.jobId
  const openJob = jobId ? (
    <Button
      label={t('quotes.job')}
      variant={canShare ? 'secondary' : 'primary'}
      wrapLabel
      onPress={() => navigation.navigate('JobDetail', { jobId })}
    />
  ) : null
  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={
        <NavHeader
          title={t('quotes.one')}
          onLeadingPress={navigation.goBack}
          actionLabel={draft ? t('quotes.edit') : undefined}
          actionDisabled={sharing || read.pending || read.failed}
          onActionPress={() => navigation.push('Quote', { quoteId: id, edit: true })}
        />
      }
      refreshControl={<RefreshControl refreshing={read.refreshing} onRefresh={read.onRefresh} />}
      footer={canShare ? (
        <ScreenFooter>
          {failed ? (
            <AppText accessibilityRole="alert" tone="danger" variant="label">{t('quotes.shareError')}</AppText>
          ) : null}
          <Button
            label={draft ? t('quotes.share') : t('quotes.again')}
            loading={sharing}
            disabled={read.pending || read.failed}
            onPress={confirmShare}
          />
        </ScreenFooter>
      ) : openJob ? <ScreenFooter>{openJob}</ScreenFooter> : null}
    >
      <ReadStatus label={t('quotes.record')} read={read} saved={!!quote} />
      {quote ? (
        <>
          <View style={styles.intro}>
            <View style={styles.row}>
              <Avatar name={quote.customerName} size={44} tone="soft" />
              <AppText variant="navTitle" style={styles.main} accessibilityRole="header">{quote.customerName}</AppText>
            </View>
            <View style={styles.between}>
              <AppText tone="ctaTint" variant="label">{t('quotes.total')}</AppText>
              <QuoteStatus quote={quote} tinted />
            </View>
            <AppText variant="title" tone="ctaTint" tabular>{formatAUD(quote.totalCents)}</AppText>
          </View>
          <Group>
            {quote.items.map((line, index) => (
              <View style={styles.row} key={index}>
                <View style={styles.main}>
                  <AppText variant="bodyStrong">{line.description}</AppText>
                  <AppText variant="label" tone="muted">
                    {t(`quotes.${line.kind}`)} · {Number(line.quantity)} × {formatAUD(line.unitPriceCents)}
                  </AppText>
                </View>
                <AppText variant="bodyStrong" tabular style={styles.money}>{formatAUD(line.lineTotalCents)}</AppText>
              </View>
            ))}
            <View style={styles.total}>
              <AppText tone="muted">{t('quotes.gst')}</AppText>
              <AppText tabular>{formatAUD(quote.gstCents)}</AppText>
            </View>
            <View style={styles.total}>
              <AppText variant="bodyStrong">{t('quotes.total')}</AppText>
              <AppText variant="subtitle" tabular>{formatAUD(quote.totalCents)}</AppText>
            </View>
          </Group>
          {canShare ? (
            <AppText variant="label" style={styles.note} tone="muted">
              {t('quotes.when')} · {t(jobId ? 'quotes.linked' : 'quotes.newJob')}
            </AppText>
          ) : null}
          {quote.status === 'sent' ? (
            <AppText variant="label" style={styles.note} tone="muted">{t('quotes.linkNote')}</AppText>
          ) : null}
          {canShare && openJob ? <View style={styles.note}>{openJob}</View> : null}
        </>
      ) : null}
    </Screen>
  )
}

const useStyles = makeStyles(t => ({
  quotes: { paddingVertical: t.space.sm },
  state: {
    borderRadius: t.radius.pill, backgroundColor: t.colors.fill, overflow: 'hidden',
    paddingHorizontal: t.space.s, paddingVertical: t.space.xxs, maxWidth: '100%',
  },
  accepted: { backgroundColor: t.colors.ctaTint },
  listRow: {
    gap: t.space.s, padding: t.space.sm, marginTop: t.space.sm,
    borderWidth: 1, borderColor: t.colors.hairline, borderRadius: t.radius.card,
  },
  listLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: t.space.s },
  end: { marginLeft: 'auto', maxWidth: '100%', textAlign: 'right' },
  focus: { outlineWidth: 2, outlineColor: t.colors.accentText },
  content: { paddingVertical: t.space.sm },
  intro: { gap: t.space.xs, padding: t.space.m, backgroundColor: t.colors.ctaTint, borderRadius: t.radius.card },
  between: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: t.space.s },
  row: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.sm,
    paddingVertical: t.space.m, borderBottomWidth: 1, borderBottomColor: t.colors.hairline,
  },
  main: { flexGrow: 1, flexShrink: 1, flexBasis: 144, gap: t.space.xs },
  money: { marginLeft: 'auto', maxWidth: '100%', alignItems: 'flex-end', gap: t.space.xs },
  total: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
    gap: t.space.s, marginTop: t.space.m,
  },
  note: { marginTop: t.space.l },
  pressed: { backgroundColor: t.colors.surface },
}))
