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
import { useAuthStore } from '../../store/auth.store'
import { formatAUD } from '../../utils/gst'
import { customerKeys, type Customer } from './customerTypes'

type Filter = 'all' | 'on_app' | 'not_invited'
type Props = NativeStackScreenProps<ProfileStackParamList, 'Customers'>

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: 'all', label: 'All sources' },
  { value: 'on_app', label: 'Other sources' },
  { value: 'not_invited', label: 'Added manually' },
]

const otherSource = (customer: Customer) => customer.source !== 'MANUAL'
const customerCount = (count: number) => `${count} ${count === 1 ? 'customer' : 'customers'}`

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

async function inviteCustomer(name: string) {
  const firstName = name.split(/\s+/)[0]
  try {
    await Share.share({
      message: `Hi ${firstName}, I'd like to invite you to TradieKite. Learn more at https://tradiemate.com.au`,
    })
  } catch {
    Alert.alert('Could not open sharing', 'Please try again.')
  }
}

export function CustomersScreen({ navigation }: Props) {
  const styles = useStyles()
  const isFocused = useIsFocused()
  const insets = useSafeAreaInsets()
  const { space } = useTheme()
  const scrollHeader = useScrollHeader()
  const { width, fontScale } = useWindowDimensions()
  const compact = width / fontScale < 360
  const [focused, setFocused] = useState(false)
  const tradieId = useAuthStore(state => state.tradieId)
  const [search, setSearch] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const isFiltered = !!searchTerm || filter !== 'all'
  const isTyping = searchTerm !== search.trim()

  useEffect(() => {
    const timeout = setTimeout(() => setSearchTerm(search.trim()), 300)
    return () => clearTimeout(timeout)
  }, [search])

  const profileId = useAuthStore(state => state.profileContext?.activeProfile?.id)
  const listKey = customerKeys.lists(tradieId, profileId)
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
  const summary = total === undefined ? undefined : customerCount(total)
  const list = useRef<FlatList<Customer | Heading>>(null)
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false })
  }, [searchTerm, filter])
  const rows = React.useMemo(
    () =>
      grouped(
        [...(results.data ?? [])].sort((a, b) =>
          a.name.trim().localeCompare(b.name.trim(), undefined, { sensitivity: 'base' }),
        ),
        item => {
          const letter = item.name.trim().normalize('NFD').charAt(0).toLocaleUpperCase()
          return /^\p{L}$/u.test(letter) ? letter : '#'
        },
      ),
    [results.data],
  )
  const resultCount = results.data?.length
  const resultLabel = resultCount === undefined ? undefined : `${customerCount(resultCount)} found`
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

  let emptyState: React.ReactElement = (
    <EmptyState
      icon="user"
      title={isFiltered ? 'No matching customers' : 'No customers yet'}
      message={
        isFiltered
          ? 'Try another name, phone number, or suburb.'
          : 'Add your regulars here so creating jobs and invoices takes seconds.'
      }
      actionLabel={isFiltered ? 'Clear filters' : 'Add customer'}
      onActionPress={isFiltered ? clearFilters : () => navigation.navigate('CustomerDetail', {})}
    />
  )
  if (results.isPending) {
    emptyState = <SkeletonList rows={5} avatar trailing={false} accessibilityLabel="Loading customers" />
  }
  if (results.isError) {
    emptyState = (
      <EmptyState
        icon="alert"
        title="Could not load customers"
        message="Check your connection and try again."
        actionLabel="Try again"
        onActionPress={() => results.refetch()}
      />
    )
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.root}>
      <Screen
        contentStyle={width < 360 ? styles.narrow : undefined}
        header={
          <NavHeader
            title="Customers"
            leadingLabel="Back to Account"
            divider="onScroll"
            scrolled={scrollHeader.scrolled}
            onLeadingPress={navigation.goBack}
            actionLabel="Add"
            actionAccessibilityLabel="Add customer"
            onActionPress={() => navigation.navigate('CustomerDetail', {})}
          />
        }
      >
        <View style={styles.controls}>
          <SearchField
            accessibilityLabel="Search customers by name, phone or suburb"
            placeholder={width / fontScale < 270 ? 'Search customers' : 'Search name or suburb'}
            autoCapitalize="none"
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            value={search}
            onChangeText={setSearch}
          />
          <ActivityFilters
            fields={[{ label: 'Source', options: FILTERS }]}
            selection={{ values: [filter], period: { kind: 'all' } }}
            searching={!!search.trim()}
            onClear={clearFilters}
            onApply={next => setFilter(next.values[0] as Filter)}
          />
          {!results.isError && (!focused || isFiltered) && announcement ? (
            <AppText variant="caption" tone="muted" accessibilityLiveRegion="polite">
              {isTyping ? 'Searching customers…' : announcement}
            </AppText>
          ) : null}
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
                title="Showing saved customers. This list may be out of date."
                message="Tap to retry"
                onPress={() => results.refetch()}
              />
            ) : null
          }
          ListEmptyComponent={emptyState}
          renderItem={({ item }) => {
            if ('heading' in item) return <GroupHeading item={item} />
            const other = otherSource(item)
            const status = other ? 'Other sources' : 'Added manually'
            const jobs = `${item.totalJobs} ${item.totalJobs === 1 ? 'job' : 'jobs'}`
            const spend = item.totalSpentCents > 0 ? formatAUD(item.totalSpentCents) : null
            const subtitle = [item.suburb, jobs].filter(Boolean).join(' · ')
            const identity = [item.name, item.phone || item.email].filter(Boolean).join(', ')
            const stackAmount = compact || (spend?.length ?? 0) > 11
            return (
              <View style={styles.customerRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={[identity, subtitle, spend, status].filter(Boolean).join(', ')}
                  accessibilityHint="Opens customer details"
                  onPress={() => navigation.navigate('CustomerDetail', { customerId: item.id })}
                  style={({ pressed }) => [styles.customer, pressed && styles.pressed]}
                >
                  <Avatar name={item.name} size={44} />
                  <View style={styles.identity}>
                    <AppText variant="navTitle">{item.name}</AppText>
                    <AppText variant="label" tone="muted">{item.phone || item.email}</AppText>
                    {spend && stackAmount && <AppText variant="bodyStrong" tabular>{spend}</AppText>}
                  </View>
                  {spend && !stackAmount && <AppText variant="bodyStrong" tabular>{spend}</AppText>}
                </Pressable>
                <View style={styles.metadata}>
                  <AppText variant="caption" tone="muted" style={styles.metaText} accessible={false}>
                    {subtitle}{compact ? '\n' : ' · '}{status}
                  </AppText>
                  {!other && (
                    <Button
                      label="Invite"
                      accessibilityLabel={`Invite ${identity}`}
                      accessibilityHint="Opens the share sheet"
                      size="sm"
                      style={styles.invite}
                      variant="text"
                      fullWidth={false}
                      wrapLabel
                      onPress={() => inviteCustomer(item.name)}
                    />
                  )}
                </View>
              </View>
            )
          }}
        />
      </Screen>
    </KeyboardAvoidingView>
  )
}

const useStyles = makeStyles(t => ({
  root: { flex: 1 },
  narrow: { paddingHorizontal: t.space.m },
  controls: { gap: t.space.xs, paddingTop: t.space.s },
  list: { paddingTop: 8 },
  customerRow: { paddingTop: t.space.sm, borderBottomWidth: 1, borderColor: t.colors.hairline },
  customer: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  identity: { flex: 1, gap: 2 },
  metadata: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  metaText: { flex: 1, paddingTop: t.space.xs, paddingBottom: t.space.sm },
  invite: { minHeight: 48, minWidth: 48, paddingBottom: t.space.s, alignSelf: 'center' },
  pressed: { opacity: 0.75 },
}))
