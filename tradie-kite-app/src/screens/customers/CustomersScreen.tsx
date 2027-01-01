import { SectionIcon } from '../../components/shared/Group'
import { ActivityFilters, GroupHeading } from '../../components/shared/ActivityFilters'
import { allPages, grouped, type Heading } from '../../components/shared/activity'
import React, { useEffect, useRef, useState } from 'react'
import {
  AccessibilityInfo,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Share,
  useWindowDimensions,
  View,
} from 'react-native'
import { useIsFocused } from '@react-navigation/native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useQuery } from '@tanstack/react-query'
import { saveSnapshot, snapshot, snapshotOwner } from '../../offline/snapshots'
import type { ProfileStackParamList } from '../../app/navigation/types'
import {
  AppText,
  Avatar,
  Button,
  EmptyState,
  Banner,
  NavHeader,
  Screen,
  SearchField,
  SkeletonList,
  makeStyles,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import api from '../../services/apiService'
import { useAppTranslation } from '../../i18n'
import { useAuthStore } from '../../store/auth.store'
import { formatAUD } from '../../utils/gst'
import { customerKeys, type Customer } from './customerTypes'

type Filter = 'all' | 'on_app' | 'not_invited'
type Props = NativeStackScreenProps<ProfileStackParamList, 'Customers'>

const otherSource = (customer: Customer) => customer.source !== 'MANUAL'

async function fetchCustomers(search: string, filter: Filter, signal: AbortSignal) {
  const owner = snapshotOwner()
  const rows = await allPages<Customer>(async cursor => {
    const response = await api.get<unknown, { data: { customers: Customer[]; meta?: { nextCursor?: string } } }>(
      '/customers',
      {
        params: {
          search: search || undefined,
          filter,
          ...(cursor ? { cursor } : {}),
        },
        signal,
      },
    )
    if (owner !== snapshotOwner() || !Array.isArray(response.data?.customers)) throw new Error('Could not load customers')
    return {
      rows: response.data.customers,
      next: response.data.meta?.nextCursor,
    }
  })
  if (filter === 'all' && !search) saveSnapshot(owner, 'customers', rows)
  return rows
}

export function CustomersScreen({ navigation }: Props) {
  const tradieId = useAuthStore(state => state.tradieId)
  const profileId = useAuthStore(state => state.profileContext?.activeProfile?.id)
  const listKey = customerKeys.lists(tradieId, profileId)
  // Do not carry a name or phone query across business profiles.
  return <CustomerList key={JSON.stringify(listKey)} navigation={navigation} listKey={listKey} />
}

function CustomerList({ navigation, listKey }: {
  navigation: Props['navigation']
  listKey: ReturnType<typeof customerKeys.lists>
}) {
  const { t, language } = useAppTranslation()
  const styles = useStyles()
  const isFocused = useIsFocused()
  const insets = useSafeAreaInsets()
  const { space } = useTheme()
  const scrollHeader = useScrollHeader()
  const { width, fontScale } = useWindowDimensions()
  const compact = width / fontScale < 360
  const searchPrompt = width / fontScale < 210 ? 'filters.search'
    : compact ? 'customerList.search' : 'customerList.placeholder'
  const [focused, setFocused] = useState(false)
  const [focusedRow, setFocusedRow] = useState<string>()
  const [search, setSearch] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const isFiltered = !!searchTerm || filter !== 'all'
  const isTyping = searchTerm !== search.trim()

  useEffect(() => {
    const timeout = setTimeout(() => setSearchTerm(search.trim()), 300)
    return () => clearTimeout(timeout)
  }, [search])

  const allCustomers = useQuery({
    queryKey: [...listKey, '', 'all'],
    queryFn: ({ signal }) => fetchCustomers('', 'all', signal),
    initialData: () => snapshot<Customer[]>('customers'),
    initialDataUpdatedAt: 0,
    networkMode: 'offlineFirst',
    staleTime: 30_000,
  })
  const filteredCustomers = useQuery({
    queryKey: [...listKey, searchTerm, filter],
    queryFn: ({ signal }) => fetchCustomers(searchTerm, filter, signal),
    initialData: () => allCustomers.data?.filter(customer =>
      (filter === 'all' || otherSource(customer) === (filter === 'on_app')) &&
      (!searchTerm || [customer.name, customer.phone, customer.suburb].some(
        field => field?.toLowerCase().includes(searchTerm.toLowerCase()),
      ))),
    initialDataUpdatedAt: 0,
    networkMode: 'offlineFirst',
    enabled: isFiltered,
    staleTime: 30_000,
  })
  const results = isFiltered ? filteredCustomers : allCustomers
  const total = allCustomers.data?.length
  const summary = total === undefined ? undefined : t('customerList.count', { count: total })
  const list = useRef<FlatList<Customer | Heading>>(null)
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false })
  }, [searchTerm, filter])
  const rows = React.useMemo(() => {
    const sorted = [...(results.data ?? [])].sort((a, b) =>
      a.name.trim().localeCompare(b.name.trim(), language, { sensitivity: 'base' }),
    )
    // Small result sets fit on one screen without an index between every pair.
    if (sorted.length <= 10) return sorted
    return grouped(sorted, item => {
      const letter = item.name.trim().normalize('NFD').charAt(0).toLocaleUpperCase()
      return /^\p{L}$/u.test(letter) ? letter : '#'
    })
  }, [results.data, language])
  const resultCount = results.data?.length
  const resultLabel = resultCount === undefined ? undefined : t('customerList.found', { count: resultCount })
  const announcement = results.isError ? undefined : isFiltered ? resultLabel : summary

  useEffect(() => {
    if (Platform.OS === 'ios' && isFocused && !isTyping && announcement) {
      AccessibilityInfo.announceForAccessibility(announcement)
    }
  }, [announcement, filter, isFocused, isTyping, searchTerm])

  const clearFilters = () => {
    setSearch('')
    setSearchTerm('')
    setFilter('all')
  }

  const inviteCustomer = async (name: string) => {
    const firstName = name.split(/\s+/)[0]
    try {
      await Share.share({
        message: `Hi ${firstName}, I'd like to invite you to TradieKite. Learn more at https://tradiemate.com.au`,
      })
    } catch {
      Alert.alert(t('customerList.shareError'), t('read.retry'))
    }
  }

  let emptyState: React.ReactElement = (
    <EmptyState
      icon="user"
      title={isFiltered ? t('customerList.noResults') : t('customerList.empty')}
      message={isFiltered ? t('customerList.noResultsHelp') : t('customerList.emptyHelp')}
      actionLabel={isFiltered ? t('jobs.clear') : undefined}
      onActionPress={isFiltered ? clearFilters : undefined}
    />
  )
  if (results.isPending) {
    emptyState = <SkeletonList rows={5} avatar trailing={false} accessibilityLabel={t('customerList.loading')} />
  }
  if (results.isError) {
    emptyState = (
      <EmptyState
        icon="alert"
        title={t('customerList.failed')}
        message={t('read.retryMessage')}
        actionLabel={t('read.retry')}
        onActionPress={() => results.refetch()}
      />
    )
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.root}>
      <Screen
        key={fontScale}
        contentStyle={width < 360 ? styles.narrow : undefined}
        header={
          <NavHeader
            title={t('profile.customers')}
            leadingLabel={t('customerList.back')}
            divider="onScroll"
            scrolled={scrollHeader.scrolled}
            onLeadingPress={navigation.goBack}
            actionLabel={t('customerList.add')}
            actionAccessibilityLabel={t('customerList.addLabel')}
            onActionPress={() => navigation.navigate('CustomerDetail', {})}
          />
        }
      >
        <View style={styles.controls}>
          <SearchField
            accessibilityLabel={t('customerList.searchLabel')}
            placeholder={t(searchPrompt)}
            autoCapitalize="none"
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            value={search}
            onChangeText={setSearch}
          />
          <View style={!compact && styles.filterLine}>
            <View style={!compact && styles.flex}>
              <ActivityFilters
                compact
                fields={[{ label: t('customerList.source'), options: [
                  { value: 'all', label: t('customerList.all') },
                  { value: 'on_app', label: t('customerList.other') },
                  { value: 'not_invited', label: t('customerList.manual') },
                ] }]}
                selection={{ values: [filter], period: { kind: 'all' } }}
                searching={!!search.trim()}
                onClear={clearFilters}
                onApply={next => setFilter(next.values[0] as Filter)}
              />
            </View>
            {!results.isError && (!focused || isFiltered) && announcement ? (
              <AppText variant="label" tone="muted" accessibilityLiveRegion="polite">
                {isTyping ? t('customerList.searching') : announcement}
              </AppText>
            ) : null}
          </View>
        </View>
        <FlatList
          ref={list}
          data={rows}
          keyExtractor={customer => customer.id}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          onScroll={scrollHeader.onScroll}
          scrollEventThrottle={scrollHeader.scrollEventThrottle}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + space.sm }]}
          refreshing={results.isRefetching}
          onRefresh={() => {
            if (isFiltered) allCustomers.refetch()
            results.refetch()
          }}
          ListHeaderComponent={
            (results.isError || results.isPaused) && results.data?.length ? (
              <Banner
                tone="warning"
                title={t('customerList.saved')}
                message={t('customerList.retry')}
                onPress={() => results.refetch()}
              />
            ) : null
          }
          ListEmptyComponent={emptyState}
          renderItem={({ item }) => {
            if ('heading' in item) return <GroupHeading compact item={item} />
            const other = otherSource(item)
            const source = other ? t('customerList.other') : t('customerList.manual')
            const contact = item.phone?.trim() || item.email?.trim()
            const identity = [item.name, contact].filter(Boolean).join(', ')
            const openCustomer = () => navigation.navigate('CustomerDetail', { customerId: item.id })
            const jobs = t('jobs.count', { count: item.totalJobs })
            const spent = item.totalSpentCents > 0
              ? t('customerList.spent', { amount: formatAUD(item.totalSpentCents) })
              : null
            const visibleSource = filter === 'all' && (other ? source : t('customerList.manualShort'))
            return (
              <View style={styles.customerRow}>
                <View style={[styles.contactLine, compact && styles.stacked]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={[identity, item.suburb, jobs, spent, source].filter(Boolean).join(', ')}
                    accessibilityHint={t('customerList.open')}
                    onFocus={() => setFocusedRow(item.id)}
                    onBlur={() => setFocusedRow(undefined)}
                    onPress={openCustomer}
                    style={({ pressed }) => [styles.customer, !compact && styles.flex,
                      focusedRow === item.id && styles.focus, pressed && styles.pressed]}
                  >
                    <Avatar name={item.name} />
                    <View style={styles.identity}>
                      <AppText variant="navTitle">{item.name}</AppText>
                      {item.suburb ? <AppText variant="label" tone="muted">{item.suburb}</AppText> : null}
                      {contact ? (
                        <SectionIcon name={item.phone?.trim() ? 'phone' : 'mail'}>
                          <AppText variant="label" tone="muted">{contact}</AppText>
                        </SectionIcon>
                      ) : null}
                    </View>
                  </Pressable>
                  {!other && (
                    <Button
                      label={t('customerList.invite')}
                      accessibilityLabel={t('customerList.inviteLabel', { identity })}
                      accessibilityHint={t('customerList.inviteHint')}
                      size="sm"
                      style={[styles.invite, compact && styles.inviteStacked]}
                      variant="secondary"
                      fullWidth={false}
                      wrapLabel
                      onPress={() => inviteCustomer(item.name)}
                    />
                  )}
                </View>
                {/* The main button already announces these values and opens this customer. */}
                <Pressable
                  onPress={openCustomer}
                  accessible={false}
                  focusable={false}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={({ pressed }) => [styles.activity, pressed && styles.pressed]}
                >
                  <AppText variant="label" tone="muted">{jobs}</AppText>
                  {visibleSource ? <AppText variant="caption" tone="muted">{visibleSource}</AppText> : null}
                  {spent ? <AppText variant="bodyStrong" tabular>{spent}</AppText> : null}
                </Pressable>
              </View>
            )
          }}
        />
      </Screen>
    </KeyboardAvoidingView>
  )
}

const useStyles = makeStyles(t => ({
  contactLine: { flexDirection: 'row', alignItems: 'center', columnGap: t.space.s },
  activity: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap',
    gap: t.space.s, paddingVertical: t.space.s, minHeight: 48, borderTopWidth: 1, borderColor: t.colors.hairline,
  },
  root: { flex: 1 },
  narrow: { paddingHorizontal: t.space.m },
  controls: { gap: t.space.xs, paddingTop: t.space.s },
  flex: { flex: 1 },
  filterLine: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  list: { paddingTop: t.space.s },
  customerRow: {
    paddingTop: t.space.sm, gap: t.space.sm,
    borderWidth: 1, borderColor: t.colors.hairline, borderRadius: t.radius.card,
    paddingHorizontal: t.space.sm, marginBottom: t.space.sm,
  },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  customer: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  identity: { flex: 1, gap: t.space.xxs },
  focus: { outlineWidth: 2, outlineColor: t.colors.text, outlineOffset: 2 },
  invite: { minHeight: 48, minWidth: 48, alignSelf: 'center' },
  inviteStacked: { alignSelf: 'flex-end', marginTop: t.space.xs },
  pressed: { opacity: 0.75 },
}))
