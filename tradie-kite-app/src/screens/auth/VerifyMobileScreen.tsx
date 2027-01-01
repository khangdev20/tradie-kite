import { Group, SectionIcon } from '../../components/shared/Group'
import React, { useRef, useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { AppText } from '@tradiemate/ui-native'
import { Button } from '@tradiemate/ui-native'
import { PhoneField } from '@tradiemate/ui-native'
import { ApiError } from '../../services/apiService'
import { useAuthStore } from '../../store/auth.store'
import { makeStyles } from '@tradiemate/ui-native'
import { AuthMessage } from './AuthMessage'
import { isOffline, isValidMobile, normaliseMobileInput, toE164 } from './authForm'
import { useAuthGutter } from './useAuthGutter'

/** Resumes email sign-up when onboarding is still PHONE_PENDING (ADR-0020 §2.2). */
export const VerifyMobileScreen = ({ navigation }: any) => {
  const { t } = useTranslation('common')
  const styles = useStyles()
  const gutter = useAuthGutter()
  const { sendOtp, isLoading, logout } = useAuthStore()
  const [phone, setPhone] = useState('')
  const [error, setError] = useState('')
  const input = useRef<TextInput>(null)

  async function continueWithPhone() {
    const digits = normaliseMobileInput(phone)
    if (!isValidMobile(digits)) {
      setError(t('auth.mobileInvalid'))
      input.current?.focus()
      return
    }
    setError('')
    try {
      const number = toE164(digits)
      await sendOtp(number)
      navigation.navigate('OTP', { phone: number, mode: 'attachPhone' })
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PHONE_EXISTS') {
        setError(t('auth.phoneExists'))
      } else if (err instanceof ApiError && err.code === 'RATE_LIMITED' && err.retryAfter) {
        setError(t('auth.otpWait', { count: err.retryAfter }))
      } else if (isOffline(err)) {
        setError(t('auth.offline'))
      } else {
        setError(t('auth.otpSendFailed'))
      }
      input.current?.focus()
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
        <ScrollView contentContainerStyle={[styles.content, gutter]} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <SectionIcon name="phone">
              <AppText variant="heading" accessibilityRole="header">{t('auth.verifyMobileHeading')}</AppText>
            </SectionIcon>
            <AppText tone="muted">{t('auth.verifyMobileDescription')}</AppText>
          </View>
          <Group spaced>
            <PhoneField
              ref={input}
              label={t('auth.phoneLabel')}
              accessibilityLabel={t('auth.phoneAccessibleLabel')}
              value={phone}
              onChangeText={(text) => {
                setPhone(normaliseMobileInput(text))
                setError('')
              }}
              onSubmitEditing={() => {
                continueWithPhone()
              }}
              autoFocus
            />
            {error ? <AuthMessage message={error} /> : null}
            <Button
              label={t('auth.textMeCode')}
              loading={isLoading}
              onPress={() => {
                continueWithPhone()
              }}
            />
          </Group>
          <Button
            label={t('auth.useAnotherAccount')}
            variant="text"
            onPress={async () => {
              await logout()
              navigation.navigate('Login')
            }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const useStyles = makeStyles((theme) => ({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  content: { flexGrow: 1, paddingVertical: theme.space.ml, gap: theme.space.m },
  header: { gap: theme.space.s },
}))
