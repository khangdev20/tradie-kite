import { Group } from '../../components/shared/Group'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { FlatList, Keyboard, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import {
  AppText, Avatar, Button, EmptyState, NavHeader, Screen, ScreenFooter, SegmentedControl, SelectableRow,
  CheckCircle, TextField, makeStyles,
} from '@tradiemate/ui-native'
import type { InvoicesStackParamList } from '../../app/navigation/types'
import { ReadStatus } from '../../components/shared/ReadStatus'
import { useScreenRead } from '../../hooks/useScreenRead'
import { useDiscardChanges } from '../../hooks/useDiscardChanges'
import { snapshotOwner } from '../../offline/snapshots'
import { useAppTranslation } from '../../i18n'
import { calculateGST, formatAUD, lineAmountCents, parseAmountToCents, parseQuantity } from '../../utils/gst'
import {
  readCustomers, readUpcomingJobs, saveDraft, type Customer, type Quote, type QuoteKind, type QuoteLine,
} from './quotes'

type Navigation = NativeStackNavigationProp<InvoicesStackParamList, 'Quote'>
type FormItem = { key: number; description: string; kind: QuoteKind; quantity: string; price: string }
const emptyItem = (key: number): FormItem => ({ key, description: '', kind: 'labour', quantity: '1', price: '' })

function parseLine(item: FormItem): QuoteLine | null {
  const quantity = parseQuantity(item.quantity)
  const description = item.description.trim()
  const unitPriceCents = parseAmountToCents(item.price)
  if (!description || quantity === null || quantity > 99999 ||
      !/^\d+(\.\d{0,2})?$/.test(item.price) || unitPriceCents == null || unitPriceCents > 999999999) return null
  return { description, quantity, unitPriceCents, kind: item.kind }
}

function ChooseCustomer({ navigation, choose, onBack, selectedId }: {
  navigation: Navigation; choose: (c: Customer) => void; onBack: () => void; selectedId?: string
}) {
  const { t } = useAppTranslation()
  const styles = useStyles()
  const [search, setSearch] = useState('')
  const customers = useScreenRead(navigation, readCustomers)
  const query = search.trim().toLowerCase()
  const filtered = customers.data?.filter(c => [c.name, c.phone, c.suburb].some(s => s?.toLowerCase().includes(query)))
  return (
    <Screen header={<NavHeader title={t('quotes.customer')} onLeadingPress={onBack} />}>
      <TextField
        value={search}
        onChangeText={setSearch}
        accessibilityLabel={t('quotes.search')}
        placeholder={t('quotes.search')}
        leadingIcon="search"
        containerStyle={styles.search}
      />
      <ReadStatus read={customers} saved={!!customers.data} label={t('quotes.customers')} />
      <FlatList
        keyboardShouldPersistTaps="handled"
        data={filtered}
        keyExtractor={c => c.id}
        ListEmptyComponent={customers.data ? (
          <EmptyState title={t(customers.data.length ? 'quotes.none' : 'quotes.noCustomer')} />
        ) : null}
        renderItem={({ item, index }) => {
          const checked = selectedId === item.id
          const contact = [item.suburb, item.phone].filter(Boolean).join(' · ')
          return (
            <Pressable
              accessibilityRole="radio"
              accessibilityLabel={[item.name, contact].filter(Boolean).join(', ')}
              accessibilityState={{ checked }}
              onPress={() => { Keyboard.dismiss(); choose(item) }}
              style={({ pressed }) => [
                styles.choice, index === 0 && styles.first, index + 1 === filtered?.length && styles.last,
                checked && styles.chosen, pressed && styles.pressed,
              ]}
            >
              <CheckCircle checked={checked} />
              <Avatar name={item.name} />
              <View style={styles.flex}>
                <AppText variant="bodyStrong">{item.name}</AppText>
                {item.suburb ? <AppText variant="label" tone="muted">{item.suburb}</AppText> : null}
                {item.phone ? <AppText variant="label" tone="muted">{item.phone}</AppText> : null}
              </View>
            </Pressable>
          )
        }}
      />
    </Screen>
  )
}

function JobChoice({ navigation, customerId, jobId, select }: {
  navigation: Navigation; customerId: string; jobId: string | null | undefined; select: (id: string | null) => void
}) {
  const { t } = useAppTranslation()
  const jobs = useScreenRead(navigation, useCallback(() => readUpcomingJobs(customerId), [customerId]))
  return (
    <View>
      <AppText variant="label" tone="muted" accessibilityRole="header">{t('quotes.when')}</AppText>
      <ReadStatus read={jobs} saved={!!jobs.data} label={t('quotes.jobs')} />
      {jobId && jobs.data && !jobs.data.some(job => job.id === jobId) ? (
        <AppText tone="danger" accessibilityRole="alert">{t('quotes.selectJob')}</AppText>
      ) : null}
      <SelectableRow
        accessibilityRole="radio" avatar={false} title={t('quotes.newJob')}
        selected={jobId === null} onToggle={() => select(null)}
      />
      {jobs.data?.map(job => (
        <SelectableRow
          key={job.id} accessibilityRole="radio" avatar={false}
          title={job.title} selected={jobId === job.id} onToggle={() => select(job.id)}
        />
      ))}
    </View>
  )
}

export function QuoteEditor({ navigation, quote, gstRegistered }: {
  navigation: Navigation; quote?: Quote; gstRegistered: boolean
}) {
  const { t } = useAppTranslation()
  const styles = useStyles()
  const [customer, setCustomer] = useState<Customer | undefined>(
    quote ? { id: quote.customerId, name: quote.customerName } : undefined,
  )
  // null explicitly creates a job. A changed customer must not inherit that choice from a linked job.
  const [jobId, setJobId] = useState<string | null | undefined>(quote?.jobId ?? null)
  const [choosing, setChoosing] = useState(false)
  const [owner] = useState(snapshotOwner)
  const [savedId, setSavedId] = useState<string>()
  const [items, setItems] = useState<FormItem[]>(() => quote?.items.map((line, key) => ({
    key, description: line.description, kind: line.kind, quantity: String(Number(line.quantity)),
    price: (line.unitPriceCents / 100).toFixed(2),
  })) ?? [emptyItem(0)])
  const next = useRef(items.length)
  const lastRequest = useRef<{ body: string; key: string } | null>(null)
  const submitting = useRef(false)
  const mounted = useRef(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const draftContents = JSON.stringify([customer?.id, jobId, items])
  const initial = useRef(draftContents)
  const closePicker = () => setChoosing(false)
  useDiscardChanges(navigation, 'quote', !savedId && initial.current !== draftContents, saving,
    choosing ? closePicker : undefined)
  // Saving may finish while a notification has taken the user to another tab.
  // Release the removal guard first and finish this transition once on focus.
  const returned = useRef(false)
  useEffect(() => {
    if (!savedId) return
    const finish = () => {
      if (returned.current || owner !== snapshotOwner() || !navigation.isFocused()) return
      returned.current = true
      if (quote) navigation.goBack()
      else navigation.replace('Quote', { quoteId: savedId })
    }
    if (navigation.isFocused()) finish()
    else return navigation.addListener('focus', finish)
  }, [savedId, owner, navigation, quote])
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  if (!customer || choosing) return (
    <ChooseCustomer navigation={navigation} selectedId={customer?.id} onBack={choosing ? closePicker : navigation.goBack}
      choose={nextCustomer => {
        if (owner !== snapshotOwner()) return
        if (customer?.id !== nextCustomer.id) {
          setCustomer(nextCustomer)
          if (jobId !== null) setJobId(undefined)
          setError(jobId === null ? '' : t('quotes.selectJob'))
        }
        closePicker()
      }}
    />
  )

  const lines = items.map(parseLine).filter((line): line is QuoteLine => line !== null)
  const subtotal = lines.reduce((sum, line) => sum + lineAmountCents(line.quantity, line.unitPriceCents), 0)
  const { gst, total } = calculateGST(subtotal, gstRegistered)
  const valid = lines.length === items.length && total > 0 && total <= 2147483647

  function change(key: number, patch: Partial<FormItem>) {
    setItems(previous => previous.map(item => item.key === key ? { ...item, ...patch } : item))
    setError('')
  }

  async function save() {
    if (!customer || submitting.current || savedId || owner !== snapshotOwner()) return
    if (jobId === undefined) return setError(t('quotes.selectJob'))
    if (!valid) return setError(t('quotes.invalid'))
    Keyboard.dismiss()
    submitting.current = true
    setSaving(true)
    setError('')
    const draft = { customerId: customer.id, jobId, items: lines }
    const body = JSON.stringify(draft)
    if (lastRequest.current?.body !== body) {
      lastRequest.current = { body, key: `quote:${Date.now()}:${Math.random().toString(36).slice(2)}` }
    }
    try {
      const id = await saveDraft(draft, lastRequest.current.key, quote)
      if (mounted.current && owner === snapshotOwner()) setSavedId(id)
    } catch (e) {
      const code = (e as { code?: string }).code
      if (mounted.current) setError(t(code === 'QUOTE_CHANGED' ? 'quotes.changed' :
        code === 'QUOTE_JOB_UNAVAILABLE' ? 'quotes.selectJob' : 'quotes.saveError'))
    } finally {
      submitting.current = false
      if (mounted.current) setSaving(false)
    }
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <Screen
        scroll
        header={<NavHeader title={t(quote ? 'quotes.edit' : 'quotes.create')} onLeadingPress={navigation.goBack} />}
        footer={
          <ScreenFooter divider>
            {error ? <AppText variant="label" tone="danger" accessibilityRole="alert">{error}</AppText> : null}
            <View style={styles.row}>
              <AppText variant="label" tone="muted">{t('quotes.gst')} {formatAUD(gst)}</AppText>
              <AppText variant="navTitle" tabular>{t('quotes.total')} {formatAUD(total)}</AppText>
            </View>
            <Button label={t('quotes.save')} disabled={!!savedId} loading={saving} onPress={save} />
          </ScreenFooter>
        }
      >
        <View style={styles.form} pointerEvents={saving || savedId ? 'none' : 'auto'}
          accessibilityElementsHidden={saving || !!savedId}
          importantForAccessibility={saving || savedId ? 'no-hide-descendants' : 'auto'}>
          <Group spaced>
            <View style={styles.row}>
              <Avatar name={customer.name} size={44} tone="soft" />
              <AppText style={styles.name} variant="navTitle">{customer.name}</AppText>
              <Button
                label={t('quotes.switch')} variant="text" size="sm"
                onPress={() => { Keyboard.dismiss(); setChoosing(true) }}
              />
            </View>
            <JobChoice navigation={navigation} customerId={customer.id} jobId={jobId}
              select={id => { setJobId(id); setError('') }} />
          </Group>
          {items.map(({ key, description, quantity, price, kind }, i) => (
            <View key={key} style={styles.line}>
              <View style={styles.row}>
                <AppText variant="bodyStrong" accessibilityRole="header">{t('quotes.line', { number: i + 1 })}</AppText>
                {items.length > 1 ? (
                  <Button
                    label={t('quotes.remove')}
                    accessibilityLabel={t('quotes.removeItem', { number: i + 1 })}
                    size="sm"
                    variant="text"
                    onPress={() => setItems(current => current.filter(item => item.key !== key))}
                  />
                ) : null}
              </View>
              <SegmentedControl<QuoteKind>
                accessibilityLabel={t('quotes.type', { number: i + 1 })}
                options={[
                  { label: t('quotes.labour'), value: 'labour' },
                  { label: t('quotes.material'), value: 'material' },
                  { label: t('quotes.call_out'), value: 'call_out' },
                ]}
                value={kind}
                onChange={value => change(key, { kind: value })}
              />
              <TextField
                label={t('quotes.description')} value={description} maxLength={250}
                onChangeText={value => change(key, { description: value })}
              />
              <View style={styles.row}>
                <TextField
                  label={t('quotes.quantity')} value={quantity} keyboardType="decimal-pad"
                  containerStyle={styles.field} onChangeText={value => change(key, { quantity: value })}
                />
                <TextField
                  label={t('quotes.price')} value={price} keyboardType="decimal-pad"
                  containerStyle={styles.field} onChangeText={value => change(key, { price: value })}
                />
              </View>
            </View>
          ))}
          {items.length < 50 ? (
            <Button
              label={t('quotes.add')} variant="secondary" icon="plus"
              onPress={() => setItems([...items, emptyItem(next.current++)])}
            />
          ) : null}
        </View>
      </Screen>
    </KeyboardAvoidingView>
  )
}

const useStyles = makeStyles(t => ({
  flex: { flex: 1 },
  form: { paddingVertical: t.space.m, gap: t.space.m },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: t.space.sm },
  name: { flexGrow: 1, flexBasis: 105 },
  line: { gap: t.space.sm, borderWidth: 1, borderColor: t.colors.hairline, padding: t.space.sm, borderRadius: t.radius.card },
  field: { flexBasis: 120, flexGrow: 1 },
  choice: {
    flexDirection: 'row', alignItems: 'center', gap: t.space.sm, minHeight: 68, padding: t.space.sm,
    borderWidth: 1, borderTopWidth: 0, borderColor: t.colors.hairline,
  },
  first: { borderTopWidth: 1, borderTopLeftRadius: t.radius.card, borderTopRightRadius: t.radius.card },
  last: { borderBottomLeftRadius: t.radius.card, borderBottomRightRadius: t.radius.card },
  chosen: { backgroundColor: t.colors.ctaTint },
  pressed: { opacity: 0.7 },
  search: { marginVertical: t.space.sm },
}))
