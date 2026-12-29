import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, FlatList, Pressable, RefreshControl, Share, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { AppText, Button, EmptyState, Icon, NavHeader, Screen, ScreenFooter, makeStyles } from '@tradiemate/ui-native'
import type { InvoicesStackParamList } from '../../app/navigation/types'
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
  if (!params) return <QuoteList navigation={navigation} />
  if ('create' in params) {
    return <QuoteEditor key={owner} navigation={navigation} gstRegistered={params.gstRegistered} />
  }
  return <QuoteDetail key={owner} navigation={navigation} id={params.quoteId} edit={params.edit} />
}

function QuoteStatus({ quote }: { quote: QuoteSummary }) {
  const { t, language } = useAppTranslation()
  const { status, validUntil } = quote
  const date = status === 'sent' && validUntil
    ? new Date(`${validUntil}T12:00:00`).toLocaleDateString(language, { day: 'numeric', month: 'short', year: 'numeric' })
    : null
  return (
    <AppText variant="label" weight="500" tone={status === 'accepted' ? 'accent' : 'muted'}>
      {t(`quotes.${status}`)}{date ? ` · ${t('quotes.valid', { date })}` : ''}
    </AppText>
  )
}

function QuoteList({ navigation }: { navigation: Navigation }) {
  const { t, language } = useAppTranslation()
  const styles = useStyles()
  const read = useScreenRead(navigation, readQuotes)
  const data = read.data
  return (
    <Screen
      header={<NavHeader title={t('quotes.title')} onLeadingPress={navigation.goBack} />}
      footer={data ? (
        <ScreenFooter>
          <Button
            label={t('quotes.create')}
            onPress={() => navigation.push('Quote', { create: true, gstRegistered: data.gstRegistered })}
          />
        </ScreenFooter>
      ) : null}
    >
      <FlatList
        data={data?.rows}
        onRefresh={read.onRefresh}
        refreshing={read.refreshing}
        keyExtractor={item => item.id}
        ListHeaderComponent={<ReadStatus label={t('quotes.list')} read={read} saved={!!data} />}
        ListEmptyComponent={data && !read.failed ? (
          <EmptyState title={t('quotes.empty')} message={t('quotes.emptyHelp')} />
        ) : null}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.push('Quote', { quoteId: item.id })}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <View style={styles.main}>
              <AppText variant="bodyStrong">{item.customerName}</AppText>
              <QuoteStatus quote={item} />
            </View>
            <View style={styles.money}>
              <AppText variant="bodyStrong">{formatAUD(item.totalCents)}</AppText>
              <AppText variant="caption" tone="muted">
                {new Date(item.createdAt).toLocaleDateString(language, { day: 'numeric', month: 'short', year: 'numeric' })}
              </AppText>
            </View>
            <Icon name="chevronRight" size={16} />
          </Pressable>
        )}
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
      ) : null}
    >
      <ReadStatus label={t('quotes.record')} read={read} saved={!!quote} />
      {quote ? (
        <>
          <View style={styles.intro}>
            <AppText variant="title" accessibilityRole="header">{quote.customerName}</AppText>
            <QuoteStatus quote={quote} />
          </View>
          {quote.items.map((line, index) => (
            <View style={styles.row} key={index}>
              <View style={styles.main}>
                <AppText variant="bodyStrong">{line.description}</AppText>
                <AppText variant="label" tone="muted">
                  {t(`quotes.${line.kind}`)} · {Number(line.quantity)} × {formatAUD(line.unitPriceCents)}
                </AppText>
              </View>
              <AppText>{formatAUD(line.lineTotalCents)}</AppText>
            </View>
          ))}
          <View style={styles.total}>
            <AppText tone="muted">{t('quotes.gst')}</AppText>
            <AppText>{formatAUD(quote.gstCents)}</AppText>
          </View>
          <View style={styles.total}>
            <AppText variant="bodyStrong">{t('quotes.total')}</AppText>
            <AppText variant="title">{formatAUD(quote.totalCents)}</AppText>
          </View>
          {canShare ? (
            <AppText variant="label" style={styles.note} tone="muted">
              {t('quotes.when')} · {t(jobId ? 'quotes.linked' : 'quotes.newJob')}
            </AppText>
          ) : null}
          {quote.status === 'sent' ? (
            <AppText variant="label" style={styles.note} tone="muted">{t('quotes.linkNote')}</AppText>
          ) : null}
          {jobId ? (
            <Button
              label={t('quotes.job')}
              variant="secondary"
              style={styles.note}
              onPress={() => navigation.getParent()?.navigate('Jobs', {
                screen: 'JobDetail', params: { jobId }, initial: false,
              })}
            />
          ) : null}
        </>
      ) : null}
    </Screen>
  )
}

const useStyles = makeStyles(t => ({
  content: { paddingVertical: t.space.l },
  intro: { gap: t.space.xs, marginBottom: t.space.m },
  row: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.sm,
    paddingVertical: t.space.m, borderBottomWidth: 1, borderBottomColor: t.colors.hairline,
  },
  main: { flexGrow: 1, flexShrink: 1, flexBasis: 144, gap: t.space.xs },
  money: { marginLeft: 'auto', alignItems: 'flex-end', gap: t.space.xs },
  total: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
    gap: t.space.s, marginTop: t.space.m,
  },
  note: { marginTop: t.space.l },
  pressed: { backgroundColor: t.colors.surface },
}))
