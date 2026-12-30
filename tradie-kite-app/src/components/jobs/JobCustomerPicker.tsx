import React, { useEffect, useMemo, useState } from 'react'
import { Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, View } from 'react-native'
import { AppText, Button, NavHeader, Screen, SearchField, makeStyles, useTheme } from '@tradiemate/ui-native'
import { useAppTranslation } from '../../i18n'
import { snapshot, snapshotOwner } from '../../offline/snapshots'
import api from '../../services/apiService'
import { allPages } from '../shared/activity'

export type JobCustomer = { id: string; name: string; phone: string; suburb?: string | null }

const normalPhone = (phone: string) => phone.replace(/\D/g, '').replace(/^61(?=\d{9}$)/, '0')
const validContact = (row: JobCustomer) => typeof row?.id === 'string' && !!row.id &&
  typeof row.name === 'string' && typeof row.phone === 'string'
function cachedCustomers() {
  const rows = snapshot<JobCustomer[]>('customers')
  return Array.isArray(rows) ? rows.filter(validContact) : []
}

// The directory uses a literal substring search. Query a short group of digits
// shared by 0412-345-678, 0412 345 678 and +61412345678, then compare full numbers.
async function loadCustomers(phone?: string) {
  const owner = snapshotOwner()
  const search = phone ? normalPhone(phone).slice(-3) : undefined
  return allPages<JobCustomer>(async cursor => {
    const response = await api.get<unknown, {
      success: boolean; data: { customers: JobCustomer[]; meta?: { nextCursor?: string } }
    }>('/customers', { params: { limit: 100, cursor, search } })
    if (owner !== snapshotOwner() || !response?.success || !Array.isArray(response.data?.customers)) {
      throw new Error('Customers unavailable')
    }
    if (!response.data.customers.every(validContact)) throw new Error('Invalid contact')
    return { rows: response.data.customers, next: response.data.meta?.nextCursor }
  })
}

export async function checkJobPhone(phone: string, online: boolean) {
  const current = online ? await loadCustomers(phone).catch(() => undefined) : undefined
  const rows = current ?? cachedCustomers()
  return {
    verified: !!current,
    matches: rows.filter(row => row.phone && normalPhone(row.phone) === normalPhone(phone)),
  }
}

type Props = {
  online: boolean
  linked: boolean
  matches?: JobCustomer[]
  onChoose: (contact?: JobCustomer) => void
  onClose: () => void
}

export function JobCustomerPicker({ online, linked, matches, onChoose, onClose }: Props) {
  const { t } = useAppTranslation()
  const { colors } = useTheme()
  const styles = useStyles()
  const [owner] = useState(snapshotOwner)
  const [query, setQuery] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [rows, setRows] = useState(matches ?? [])
  const [loading, setLoading] = useState(!matches)
  const [cached, setCached] = useState(false)

  useEffect(() => {
    if (matches) return
    let active = true
    setLoading(true)
    const read = online ? loadCustomers().catch(() => undefined) : Promise.resolve(undefined)
    read.then(current => {
      if (!active || owner !== snapshotOwner()) return
      setCached(!current)
      setRows(current ?? cachedCustomers())
      setLoading(false)
    })
    return () => { active = false }
  }, [attempt, matches, online, owner])

  const visible = useMemo(() => {
    const text = query.trim().toLowerCase()
    const digits = normalPhone(text)
    return rows.filter(row => row.name?.toLowerCase().includes(text) ||
      (!!digits && !!row.phone && normalPhone(row.phone).includes(digits)))
  }, [rows, query])

  const confirm = (contact?: JobCustomer) => {
    if (owner !== snapshotOwner()) return
    Alert.alert(
      t(contact ? 'fieldJob.confirm' : 'fieldJob.unlink'),
      contact ? [contact.name, contact.phone, t('fieldJob.keepSite')].join('\n') : t('fieldJob.unlinkHelp'),
      [
        { text: t('jobForm.cancel'), style: 'cancel' },
        { text: t(contact ? 'fieldJob.use' : 'fieldJob.new'), onPress: () => {
          if (owner === snapshotOwner()) onChoose(contact)
        } },
      ],
    )
  }
  if (owner !== snapshotOwner()) return null
  return (
    <Modal visible onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        accessibilityViewIsModal onAccessibilityEscape={onClose}>
        <Screen header={<NavHeader title={t(matches ? 'fieldJob.choose' : 'fieldJob.find')}
          leadingLabel={t('jobForm.cancel')} onLeadingPress={onClose} />}>
          <FlatList
            data={visible}
            keyboardShouldPersistTaps="handled"
            keyExtractor={row => row.id}
            contentContainerStyle={styles.list}
            ListHeaderComponent={
              <View style={styles.group}>
                {matches ? (
                  <>
                    <AppText accessibilityRole="alert" variant="bodyStrong">{t('fieldJob.duplicate')}</AppText>
                    <AppText tone="muted">{t('fieldJob.duplicateHelp')}</AppText>
                    <Button label={t('fieldJob.editPhone')} size="sm" variant="secondary" wrapLabel onPress={onClose} />
                  </>
                ) : (
                  <>
                    <SearchField accessibilityLabel={t('fieldJob.search')} placeholder={t('fieldJob.search')}
                      value={query} onChangeText={setQuery} autoCapitalize="none" />
                    {linked ? <Button label={t('fieldJob.new')} variant="text" size="sm" wrapLabel onPress={() => confirm()} /> : null}
                    {cached ? <AppText tone="muted" accessibilityLiveRegion="polite">{t('fieldJob.cached')}</AppText> : null}
                    {cached && online ? <Button label={t('fieldJob.retry')} size="sm" variant="secondary" wrapLabel
                      onPress={() => setAttempt(n => n + 1)} disabled={loading} /> : null}
                  </>
                )}
              </View>
            }
            ListEmptyComponent={<AppText tone="muted" accessibilityLiveRegion="polite">{t(loading ? 'fieldJob.loading' : 'fieldJob.empty')}</AppText>}
            renderItem={({ item }) => {
              const info = [item.phone, item.suburb].filter(Boolean).join(' · ')
              return (
                <Pressable accessibilityRole="button" accessibilityLabel={item.name + ', ' + info}
                  onPress={() => confirm(item)}
                  style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.fill }]}>
                  <AppText variant="bodyStrong">{item.name}</AppText>
                  <AppText tone="muted">{info}</AppText>
                </Pressable>
              )
            }}
          />
        </Screen>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const useStyles = makeStyles(t => ({
  root: { flex: 1, backgroundColor: t.colors.bg },
  group: { gap: t.space.sm, paddingVertical: t.space.sm },
  list: { paddingBottom: 48 },
  row: {
    minHeight: 48, paddingVertical: t.space.sm, gap: t.space.xs,
    borderBottomWidth: 1, borderBottomColor: t.colors.hairline,
  },
}))
