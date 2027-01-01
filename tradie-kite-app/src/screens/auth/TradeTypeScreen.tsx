import React, { useState } from 'react'
import { Pressable, View } from 'react-native'
import {
  AppText,
  Button,
  CheckCircle,
  ProgressSegments,
  Screen,
  ScreenFooter,
  makeStyles,
  useScrollHeader,
} from '@tradiemate/ui-native'
import { useAuthStore } from '../../store/auth.store'

interface TradeOption {
  id: string
  label: string
  subtitle: string
}

const TRADES: TradeOption[] = [
  { id: 'PLUMBER', label: 'Plumber', subtitle: 'Pipes, hot water & gas' },
  { id: 'ELECTRICIAN', label: 'Electrician', subtitle: 'Wiring & switchboards' },
  { id: 'CARPENTER', label: 'Carpenter', subtitle: 'Framing, decks & fit-outs' },
  { id: 'HVAC', label: 'HVAC', subtitle: 'Air con & ventilation' },
  { id: 'PAINTER', label: 'Painter', subtitle: 'Interior & exterior' },
  { id: 'TILER', label: 'Tiler', subtitle: 'Bathrooms & floors' },
  { id: 'ROOFER', label: 'Roofer', subtitle: 'Roof repairs & gutters' },
  { id: 'OTHER', label: 'Other trade', subtitle: 'General & specialist' },
]

export const TradeTypeScreen = ({ navigation }: any) => {
  const styles = useStyles()
  const scrollHeader = useScrollHeader()
  const [selectedTrade, setSelectedTrade] = useState<string | null>(null)
  const { logout, isLoading } = useAuthStore()

  const handleContinue = () => {
    if (!selectedTrade) return
    navigation.navigate('ABN', { tradeType: selectedTrade })
  }

  return (
    <Screen
      insetTop
      scroll
      onScroll={scrollHeader.onScroll}
      scrollEventThrottle={scrollHeader.scrollEventThrottle}
      contentStyle={styles.content}
      header={
        <View style={[styles.stepHeader, scrollHeader.scrolled && styles.stepHeaderScrolled]}>
          <View style={styles.stepMeta}>
            <AppText variant="caption" weight="600" tone="muted">
              Step 1 of 3
            </AppText>
            <AppText variant="caption" tone="subtle">
              Choose your trade
            </AppText>
          </View>
          <ProgressSegments
            items={['positive', 'todo', 'todo']}
            accessibilityLabel="Onboarding step 1 of 3"
          />
        </View>
      }
      footer={
        <ScreenFooter divider>
          <Button
            label="Continue"
            wrapLabel
            variant="primary"
            size="lg"
            loading={isLoading}
            disabled={!selectedTrade || isLoading}
            onPress={handleContinue}
          />
          <Button
            label="Sign out"
            wrapLabel
            variant="text"
            size="sm"
            onPress={logout}
          />
        </ScreenFooter>
      }
    >
      <View style={styles.heading}>
        <AppText variant="title" accessibilityRole="header">
          What’s your trade?
        </AppText>
        <AppText variant="body" tone="muted">
          We’ll tailor your job templates, licences, and invoices to match your work.
        </AppText>
      </View>

      <View accessibilityRole="radiogroup" accessibilityLabel="Trade type" style={styles.list}>
        {TRADES.map((item) => {
          const selected = selectedTrade === item.id
          return (
            <Pressable
              key={item.id}
              accessibilityRole="radio"
              accessibilityLabel={`${item.label}, ${item.subtitle}`}
              accessibilityState={{ selected, checked: selected }}
              onPress={() => setSelectedTrade(item.id)}
              style={({ pressed }) => [styles.trade, pressed && styles.pressed]}
            >
              <CheckCircle checked={selected} />
              <View style={styles.description}>
                <AppText variant="bodyStrong" tone={selected ? 'accent' : 'default'}>
                  {item.label}
                </AppText>
                <AppText variant="label" tone="muted">{item.subtitle}</AppText>
              </View>
            </Pressable>
          )
        })}
      </View>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  stepHeader: {
    paddingHorizontal: t.size.screenPadding,
    paddingTop: t.space.m,
    paddingBottom: t.space.sm,
    backgroundColor: t.colors.bg,
    gap: t.space.xs,
  },
  stepHeaderScrolled: {
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairline,
  },
  stepMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: t.space.xs,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  content: {
    paddingTop: t.space.m,
    paddingBottom: t.space.xl,
    gap: t.space.ml,
  },
  heading: {
    gap: t.space.xs,
  },
  list: { borderWidth: 1, borderColor: t.colors.hairline, borderRadius: t.radius.card, paddingHorizontal: t.space.sm },
  trade: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    minHeight: 56,
    paddingVertical: t.space.sm,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairline,
  },
  description: { flex: 1, gap: t.space.xxs },
  pressed: {
    opacity: 0.78,
  },
}))
