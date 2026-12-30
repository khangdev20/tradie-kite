import React, { useRef, useState } from 'react'
import {
  AccessibilityInfo, Keyboard, Modal, Pressable, ScrollView, type Text, useWindowDimensions, View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppText, Button, CheckCircle, Icon, makeStyles, useReducedMotion, useTheme } from '@tradiemate/ui-native'
import { LegalDocument } from '../../components/shared/LegalDocument'
import { useSheetFocus } from '../../components/shared/useSheetFocus'

type Props = {
  page: 'terms' | 'privacy'
  accepted: boolean
  onChange: (accepted: boolean) => void
}

export function LegalAgreement({ page, accepted, onChange }: Props) {
  const { visible, trigger, dismiss, setVisible } = useSheetFocus()
  const [focused, setFocused] = useState<'link' | 'close'>()
  const titleRef = useRef<Text>(null)
  const { colors } = useTheme()
  const styles = useStyles()
  const reducedMotion = useReducedMotion()
  const { height, width, fontScale } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const title = page === 'terms' ? 'Terms & Conditions' : 'Privacy Policy'
  const label = page === 'terms' ? title + ' (including the disclaimer)' : title

  function decide(value: boolean) {
    onChange(value)
    dismiss()
  }

  return (
    <>
      <Pressable
        ref={trigger}
        accessibilityRole="link"
        accessibilityLabel={label}
        accessibilityValue={{ text: accepted ? 'Accepted' : 'Not accepted' }}
        onPress={() => { Keyboard.dismiss(); setVisible(true) }}
        onFocus={() => setFocused('link')}
        onBlur={() => setFocused(undefined)}
        style={({ pressed }) => [styles.row, focused === 'link' && styles.focus, pressed && styles.pressed]}
      >
        <CheckCircle checked={accepted} />
        <AppText variant="label" tone="accent" weight="600" style={styles.flex}>{label}</AppText>
        <Icon name="chevronRight" size={16} color={colors.textSubtle} />
      </Pressable>
      <Modal
        visible={visible}
        animationType={reducedMotion ? 'none' : 'fade'}
        transparent
        onRequestClose={dismiss}
        onShow={() => {
          if (titleRef.current) AccessibilityInfo.sendAccessibilityEvent(titleRef.current, 'focus')
        }}
      >
        <View style={styles.overlay}>
          <View
            accessibilityViewIsModal
            onAccessibilityEscape={dismiss}
            style={[styles.sheet, {
              height: Math.min(height * 0.9, height - insets.top),
              paddingBottom: Math.max(insets.bottom, 16),
            }]}
          >
            <View style={styles.row}>
              <AppText ref={titleRef} variant="navTitle" style={styles.flex} accessibilityRole="header">
                {title}
              </AppText>
              <Pressable
                onPress={dismiss}
                onFocus={() => setFocused('close')}
                onBlur={() => setFocused(undefined)}
                style={[styles.close, focused === 'close' && styles.focus]}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <Icon name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView style={styles.flex} contentContainerStyle={styles.content} showsVerticalScrollIndicator>
              {visible && <LegalDocument page={page} />}
            </ScrollView>
            <View style={[styles.actions, width / fontScale < 280 && styles.stacked]}>
              <Button label="Decline" variant="secondary" wrapLabel style={styles.action} onPress={() => decide(false)} />
              <Button label="I Accept" wrapLabel style={styles.action} onPress={() => decide(true)} />
            </View>
          </View>
        </View>
      </Modal>
    </>
  )
}

const useStyles = makeStyles(t => ({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm, minHeight: 48 },
  focus: { outlineWidth: 2, outlineColor: t.colors.accentText },
  pressed: { opacity: 0.72 },
  overlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: t.colors.surface,
    borderTopLeftRadius: t.radius.panel,
    borderTopRightRadius: t.radius.panel,
    paddingTop: t.space.s,
    paddingHorizontal: t.size.screenPadding,
  },
  close: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  content: { paddingVertical: t.space.m, gap: t.space.sm },
  actions: { flexDirection: 'row', gap: t.space.sm, paddingTop: t.space.m, borderTopWidth: 1, borderTopColor: t.colors.hairline },
  stacked: { flexDirection: 'column' },
  action: { flexGrow: 1, flexBasis: 'auto', minHeight: 48 },
}))
