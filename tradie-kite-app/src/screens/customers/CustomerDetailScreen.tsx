import React, { useImperativeHandle, useRef, useState } from 'react'
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, type TextInput, useWindowDimensions, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ProfileStackParamList } from '../../app/navigation/types'
import { HomeIndicatorSpace } from '../../components/shared/HomeIndicatorSpace'
import {
  AppText,
  Avatar,
  Button,
  EmptyState,
  ListRow,
  NavHeader,
  Screen,
  ScreenFooter,
  SectionLabel,
  SkeletonCard,
  SkeletonList,
  Banner,
  useTheme,
  TextField,
  makeStyles,
  useScrollHeader,
  type TextFieldProps,
} from '@tradiemate/ui-native'
import { useJobFormScroll } from '../../components/jobs/JobForm'
import { JobStatusPill } from '../../components/jobs/JobStatusPill'
import { invoiceDateLine } from '../invoices/invoiceDateLine'
import { InvoiceShortcuts } from '../invoices/InvoiceShortcuts'
import api from '../../services/apiService'
import { useAuthStore } from '../../store/auth.store'
import { formatAEST } from '../../utils/dates'
import { formatAUD } from '../../utils/gst'
import { jobStatusDisplay } from '../../utils/jobStatus'
import { invoiceStatusDisplay } from '../invoices/InvoiceDetailScreen'
import { customerKeys, type CustomerDetails } from './customerTypes'
import { saveSnapshot, snapshot, snapshotOwner } from '../../offline/snapshots'

type Props = NativeStackScreenProps<ProfileStackParamList, 'CustomerDetail'>
type CustomerRecord = Omit<CustomerDetails, 'jobs' | 'invoices' | 'outstandingCents'>
type Field = 'name' | 'phone' | 'email' | 'address' | 'suburb' | 'state' | 'postcode' | 'notes'
type CustomerChanges = Partial<Pick<CustomerRecord, Field>>

