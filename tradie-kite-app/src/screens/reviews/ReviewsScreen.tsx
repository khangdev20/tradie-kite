import { Group } from '../../components/shared/Group'
import { ActivityFilters, GroupHeading } from '../../components/shared/ActivityFilters'
import { dateLabel, grouped, matchesPeriod, type Heading, type Selection } from '../../components/shared/activity'
import { format } from 'date-fns'
import React, { useCallback, useEffect, useState } from 'react'
import {
  AccessibilityInfo,
  FlatList,
  useWindowDimensions,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native'
import Svg, { Path } from 'react-native-svg'
import {
  AppText,
  Button,
  EmptyState,
  Icon,
  NavHeader,
  Screen,
  SkeletonCard,
  SkeletonList,
  TextField,
  makeStyles,
  useReducedMotion,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import api from '../../services/apiService'

interface Review {
  id: string
  rating: number
  title?: string
  body?: string | null
  jobType?: string
  replyBody?: string
  repliedAt?: string
  createdAt: string
}

const STAR_PATH = 'M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z'

function StarRating({ rating, size = 16 }: { rating: number; size?: number }) {
  const { colors } = useTheme()
  const styles = useStyles()
  return (
    <View style={styles.stars} accessibilityLabel={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map(star => {
        const filled = star <= rating
        return (
          <Svg
            key={star}
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill={filled ? colors.warnDot : 'none'}
            stroke={filled ? colors.warnDot : colors.hairlineStrong}
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Path d={STAR_PATH} />
          </Svg>
        )
      })}
    </View>
  )
}

const defaults: Selection = { values: ['all', 'all'], period: { kind: 'all' } }
const fields = [
  {
    label: 'Rating',
    options: [
      { label: 'Rating', value: 'all' },
      ...[5, 4, 3, 2, 1].map(n => ({
        value: String(n),
        label: n === 1 ? '1 star' : n + ' stars',
      })),
    ],
  },
  {
    label: 'Reply',
    options: [
      { label: 'Reply', value: 'all' },
      { label: 'Needs reply', value: 'pending' },
      { label: 'Replied', value: 'done' },
    ],
  },
]

export function ReviewsScreen({ navigation }: any) {
  const styles = useStyles()
  const { colors } = useTheme()
  const reducedMotion = useReducedMotion()
  const scrollHeader = useScrollHeader()

  const list = React.useRef<FlatList<Review | Heading>>(null)
  const resultRef = React.useRef<View>(null)
  const { width, fontScale } = useWindowDimensions()
  const compact = width / fontScale < 330
  const [selection, setSelection] = useState(defaults)
  const [expanded, setExpanded] = useState<string[]>([])
  const [rating, reply] = selection.values
  const apply = (next: Selection) => {
    setSelection(next)
    list.current?.scrollToOffset({ offset: 0, animated: false })
  }
  const [reviews, setReviews] = useState<Review[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [replyModal, setReplyModal] = useState<{
    visible: boolean
    reviewId: string
  } | null>(null)
  const [replyText, setReplyText] = useState('')
  const [replying, setReplying] = useState(false)

  const fetchReviews = useCallback(async () => {
    setLoadError(null)
    try {
      const res = await api.get('/reviews')
      setReviews(res.data?.reviews ?? [])
    } catch (err: any) {
      setLoadError(err?.message || err?.response?.data?.error?.message || 'Failed to load reviews.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchReviews()
  }, [fetchReviews])

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    fetchReviews()
  }, [fetchReviews])

  const submitReply = useCallback(async () => {
    if (!replyModal?.reviewId || !replyText.trim()) return
    try {
      setReplying(true)
      await api.patch(`/reviews/${replyModal.reviewId}/reply`, {
        responseText: replyText.trim(),
      })
      setReviews(prev =>
        prev.map(r =>
          r.id === replyModal.reviewId
            ? {
                ...r,
                replyBody: replyText.trim(),
                repliedAt: new Date().toISOString(),
              }
            : r,
        ),
      )
      setReplyModal(null)
      setReplyText('')
      AccessibilityInfo.announceForAccessibility('Reply sent')
      if (reply === 'pending') {
        list.current?.scrollToOffset({ offset: 0, animated: false })
        requestAnimationFrame(() => {
          if (resultRef.current) AccessibilityInfo.sendAccessibilityEvent(resultRef.current, 'focus')
        })
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || err?.response?.data?.error?.message || 'Failed to submit reply.')
    } finally {
      setReplying(false)
    }
  }, [replyModal, replyText, reply])

  const avgRating = reviews.length ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0

  const header = (
    <NavHeader
      title="Reviews"
      divider="onScroll"
      scrolled={scrollHeader.scrolled}
      onLeadingPress={() => navigation.goBack()}
    />
  )

  if (loading) {
    return (
      <Screen scroll={false} header={header}>
        <View style={styles.skeletonWrap}>
          <SkeletonCard variant="detail" accessibilityLabel="Loading reviews summary" />
          <SkeletonList rows={4} trailing={false} accessibilityLabel="Loading reviews" />
        </View>
      </Screen>
    )
  }

  const filtered = reviews
    .filter(
      item =>
        (rating === 'all' || String(item.rating) === rating) &&
        (reply === 'all' || (reply === 'done') === !!item.replyBody) &&
        matchesPeriod(selection.period, item.createdAt),
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  return (
    <Screen header={header}>
      {!!reviews.length && (
        <ActivityFilters
          fields={fields}
          selection={selection}
          dateLabel="Date"
          onClear={() => apply(defaults)}
          onApply={apply}
        />
      )}
      <FlatList
        ref={list}
        data={grouped(filtered, item => dateLabel(item.createdAt))}
        keyExtractor={item => item.id}
        onScroll={scrollHeader.onScroll}
        scrollEventThrottle={scrollHeader.scrollEventThrottle}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
        ListHeaderComponent={
          <>
            {loadError && (
              <EmptyState
                icon="star"
                title="Couldn’t load reviews"
                message={loadError}
                actionLabel="Try again"
                onActionPress={fetchReviews}
              />
            )}
            {!!reviews.length && (
              <Group>
                <View style={[styles.summary, compact && styles.stack]}>
                  <View style={styles.summaryLeft}>
                    <AppText variant="title" tabular>
                      {avgRating.toFixed(1)}
                    </AppText>
                    <StarRating rating={Math.round(avgRating)} size={18} />
                    <AppText variant="caption" tone="muted">
                      {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}
                    </AppText>
                  </View>
                  <View style={[styles.ratingBars, compact && styles.full]}>
                    {[5, 4, 3, 2, 1].map(star => {
                      const count = reviews.filter(r => r.rating === star).length
                      const pct = reviews.length > 0 ? (count / reviews.length) * 100 : 0
                      return (
                        <View key={star} style={styles.ratingBarRow}>
                          <AppText variant="caption" tone="muted" tabular style={styles.barLabel}>
                            {star}
                          </AppText>
                          <View style={styles.ratingBarTrack}>
                            <View style={[styles.ratingBarFill, { width: `${pct}%` as any }]} />
                          </View>
                          <AppText variant="caption" tone="muted" tabular style={styles.barCount}>
                            {count}
                          </AppText>
                        </View>
                      )
                    })}
                  </View>
                </View>

                <View ref={resultRef} accessible accessibilityLiveRegion="polite" style={styles.result}>
                  <AppText variant="caption" tone="muted">
                    {filtered.length} shown · Rating includes all reviews
                  </AppText>
                </View>
              </Group>
            )}
          </>
        }
        ListEmptyComponent={
          loadError ? null : reviews.length ? (
            <EmptyState
              icon="star"
              title="No matching reviews"
              message="Try a different filter."
              actionLabel="Clear all"
              onActionPress={() => apply(defaults)}
            />
          ) : (
            <EmptyState
              icon="star"
              title="No Reviews Yet"
              message="Reviews appear here after customers rate completed jobs."
            />
          )
        }
        renderItem={({ item }) =>
          'heading' in item ? (
            <GroupHeading item={item} />
          ) : (
            <View style={styles.reviewRow}>
              <View style={styles.reviewHeader}>
                <View style={styles.ratingLine}>
                  <View accessible accessibilityLabel={`${item.rating} out of 5 stars`} style={styles.score}>
                    <Icon name="star" size={16} color={colors.warnText} />
                    <AppText variant="navTitle" tabular>{item.rating}/5</AppText>
                  </View>
                  {!!item.jobType && (
                    <AppText variant="label" tone="muted">
                      {item.jobType}
                    </AppText>
                  )}
                </View>
                <AppText variant="caption" tone="muted">
                  {Number.isFinite(Date.parse(item.createdAt)) ? format(new Date(item.createdAt), 'h:mm a') : ''}
                </AppText>
              </View>
              {item.title ? (
                <AppText variant="bodyStrong" style={styles.reviewTitle}>
                  {item.title}
                </AppText>
              ) : null}
              {!!item.body && (
                <AppText variant="bodySm" style={styles.reviewBody}>
                  {item.body.length > 140 && !expanded.includes(item.id)
                    ? item.body.slice(0, 140) + '…'
                    : item.body}
                </AppText>
              )}
              {(!item.replyBody || (!!item.body && item.body.length > 140)) && (
                <View style={styles.reviewActions}>
                  {!!item.body && item.body.length > 140 && (
                    <Button
                      variant="text"
                      size="sm"
                      style={styles.action}
                      fullWidth={false}
                      wrapLabel
                      label={expanded.includes(item.id) ? 'Show less' : 'Show more'}
                      onPress={() =>
                        setExpanded(prev =>
                          prev.includes(item.id) ? prev.filter(id => id !== item.id) : [...prev, item.id],
                        )
                      }
                    />
                  )}
                  {!item.replyBody && (
                    <Button
                      label="Reply"
                      accessibilityLabel={'Reply to Review, ' + (item.title || dateLabel(item.createdAt))}
                      variant="text"
                      wrapLabel
                      size="sm"
                      style={styles.action}
                      fullWidth={false}
                      onPress={() => {
                        setReplyModal({ visible: true, reviewId: item.id })
                        setReplyText('')
                      }}
                    />
                  )}
                </View>
              )}
              {item.replyBody ? (
                <View style={styles.replyBox}>
                  <AppText variant="caption" weight="500" tone="accent">
                    Your Reply
                  </AppText>
                  <AppText variant="label" tone="muted">
                    {item.replyBody}
                  </AppText>
                </View>
              ) : null}
            </View>
          )
        }
      />
      {replyModal ? (
        <Modal
          visible={replyModal.visible}
          transparent
          animationType={reducedMotion ? 'none' : 'fade'}
          onRequestClose={() => setReplyModal(null)}
        >
          <KeyboardAvoidingView
            style={styles.modalOverlay}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <ScrollView
              keyboardShouldPersistTaps="handled"
              accessibilityViewIsModal
              onAccessibilityEscape={() => setReplyModal(null)}
              style={styles.modalSheet}
              contentContainerStyle={styles.modalContent}
            >
              <AppText variant="subtitle" accessibilityRole="header">
                Reply to Review
              </AppText>
              <TextField
                label="Your reply"
                placeholder="Thank you for your feedback..."
                multiline
                numberOfLines={4}
                value={replyText}
                onChangeText={setReplyText}
                autoFocus
              />
              <View style={styles.modalActions}>
                <View style={styles.modalBtn}>
                  <Button label="Cancel" variant="secondary" onPress={() => setReplyModal(null)} />
                </View>
                <View style={styles.modalBtn}>
                  <Button
                    label="Send Reply" wrapLabel
                    onPress={submitReply}
                    disabled={!replyText.trim() || replying}
                    loading={replying}
                  />
                </View>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </Modal>
      ) : null}
    </Screen>
  )
}

const useStyles = makeStyles(t => ({
  skeletonWrap: {
    paddingTop: t.space.m,
    gap: t.space.ml,
  },
  stars: {
    flexDirection: 'row',
    gap: 2,
  },
  action: { minWidth: 48, minHeight: 48 },
  score: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  stack: { flexDirection: 'column' },
  full: { flex: 0, width: '100%' },
  result: { paddingTop: t.space.s },
  ratingLine: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  summary: {
    flexDirection: 'row',
    gap: t.space.m,
    marginTop: t.space.s,
    paddingVertical: t.space.s,
  },
  summaryLeft: {
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: t.space.xs,
    minWidth: 92,
  },
  ratingBars: {
    flex: 1,
    justifyContent: 'center',
    gap: 6,
  },
  ratingBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.s,
  },
  barLabel: {
    minWidth: 14,
    textAlign: 'right',
  },
  ratingBarTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: t.colors.track,
    overflow: 'hidden',
  },
  ratingBarFill: {
    height: '100%',
    backgroundColor: t.colors.warnDot,
    borderRadius: 3,
  },
  barCount: {
    minWidth: 22,
    textAlign: 'right',
  },
  emptyWrap: {
    paddingTop: t.space.xl,
  },
  reviewRow: {
    borderWidth: 1, borderColor: t.colors.hairline, borderRadius: t.radius.card,
    padding: t.space.sm, marginVertical: t.space.xs,
    gap: t.space.xs,
  },
  reviewHeader: {
    gap: t.space.s,
    flexWrap: 'wrap',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reviewTitle: {
    marginTop: t.space.xs,
  },
  reviewBody: {
    marginTop: 2,
  },
  reviewActions: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.m },
  replyBox: {
    marginVertical: t.space.s,
    padding: t.space.sm,
    borderRadius: t.radius.control,
    backgroundColor: t.colors.fill,
    gap: 2,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    paddingHorizontal: t.space.m,
    paddingVertical: t.space.l,
  },
  modalSheet: {
    flexGrow: 0,
    maxHeight: '90%',
    backgroundColor: t.colors.bg,
    borderRadius: t.radius.panel,
    borderWidth: 1,
    borderColor: t.colors.hairline,
  },
  modalContent: {
    padding: t.space.m,
    gap: t.space.m,
  },
  modalActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: t.space.sm,
  },
  modalBtn: {
    flexGrow: 1,
    flexBasis: 134,
  },
}))
