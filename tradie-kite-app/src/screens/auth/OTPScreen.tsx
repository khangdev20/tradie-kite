import { Group, SectionIcon } from '../../components/shared/Group'
import React, { useEffect, useRef, useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, useWindowDimensions, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import {
  AppText,
  Button,
  NavHeader,
  OtpInput,
  Screen,
  makeStyles,
} from '@tradiemate/ui-native'
import { useAuthStore } from '../../store/auth.store'
import { ApiError } from '../../services/apiService'
import { continueOnboarding } from './authForm'
import { AuthMessage } from './AuthMessage'
import { useAuthGutter } from './useAuthGutter'

const resendCooldown = 30

export const OTPScreen = ({ route, navigation }: any) => {
  const { phone, mode = 'signIn' } = route.params as { phone: string; mode?: 'signIn' | 'attachPhone' }
  const attach = mode === 'attachPhone'
  const { t } = useTranslation('common')
  const styles = useStyles()
  const gutter = useAuthGutter()
  const { width, fontScale } = useWindowDimensions()
  const inlineResend = width / fontScale >= 360
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [resendAt, setResendAt] = useState(() => Date.now() + resendCooldown * 1000)
  const [remaining, setRemaining] = useState(resendCooldown)
  const input = useRef<TextInput>(null)
  const inProgress = useRef(false)
  const { verifyOtp, sendOtp, isLoading } = useAuthStore()

  useEffect(() => {
    const updateRemaining = () => {
      const seconds = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000))
      setRemaining(seconds)
      return seconds
    }
    if (updateRemaining() === 0) return
    const interval = setInterval(() => {
      if (updateRemaining() === 0) clearInterval(interval)
    }, 1000)
    return () => clearInterval(interval)
  }, [resendAt])

  async function verify(value: string) {
    if (value.length !== 6 || inProgress.current) return
    inProgress.current = true
    setError('')
    try {
      const result = await verifyOtp(phone, value)
      continueOnboarding(navigation, result.is_new_user)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'OTP_INVALID') {
        const exhausted = err.status === 429
        setError(t(exhausted ? 'auth.otpAttempts' : 'auth.otpInvalid'))
        setCode('')
        input.current?.focus()
      } else if (err instanceof ApiError && err.code === 'PHONE_EXISTS') {
        setError(t('auth.otpPhoneExists'))
        setCode('')
      } else if (err instanceof ApiError && err.code === 'SECURE_STORAGE_UNAVAILABLE') {
        setError(err.message)
      } else {
        setError(t('auth.otpVerifyFailed'))
      }
    } finally {
      inProgress.current = false
    }
  }

  async function resend() {
    if (remaining > 0 || inProgress.current) return
    inProgress.current = true
    setStatus('')
    setError('')
    try {
      await sendOtp(phone)
      setResendAt(Date.now() + resendCooldown * 1000)
      setCode('')
      setStatus(t('auth.otpSent'))
      input.current?.focus()
    } catch (err) {
      const wait = err instanceof ApiError ? err.retryAfter : undefined
      if (err instanceof ApiError && err.code === 'PHONE_EXISTS') {
        setError(t('auth.otpPhoneExists'))
      } else if (wait) {
        setResendAt(Date.now() + wait * 1000)
        setError(t('auth.otpWait', { count: wait }))
      } else {
        setError(t('auth.otpSendFailed'))
      }
    } finally {
      inProgress.current = false
    }
  }

  const displayPhone = phone.replace(/^\+614(\d{2})(\d{3})(\d{3})$/, '04$1 $2 $3')
  const resendLabel = t('auth.resend')
  const description = t(attach ? 'auth.otpAttachDescription' : 'auth.otpDescription', { phone: displayPhone })
  const phoneStart = description.indexOf(displayPhone)

  return (
    <Screen
      scroll={false}
      padded={false}
      header={
        <NavHeader
          title={t('auth.otpHeading')}
          leadingLabel={t('auth.back')}
          divider={false}
          onLeadingPress={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Login'))}
        />
      }
    >
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={[styles.content, gutter]} keyboardShouldPersistTaps="handled">
          <SectionIcon name="message">
            <AppText tone="muted" accessibilityLabel={description}>
              {phoneStart < 0 ? description : (
                <>
                  {description.slice(0, phoneStart).trimEnd() + '\n'}
                  <AppText variant="headline" tabular>{displayPhone}</AppText>
                  {description.slice(phoneStart + displayPhone.length)}
                </>
              )}
            </AppText>
          </SectionIcon>

          <Pressable
            onPress={() => input.current?.focus()}
            accessibilityRole="none"
            style={styles.otpContainer}
          >
            <OtpInput value={code} length={6} error={error || undefined} />
            <TextInput
              ref={input}
              style={styles.hiddenInput}
              accessibilityLabel={t('auth.otpLabel')}
              autoFocus
              keyboardType="number-pad"
              autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
              textContentType={Platform.OS === 'ios' ? 'oneTimeCode' : undefined}
              maxLength={6}
              value={code}
              onChangeText={(text) => {
                const next = text.replace(/\D/g, '').slice(0, 6)
                setCode(next)
                setError('')
                if (next.length === 6) verify(next)
              }}
              onSubmitEditing={() => verify(code)}
            />
          </Pressable>

          {status ? <AuthMessage message={status} tone="muted" /> : null}

          <Button
            label={t('auth.verify')}
            disabled={code.length !== 6}
            loading={isLoading && code.length === 6}
            onPress={() => verify(code)}
          />

          <Group tone="soft" style={inlineResend && styles.resendRow}>
            <View style={inlineResend && styles.flex}>
              {remaining > 0 ? (
                <AppText tone="muted" variant="label">{t('auth.resendCountdown', { count: remaining })}</AppText>
              ) : (
                <AuthMessage message={t('auth.resendAvailable')} tone="muted" />
              )}
            </View>
            <Button
              label={resendLabel}
              variant="text"
              fullWidth={!inlineResend}
              disabled={remaining > 0 || isLoading}
              onPress={resend}
            />
          </Group>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingTop: t.space.m, paddingBottom: t.space.l, gap: t.space.m },
  resendRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  otpContainer: { position: 'relative' },
  hiddenInput: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 64,
    opacity: 0.01,
  },
}))
