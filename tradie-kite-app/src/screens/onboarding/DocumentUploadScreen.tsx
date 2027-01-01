import React, { useState, useEffect, useRef } from 'react'
import {
  View,
  StyleSheet,
  Pressable,
  Alert,
  Modal,
  useWindowDimensions,
  Dimensions,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { pick, types, errorCodes, isErrorWithCode } from '@react-native-documents/picker'
import { Camera, useCameraDevice, useCameraPermission } from 'react-native-vision-camera'
import {
  useTheme,
  makeStyles,
  Screen,
  ScreenFooter,
  Card,
  Button,
  Icon,
  ListRow,
  ProgressSegments,
  StatusText,
  AppText,
  useReducedMotion,
  useScrollHeader,
  type StatusTone,
} from '@tradiemate/ui-native'
import { useAuthStore } from '../../store/auth.store'


const { width: SCREEN_WIDTH } = Dimensions.get('window')

const DOC_META: Record<string, { title: string; description: string }> = {
  TRADE_LICENCE: {
    title: 'Trade Licence',
    description: 'Australian contractor licence or certificate showing your name and trade category.',
  },
  PUBLIC_LIABILITY: {
    title: 'Public Liability Insurance',
    description: 'Certificate of Currency showing current coverage (minimum $5M).',
  },
}

function docInfo(docType: string): { title: string; description: string } {
  if (docType === 'PUBLIC_LIABILITY_INSURANCE') return DOC_META.PUBLIC_LIABILITY
  if (DOC_META[docType]) return DOC_META[docType]
  const label = docType
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ')
  return {
    title: label,
    description: 'Upload a clear copy of this credential for verification.',
  }
}

function statusDisplay(status: string): { label: string; tone: StatusTone } {
  switch (status) {
    case 'VERIFIED':
      return { label: 'Verified', tone: 'positive' }
    case 'UNDER_REVIEW':
    case 'PENDING':
      return { label: 'Under review', tone: 'warning' }
    case 'EXPIRING_SOON':
      return { label: 'Expiring soon', tone: 'warning' }
    case 'EXPIRED':
    case 'REJECTED':
      return { label: 'Needs attention', tone: 'danger' }
    case 'MISSING':
    default:
      return { label: 'Required', tone: 'neutral' }
  }
}

export function DocumentUploadScreen() {
  const { colors } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { width, fontScale } = useWindowDimensions()
  const stacked = width / fontScale < 380
  const scrollHeader = useScrollHeader()
  const reducedMotion = useReducedMotion()
  const {
    uploadedDocuments,
    onboardingBlockers = [],
    onboardingStatusFailed,
    requiredDocuments,
    uploadOnboardingDocument,
    fetchOnboardingStatus,
    logout,
    isLoading: isStoreLoading,
  } = useAuthStore()

  const [activeUploadDoc, setActiveUploadDoc] = useState<string | null>(null)
  const [cameraModalVisible, setCameraModalVisible] = useState(false)
  const [preparingPhoto, setPreparingPhoto] = useState(false)
  const [checking, setChecking] = useState(false)

  // Camera permissions
  const { hasPermission, requestPermission } = useCameraPermission()
  const device = useCameraDevice('back')
  const cameraRef = useRef<Camera>(null)
  const capturing = useRef(false)

  useEffect(() => {
    fetchOnboardingStatus()
  }, [fetchOnboardingStatus])

  const pickFromDevice = async (docType: string) => {
    if (isStoreLoading) return
    try {
      const [file] = await pick({ type: [types.pdf, types.images], mode: 'import' })
      if (!file) return
      if (!file.type || !['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type)) {
        Alert.alert('Choose another file', 'Choose a PDF, JPG, PNG or WebP file.')
        return
      }
      if (file.size && file.size > 20 * 1024 * 1024) {
        Alert.alert('File too large', 'Choose a file under 20 MB.')
        return
      }
      await uploadOnboardingDocument(docType, file)
    } catch (err) {
      if (isErrorWithCode(err) && err.code === errorCodes.OPERATION_CANCELED) return
      Alert.alert('Couldn’t upload document', 'Check the file and your connection, then try again.')
    }
  }

  const handleUploadClick = async (docType: string) => {
    if (isStoreLoading) return
    setActiveUploadDoc(docType)

    if (!hasPermission) {
      const granted = await requestPermission()
      if (!granted) {
        Alert.alert(
          'Camera Permission Required',
          'TradieKite needs camera access to photograph your documents. You can also choose a file.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Choose file', onPress: () => pickFromDevice(docType) },
          ],
        )
        return
      }
    }

    if (!device) {
      Alert.alert(
        'No Camera Device',
        'Choose a PDF or photo from this device.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Choose file', onPress: () => pickFromDevice(docType) },
        ],
      )
      return
    }

    setCameraModalVisible(true)
  }

  const handleTakePhoto = async () => {
    if (!cameraRef.current || !activeUploadDoc || capturing.current) return
    capturing.current = true
    setPreparingPhoto(true)
    let uploading = false

    try {
      // Closing the modal unbinds CameraX. Keep it mounted until the JPEG is saved.
      const photo = await cameraRef.current.takePhoto({
        flash: 'off',
      })
      setCameraModalVisible(false)
      uploading = true
      const photoUri = photo.path.startsWith('file://') ? photo.path : `file://${photo.path}`
      const filePayload = {
        uri: photoUri,
        name: `${activeUploadDoc.toLowerCase()}.jpg`,
        type: 'image/jpeg',
      }

      if (await uploadOnboardingDocument(activeUploadDoc, filePayload)) {
        Alert.alert('Document uploaded', `Your ${docInfo(activeUploadDoc).title} is ready for review.`)
      }
    } catch {
      setCameraModalVisible(false)
      if (uploading) Alert.alert('Couldn’t upload document', 'Check your connection and try again.')
      else Alert.alert('Couldn’t take photo', 'Try again or choose a file from this device.')
    } finally {
      capturing.current = false
      setPreparingPhoto(false)
      setActiveUploadDoc(null)
    }
  }

  const totalRequired = requiredDocuments.length || 2
  const uploadedCount = requiredDocuments.filter((docType) => {
    const doc = uploadedDocuments.find((d) => d.doc_type === docType)
    return doc && ['PENDING', 'UNDER_REVIEW', 'VERIFIED', 'EXPIRING_SOON'].includes(doc.status)
  }).length
  const allUploaded = uploadedCount === totalRequired

  const getDocStatus = (docType: string) => {
    const doc = uploadedDocuments.find((d) => d.doc_type === docType)
    return doc ? doc.status : 'MISSING'
  }

  const nextDocument = onboardingStatusFailed ? undefined : requiredDocuments.find(type =>
    ['MISSING', 'EXPIRED', 'REJECTED'].includes(getDocStatus(type)),
  )

  return (
    <Screen
      key={fontScale}
      insetTop
      scroll
      onScroll={scrollHeader.onScroll}
      scrollEventThrottle={scrollHeader.scrollEventThrottle}
      contentStyle={styles.content}
      header={
        <View style={[styles.stepHeader, scrollHeader.scrolled && styles.stepHeaderScrolled]}>
          <View style={styles.stepMeta}>
            <AppText variant="caption" weight="600" tone="muted">
              Step 3 of 3
            </AppText>
            <AppText variant="caption" tone="subtle" tabular>
              {`${uploadedCount} of ${totalRequired} uploaded`}
            </AppText>
          </View>
          <ProgressSegments
            items={['positive', 'positive', allUploaded ? 'positive' : 'warning']}
            accessibilityLabel={`Onboarding step 3 of 3, ${uploadedCount} of ${totalRequired} documents uploaded`}
          />
        </View>
      }
      footer={
        <ScreenFooter divider>
          {onboardingStatusFailed ? (
            <AppText variant="bodySm" accessibilityRole="alert" align="center">
              Couldn’t check your application. Check your connection and try again.
            </AppText>
          ) : null}
          {allUploaded || !requiredDocuments.length || onboardingStatusFailed ? (
            <Button
              label={onboardingStatusFailed ? 'Try again' : 'Check Status'}
              wrapLabel
              onPress={async () => {
                setChecking(true)
                try { await fetchOnboardingStatus() } finally { setChecking(false) }
              }}
              variant="primary"
              size="lg"
              loading={isStoreLoading || checking}
            />
          ) : null}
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
      {allUploaded ? (
        <View style={styles.reviewContainer}>
          <View style={styles.reviewBadge} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Icon name="clock" size={32} color={colors.warnText} />
          </View>
          <AppText variant="title" align="center" accessibilityRole="header">
            Application Under Review
          </AppText>
          <AppText variant="body" tone="muted" align="center" style={styles.reviewSubtitle}>
            {onboardingBlockers.includes('ABN_MANUAL_REVIEW')
              ? 'Your ABN needs a manual check before we can activate your account.'
              : 'We’re checking your application. Tap Check Status to see if your account is ready.'}
          </AppText>

          <View style={styles.checklist}>
            <AppText variant="bodyStrong" style={styles.checklistTitle}>
              Submitted Documents
            </AppText>
            {requiredDocuments.map((docType, i) => {
              const status = statusDisplay(getDocStatus(docType))
              return (
                <ListRow
                  key={docType}
                  title={docInfo(docType).title}
                  subtitle={stacked ? status.label : undefined}
                  trailing={stacked ? undefined : <StatusText label={status.label} tone={status.tone} size="sm" />}
                  divider={i < requiredDocuments.length - 1}
                />
              )
            })}
          </View>
        </View>
      ) : (
        <View style={styles.uploadContainer}>
          <View style={styles.header}>
            <AppText variant="title" accessibilityRole="header">
              Document Verification
            </AppText>
            <AppText variant="body" tone="muted">
              Upload your credentials for review. Keep unrelated personal details out of the image.
            </AppText>
          </View>

          {requiredDocuments.map((docType) => {
            const rawStatus = getDocStatus(docType)
            const reason = uploadedDocuments.find(doc => doc.doc_type === docType)?.rejection_reason
            const status = statusDisplay(rawStatus)
            const isMissing = rawStatus === 'MISSING'
            const info = docInfo(docType)

            return (
              <View key={docType} style={styles.docRow}>
                <View style={[styles.docHeader, stacked && styles.stacked]}>
                  <View style={[styles.docTitleRow, stacked && styles.fullTitle]}>
                    <AppText variant="bodyStrong" style={styles.docTitleText}>
                      {info.title}
                    </AppText>
                  </View>
                  <StatusText label={status.label} tone={status.tone} size="sm" />
                </View>

                <AppText variant="label" tone="muted" style={styles.docDescription}>
                  {rawStatus === 'REJECTED' && reason ? reason : info.description}
                </AppText>

                {isMissing || rawStatus === 'EXPIRED' || rawStatus === 'REJECTED' ? (
                  <View style={stacked ? styles.uploadStack : styles.uploadOptions}>
                    <Button
                      label={isMissing ? 'Take photo' : 'Re-upload'}
                      disabled={isStoreLoading}
                      accessibilityLabel={isMissing ? `Take photo of ${info.title}` : `Re-upload ${info.title} using camera`}
                      onPress={() => handleUploadClick(docType)}
                      variant={docType === nextDocument ? 'primary' : 'secondary'}
                      size="md"
                      icon="camera"
                      wrapLabel
                      fullWidth={stacked}
                      style={stacked ? undefined : styles.uploadButton}
                    />
                    <Button
                      label="Choose file"
                      style={stacked ? undefined : styles.uploadButton}
                      fullWidth={stacked}
                      variant="text"
                      accessibilityLabel={`Choose file for ${info.title}`}
                      onPress={() => pickFromDevice(docType)}
                      disabled={isStoreLoading}
                      wrapLabel
                    />
                  </View>
                ) : null}
              </View>
            )
          })}
        </View>
      )}

      {/* Camera Modal (fade backdrop, safe-area inset aware) */}
      <Modal
        visible={cameraModalVisible}
        animationType={reducedMotion ? 'none' : 'fade'}
        transparent={false}
        onRequestClose={() => { if (!capturing.current) setCameraModalVisible(false) }}
      >
        <View
          accessibilityViewIsModal
          style={[styles.cameraContainer, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 24) }]}
        >
          {device ? (
            <Camera
              ref={cameraRef}
              style={StyleSheet.absoluteFill}
              device={device}
              isActive={cameraModalVisible}
              photo={true}
            />
          ) : null}

          <View style={styles.maskContainer}>
            <View style={styles.maskFrame}>
              <View style={styles.guidelineBox} />
            </View>
            <AppText style={styles.maskText}>Align your document within the frame</AppText>
          </View>

          <View style={[styles.cameraControls, { bottom: Math.max(insets.bottom, 24) + 16 }]}>
            <Pressable
              style={({ pressed }) => [styles.cameraTextBtn, pressed && styles.pressed]}
              onPress={() => setCameraModalVisible(false)}
              disabled={preparingPhoto}
              accessibilityRole="button"
              accessibilityLabel="Cancel photo"
            >
              <AppText style={styles.cameraBtnText}>Cancel</AppText>
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.captureBtn, pressed && styles.pressed]}
              onPress={handleTakePhoto}
              disabled={preparingPhoto}
              accessibilityState={{ busy: preparingPhoto, disabled: preparingPhoto }}
              accessibilityRole="button"
              accessibilityLabel="Capture document"
            >
              <View style={styles.captureInner} />
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.cameraTextBtn, pressed && styles.pressed]}
              onPress={() => {
                setCameraModalVisible(false)
                if (activeUploadDoc) pickFromDevice(activeUploadDoc)
              }}
              accessibilityRole="button"
              disabled={preparingPhoto}
              accessibilityLabel="Choose a file instead"
            >
              <AppText style={styles.cameraBtnText}>File</AppText>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Capture and upload progress */}
      {preparingPhoto ? (
        <View style={styles.shimmerOverlay} accessible accessibilityState={{ busy: true }}>
          <Card tone="surface" padding="lg" style={styles.progressCard}>
            <AppText variant="bodyStrong" align="center">
              Preparing document…
            </AppText>
            <AppText variant="caption" tone="muted" align="center">
              Keep this screen open while the photo is prepared for review.
            </AppText>
          </Card>
        </View>
      ) : null}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  uploadStack: { gap: t.space.s },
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
  },
  uploadContainer: {
    gap: t.space.m,
  },
  header: {
    gap: t.space.xs,
    marginBottom: t.space.xs,
  },
  docRow: {
    padding: t.space.sm,
    borderRadius: t.radius.card,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    gap: t.space.sm,
  },
  stacked: { flexDirection: 'column', alignItems: 'flex-start' },
  fullTitle: { flex: 0, width: '100%' },
  docHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: t.space.s,
  },
  docTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.s,
    minWidth: 0,
  },
  docTitleText: {
    flex: 1,
  },
  docDescription: {
    lineHeight: 20,
  },
  uploadOptions: { flexDirection: 'row', gap: t.space.s, alignItems: 'center' },
  uploadButton: { flex: 1, minHeight: 48 },
  reviewContainer: {
    alignItems: 'center',
    paddingVertical: t.space.l,
    gap: t.space.m,
  },
  reviewBadge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: t.colors.warnTint,
    justifyContent: 'center',
    alignItems: 'center',
  },
  reviewSubtitle: {
    lineHeight: 22,
  },
  checklist: {
    paddingTop: t.space.m,
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
    width: '100%',
  },
  checklistTitle: {
    marginBottom: t.space.s,
  },
  // Camera overlay colours are scheme-independent (live camera backdrop).
  cameraContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  maskContainer: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 2,
  },
  maskFrame: {
    width: '100%',
    height: '60%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  guidelineBox: {
    width: SCREEN_WIDTH * 0.85,
    height: SCREEN_WIDTH * 0.85 * 0.63,
    borderWidth: 2,
    borderColor: t.colors.accent,
    borderRadius: t.radius.control,
    backgroundColor: 'transparent',
  },
  maskText: {
    color: '#FFFFFF',
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: t.space.m,
    paddingVertical: t.space.sm,
    borderRadius: t.radius.control,
    marginTop: t.space.l,
    overflow: 'hidden',
  },
  cameraControls: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    zIndex: 3,
  },
  captureBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
  },
  cameraTextBtn: {
    minHeight: t.size.touch,
    minWidth: 64,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: t.space.sm,
  },
  cameraBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  pressed: { opacity: 0.72 },
  shimmerOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: t.space.xl,
    backgroundColor: 'rgba(0,0,0,0.65)',
    zIndex: 10,
  },
  progressCard: {
    width: '100%',
    gap: t.space.xs,
  },
}))
