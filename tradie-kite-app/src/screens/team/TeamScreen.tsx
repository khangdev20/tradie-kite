import { Group, SectionIcon } from '../../components/shared/Group'
import React, { useCallback, useEffect, useState } from 'react'
import { Alert, KeyboardAvoidingView, Modal, Platform, RefreshControl, ScrollView, View } from 'react-native'
import {
  AppText,
  Avatar,
  Button,
  EmptyState,
  NavHeader,
  Screen,
  SkeletonList,
  TextField,
  makeStyles,
  useReducedMotion,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import api from '../../services/apiService'

interface TeamMember {
  memberId: string
  tradieId: string
  role: 'OWNER' | 'ADMIN' | 'MEMBER'
  joinedAt: string
  firstName?: string
  lastName?: string
  phone?: string
  tradeType?: string
  avatarUrl?: string
  isActive?: boolean
}

const ROLE_LABELS: Record<string, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  MEMBER: 'Member',
}

const TRADE_TYPE_LABELS: Record<string, string> = {
  PLUMBER: 'Plumber',
  ELECTRICIAN: 'Electrician',
  CARPENTER: 'Carpenter',
  HVAC: 'HVAC',
  PAINTER: 'Painter',
  TILER: 'Tiler',
  ROOFER: 'Roofer',
  OTHER: 'Tradie',
}

