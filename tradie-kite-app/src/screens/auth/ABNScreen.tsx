import { SectionIcon } from '../../components/shared/Group'
import React, { useState, useEffect, useRef } from 'react'
import {
  View,
  type TextInput,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Switch,
  useWindowDimensions,
  AccessibilityInfo,
} from 'react-native'
import {
  AppText,
  Button,
  NavHeader,
  ProgressSegments,
  Screen,
  ScreenFooter,
  makeStyles,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import { LegalAgreement } from './LegalAgreement'
import { FormField, useFormScroll } from '../../components/shared/FormField'
import { validateABN } from '../../utils/abn'
import { useAuthStore } from '../../store/auth.store'
import api, { ApiError } from '../../services/apiService'

function formatAbn(numbersOnly: string) {
  let formatted = ''
  if (numbersOnly.length > 0) formatted += numbersOnly.substring(0, 2)
  if (numbersOnly.length > 2) formatted += ' ' + numbersOnly.substring(2, 5)
  if (numbersOnly.length > 5) formatted += ' ' + numbersOnly.substring(5, 8)
  if (numbersOnly.length > 8) formatted += ' ' + numbersOnly.substring(8, 11)
  return formatted
}

export function ABNScreen({ route, navigation }: any) {
  const { tradeType } = route.params || { tradeType: 'OTHER' }
  const { submitOnboardingProfile, isLoading, firstName: sessionFirstName } = useAuthStore()
  const { width, fontScale } = useWindowDimensions()
  const stackNames = width / fontScale < 380
  const form = useFormScroll()
  const lastNameRef = useRef<TextInput>(null)
  const emailRef = useRef<TextInput>(null)
  const phoneRef = useRef<TextInput>(null)
  const abnRef = useRef<TextInput>(null)
  const businessRef = useRef<TextInput>(null)
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const markTouched = (field: string) => setTouched((prev) => ({ ...prev, [field]: true }))
  const { colors } = useTheme()
  const styles = useStyles()
  const scrollHeader = useScrollHeader()
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [abn, setAbn] = useState('')
  const [businessName, setBusinessName] = useState('')
  const [hasPublicLiability, setHasPublicLiability] = useState(false)
  /** Hard block (bad checksum). Soft ABR issues use abnWarning and do not disable submit. */
  const [abnError, setAbnError] = useState<string | undefined>(undefined)
  const [abnWarning, setAbnWarning] = useState<string | undefined>(undefined)
  const [isValidatingAbn, setIsValidatingAbn] = useState(false)

  // Legal Consents
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [privacyAccepted, setPrivacyAccepted] = useState(false)

  useEffect(() => {
    // /tradies/me is not a real route — prefill from onboarding status (+ session name).
    async function prefill() {
      try {
        if (sessionFirstName) setFirstName((current) => current || sessionFirstName)
        const status: any = await api.get('/onboarding/status').catch(() => null)
        const payload = status?.data ?? status
        const tradie = payload?.tradie
        if (tradie) {
          if (tradie.first_name) setFirstName(tradie.first_name)
          if (tradie.last_name) setLastName(tradie.last_name)
          if (tradie.business_name) setBusinessName(tradie.business_name)
        }
      } catch (err) {
        console.warn('Prefill error:', err)
      }
    }
    prefill()
  }, [sessionFirstName])

  const handleABNChange = async (text: string) => {
    const numbersOnly = text.replace(/\D/g, '').slice(0, 11)
    setAbn(formatAbn(numbersOnly))
    setAbnWarning(undefined)

    if (numbersOnly.length !== 11) {
      setAbnError(undefined)
      return
    }

    if (!validateABN(numbersOnly)) {
      setAbnError("This ABN doesn't look right. Check the 11 digits.")
      return
    }
    setAbnError(undefined)

    // Lookup is best-effort: ABNs that pass the weighted mod-89 checksum stay submittable if ABR is down.
    setIsValidatingAbn(true)
    try {
      const response = (await api.post('/onboarding/abn/validate', { abn: numbersOnly })) as any
      const res = response?.data ?? response
      if (res?.valid && res?.entity_name) {
        setBusinessName(res.entity_name)
        setAbnWarning(undefined)
      } else {
        setAbnWarning('ABN not found in the register. Enter the business name manually to continue.')
      }
    } catch (err: unknown) {
      const message = err instanceof ApiError || err instanceof Error ? err.message : 'Verification failed'
      if (/unavailable|503|ABR/i.test(message)) {
        setAbnWarning('ABR is offline. Enter the business name manually to continue.')
      } else {
        setAbnWarning(`${message}. Enter the business name manually to continue.`)
      }
    } finally {
      setIsValidatingAbn(false)
    }
  }

  const handleRegister = async () => {
    if (!firstName.trim() || !lastName.trim()) {
      Alert.alert('Details Required', 'Please enter your first and last name.')
      return
    }

    if (!email.trim() || !email.includes('@')) {
      Alert.alert('Invalid Email', 'Please enter a valid email address.')
      return
    }

    if (!phone.trim()) {
      Alert.alert('Phone Required', 'Please enter your mobile phone number.')
      return
    }

    const cleanAbn = abn.replace(/\s/g, '')
    if (cleanAbn.length !== 11 || !validateABN(cleanAbn)) {
      Alert.alert('Invalid ABN', 'Please provide a valid 11-digit Australian Business Number.')
      return
    }

    if (!businessName.trim()) {
      Alert.alert('Business Name Required', 'Please enter your business name.')
      return
    }

    if (!termsAccepted || !privacyAccepted) {
      Alert.alert('Consents Required', 'Open each Legal Agreement and tap I Accept to continue.')
      return
    }

    try {
      await submitOnboardingProfile({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        trade_type: tradeType,
        business_name: businessName.trim(),
        abn: cleanAbn,
        has_public_liability: hasPublicLiability,
      })
      navigation.navigate('DocumentUpload')
    } catch (err: any) {
      if (err instanceof ApiError && err.code?.endsWith('_VERSION_MISMATCH')) {
        setTermsAccepted(false)
        setPrivacyAccepted(false)
        Alert.alert('Agreements have changed', 'Update TradieKite and review the latest Terms and Privacy Policy to continue.')
        return
      }
      Alert.alert('Profile Activation Failed', err.message || 'Failed to complete profile registration.')
    }
  }

  const cleanAbn = abn.replace(/\s/g, '')
  const cleanAbnLength = cleanAbn.length
  const isAbnValid = cleanAbnLength === 11 && validateABN(cleanAbn) && !abnError
  const consentsAccepted = termsAccepted && privacyAccepted

  // Field border state (ADR-0034-A1): error on bad checksum, success once valid,
  // warning while the field is incomplete. Colour is always paired with the text below.
  const abnStatus: 'default' | 'success' | 'warning' | 'error' = abnError
    ? 'error'
    : isAbnValid
      ? 'success'
      : cleanAbnLength > 0
        ? 'warning'
        : 'default'
  const abnSuccessHint = isAbnValid && !abnWarning ? 'ABN looks valid.' : undefined
  const abnFieldHint = abnWarning ?? abnSuccessHint ?? (cleanAbnLength > 0 ? 'Enter all 11 digits.' : undefined)

  // Announce the ABN result politely when it settles, without changing any visible copy.
  const abnResult = abnError ?? abnWarning ?? (isAbnValid ? abnSuccessHint : undefined)
  useEffect(() => {
    if (abnResult && !isValidatingAbn) {
      AccessibilityInfo.announceForAccessibility(abnResult)
    }
  }, [abnResult, isValidatingAbn])

  const missingRequirements = [
    !firstName.trim() && 'First name',
    !lastName.trim() && 'Last name',
    !email.includes('@') && 'Email',
    !phone.trim() && 'Mobile number',
    !isAbnValid && 'Valid ABN',
    !businessName.trim() && 'Business name',
    !consentsAccepted && 'Accept Terms and Privacy',
  ].filter(Boolean) as string[]

  const isFormValid = missingRequirements.length === 0

  const handleBack = () => {
    if (navigation && navigation.canGoBack()) {
      navigation.goBack()
    } else if (navigation) {
      navigation.navigate('TradeType')
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.flex}
    >
      <Screen
        scroll
        onScroll={scrollHeader.onScroll}
        scrollEventThrottle={scrollHeader.scrollEventThrottle}
        scrollRef={form.scroll}
        contentStyle={width < 360 ? styles.narrow : undefined}
        header={
          <View>
            <NavHeader
              title="Activate Profile"
              leadingLabel="Go back"
              divider="onScroll"
              scrolled={scrollHeader.scrolled}
              onLeadingPress={handleBack}
            />
            <View style={styles.stepStrip}>
              <View style={styles.stepMeta}>
                <AppText variant="caption" weight="600" tone="muted">
                  Step 2 of 3
                </AppText>
                <AppText variant="caption" tone="subtle">
                  Business details
                </AppText>
              </View>
              <ProgressSegments
                items={['positive', 'positive', 'todo']}
                accessibilityLabel="Onboarding step 2 of 3"
              />
            </View>
          </View>
        }
        footer={
          <ScreenFooter divider>
            <Button
              label="Activate Profile"
              wrapLabel
              onPress={handleRegister}
              variant="primary"
              size="lg"
              fullWidth
              loading={isLoading}
              disabled={!isFormValid || isLoading}
            />
          </ScreenFooter>
        }
      >
        <View ref={form.content} collapsable={false} style={styles.scrollContent}>
          <AppText variant="bodySm" tone="muted">
            Enter your business details to verify your ABN and enable invoicing.
          </AppText>

          {/* Section 1: Personal details */}
          <View style={styles.section}>
            <SectionIcon name="user">
              <AppText variant="headline" weight="600" accessibilityRole="header">Personal details</AppText>
            </SectionIcon>
            <View style={styles.fields}>
              <View style={stackNames ? styles.stack : styles.row}>
                <View style={stackNames ? undefined : styles.flex}>
                  <FormField
                    form={form}
                    label="First Name"
                    placeholder="John"
                    value={firstName}
                    onChangeText={setFirstName}
                    autoComplete="given-name"
                    autoCapitalize="words"
                    onBlur={() => markTouched('firstName')}
                    error={touched.firstName && !firstName.trim() ? 'Enter your first name.' : undefined}
                    returnKeyType="next"
                    onSubmitEditing={() => lastNameRef.current?.focus()}
                  />
                </View>
                <View style={stackNames ? undefined : styles.flex}>
                  <FormField
                    form={form}
                    ref={lastNameRef}
                    label="Last Name"
                    placeholder="Smith"
                    value={lastName}
                    onChangeText={setLastName}
                    autoComplete="family-name"
                    autoCapitalize="words"
                    onBlur={() => markTouched('lastName')}
                    error={touched.lastName && !lastName.trim() ? 'Enter your last name.' : undefined}
                    returnKeyType="next"
                    onSubmitEditing={() => emailRef.current?.focus()}
                  />
                </View>
              </View>

              <FormField
                form={form}
                ref={emailRef}
                label="Email Address"
                placeholder="john@trade.com.au"
                value={email}
                onChangeText={setEmail}
                autoComplete="email"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                onBlur={() => markTouched('email')}
                error={touched.email && !email.includes('@') ? 'Enter your email address.' : undefined}
                returnKeyType="next"
                onSubmitEditing={() => phoneRef.current?.focus()}
              />

              <FormField
                form={form}
                ref={phoneRef}
                label="Mobile Number"
                placeholder="0412 345 678"
                value={phone}
                onChangeText={setPhone}
                autoComplete="tel"
                keyboardType="phone-pad"
                onBlur={() => markTouched('phone')}
                error={touched.phone && !phone.trim() ? 'Enter your mobile number.' : undefined}
                returnKeyType="next"
                onSubmitEditing={() => abnRef.current?.focus()}
              />
            </View>
          </View>

          {/* Section 2: Business & ABN */}
          <View style={styles.section}>
            <SectionIcon name="briefcase">
              <AppText variant="headline" weight="600" accessibilityRole="header">Business & ABN</AppText>
            </SectionIcon>
            <View style={styles.fields}>
              <FormField
                form={form}
                ref={abnRef}
                returnKeyType={isValidatingAbn ? 'done' : 'next'}
                onSubmitEditing={() => { if (!isValidatingAbn) businessRef.current?.focus() }}
                onBlur={() => markTouched('abn')}
                label="ABN (Australian Business Number)"
                placeholder="12 345 678 901"
                value={abn}
                onChangeText={handleABNChange}
                keyboardType="numeric"
                maxLength={14}
                status={abnStatus}
                error={abnError ?? (touched.abn && cleanAbnLength !== 11 ? 'Enter all 11 digits.' : undefined)}
                hint={abnFieldHint}
              />
              {isValidatingAbn ? (
                <AppText variant="micro" tone="muted" accessibilityRole="text">
                  Checking ABN with the business register…
                </AppText>
              ) : null}

              <FormField
                form={form}
                ref={businessRef}
                label="Business/Entity Name"
                placeholder="Smith Plumbing"
                returnKeyType="done"
                onBlur={() => markTouched('business')}
                error={touched.business && !businessName.trim() ? 'Enter your business name.' : undefined}
                value={businessName}
                onChangeText={setBusinessName}
                autoCapitalize="words"
                editable={!isValidatingAbn}
              />

              <View style={styles.switchContainer}>
                <View style={styles.switchBody}>
                  <AppText variant="label" weight="600">
                    Public Liability Insurance
                  </AppText>
                  <AppText variant="micro" tone="muted">
                    Do you hold current public liability insurance?
                  </AppText>
                </View>
                <Switch
                  value={hasPublicLiability}
                  onValueChange={setHasPublicLiability}
                  trackColor={{ false: colors.track, true: colors.accent }}
                  thumbColor={colors.knob}
                />
              </View>

              <View style={styles.infoBox}>
                <AppText variant="micro" tone="ctaTint">
                  We verify details directly with the Australian Business Register (ABR) to activate client invoicing and payments.
                </AppText>
              </View>
            </View>
          </View>

          {/* Section 3: Legal Consents */}
          <View style={styles.section}>
            <AppText variant="headline" weight="600" accessibilityRole="header">Legal Agreements</AppText>
            <View style={styles.fields}>
              <AppText variant="bodySm" tone="muted">
                Open each document and tap I Accept. This does not give permission to send your images for AI scanning.
              </AppText>
              <LegalAgreement page="terms" accepted={termsAccepted} onChange={setTermsAccepted} />
              <LegalAgreement page="privacy" accepted={privacyAccepted} onChange={setPrivacyAccepted} />
            </View>
          </View>
          {missingRequirements.length > 0 ? (
            <AppText variant="caption" tone="muted">
              Still needed: {missingRequirements.join(', ')}
            </AppText>
          ) : null}
        </View>
      </Screen>
    </KeyboardAvoidingView>
  )
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  stepStrip: {
    paddingHorizontal: t.size.screenPadding,
    paddingBottom: t.space.sm,
    backgroundColor: t.colors.bg,
    gap: t.space.xs,
  },
  stepMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: t.space.xs,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  scrollContent: {
    paddingTop: t.space.s,
    paddingBottom: t.space.xl,
    gap: t.space.m,
  },
  section: { gap: t.space.sm, borderRadius: t.radius.card, borderWidth: 1, borderColor: t.colors.hairline, padding: t.space.sm },
  narrow: { paddingHorizontal: t.space.m },
  fields: { gap: t.space.sm },
  row: { flexDirection: 'row', gap: t.space.sm },
  stack: { gap: t.space.m },
  switchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.space.m,
    paddingTop: t.space.xs,
  },
  switchBody: { flex: 1, gap: 2 },
  infoBox: {
    backgroundColor: t.colors.ctaTint,
    padding: t.space.sm,
    borderRadius: t.radius.control,
  },
}))