function contact(url: string) {
  Linking.openURL(url).catch(() =>
    Alert.alert('Could not open this link', 'Check the contact details or try another app.'),
  )
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const FIELDS: Array<{ field: Field; label: string; input?: Partial<TextFieldProps> }> = [
  { field: 'name', label: 'Name', input: { autoCapitalize: 'words', placeholder: 'e.g. Sarah Jenkins' } },
  {
    field: 'phone',
    label: 'Phone',
    input: { keyboardType: 'phone-pad', maxLength: 20, placeholder: 'e.g. 0412 345 678' },
  },
  {
    field: 'email',
    label: 'Email',
    input: {
      keyboardType: 'email-address',
      autoCapitalize: 'none',
      maxLength: 255,
      placeholder: 'e.g. sarah@example.com.au',
    },
  },
  { field: 'address', label: 'Street address', input: { autoCapitalize: 'words', placeholder: 'e.g. 12 Queen St' } },
  { field: 'suburb', label: 'Suburb', input: { autoCapitalize: 'words', placeholder: 'e.g. Brisbane City' } },
  { field: 'state', label: 'State', input: { autoCapitalize: 'characters', maxLength: 3, placeholder: 'e.g. QLD' } },
  {
    field: 'postcode',
    label: 'Postcode',
    input: { keyboardType: 'number-pad', maxLength: 4, placeholder: 'e.g. 4000' },
  },
  {
    field: 'notes',
    label: 'Notes',
    input: { multiline: true, numberOfLines: 3, placeholder: 'e.g. Side gate code 1234, dog in backyard' },
  },
]

function formatAddress(customer: Pick<CustomerDetails, 'address' | 'suburb' | 'state' | 'postcode'>): string {
  const locality = [customer.suburb, customer.state, customer.postcode].filter(Boolean).join(' ')
  return [customer.address, locality].filter(Boolean).join(', ')
}

function CustomerForm({
  scrollForm,
  submitRef,
  customer,
  saving,
  onSave,
  onCancel,
}: {
  scrollForm: ReturnType<typeof useJobFormScroll>
  submitRef: React.Ref<() => void>
  customer?: CustomerRecord
  saving: boolean
  onSave: (changes: CustomerChanges) => void
  onCancel: () => void
}) {
  const styles = useStyles()
  const rows = useRef<Partial<Record<Field, View | null>>>({})
  const inputs = useRef<Partial<Record<Field, TextInput | null>>>({})
  const [draft, setDraft] = useState<Partial<Record<Field, string>>>({})
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({})
  const name = (draft.name ?? customer?.name ?? '').trim()
  const phone = (draft.phone ?? customer?.phone ?? '').trim()
  const email = (draft.email ?? customer?.email ?? '').trim()

  useImperativeHandle(submitRef, () => submit)
  function submit() {
    const nextErrors: Partial<Record<Field, string>> = {}
    if (!name) nextErrors.name = 'Enter the customer’s name.'
    if (phone.replace(/\D/g, '').length < 8) nextErrors.phone = 'Enter a valid phone number.'
    if (email && !EMAIL_RE.test(email)) nextErrors.email = 'Enter a valid email address.'

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      inputs.current[Object.keys(nextErrors)[0] as Field]?.focus()
      return
    }
    setFieldErrors({})

    if (!customer) {
      onSave({ ...draft, name, phone, ...(draft.email !== undefined ? { email: email || null } : {}) })
      return
    }

    const changes: CustomerChanges = {}
    for (const { field } of FIELDS) {
      const value = field === 'notes' ? draft[field] : draft[field]?.trim()
      const previous = field === 'notes' ? customer[field] : customer[field]?.trim()
      if (value === undefined || value === (previous ?? '')) continue
      if (field === 'name' || field === 'phone') {
        changes[field] = value
      } else {
        changes[field] = value.trim() ? value : null
      }
    }
    if (Object.keys(changes).length) onSave(changes)
    else onCancel()
  }

  return (
    <View ref={scrollForm.content} collapsable={false} style={styles.form}>
      {[
        { title: 'Contact', fields: FIELDS.slice(0, 3) },
        { title: 'Service address', fields: FIELDS.slice(3, 7) },
        { title: 'Notes', fields: FIELDS.slice(7) },
      ].map(({ title, fields }) => (
        <View key={title} style={styles.formGroup}>
          {title !== 'Notes' && (
            <AppText variant="headline" accessibilityRole="header">
              {title}
            </AppText>
          )}
          {fields.map(({ field, label, input }) => (
            <View
              key={field}
              ref={(row) => {
                rows.current[field] = row
              }}
              collapsable={false}
            >
              <TextField
                onFocus={() => scrollForm.reveal(rows.current[field] ?? null)}
                ref={(inputRef) => {
                  inputs.current[field] = inputRef
                }}
                returnKeyType={field === 'notes' ? 'default' : 'next'}
                submitBehavior={field === 'notes' ? 'newline' : 'submit'}
                onSubmitEditing={() => {
                  const next = FIELDS[FIELDS.findIndex((f) => f.field === field) + 1]
                  if (next) inputs.current[next.field]?.focus()
                }}
                label={field === 'name' || field === 'phone' ? `${label} (required)` : label}
                value={draft[field] ?? customer?.[field] ?? ''}
                error={fieldErrors[field]}
                onChangeText={(value) => {
                  setDraft((previous) => ({ ...previous, [field]: value }))
                  if (fieldErrors[field]) setFieldErrors((prev) => ({ ...prev, [field]: undefined }))
                }}
                editable={!saving}
                {...input}
              />
            </View>
          ))}
        </View>
      ))}
      <View style={styles.formActions}>
        <Button label="Cancel" variant="text" wrapLabel disabled={saving} onPress={onCancel} fullWidth />
      </View>
    </View>
  )
}

function HistoryRow({ children, label, onPress }: {
  children: React.ReactNode
  label: string
  onPress: () => void
}) {
  const styles = useStyles()
  const [focused, setFocused] = useState(false)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [styles.historyRow, focused && styles.focus, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  )
}

export function CustomerDetailScreen(props: Props) {
  const profileId = useAuthStore((s) => s.profileContext?.activeProfile?.id)
  return <CustomerContent key={profileId} {...props} profileId={profileId} />
}

