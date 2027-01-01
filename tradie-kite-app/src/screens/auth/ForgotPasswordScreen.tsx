import { Group } from '../../components/shared/Group'
import React, { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, findNodeHandle, KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { AppText } from '@tradiemate/ui-native'
import { Button } from '@tradiemate/ui-native'
import { Icon } from '@tradiemate/ui-native'
import { NavHeader } from '@tradiemate/ui-native'
import { TextField } from '@tradiemate/ui-native'
import { ApiError } from '../../services/apiService'
import { useAuthStore } from '../../store/auth.store'
import { makeStyles, useTheme } from '@tradiemate/ui-native'
import { AuthMessage } from './AuthMessage'
import { isOffline, isValidEmail, waitMinutes } from './authForm'
import { useAuthGutter } from './useAuthGutter'

const resendCooldown = 30

const clock = (seconds: number) => `0:${String(seconds).padStart(2, '0')}`

export const ForgotPasswordScreen = ({ navigation }: any) => {
  const { t } = useTranslation('common')
  const styles = useStyles()
  const gutter = useAuthGutter()
  const { colors } = useTheme()
  const { forgotPassword, isLoading } = useAuthStore()
  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState('')
  const [message, setMessage] = useState('')
  const [status, setStatus] = useState('')
  const [sent, setSent] = useState(false)
  const [resendAt, setResendAt] = useState(0)
  const [remaining, setRemaining] = useState(0)
  const emailRef = useRef<TextInput>(null)
  const heading = useRef<View>(null)
  const inProgress = useRef(false)

  useEffect(() => {
    if (!resendAt) return
    const update = () => {
      const seconds = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000))
      setRemaining(seconds)
      return seconds
    }
    if (update() === 0) return
    const interval = setInterval(() => {
      if (update() === 0) clearInterval(interval)
    }, 1000)
    return () => clearInterval(interval)
  }, [resendAt])

  // Move the screen reader to "Check your inbox" once it appears.
  useEffect(() => {
    if (!sent) return
    const handle = heading.current ? findNodeHandle(heading.current) : null
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle)
  }, [sent])

  const backToSignIn = () => navigation.navigate('Login')

  async function send(again = false) {
    if (inProgress.current) return
    setMessage('')
    setStatus('')
    setEmailError('')
    if (!isValidEmail(email)) {
      setEmailError(t('auth.emailInvalid'))
      emailRef.current?.focus()
      return
    }
    inProgress.current = true
    try {
      await forgotPassword(email)
      setResendAt(Date.now() + resendCooldown * 1000)
      setRemaining(resendCooldown)
      setSent(true)
      if (again) setStatus(t('auth.resetLinkSent'))
    } catch (err) {
      if (isOffline(err)) setMessage(t('auth.offline'))
      else if (err instanceof ApiError && err.code === 'RATE_LIMITED') {
        setMessage(err.retryAfter ? t('auth.tooManyTries', { count: waitMinutes(err.retryAfter) }) : t('auth.rateLimited'))
        if (err.retryAfter) setResendAt(Date.now() + err.retryAfter * 1000)
      } else setMessage(t('auth.resetSendFailed'))
    } finally {
      inProgress.current = false
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right', 'bottom']}>
      <NavHeader
        title={t('auth.forgotStep')}
        divider={false}
        leadingLabel={sent ? t('auth.differentEmail') : t('auth.back')}
        onLeadingPress={() => {
          if (sent) {
            setSent(false)
            setMessage('')
            setStatus('')
          } else if (navigation.canGoBack()) navigation.goBack()
          else backToSignIn()
        }}
      />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
        <ScrollView contentContainerStyle={[styles.content, gutter]} keyboardShouldPersistTaps="handled">
          {sent ? (
            <>
              <View style={styles.mail} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Icon name="mail" size={32} color={colors.accentText} />
              </View>
              <Group spaced>
                <View style={styles.header}>
                  <View ref={heading} accessible accessibilityRole="header">
                    <AppText variant="heading">{t('auth.inboxHeading')}</AppText>
                  </View>
                  <AppText tone="muted">{t('auth.inboxDescription', { email: email.trim() })}</AppText>
                </View>
                {message ? <AuthMessage message={message} /> : null}
                {status ? <AuthMessage message={status} tone="muted" /> : null}
              </Group>
              <View style={styles.actions}>
                <Button label={t('auth.backToSignIn')} onPress={backToSignIn} />
                <Button
                  label={remaining > 0 ? t('auth.sendAgainIn', { time: clock(remaining) }) : t('auth.sendAgain')}
                  variant="text"
                  size="sm"
                  disabled={remaining > 0 || isLoading}
                  loading={isLoading}
                  style={styles.again}
                  onPress={() => send(true)}
                />
              </View>
            </>
          ) : (
            <>
              <View style={styles.header}>
                <AppText variant="heading" accessibilityRole="header">{t('auth.forgotHeading')}</AppText>
                <AppText tone="muted">{t('auth.forgotDescription')}</AppText>
              </View>
              <Group spaced>
                <TextField
                  ref={emailRef}
                  label={t('auth.emailLabel')}
                  placeholder={t('auth.emailPlaceholder')}
                  autoFocus
                  keyboardType="email-address"
                  inputMode="email"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  textContentType="emailAddress"
                  value={email}
                  error={emailError}
                  returnKeyType="send"
                  onChangeText={(text) => { setEmail(text); setEmailError(''); setMessage('') }}
                  onSubmitEditing={() => send()}
                />
                {message ? <AuthMessage message={message} /> : null}
                <Button label={t('auth.sendResetLink')} loading={isLoading} onPress={() => send()} />
              </Group>
              <Group tone="tint">
                <View style={styles.lost}>
                  <AppText variant="caption" tone="muted" align="center">{t('auth.lostAccess')}</AppText>
                  <Button
                    label={t('auth.signInMobile')}
                    variant="text"
                    size="sm"
                    role="link"
                    onPress={() => navigation.navigate('Login', { tab: 'mobile' })}
                  />
                </View>
              </Group>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.bg },
  content: { flexGrow: 1, paddingBottom: t.space.l, paddingTop: t.space.s, gap: t.space.m },
  header: { gap: t.space.s, marginVertical: t.space.s },
  mail: { alignSelf: 'flex-start', marginTop: t.space.sm },
  actions: { marginTop: 'auto', gap: t.space.sm, paddingTop: t.space.m },
  again: { alignSelf: 'center', minWidth: t.size.touch },
  lost: { alignItems: 'center', gap: t.space.xxs },
}))
