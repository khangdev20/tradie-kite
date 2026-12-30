import React, { useState, useEffect, useRef } from 'react'
import {
  View,
  ScrollView,
  type TextInput,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Switch,
  Pressable,
  Modal,
  useWindowDimensions,
  AccessibilityInfo,
} from 'react-native'
import {
  AppText,
  Button,
  CheckCircle,
  Icon,
  NavHeader,
  ProgressSegments,
  Screen,
  ScreenFooter,
  makeStyles,
  useReducedMotion,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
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
  const { height: windowHeight, width, fontScale } = useWindowDimensions()
  const stackNames = width / fontScale < 400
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
  const reducedMotion = useReducedMotion()
  // Bound the sheet with a real pixel maxHeight — percentage maxHeight + flex:1
  // ScrollView inside RN Modal collapses body copy and footer buttons to hairlines.
  const modalMaxHeight = Math.round(windowHeight * 0.8)
  const modalBodyMaxHeight = Math.max(160, modalMaxHeight - 180)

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
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false)
  const [activeModal, setActiveModal] = useState<'terms' | 'privacy' | 'disclaimer' | null>(null)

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

    if (!termsAccepted || !privacyAccepted || !disclaimerAccepted) {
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
      Alert.alert('Profile Activation Failed', err.message || 'Failed to complete profile registration.')
    }
  }

  const cleanAbn = abn.replace(/\s/g, '')
  const cleanAbnLength = cleanAbn.length
  const isAbnValid = cleanAbnLength === 11 && validateABN(cleanAbn) && !abnError
  const consentsAccepted = termsAccepted && privacyAccepted && disclaimerAccepted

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
    !consentsAccepted && 'Accept Terms, Privacy, and Disclaimer',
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
            <AppText variant="headline" weight="600" accessibilityRole="header">Personal details</AppText>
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
            <AppText variant="headline" weight="600" accessibilityRole="header">Business & ABN</AppText>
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
              <AppText variant="caption" tone="muted">
                Open each document and tap I Accept.
              </AppText>

              <Pressable
                style={({ pressed }) => [styles.consentRow, pressed && styles.pressed]}
                onPress={() => { Keyboard.dismiss(); setActiveModal('terms') }}
                accessibilityRole="button"
                accessibilityState={{ checked: termsAccepted }}
                accessibilityLabel="Terms of Service"
              >
                <CheckCircle checked={termsAccepted} />
                <AppText variant="label" style={styles.consentText}>
                  I accept the <AppText variant="label" tone="accent" weight="600">Terms of Service</AppText>
                </AppText>
                <Icon name="chevronRight" size={16} color={colors.textSubtle} />
              </Pressable>

              <Pressable
                style={({ pressed }) => [styles.consentRow, styles.consentDivider, pressed && styles.pressed]}
                onPress={() => { Keyboard.dismiss(); setActiveModal('privacy') }}
                accessibilityRole="button"
                accessibilityState={{ checked: privacyAccepted }}
                accessibilityLabel="Privacy Policy"
              >
                <CheckCircle checked={privacyAccepted} />
                <AppText variant="label" style={styles.consentText}>
                  I agree to the <AppText variant="label" tone="accent" weight="600">Privacy Policy</AppText>
                </AppText>
                <Icon name="chevronRight" size={16} color={colors.textSubtle} />
              </Pressable>

              <Pressable
                style={({ pressed }) => [styles.consentRow, styles.consentDivider, pressed && styles.pressed]}
                onPress={() => { Keyboard.dismiss(); setActiveModal('disclaimer') }}
                accessibilityRole="button"
                accessibilityState={{ checked: disclaimerAccepted }}
                accessibilityLabel="Identity and License Verification Disclaimer"
              >
                <CheckCircle checked={disclaimerAccepted} />
                <AppText variant="label" style={styles.consentText}>
                  I consent to the <AppText variant="label" tone="accent" weight="600">Identity & License Verification Disclaimer</AppText>
                </AppText>
                <Icon name="chevronRight" size={16} color={colors.textSubtle} />
              </Pressable>
            </View>
          </View>
          {missingRequirements.length > 0 ? (
            <AppText variant="caption" tone="muted">
              Still needed: {missingRequirements.join(', ')}
            </AppText>
          ) : null}
        </View>
      </Screen>

      <Modal
        visible={activeModal !== null}
        animationType={reducedMotion ? 'none' : 'fade'}
        transparent={true}
        onRequestClose={() => setActiveModal(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContainer, { maxHeight: modalMaxHeight }]} accessibilityViewIsModal onAccessibilityEscape={() => setActiveModal(null)}>
            <View style={styles.modalHeader}>
              <AppText variant="title" style={styles.modalTitle} accessibilityRole="header">
                {activeModal === 'terms' && 'Terms of Service'}
                {activeModal === 'privacy' && 'Privacy Policy'}
                {activeModal === 'disclaimer' && 'Verification Disclaimer'}
              </AppText>
              <Pressable
                onPress={() => setActiveModal(null)}
                style={styles.modalCloseButton}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <Icon name="close" size={24} color={colors.text} />
              </Pressable>
            </View>

            <ScrollView
              style={{ maxHeight: modalBodyMaxHeight }}
              contentContainerStyle={styles.modalScrollContent}
              bounces={false}
              keyboardShouldPersistTaps="handled"
            >
              {activeModal === 'terms' && (
                <>
                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>Welcome to TradieKite</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    These Terms of Service govern your use of the TradieKite mobile application and services. By accessing or using our platform, you agree to comply with and be bound by these terms.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>1. Scope of Services</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    TradieKite provides a platform designed specifically for tradespeople ("tradies") to manage invoices, organize jobs, track quotes, and receive customer payments.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>2. ABN & Identity Verification</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    To maintain a secure platform, all users must supply a valid Australian Business Number (ABN). We verify ABNs directly with the Australian Business Register (ABR).
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>3. User Account Security</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    You are responsible for keeping your credentials secure and confidential. Any activity under your account is your responsibility.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>4. Invoice & Payment Terms</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    Customer invoicing and card processing is integrated with Stripe. All transactions are subject to Stripe's Services Agreement. TradieKite does not hold client credit card details.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>5. Acceptable Conduct</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    You agree to provide accurate, honest descriptions of services, invoices, and prices. Misleading, fraudulent, or illegal practices are strictly prohibited.
                  </AppText>
                </>
              )}

              {activeModal === 'privacy' && (
                <>
                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>Commitment to Privacy</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    At TradieKite, we protect your personal and business data. This Privacy Policy describes what information we collect, how it is used, and who we share it with.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>1. Information We Collect</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    We collect information you provide directly to us, including your name, email address, mobile phone number, ABN, trading name, and uploaded verification documents.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>2. How We Use Data</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    Your details are used to set up your profile, authenticate your identity, sync invoicing capabilities, prevent fraud, and run our customer support.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>3. Data Security & Storage</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    Your credentials and personal data are transmitted and stored securely with industry-standard encryption protocols.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>4. Third-Party Disclosures</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    We share data with Stripe for credit card payments and the Australian Government's ABR database for ABN verification. We do not sell your personal information to third parties.
                  </AppText>
                </>
              )}

              {activeModal === 'disclaimer' && (
                <>
                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>Verification Overview</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    TradieKite operates a verified trades network to build trust with homeowners and clients. We require identity and license validation for account activation.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>1. ABN Lookup Consent</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    By checking this consent box, you authorize TradieKite to query official public government registries (such as the ABR) using the ABN you provided.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>2. Government Registers</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    We verify business registration, entity type, active GST status, and public liability details directly from public databases.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>3. Account Activation Disclaimer</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    While we make every effort to verify credentials, users are solely responsible for keeping their details up-to-date. Verification status may be revoked if details become invalid.
                  </AppText>

                  <AppText variant="label" weight="600" style={styles.modalSectionTitle}>4. Accuracy of Provided Documents</AppText>
                  <AppText variant="body" style={styles.modalText}>
                    You certify that any qualification certificates, licenses, or insurance certificates you submit are genuine and valid.
                  </AppText>
                </>
              )}
            </ScrollView>

            <View style={styles.modalFooter}>
              <View style={styles.modalFooterAction}>
                <Button
                  label="Decline"
                  variant="secondary"
                  size="sm"
                  fullWidth
                  onPress={() => {
                    if (activeModal === 'terms') setTermsAccepted(false)
                    else if (activeModal === 'privacy') setPrivacyAccepted(false)
                    else if (activeModal === 'disclaimer') setDisclaimerAccepted(false)
                    setActiveModal(null)
                  }}
                />
              </View>
              <View style={styles.modalFooterAction}>
                <Button
                  label="I Accept"
                  variant="primary"
                  size="sm"
                  fullWidth
                  onPress={() => {
                    if (activeModal === 'terms') setTermsAccepted(true)
                    else if (activeModal === 'privacy') setPrivacyAccepted(true)
                    else if (activeModal === 'disclaimer') setDisclaimerAccepted(true)
                    setActiveModal(null)
                  }}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>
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
  section: { gap: t.space.s },
  narrow: { paddingHorizontal: t.space.m },
  fields: { gap: t.space.m, paddingTop: t.space.m, borderTopWidth: 1, borderTopColor: t.colors.hairline },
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
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    minHeight: 48,
    paddingVertical: t.space.xs,
  },
  consentDivider: {
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
  },
  consentText: {
    flex: 1,
    lineHeight: 20,
  },
  pressed: { opacity: 0.72 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: t.colors.surface,
    borderTopLeftRadius: t.radius.panel,
    borderTopRightRadius: t.radius.panel,
    paddingTop: t.space.l,
    paddingBottom: t.space.xxl,
    paddingHorizontal: t.space.l,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: t.space.m,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairline,
  },
  modalTitle: { flex: 1 },
  modalCloseButton: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  modalScrollContent: { paddingVertical: t.space.m },
  modalSectionTitle: {
    marginTop: t.space.m,
    marginBottom: t.space.xs,
  },
  modalText: {
    lineHeight: 22,
    marginBottom: t.space.s,
  },
  modalFooter: {
    flexDirection: 'row',
    paddingTop: t.space.m,
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
    gap: t.space.sm,
  },
  modalFooterAction: { flex: 1 },
}))
