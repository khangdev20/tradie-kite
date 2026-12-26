import React, { useState, useEffect, useRef } from 'react'
import {
  View,
  StyleSheet,
  Pressable,
  Alert,
  Modal,
  Dimensions,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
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
  const scrollHeader = useScrollHeader()
  const reducedMotion = useReducedMotion()
  const {
    uploadedDocuments,
    requiredDocuments,
    uploadOnboardingDocument,
    fetchOnboardingStatus,
    logout,
    isLoading: isStoreLoading,
  } = useAuthStore()

  const [activeUploadDoc, setActiveUploadDoc] = useState<string | null>(null)
  const [cameraModalVisible, setCameraModalVisible] = useState(false)
  const [ocrAnalyzing, setOcrAnalyzing] = useState(false)

  // Camera permissions
  const { hasPermission, requestPermission } = useCameraPermission()
  const device = useCameraDevice('back')
  const cameraRef = useRef<Camera>(null)

  useEffect(() => {
    fetchOnboardingStatus()
  }, [fetchOnboardingStatus])

  const pickFromDevice = async () => {
    Alert.alert(
      'Camera scan recommended',
      'Scan your document with the camera now, or upload a PDF later from Profile → Documents.',
    )
  }

  const handleUploadClick = async (docType: string) => {
    setActiveUploadDoc(docType)

    if (!hasPermission) {
      const granted = await requestPermission()
      if (!granted) {
        Alert.alert(
          'Camera Permission Required',
          'TradieKite needs camera access to scan your documents. You can also upload files later from Profile → Documents.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Learn more', onPress: pickFromDevice },
          ],
        )
        return
      }
    }

    if (!device) {
      Alert.alert(
        'No Camera Device',
        'No back camera was detected on this device. You can upload files later from Profile → Documents.',
        [
          { text: 'OK', style: 'cancel' },
        ],
      )
      return
    }

    setCameraModalVisible(true)
  }

  const handleTakePhoto = async () => {
    if (!cameraRef.current || !activeUploadDoc) return
    setOcrAnalyzing(true)
    setCameraModalVisible(false)

    try {
      const photo = await cameraRef.current.takePhoto({
        flash: 'off',
      })

      const photoUri = `file://${photo.path}`
      const filePayload = {
        uri: photoUri,
        name: `${activeUploadDoc.toLowerCase()}.jpg`,
        type: 'image/jpeg',
      }

      await uploadOnboardingDocument(activeUploadDoc, filePayload)
      Alert.alert('Scan Complete', `Successfully uploaded your ${docInfo(activeUploadDoc).title}.`)
    } catch (err: any) {
      Alert.alert('Scan Failed', err.message || 'Could not scan the document. Please try again.')
    } finally {
      setOcrAnalyzing(false)
      setActiveUploadDoc(null)
    }
  }

  const totalRequired = requiredDocuments.length || 2
  const uploadedCount = requiredDocuments.filter((docType) => {
    const doc = uploadedDocuments.find((d) => d.doc_type === docType)
    return doc && doc.status !== 'MISSING'
  }).length
  const allUploaded = uploadedCount === totalRequired

  const getDocStatus = (docType: string) => {
    const doc = uploadedDocuments.find((d) => d.doc_type === docType)
    return doc ? doc.status : 'MISSING'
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
          {allUploaded ? (
            <Button
              label="Check Status"
              onPress={fetchOnboardingStatus}
              variant="primary"
              size="lg"
              loading={isStoreLoading}
            />
          ) : null}
          <Button
            label="Sign out"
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
            Our compliance team is verifying your trade licence and public liability insurance. We’ll notify you as soon as your profile is active.
          </AppText>

          <Card tone="surface" padding="md" style={styles.checklistCard}>
            <AppText variant="bodyStrong" style={styles.checklistTitle}>
              Submitted Documents
            </AppText>
            {requiredDocuments.map((docType, i) => {
              const status = statusDisplay(getDocStatus(docType))
              return (
                <ListRow
                  key={docType}
                  title={docInfo(docType).title}
                  trailing={<StatusText label={status.label} tone={status.tone} size="sm" />}
                  divider={i < requiredDocuments.length - 1}
                />
              )
            })}
          </Card>
        </View>
      ) : (
        <View style={styles.uploadContainer}>
          <View style={styles.header}>
            <AppText variant="title" accessibilityRole="header">
              Document Verification
            </AppText>
            <AppText variant="body" tone="muted">
              Upload copies of your credentials to enable job dispatch and invoice payments.
            </AppText>
          </View>

          {requiredDocuments.map((docType) => {
            const rawStatus = getDocStatus(docType)
            const status = statusDisplay(rawStatus)
            const isMissing = rawStatus === 'MISSING'
            const info = docInfo(docType)

            return (
              <Card key={docType} tone="surface" padding="md" style={styles.docCard}>
                <View style={styles.docHeader}>
                  <View style={styles.docTitleRow}>
                    <View style={styles.docIcon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                      <Icon name="document" size={18} color={colors.text} />
                    </View>
                    <AppText variant="bodyStrong" style={styles.docTitleText}>
                      {info.title}
                    </AppText>
                  </View>
                  <StatusText label={status.label} tone={status.tone} size="sm" />
                </View>

                <AppText variant="label" tone="muted" style={styles.docDescription}>
                  {info.description}
                </AppText>

                <Button
                  label={isMissing ? 'Scan Document' : 'Re-upload'}
                  onPress={() => handleUploadClick(docType)}
                  variant={isMissing ? 'primary' : 'secondary'}
                  size="md"
                  icon="camera"
                  fullWidth={false}
                  style={styles.uploadButton}
                />
              </Card>
            )
          })}
        </View>
      )}

      {/* Camera Scanning Modal (fade backdrop, safe-area inset aware) */}
      <Modal
        visible={cameraModalVisible}
        animationType={reducedMotion ? 'none' : 'fade'}
        transparent={false}
        onRequestClose={() => setCameraModalVisible(false)}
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
              accessibilityRole="button"
              accessibilityLabel="Cancel scan"
            >
              <AppText style={styles.cameraBtnText}>Cancel</AppText>
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.captureBtn, pressed && styles.pressed]}
              onPress={handleTakePhoto}
              accessibilityRole="button"
              accessibilityLabel="Capture document"
            >
              <View style={styles.captureInner} />
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.cameraTextBtn, pressed && styles.pressed]}
              onPress={() => {
                setCameraModalVisible(false)
                pickFromDevice()
              }}
              accessibilityRole="button"
              accessibilityLabel="Upload later"
            >
              <AppText style={styles.cameraBtnText}>Later</AppText>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* OCR Processing Overlay */}
      {ocrAnalyzing ? (
        <View style={styles.shimmerOverlay} accessible accessibilityState={{ busy: true }}>
          <Card tone="surface" padding="lg" style={styles.ocrCard}>
            <AppText variant="bodyStrong" align="center">
              Scanning document…
            </AppText>
            <AppText variant="caption" tone="muted" align="center">
              Reading your credential details. This takes a few seconds.
            </AppText>
          </Card>
        </View>
      ) : null}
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
  },
  uploadContainer: {
    gap: t.space.m,
  },
  header: {
    gap: t.space.xs,
    marginBottom: t.space.xs,
  },
  docCard: {
    gap: t.space.sm,
  },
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
  docIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: t.colors.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docTitleText: {
    flex: 1,
  },
  docDescription: {
    lineHeight: 20,
  },
  uploadButton: {
    alignSelf: 'flex-start',
  },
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
  checklistCard: {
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
  ocrCard: {
    width: '100%',
    gap: t.space.xs,
  },
}))
