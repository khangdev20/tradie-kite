import { Group } from '../../components/shared/Group'
import React, { useCallback, useEffect, useState } from 'react'
import { RefreshControl, useWindowDimensions, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import {
  AppText,
  Icon,
  Banner,
  Button,
  ListGroup,
  ListRow,
  NavHeader,
  ProgressSegments,
  Screen,
  ScreenFooter,
  SkeletonCard,
  SkeletonList,
  StatusText,
  makeStyles,
  useTheme,
} from '@tradiemate/ui-native'
import api from '../../services/apiService'
import {
  buildReadinessChecklist,
  type OnboardingStatusPayload,
  type ReadinessItem,
  type TradeDocumentPayload,
} from '../../utils/readiness'

type Props = NativeStackScreenProps<ProfileStackParamList, 'Readiness'>

export function ReadinessScreen({ navigation }: Props) {
  const styles = useStyles()
  const { width, fontScale } = useWindowDimensions()
  const stacked = width / fontScale < 400
  const { colors } = useTheme()
  const [items, setItems] = useState<ReadinessItem[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadReadiness = useCallback(async () => {
    try {
      setError(null)
      const [statusRes, docsRes] = await Promise.all([
        api.get('/onboarding/status') as Promise<{ data?: OnboardingStatusPayload }>,
        api.get('/documents') as Promise<{ data?: { documents?: TradeDocumentPayload[] } }>,
      ])
      const onboarding = statusRes?.data ?? null
      const docs = docsRes?.data?.documents ?? []
      setItems(buildReadinessChecklist(onboarding, docs))
    } catch (err: any) {
      setError(err?.message || 'Unable to load readiness checklist.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadReadiness()
  }, [loadReadiness])

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    loadReadiness()
  }, [loadReadiness])

  const readyCount = items.filter((item) => item.state === 'positive').length
  const totalCount = items.length
  const readyText = totalCount > 0 ? `${readyCount} of ${totalCount} ready` : 'Checking status'
  const progress = items.map((item) => item.state)

  const urgentItem =
    items.find((item) => item.state === 'danger') ??
    items.find((item) => item.state === 'todo' && item.route === 'Documents') ??
    items.find((item) => item.state === 'warning' && item.route === 'Documents')

  const header = <NavHeader title="Ready for jobs" onLeadingPress={navigation.goBack} />

  if (loading) {
    return (
      <Screen scroll={false} header={header}>
        <View style={styles.skeletonWrap}>
          <SkeletonCard variant="detail" accessibilityLabel="Loading readiness checklist" />
          <SkeletonList rows={4} trailing={false} accessibilityLabel="Loading checklist items" />
        </View>
      </Screen>
    )
  }

  return (
    <Screen
      scroll
      contentStyle={styles.content}
      header={header}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
      }
      footer={
        <ScreenFooter divider>
          {urgentItem ? (
            <Button
              label={`Upload ${urgentItem.name.toLowerCase()}`}
              onPress={() => navigation.navigate('Documents')}
            />
          ) : (
            <Button
              label="Manage payouts"
              variant="secondary"
              onPress={() => navigation.navigate('PayoutSetup')}
            />
          )}
        </ScreenFooter>
      }
    >
      {error ? (
        <Banner tone="danger" title={error} onPress={loadReadiness} accessibilityHint="Tap to retry" />
      ) : null}

      {items.length > 0 ? (
        <>
          <View style={styles.checklist}>
            <AppText variant="label" tone="muted">
              Your checklist
            </AppText>
            <AppText variant="heading" importantForAccessibility="no" accessibilityElementsHidden>
              {readyText}
            </AppText>
            <ProgressSegments items={progress} accessibilityLabel={readyText} />
            {urgentItem ? (
              <AppText variant="label" tone={urgentItem.state === 'danger' ? 'danger' : 'muted'}>
                {urgentItem.state === 'danger'
                  ? `Renew your ${urgentItem.name.toLowerCase()} to stay ready for jobs.`
                  : `Upload your ${urgentItem.name.toLowerCase()} to complete your profile.`}
              </AppText>
            ) : (
              <AppText variant="label" tone="muted">
                All required trade checks are up to date.
              </AppText>
            )}
          </View>

          <Group flush style={styles.rows}>
            <ListGroup>
              {items.map((item, index) => (
                <ListRow
                  key={item.key}
                  title={item.name}
                leading={<Icon name={item.state === 'positive' ? 'checkCircle' : 'document'} size={21}
                  color={item.state === 'positive' ? colors.positiveDot : colors.accentText} />}
                  subtitle={stacked ? [item.status, item.detail].filter(Boolean).join(' · ') : item.detail}
                  accessibilityLabel={[item.name, item.status, item.detail].filter(Boolean).join(', ')}
                  trailing={stacked ? undefined :
                    <StatusText
                      label={item.status}
                      tone={item.state === 'todo' ? 'neutral' : item.state}
                    />
                  }
                  divider={index < items.length - 1}
                  onPress={item.route ? () => navigation.navigate(item.route!) : undefined}
                />
              ))}
            </ListGroup>
          </Group>
        </>
      ) : null}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  rows: { paddingHorizontal: t.space.sm },
  skeletonWrap: {
    paddingTop: t.space.m,
    gap: t.space.ml,
  },
  content: {
    gap: t.space.m,
    paddingVertical: t.space.ml,
  },
  checklist: {
    padding: t.space.m, borderRadius: t.radius.card, backgroundColor: t.colors.ctaTint,
    gap: t.space.s,
  },
}))