export function TeamScreen({ navigation }: any) {
  const styles = useStyles()
  const { colors } = useTheme()
  const reducedMotion = useReducedMotion()
  const scrollHeader = useScrollHeader()

  const [members, setMembers] = useState<TeamMember[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [inviteModal, setInviteModal] = useState(false)
  const [phone, setPhone] = useState('')
  const [phoneError, setPhoneError] = useState<string | undefined>()
  const [inviting, setInviting] = useState(false)

  const fetchMembers = useCallback(async () => {
    setLoadError(null)
    try {
      const res = await api.get('/admin/members')
      setMembers(res.data?.members ?? [])
    } catch (err: any) {
      setLoadError(
        err?.message || err?.response?.data?.error?.message || 'Failed to load team members.',
      )
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchMembers()
  }, [fetchMembers])

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    fetchMembers()
  }, [fetchMembers])

  const closeInviteModal = useCallback(() => {
    setInviteModal(false)
    setPhone('')
    setPhoneError(undefined)
  }, [])

  const sendInvite = useCallback(async () => {
    if (!phone.trim()) {
      setPhoneError('Enter a mobile number to send an SMS invite.')
      return
    }
    setPhoneError(undefined)
    try {
      setInviting(true)
      await api.post('/admin/members/invite', { phone: phone.trim() })
      Alert.alert('Invite Sent', `An SMS invite has been sent to ${phone.trim()}.`)
      closeInviteModal()
      fetchMembers()
    } catch (err: any) {
      Alert.alert(
        'Error',
        err?.message || err?.response?.data?.error?.message || 'Failed to send invite.',
      )
    } finally {
      setInviting(false)
    }
  }, [phone, fetchMembers, closeInviteModal])

  const header = (
    <NavHeader
      title="Team"
      divider="onScroll"
      scrolled={scrollHeader.scrolled}
      onLeadingPress={() => navigation.goBack()}
      actionLabel="Invite"
      onActionPress={() => setInviteModal(true)}
    />
  )

  if (loading) {
    return (
      <Screen scroll={false} header={header}>
        <View style={styles.skeletonWrap}>
          <SkeletonList rows={4} accessibilityLabel="Loading team members" />
        </View>
      </Screen>
    )
  }

  return (
    <Screen
      scroll
      onScroll={scrollHeader.onScroll}
      scrollEventThrottle={scrollHeader.scrollEventThrottle}
      contentStyle={styles.content}
      header={header}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
      }
    >
      {loadError && members.length === 0 ? (
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="user"
            title="Couldn’t load team"
            message={loadError}
            actionLabel="Try again"
            onActionPress={() => {
              setLoading(true)
              fetchMembers()
            }}
          />
        </View>
      ) : members.length === 0 ? (
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="user"
            title="No Team Members"
            message="Invite other tradies to join your team. Assign jobs and manage work together."
            actionLabel="Invite team member"
            onActionPress={() => setInviteModal(true)}
          />
        </View>
      ) : (
        <View style={styles.section}>
          <AppText variant="headline" weight="600" accessibilityRole="header">{`Team members · ${members.length}`}</AppText>
          <Group>
            {members.map((item, idx) => {
              const fullName =
                [item.firstName, item.lastName].filter(Boolean).join(' ') || 'Team Member'
              const trade = item.tradeType
                ? TRADE_TYPE_LABELS[item.tradeType] || item.tradeType
                : 'Tradie'
              const roleLabel = ROLE_LABELS[item.role] || item.role
              const role = item.isActive === false ? `${roleLabel} · Inactive` : roleLabel
              return (
                <View
                  key={item.memberId}
                  accessible
                  accessibilityLabel={[fullName, role, trade, item.phone].filter(Boolean).join(', ')}
                  style={[styles.member, idx > 0 && styles.divider]}
                >
                  <Avatar name={fullName} size={44} />
                  <View style={styles.details}>
                    <View style={styles.nameRow}>
                      <AppText variant="navTitle">{fullName}</AppText>
                      <AppText
                        variant="caption"
                        style={styles.role}
                        weight="600"
                        tone={item.isActive === false ? 'danger' : item.role === 'MEMBER' ? 'muted' : 'accent'}
                      >
                        {role}
                      </AppText>
                    </View>
                    <View style={styles.contact}>
                      <AppText variant="bodySm" tone="muted">{trade}</AppText>
                      {item.phone ? <SectionIcon name="phone"><AppText variant="bodySm" tone="muted" tabular>{item.phone}</AppText></SectionIcon> : null}
                    </View>
                  </View>
                </View>
              )
            })}
          </Group>
        </View>
      )}

      <Modal
        visible={inviteModal}
        transparent
        animationType={reducedMotion ? 'none' : 'fade'}
        onRequestClose={closeInviteModal}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            accessibilityViewIsModal
            onAccessibilityEscape={closeInviteModal}
            style={styles.modalSheet}
            contentContainerStyle={styles.modalContent}
          >
            <AppText variant="subtitle" accessibilityRole="header">
              Invite Team Member
            </AppText>
            <AppText variant="label" tone="muted" style={styles.modalSubtitle}>
              Enter the phone number of the tradie you’d like to invite. They’ll receive an SMS.
            </AppText>
            <TextField
              label="Phone number"
              placeholder="+61 4XX XXX XXX"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={(text) => {
                setPhone(text)
                if (phoneError) setPhoneError(undefined)
              }}
              error={phoneError}
              autoFocus
            />
            <View style={styles.modalActions}>
              <View style={styles.modalBtn}>
                <Button label="Cancel" variant="secondary" onPress={closeInviteModal} />
              </View>
              <View style={styles.modalBtn}>
                <Button
                  label="Send Invite" wrapLabel
                  onPress={sendInvite}
                  disabled={!phone.trim() || inviting}
                  loading={inviting}
                />
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  role: { backgroundColor: t.colors.fill, borderRadius: t.radius.pill, paddingVertical: t.space.xxs, paddingHorizontal: t.space.s, overflow: 'hidden' },
  skeletonWrap: {
    paddingTop: t.space.m,
  },
  content: {
    paddingTop: t.space.m,
    paddingBottom: t.space.xxl,
  },
  emptyWrap: {
    paddingTop: t.space.xl,
  },
  section: {
    gap: t.space.s,
  },
  member: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingVertical: t.space.sm, minHeight: 56 },
  details: { flex: 1, gap: t.space.xs },
  nameRow: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline',
    justifyContent: 'space-between', columnGap: t.space.s,
  },
  contact: { gap: t.space.s },
  divider: { borderTopColor: t.colors.hairline, borderTopWidth: 1 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    paddingHorizontal: t.space.m,
    paddingVertical: t.space.l,
  },
  modalSheet: {
    flexGrow: 0,
    maxHeight: '90%',
    backgroundColor: t.colors.bg,
    borderRadius: t.radius.panel,
    borderWidth: 1,
    borderColor: t.colors.hairline,
  },
  modalContent: {
    padding: t.space.m,
    gap: t.space.m,
  },
  modalSubtitle: {
    marginTop: -t.space.s,
  },
  modalActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: t.space.sm,
    marginTop: t.space.xs,
  },
  modalBtn: {
    flexGrow: 1,
    flexBasis: 134,
  },
}))