function CustomerContent({ navigation, route, profileId }: Props & { profileId?: string }) {
  const { scheme } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const tone = scheme === 'dark' ? 'default' : 'onInverse'
  const submitting = useRef(false)
  const scrollForm = useJobFormScroll()
  const submitForm = useRef<() => void>(null)
  const styles = useStyles()
  const customerId = route.params?.customerId
  const tradieId = useAuthStore((state) => state.tradieId)
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const detailKey = customerKeys.detail(tradieId, customerId, profileId)
  const detail = useQuery({
    queryKey: detailKey,
    initialData: () => customerId ? snapshot<CustomerDetails>('customer:' + customerId) : undefined,
    initialDataUpdatedAt: 0,
    networkMode: 'offlineFirst',
    queryFn: async ({ signal }) => {
      const owner = snapshotOwner()
      const response = await api.get<unknown, { data: CustomerDetails }>(`/customers/${customerId}`, { signal })
      if (owner !== snapshotOwner() || response.data?.id !== customerId || !Array.isArray(response.data?.jobs))
        throw new Error('Could not load customer.')
      saveSnapshot(owner, 'customer:' + customerId, response.data)
      return response.data
    },
    enabled: !!customerId,
    staleTime: 30_000,
  })

  const save = useMutation({
    mutationFn: async (changes: CustomerChanges) => {
      const response = customerId
        ? await api.patch<unknown, { data: CustomerRecord }>(`/customers/${customerId}`, changes)
        : await api.post<unknown, { data: CustomerRecord }>('/customers', changes)
      if (!response.data?.id || (customerId && response.data.id !== customerId))
        throw new Error('Could not confirm the saved customer.')
      return response.data
    },
    onSettled: () => {
      submitting.current = false
    },
    onSuccess: async (saved) => {
      if (customerId) await queryClient.cancelQueries({ queryKey: detailKey, exact: true })
      queryClient.setQueryData<CustomerDetails>(customerKeys.detail(tradieId, saved.id, profileId), (previous) => ({
        ...saved,
        jobs: previous?.jobs ?? [],
        invoices: previous?.invoices ?? [],
        outstandingCents: previous?.outstandingCents,
      }))
      queryClient.invalidateQueries({ queryKey: customerKeys.lists(tradieId, profileId) })
    },
  })

  const customer = detail.data
  const isNew = !customerId
  const back = () => {
    if (submitting.current) return
    if (editing) {
      if (!save.isPending) {
        save.reset()
        setEditing(false)
      }
    } else {
      navigation.goBack()
    }
  }

  const showForm = isNew || editing
  const scrollHeader = useScrollHeader()
  const fullAddress = customer ? formatAddress(customer) : ''
  const mapsUrl = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(fullAddress)
  const customerInvoices = customer?.invoices ?? []
  const outstandingCents = customer?.outstandingCents

  const startNewJobForCustomer = () => {
    if (!customer) return
    ;(navigation as any).navigate('Jobs', {
      screen: 'NewJob',
      initial: false,
      params: {
        customer: {
          id: customer.id,
          name: customer.name,
          phone: customer.phone,
          address: fullAddress || undefined,
        },
      },
    })
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      enabled={showForm}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <Screen
        scrollRef={scrollForm.scroll}
        key={showForm ? 'form' : 'details'}
        scroll
        onScroll={scrollHeader.onScroll}
        scrollEventThrottle={scrollHeader.scrollEventThrottle}
        contentStyle={[styles.content, width < 360 && styles.narrow]}
        header={
          <NavHeader
            title={isNew ? 'Add customer' : editing ? 'Edit customer' : 'Customer details'}
            leading={editing ? 'close' : 'back'}
            leadingLabel={editing ? 'Cancel editing' : 'Back to Customers'}
            divider="onScroll"
            scrolled={scrollHeader.scrolled}
            onLeadingPress={back}
            actionLabel={customer && !editing ? 'Edit' : undefined}
            actionDisabled={save.isPending}
            onActionPress={() => setEditing(true)}
          />
        }
        footer={
          showForm ? (
            <ScreenFooter divider>
              <View style={width < 360 ? styles.wideAction : undefined}>
                {save.isError && (
                  <AppText variant="label" tone="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
                    {save.error?.message || 'Could not save customer. Try again.'}
                  </AppText>
                )}
                <Button
                  label="Save customer"
                  size="md"
                  wrapLabel
                  loading={save.isPending}
                  disabled={save.isPending}
                  onPress={() => submitForm.current?.()}
                />
              </View>
            </ScreenFooter>
          ) : customer ? (
            <ScreenFooter divider>
              <View style={width < 360 ? styles.wideAction : undefined}>
                <Button
                  label="New job for customer"
                  icon="plus"
                  size="md"
                  wrapLabel
                  accessibilityLabel={`Create new job for ${customer.name}`}
                  onPress={startNewJobForCustomer}
                />
              </View>
            </ScreenFooter>
          ) : <HomeIndicatorSpace />
        }
      >
        {showForm ? (
          <CustomerForm
            scrollForm={scrollForm}
            submitRef={submitForm}
            customer={customer}
            saving={save.isPending}
            onCancel={back}
            onSave={(changes) => {
              if (submitting.current) return
              submitting.current = true
              save.mutate(changes, {
                onSuccess: (saved) => {
                  if (isNew) navigation.replace('CustomerDetail', { customerId: saved.id })
                  else setEditing(false)
                },
              })
            }}
          />
        ) : customer ? (
          <>
            {(detail.isError || detail.isPaused) && (
              <Banner
                tone="warning"
                title="Showing saved details. They may be out of date."
                message="Tap to retry"
                onPress={() => detail.refetch()}
              />
            )}
            <View style={styles.hero}>
              <View style={styles.person}>
                <Avatar name={customer.name} size={52} />
                <View style={styles.heroText}>
                  <AppText variant="heading" tone={tone} accessibilityRole="header">
                    {customer.name}
                  </AppText>
                  <AppText variant="body" tone={tone}>
                    {customer.phone}
                  </AppText>
                </View>
              </View>
              <InvoiceShortcuts
                actions={[
                  {
                    label: 'Call',
                    icon: 'phone',
                    accessibilityLabel: `Call ${customer.name}`,
                    disabled: !customer.phone,
                    onPress: () => contact('tel:' + customer.phone),
                  },
                  {
                    label: 'Message',
                    icon: 'message',
                    accessibilityLabel: `Message ${customer.name}`,
                    disabled: !customer.phone,
                    onPress: () => contact('sms:' + customer.phone),
                  },
                  ...(fullAddress
                    ? [
                        {
                          label: 'Maps',
                          icon: 'navigate' as const,
                          accessibilityLabel: `Navigate to ${customer.name}`,
                          onPress: () => contact(mapsUrl),
                        },
                      ]
                    : []),
                ]}
              />
            </View>
            <View style={styles.sectionCard}>
              <ListRow
                title="Email"
                subtitle={customer.email || 'No email'}
                chevron={!!customer.email}
                onPress={customer.email ? () => contact('mailto:' + customer.email) : undefined}
              />
              <ListRow
                title="Address"
                subtitle={fullAddress || 'No address'}
                chevron={!!fullAddress}
                divider={!!customer.notes}
                onPress={fullAddress ? () => contact(mapsUrl) : undefined}
              />
              {customer.notes ? <ListRow title="Notes" subtitle={customer.notes} divider={false} /> : null}
            </View>

            <View style={styles.stats}>
              {[
                {
                  label: 'Total paid',
                  value: customer.totalSpentCents == null ? '—' : formatAUD(customer.totalSpentCents),
                },
                { label: 'Outstanding', value: outstandingCents == null ? '—' : formatAUD(outstandingCents) },
                { label: 'Jobs', value: String(customer.jobs.length) },
              ].map(({ label, value }) => (
                <View key={label} accessible style={styles.stat}>
                  <AppText variant="caption" tone="muted">
                    {label}
                  </AppText>
                  <AppText variant="navTitle">{value}</AppText>
                </View>
              ))}
            </View>

            {/* Invoices History */}
            {customerInvoices.length > 0 ? (
              <View style={styles.section}>
                <SectionLabel
                  label="Invoices"
                  meta={`${customerInvoices.length} ${customerInvoices.length === 1 ? 'invoice' : 'invoices'}`}
                />
                <View>
                  {customerInvoices.map((inv) => {
                    const status = invoiceStatusDisplay(inv)
                    const date = invoiceDateLine(inv)
                    const amount = formatAUD(inv.totalCents)
                    const stacked = width / fontScale < 360 || amount.length > 11
                    const paidWithDate = inv.status === 'PAID' && !!inv.paidAt
                    return (
                      <HistoryRow
                        key={inv.id}
                        label={[inv.invoiceNumber, amount, !paidWithDate && status.label, date].filter(Boolean).join(', ')}
                        onPress={() =>
                          (navigation as any).navigate('Invoices', {
                            screen: 'InvoiceDetail',
                            initial: false,
                            params: {
                              invoice: {
                                ...inv,
                                customerId: customer.id,
                                customerName: customer.name,
                                customerPhone: customer.phone,
                                customerEmail: customer.email,
                              },
                            },
                          })
                        }
                      >
                        <View style={stacked ? styles.stack : styles.line}>
                          <AppText variant="navTitle" style={styles.reference}>{inv.invoiceNumber}</AppText>
                          <AppText variant="subtitle" tabular>{amount}</AppText>
                        </View>
                        <View style={stacked ? styles.stack : styles.line}>
                          <AppText variant="label" tone={paidWithDate ? 'accent' : 'muted'}>{date}</AppText>
                          {!paidWithDate && (
                            <AppText variant="label" weight="600" tone={inv.status === 'OVERDUE' ? 'danger' : 'default'}>
                              {status.label}
                            </AppText>
                          )}
                        </View>
                      </HistoryRow>
                    )
                  })}
                </View>
              </View>
            ) : null}

            {/* Job History */}
            <View style={styles.section}>
              <SectionLabel
                label="Job history"
                meta={
                  customer.jobs.length > 0
                    ? `${customer.jobs.length} ${customer.jobs.length === 1 ? 'job' : 'jobs'}`
                    : undefined
                }
              />
              {customer.jobs.length > 0 ? (
                <View>
                  {customer.jobs.map((job) => {
                    const date = formatAEST(new Date(job.completedAt ?? job.scheduledAt ?? job.createdAt), 'd MMM yyyy')
                    return (
                      <HistoryRow
                        key={job.id}
                        label={[job.title, date, jobStatusDisplay(job.status).label].join(', ')}
                        onPress={() =>
                          (navigation as any).navigate('Jobs', {
                            screen: 'JobDetail',
                            initial: false,
                            params: { jobId: job.id },
                          })
                        }
                      >
                        <AppText variant="bodyStrong">{job.title}</AppText>
                        <View style={styles.line}>
                          <AppText variant="label" tone="muted">{date}</AppText>
                          <JobStatusPill status={job.status} compact />
                        </View>
                      </HistoryRow>
                    )
                  })}
                </View>
              ) : (
                <EmptyState
                  icon="briefcase"
                  title="No jobs yet"
                  message="Book a job for this customer to start tracking work and invoices."
                />
              )}
            </View>
          </>
        ) : detail.isError ? (
          <EmptyState
            icon="alert"
            title="Could not load customer"
            message="Check your connection and try again."
            actionLabel="Try again"
            onActionPress={() => detail.refetch()}
          />
        ) : (
          <View style={styles.skeletonWrap}>
            <SkeletonCard variant="detail" accessibilityLabel="Loading customer" />
            <SkeletonList rows={4} trailing={false} accessibilityLabel="Loading customer history" />
          </View>
        )}
      </Screen>
    </KeyboardAvoidingView>
  )
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.bg },
  content: { gap: t.space.m, paddingVertical: t.space.m, paddingBottom: t.space.xl },
  wideAction: { marginHorizontal: -t.space.s },
  narrow: { paddingHorizontal: t.space.m },
  hero: { padding: t.space.m, borderRadius: t.radius.card, gap: t.space.m, backgroundColor: t.colors.surface },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    backgroundColor: t.scheme === 'dark' ? t.colors.surface : t.colors.inverse,
    padding: t.space.m,
    marginHorizontal: -t.space.m,
    marginTop: -t.space.m,
    borderTopLeftRadius: t.radius.card,
    borderTopRightRadius: t.radius.card,
  },
  heroText: { flex: 1, gap: 2 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  stat: { flexGrow: 1, gap: t.space.xs },
  section: { gap: t.space.xs },
  sectionCard: {
    paddingHorizontal: t.space.m,
    paddingVertical: t.space.xs,
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.card,
  },
  formGroup: { gap: t.space.sm, backgroundColor: t.colors.surface, borderRadius: t.radius.card, padding: t.space.m },
  historyRow: {
    minHeight: 48,
    paddingVertical: t.space.sm,
    gap: t.space.xs,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairline,
  },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: t.space.xs,
  },
  stack: { gap: t.space.xs },
  reference: { flexShrink: 1 },
  focus: { outlineWidth: 2, outlineColor: t.colors.accentText },
  pressed: { opacity: 0.72 },
  form: { gap: t.space.m },
  formActions: { gap: t.space.xs, marginTop: t.space.s },
  skeletonWrap: { gap: t.space.ml },
}))
