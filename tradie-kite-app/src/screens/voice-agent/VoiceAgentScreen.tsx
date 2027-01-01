import { Group, SectionIcon } from '../../components/shared/Group'
import React, { useCallback, useEffect, useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, View } from 'react-native'
import {
  AppText,
  Banner,
  Button,
  EmptyState,
  NavHeader,
  Screen,
  ScreenFooter,
  SkeletonCard,
  SwitchRow,
  TextField,
  makeStyles,
  useScrollHeader,
} from '@tradiemate/ui-native'
import { useEntitlements } from '../../hooks/useEntitlements'
import { HomeIndicatorSpace } from '../../components/shared/HomeIndicatorSpace'
import api from '../../services/apiService'
import { trackEvent } from '../../services/analytics'

export function VoiceAgentScreen({ navigation }: any) {
  const { getEntitlement } = useEntitlements()
  const styles = useStyles()
  const scrollHeader = useScrollHeader()

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [saving, setSaving] = useState(false)
  const [isEnabled, setIsEnabled] = useState(false)
  const [callScript, setCallScript] = useState('')
  const [disclosureText, setDisclosureText] = useState('')

  const aiEnabled = getEntitlement('aiVoiceEnabled')

  const loadConfig = useCallback(async () => {
    setLoadError(false)
    try {
      const res = (await api.get('/voice-agent/config')) as any
      const cfg = res?.data
      setIsEnabled(cfg?.isEnabled ?? false)
      setCallScript(cfg?.callScript ?? '')
      setDisclosureText(cfg?.disclosureText ?? '')
    } catch {
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadConfig()
  }, [loadConfig])

  const save = async () => {
    if (!aiEnabled) {
      Alert.alert('Upgrade required', 'AI voice agent is a Team plan add-on.')
      return
    }
    setSaving(true)
    try {
      await api.put('/voice-agent/config', { isEnabled, callScript, disclosureText })
      trackEvent('voice_agent_config_saved')
      Alert.alert('Saved', 'Voice agent settings updated.')
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const header = (
    <NavHeader
      title="AI Voice Agent"
      divider="onScroll"
      scrolled={scrollHeader.scrolled}
      onLeadingPress={() => navigation?.goBack?.()}
    />
  )

  if (loading) {
    return (
      <Screen scroll={false} header={header} footer={<HomeIndicatorSpace />}>
        <View style={styles.skeletonWrap}>
          <SkeletonCard variant="detail" accessibilityLabel="Loading voice agent settings" />
          <SkeletonCard variant="detail" accessibilityLabel="Loading voice script fields" />
        </View>
      </Screen>
    )
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen
        scroll
        onScroll={scrollHeader.onScroll}
        scrollEventThrottle={scrollHeader.scrollEventThrottle}
        contentStyle={styles.content}
        header={header}
        footer={
          !loadError ? (
            <ScreenFooter divider>
              <Button
                label="Save settings"
                variant="primary"
                size="lg"
                onPress={save}
                loading={saving}
              />
            </ScreenFooter>
          ) : <HomeIndicatorSpace />
        }
      >
        {loadError ? (
          <View style={styles.emptyWrap}>
            <EmptyState
              icon="phone"
              title="Couldn’t load voice settings"
              message="Check your connection and try again."
              actionLabel="Try again"
              onActionPress={() => {
                setLoading(true)
                loadConfig()
              }}
            />
          </View>
        ) : (
          <>
            <AppText variant="bodySm" tone="muted">
              Answer missed customer calls automatically while you’re on the tools and capture job requests straight into TradieKite.
            </AppText>

            <View style={styles.section}>
              <SectionIcon name="phone">
                <AppText variant="headline" weight="600" accessibilityRole="header">Call handling</AppText>
              </SectionIcon>
              <Group spaced>
                <SwitchRow
                  title="Enable voice agent"
                  subtitle="Pick up unanswered calls with your script"
                  value={isEnabled}
                  onValueChange={setIsEnabled}
                  divider={false}
                />
                {!aiEnabled ? (
                  <Banner
                    tone="neutral"
                    title="Team plan add-on"
                    message="You can draft your script here. Upgrade to the Team plan to activate live call answering."
                  />
                ) : null}
              </Group>
            </View>

            <View style={styles.section}>
              <SectionIcon name="document">
                <AppText variant="headline" weight="600" accessibilityRole="header">Script & compliance</AppText>
              </SectionIcon>
              <Group spaced>
                <TextField
                  label="Call script"
                  placeholder="Greeting and intake questions..."
                  hint="Include your business name and what details to collect (suburb, job type, urgency)."
                  multiline
                  numberOfLines={4}
                  value={callScript}
                  onChangeText={setCallScript}
                  accessibilityLabel="Call script"
                />

                <TextField
                  label="Recording disclosure (ACMA)"
                  placeholder="Hi, this call may be recorded to help book your job..."
                  hint="Required under Australian telecommunications rules before recording a caller."
                  multiline
                  numberOfLines={3}
                  value={disclosureText}
                  onChangeText={setDisclosureText}
                  accessibilityLabel="Recording disclosure (ACMA)"
                />
              </Group>
            </View>
          </>
        )}
      </Screen>
    </KeyboardAvoidingView>
  )
}

const useStyles = makeStyles((t) => ({
  flex: {
    flex: 1,
  },
  skeletonWrap: {
    paddingTop: t.space.m,
    gap: t.space.m,
  },
  content: {
    paddingTop: t.space.m,
    paddingBottom: t.space.xxl,
    gap: t.space.m,
  },
  emptyWrap: {
    paddingTop: t.space.xl,
  },
  section: {
    gap: t.space.sm,
  },
  fields: {
    gap: t.space.m,
  },
}))
