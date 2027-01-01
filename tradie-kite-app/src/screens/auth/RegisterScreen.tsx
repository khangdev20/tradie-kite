import { Group } from '../../components/shared/Group'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { BackHandler, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, TextInput, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { AppText, Button, NavHeader, ProgressSegments, makeStyles } from '@tradiemate/ui-native'
import { FormField, useFormScroll } from '../../components/shared/FormField'
import { AppConfig } from '../../constants/config'
import { ApiError } from '../../services/apiService'
import { useAuthStore } from '../../store/auth.store'
import { AuthMessage } from './AuthMessage'
import { isOffline, isValidEmail, isValidMobile, normaliseMobileInput, toE164, waitMinutes } from './authForm'
import { PasswordLevel, isPasswordLevel } from './PasswordLevel'
import { useAuthGutter } from './useAuthGutter'

type Step = 1 | 2 | 3
const STEPS = 3

export const RegisterScreen = ({ navigation }: any) => {
  const { t } = useTranslation('common')
  const styles = useStyles()
  const gutter = useAuthGutter()
  const form = useFormScroll()
  const { bottom } = useSafeAreaInsets()
  const { registerWithEmail, sendOtp, isLoading } = useAuthStore()
  const [step, setStep] = useState<Step>(1)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<{ name?: string; email?: string; phone?: string; password?: string }>({})
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  // Once the account exists (step 3 done), going back and forward again only sends a code; it never registers twice.
  const registered = useRef(false)
  const nameRef = useRef<TextInput>(null)
  const emailRef = useRef<TextInput>(null)
  const phoneRef = useRef<TextInput>(null)
  const passwordRef = useRef<TextInput>(null)

  const goBackToSignIn = useCallback(() => {
    if (navigation.canGoBack()) navigation.goBack()
    else navigation.navigate('Login')
  }, [navigation])

  const goToStep = useCallback((next: Step, focus?: React.RefObject<TextInput | null>) => {
    setStep(next)
    setMessage('')
    requestAnimationFrame(() => {
      form.scroll.current?.scrollTo({ y: 0, animated: false })
      focus?.current?.focus()
    })
  }, [form])

  const back = useCallback(() => {
    if (step === 1) goBackToSignIn()
    else {
      setErrors({})
      goToStep((step - 1) as Step)
    }
  }, [step, goBackToSignIn, goToStep])

  // Back goes up one step without losing the entries: hardware back and the iOS swipe both follow it.
  useEffect(() => {
    navigation.setOptions?.({ gestureEnabled: step === 1 })
    if (step === 1) return
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      back()
      return true
    })
    return () => subscription.remove()
  }, [step, back, navigation])

  const failedOnServer = (err: unknown) => {
    if (err instanceof ApiError && err.code === 'EMAIL_EXISTS') {
      setErrors({ email: t('auth.emailExists') })
      goToStep(1, emailRef)
    } else if (err instanceof ApiError && (err.code === 'PHONE_EXISTS' || err.code === 'INVALID_PHONE_NUMBER')) {
      setErrors({ phone: t(err.code === 'PHONE_EXISTS' ? 'auth.phoneExists' : 'auth.mobileInvalid') })
      goToStep(2, phoneRef)
    } else if (err instanceof ApiError && err.code === 'WEAK_PASSWORD') {
      setErrors({ password: t('auth.weakPassword') })
      passwordRef.current?.focus()
    } else if (isOffline(err)) {
      setMessage(t('auth.offline'))
    } else if (err instanceof ApiError && err.code === 'RATE_LIMITED') {
      setMessage(err.retryAfter ? t('auth.tooManyTries', { count: waitMinutes(err.retryAfter) }) : t('auth.rateLimited'))
    } else if (registered.current) {
      setMessage(t('auth.otpSendFailed'))
    } else {
      setMessage(t('auth.registerFailed'))
    }
  }

  const next = async () => {
    if (pending || isLoading) return
    setErrors({})
    setMessage('')
    if (step === 1) {
      if (!name.trim()) {
        setErrors({ name: t('auth.nameInvalid') })
        nameRef.current?.focus()
      } else if (!isValidEmail(email)) {
        setErrors({ email: t('auth.emailInvalid') })
        emailRef.current?.focus()
      } else goToStep(2, phoneRef)
      return
    }
    if (step === 2) {
      if (!isValidMobile(phone)) {
        setErrors({ phone: t('auth.mobileInvalid') })
        phoneRef.current?.focus()
      } else goToStep(3, passwordRef)
      return
    }
    if (!isPasswordLevel(password, email)) {
      setErrors({ password: t('auth.passwordRulesIncomplete') })
      passwordRef.current?.focus()
      return
    }
    setPending(true)
    try {
      const number = toE164(phone)
      if (!registered.current) {
        await registerWithEmail({ name: name.trim(), email: email.trim(), phone: number, password })
        registered.current = true
      }
      // The session now exists, so this asks the API to attach the number instead of signing in.
      await sendOtp(number)
      navigation.navigate('OTP', { phone: number, mode: 'attachPhone' })
    } catch (err) {
      failedOnServer(err)
    } finally {
      setPending(false)
    }
  }

  const openLegal = (page: 'terms' | 'privacy') => {
    Linking.openURL(`${AppConfig.webUrl}/${page}`).catch(() => {})
  }

  const heading = [t('auth.setupHeading'), t('auth.mobileHeading'), t('auth.passwordHeading')][step - 1]
  const description = [t('auth.setupDescription'), t('auth.mobileDescription'), t('auth.passwordDescription')][step - 1]
  const last = step === STEPS

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
      <SafeAreaView style={styles.container} edges={['left', 'right']}>
        <NavHeader title={heading} leadingLabel={t('auth.back')} onLeadingPress={back} divider={false} />
        <ScrollView ref={form.scroll} contentContainerStyle={styles.grow} keyboardShouldPersistTaps="handled">
          <View ref={form.content} collapsable={false} style={[styles.content, gutter, { paddingBottom: Math.max(16, bottom) }]}>
            <View style={styles.step}>
              <AppText variant="caption" weight="600" tone="muted" accessibilityElementsHidden importantForAccessibility="no">
                {t('auth.stepOf', { current: step, total: STEPS })}
              </AppText>
              <ProgressSegments
                items={[1, 2, 3].map((n) => n <= step ? 'positive' : 'todo')}
                accessibilityLabel={t('auth.stepOf', { current: step, total: STEPS })}
              />
            </View>
            <Group spaced>
              <AppText variant="bodySm" tone="muted">{description}</AppText>

              {step === 1 ? (
                <>
                  <FormField
                    form={form}
                    ref={nameRef}
                    label={t('auth.nameLabel')}
                    placeholder={t('auth.namePlaceholder')}
                    autoFocus
                    autoComplete="name"
                    textContentType="name"
                    autoCapitalize="words"
                    value={name}
                    error={errors.name}
                    returnKeyType="next"
                    onChangeText={(text) => { setName(text); setErrors((e) => ({ ...e, name: undefined })) }}
                    onSubmitEditing={() => emailRef.current?.focus()}
                  />
                  <FormField
                    form={form}
                    ref={emailRef}
                    label={t('auth.emailLabel')}
                    placeholder={t('auth.registerEmailExample')}
                    keyboardType="email-address"
                    inputMode="email"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    textContentType="emailAddress"
                    value={email}
                    error={errors.email}
                    returnKeyType="next"
                    onChangeText={(text) => { setEmail(text); setErrors((e) => ({ ...e, email: undefined })) }}
                    onSubmitEditing={next}
                  />
                </>
              ) : null}

              {step === 2 ? (
                <FormField
                  form={form}
                  phone
                  ref={phoneRef}
                  label={t('auth.phoneLabel')}
                  accessibilityLabel={t('auth.phoneAccessibleLabel')}
                  placeholder="412 345 678"
                  autoComplete="tel-national"
                  textContentType="telephoneNumber"
                  value={phone}
                  error={errors.phone}
                  returnKeyType="next"
                  onChangeText={(text) => { setPhone(normaliseMobileInput(text)); setErrors({}) }}
                  onSubmitEditing={next}
                />
              ) : null}

              {last ? (
                <>
                  <FormField
                    form={form}
                    ref={passwordRef}
                    label={t('auth.passwordLabel')}
                    placeholder={t('auth.ruleLength')}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="new-password"
                    textContentType="newPassword"
                    value={password}
                    error={errors.password}
                    returnKeyType="go"
                    onChangeText={(text) => { setPassword(text); setErrors({}) }}
                    onSubmitEditing={next}
                    trailing={
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t(showPassword ? 'auth.hidePassword' : 'auth.showPassword')}
                        onPress={() => setShowPassword((value) => !value)}
                        style={styles.reveal}
                      >
                        <AppText variant="label" weight="500" tone="muted">
                          {t(showPassword ? 'auth.hide' : 'auth.show')}
                        </AppText>
                      </Pressable>
                    }
                  />
                  <PasswordLevel password={password} email={email} />
                </>
              ) : null}

            </Group>
            {message ? <AuthMessage message={message} /> : null}

            <View style={styles.actions}>
              <Button
                label={last ? t('auth.createAccount') : t('auth.continue')}
                wrapLabel
                loading={pending}
                onPress={next}
              />
              {last ? (
                <View style={styles.legal}>
                  <AppText variant="caption" tone="muted" align="center">{t('auth.registerTerms')}</AppText>
                  <View style={styles.legalLinks}>
                    <Button label={t('auth.terms')} variant="text" size="sm" wrapLabel role="link" onPress={() => openLegal('terms')} />
                    <Button label={t('auth.privacy')} variant="text" size="sm" wrapLabel role="link" onPress={() => openLegal('privacy')} />
                  </View>
                </View>
              ) : (
                <View style={styles.legalLinks}>
                  <AppText variant="label" tone="muted">{t('auth.haveAccount')}</AppText>
                  <Button label={t('auth.signIn')} variant="text" size="sm" wrapLabel role="link" onPress={goBackToSignIn} />
                </View>
              )}
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  )
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.bg },
  content: { flexGrow: 1, paddingTop: t.space.sm, gap: t.space.m },
  grow: { flexGrow: 1 },
  step: { gap: t.space.xs },
  reveal: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  actions: { marginTop: 'auto', gap: t.space.sm, paddingTop: t.space.xs },
  legal: { gap: t.space.xs, alignItems: 'center' },
  legalLinks: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: t.space.m },
}))
