import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Linking, Pressable, useWindowDimensions, View } from 'react-native'
import {
  AppText,
  Banner,
  Icon,
  useTheme,
  EmptyState,
  NavHeader,
  Screen,
  SkeletonList,
  StatusText,
  makeStyles,
  useScrollHeader,
} from '@tradiemate/ui-native'
import { ListFilters } from '../../components/shared/ListFilters'
import api from '../../services/apiService'

interface Supplier {
  id: string
  name: string
  address: string
  latitude: number
  longitude: number
  rating?: number
  openNow?: boolean | null
  types: string[]
  distanceMeters: number
  isTradeFocused: boolean
}

type SupplierFilter = 'all' | 'trade' | 'open'

const FILTER_OPTIONS: Array<{ value: SupplierFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'trade', label: 'Trade only' },
  { value: 'open', label: 'Open now' },
]

function formatDistance(meters: number): string {
  if (meters < 1000) return `${meters}m`
  return `${(meters / 1000).toFixed(1)}km`
}

export function SuppliesScreen({ navigation }: any) {
  const styles = useStyles()
  const { colors } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const compact = width / fontScale < 330
  const [sample, setSample] = useState(false)
  const scrollHeader = useScrollHeader()

  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [filter, setFilter] = useState<SupplierFilter>('all')
  const [loading, setLoading] = useState(false)
  const [locationLoading, setLocationLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchSuppliers = useCallback(async (lat: number, lng: number, query?: string) => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({
        lat: String(lat),
        lng: String(lng),
        radius: '5000',
        ...(query ? { query } : {}),
      })
      const res = await api.get(`/supplies/search?${params.toString()}`)
      if (!Array.isArray(res.data?.suppliers)) throw new Error('Could not load suppliers. Try again.')
      const example = res.data.source === 'mock' || res.data.source === 'fallback'
      setSample(example)
      setSuppliers(res.data.suppliers)
    } catch (err: any) {
      setError(err?.message || err?.response?.data?.error?.message || 'Failed to search for suppliers.')
    } finally {
      setLoading(false)
    }
  }, [])

  const getUserLocation = useCallback(async () => {
    setLocationLoading(true)
    setError(null)

    try {
      const Geolocation = require('@react-native-community/geolocation').default
      Geolocation.getCurrentPosition(
        (pos: any) => {
          setLocationLoading(false)
          fetchSuppliers(pos.coords.latitude, pos.coords.longitude)
        },
        (failure: { code?: number }) => {
          setLocationLoading(false)
          setError(
            failure?.code === 1
              ? 'Location permission is required to find nearby supplies. Please enable in Settings.'
              : failure?.code === 3
              ? 'Location timed out. Try again.'
              : 'Could not find your location. Check location services and try again.',
          )
        },
        { enableHighAccuracy: true, timeout: 10000 },
      )
    } catch {
      setLocationLoading(false)
      setError('Location services unavailable.')
    }
  }, [fetchSuppliers])

  useEffect(() => {
    getUserLocation()
  }, [getUserLocation])

  const openMaps = useCallback((supplier: Supplier) => {
    const url = `https://maps.google.com/maps?q=${supplier.latitude},${supplier.longitude}`
    Linking.openURL(url).catch(() => {
      Alert.alert('Error', 'Could not open maps application.')
    })
  }, [])

  const busy = locationLoading || loading

  const filteredSuppliers = useMemo(() => {
    if (filter === 'trade') return suppliers.filter((s) => s.isTradeFocused)
    if (filter === 'open') return sample || error ? [] : suppliers.filter((s) => s.openNow === true)
    return suppliers
  }, [suppliers, filter, sample, error])

  return (
    <Screen
      scroll
      onScroll={scrollHeader.onScroll}
      scrollEventThrottle={scrollHeader.scrollEventThrottle}
      contentStyle={[styles.content, width < 360 && styles.narrow]}
      header={
        <NavHeader
          title="Nearby Supplies"
          divider="onScroll"
          scrolled={scrollHeader.scrolled}
          onLeadingPress={() => navigation.goBack()}
          actionLabel="Refresh"
          actionDisabled={busy}
          actionLoading={busy}
          onActionPress={getUserLocation}
        />
      }
    >
      {error ? (
        <Banner
          tone="danger"
          icon="mapPin"
          style={styles.retry}
          title={suppliers.length ? error + ' Showing previous results.' : error}
          message="Tap to retry"
          onPress={getUserLocation}
        />
      ) : null}

      {busy && suppliers.length === 0 ? (
        <View style={styles.skeletonWrap}>
          <AppText variant="caption" tone="muted">
            {locationLoading ? 'Finding your location…' : 'Searching nearby suppliers…'}
          </AppText>
          <SkeletonList rows={4} accessibilityLabel="Loading nearby suppliers" />
        </View>
      ) : null}

      {!busy && !error && suppliers.length === 0 ? (
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="mapPin"
            title="No Suppliers Found"
            message="No suppliers within 5 km. Try again from another location."
            actionLabel="Retry"
            onActionPress={getUserLocation}
          />
        </View>
      ) : null}

      {suppliers.length > 0 ? (
        <View style={styles.resultsWrap}>
          <View style={styles.line}>
            <Icon name="mapPin" color={colors.accentText} size={20} />
            <AppText variant="bodyStrong" style={styles.flex} accessibilityRole="header">
              {sample ? 'Sample locations' : 'Within 5 km'}
            </AppText>
            <AppText variant="caption" tone="muted" accessibilityLiveRegion="polite">
              {filteredSuppliers.length} {filteredSuppliers.length === 1 ? 'store' : 'stores'}
            </AppText>
          </View>
          {sample && (
            <AppText variant="label" tone="warning">
              Live results are unavailable. These examples have no verified location or opening hours.
            </AppText>
          )}
          <ListFilters
            options={FILTER_OPTIONS}
            value={filter}
            onChange={setFilter}
            accessibilityLabel="Filter suppliers"
          />
          {filteredSuppliers.length === 0 ? (
            <View style={styles.emptyWrap}>
              <EmptyState
                icon="mapPin"
                title="No matching suppliers"
                message="Try clearing your filter to see all nearby suppliers."
                actionLabel="Show all"
                onActionPress={() => setFilter('all')}
              />
            </View>
          ) : (
            <View>
              {filteredSuppliers.map((item, index) => {
                const row = [styles.store, index > 0 && styles.divider]
                const distance = Number.isFinite(item.distanceMeters) ? formatDistance(item.distanceMeters) : null
                const known = !error && !sample && typeof item.openNow === 'boolean'
                const hours = known ? (item.openNow ? 'Open' : 'Closed') : 'Hours unavailable'
                const info = [
                  item.isTradeFocused ? 'Trade' : null,
                  typeof item.rating === 'number' ? item.rating.toFixed(1) + ' ★' : null,
                ]
                  .filter(Boolean)
                  .join(' · ')
                const body = (
                  <>
                    <View style={compact ? styles.stack : styles.line}>
                      <AppText variant="bodyStrong" style={!compact && styles.flex}>
                        {item.name}
                      </AppText>
                      {distance && (
                        <AppText variant="label" weight="600" tone="accent">
                          {distance}
                        </AppText>
                      )}
                    </View>
                    <AppText variant="label" tone="muted">
                      {item.address}
                    </AppText>
                    <View style={styles.meta}>
                      {known ? (
                        <StatusText label={hours} tone={item.openNow ? 'positive' : 'neutral'} size="sm" />
                      ) : (
                        <AppText variant="caption" tone="muted">
                          {hours}
                        </AppText>
                      )}
                      {info ? (
                        <AppText variant="caption" tone="muted">
                          {info}
                        </AppText>
                      ) : null}
                      {!sample && <Icon name="navigate" size={18} color={colors.accentText} />}
                    </View>
                  </>
                )
                if (sample)
                  return (
                    <View key={item.id} style={row} accessible>
                      {body}
                    </View>
                  )
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityLabel={[item.name, distance, item.address, hours, info].filter(Boolean).join(', ')}
                    accessibilityHint="Opens this supplier in Maps"
                    onPress={() => openMaps(item)}
                    style={({ pressed }) => [...row, pressed && styles.pressed]}
                  >
                    {body}
                  </Pressable>
                )
              })}
            </View>
          )}
        </View>
      ) : null}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  retry: { padding: t.space.ml, minHeight: 48 },
  content: {
    paddingTop: t.space.m,
    paddingBottom: t.space.xxl,
    gap: t.space.m,
  },
  skeletonWrap: {
    gap: t.space.sm,
  },
  emptyWrap: {
    paddingTop: t.space.xl,
  },
  resultsWrap: { gap: t.space.s },
  narrow: { paddingHorizontal: t.space.m },
  stack: { gap: t.space.xs },
  line: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  flex: { flex: 1 },
  meta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: t.space.s,
  },
  store: { minHeight: 56, padding: t.space.sm, gap: t.space.xs, borderRadius: t.radius.card, borderWidth: 1, borderColor: t.colors.hairline },
  divider: { marginTop: t.space.sm },
  pressed: { opacity: 0.75 },
}))
