import React, { useMemo, useState } from 'react'
import { Alert, Keyboard, View } from 'react-native'
import { AppText, Button, Card, SearchField, SectionLabel, SelectableRow, makeStyles } from '@tradiemate/ui-native'
import type { ExpenseCategory } from '@tradiemate/contracts'
import api from '../../services/apiService'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { pendingJobs } from '../../offline/jobs'
import { getLocalJobs } from '../../offline/repositories/jobRepository'
import { snapshotOwner } from '../../offline/snapshots'
import { useAppTranslation } from '../../i18n'
import type { ListedJob } from '../../services/jobListRead'
import { chooseReceipt, type Receipt } from './receipts'

export const categoryNames: Record<ExpenseCategory, string> = {
  MATERIALS: 'Materials',
  TOOLS: 'Tools & equipment',
  VEHICLE: 'Vehicle & fuel',
  SUBCONTRACTORS: 'Subcontractors',
  INSURANCE: 'Insurance',
  OFFICE: 'Office & admin',
  OTHER: 'Other',
}

type Job = Pick<ListedJob, 'id' | 'title' | 'customerName' | 'address' | 'suburb' | 'scheduledAt'>
export type Details = { category: ExpenseCategory; job?: Job; receipt?: Receipt }

function describeJobs(jobs: Job[], language: string, reference: (id: string) => string) {
  const date = new Intl.DateTimeFormat(language, {
    day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
  })
  const counts = new Map<string, number>()
  const refs = new Map<string, number>()
  const rows = jobs.map(job => {
    const time = job.scheduledAt ? Date.parse(job.scheduledAt) : NaN
    const address = job.address?.trim()
    const suburb = job.suburb?.trim()
    const place = [address, suburb && !address?.toLowerCase().includes(suburb.toLowerCase()) && suburb]
      .filter(Boolean).join(', ')
    const customer = job.customerName?.trim()
    const subtitle = [
      Number.isFinite(time) && date.format(time), place, customer && !job.title.includes(customer) && customer,
    ].filter(Boolean).join(' · ')
    const label = job.title + ' ' + subtitle
    counts.set(label, (counts.get(label) ?? 0) + 1)
    const shortId = job.id.replace(/^local-job-/, '').slice(-8)
    refs.set(shortId, (refs.get(shortId) ?? 0) + 1)
    return { job, subtitle, label, shortId, missing: !place || !Number.isFinite(time) }
  })
  return rows.map(({ job, subtitle, label, shortId, missing }) => ({
    job,
    subtitle: missing || counts.get(label)! > 1
      ? [subtitle, reference(refs.get(shortId) === 1 ? shortId : job.id)].filter(Boolean).join(' · ')
      : subtitle,
  }))
}

export function ExpenseDetails({ details, onChange, online }: {
  details: Details; onChange: (next: Details) => void; online: boolean
}) {
  const styles = useStyles()
  const { t, language } = useAppTranslation()
  const [panel, setPanel] = useState<'category' | 'job' | null>(null)
  const [jobs, setJobs] = useState<Job[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(false)
  const { queue, resolveId } = useOfflineQueue()
  const [query, setQuery] = useState('')
  const [owner] = useState(snapshotOwner)
  const selected = details.job
  const selectedId = selected && (resolveId?.(selected.id) ?? selected.id)
  const rows = useMemo(() => {
    const data = selected && !jobs.some(job => job.id === selected.id || job.id === selectedId)
      ? [selected, ...jobs] : jobs
    return describeJobs(data, language, id => t('fieldEditor.jobRef', { id }))
  }, [jobs, language, selected, selectedId, t])
  const selectedRow = selected && rows.find(row => row.job.id === selectedId || row.job.id === selected.id)
  const needle = query.trim().toLowerCase()
  const matches = needle ? rows.filter(({ job, subtitle }) =>
    [job.title, job.customerName, subtitle].some(value => value?.toLowerCase().includes(needle))) : rows

  const loadJobs = async (next?: string) => {
    if (loading || owner !== snapshotOwner()) return
    setError(false)
    setLoading(true)
    try {
      if (!online) {
        const local = await getLocalJobs()
        if (owner !== snapshotOwner()) return
        setJobs(pendingJobs(local, queue))
        setCursor(null)
        return
      }
      const res = await api.get('/jobs?limit=8' + (next ? '&cursor=' + encodeURIComponent(next) : ''))
      if (owner !== snapshotOwner()) return
      const page = res.data.jobs as Job[]
      if (!Array.isArray(page) || !page.every(job => job?.id && typeof job.title === 'string')) throw new Error()
      setJobs(previous => next ? [...previous, ...page] : page)
      setCursor(res.data.meta?.nextCursor || null)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }

  const update = (change: Partial<Details>) => {
    onChange({ ...details, ...change })
    setPanel(null)
  }

  const selectReceipt = async () => {
    try {
      if (details.receipt) return update({ receipt: undefined })
      const receipt = await chooseReceipt()
      if (receipt && owner === snapshotOwner()) update({ receipt })
    } catch (err) {
      Alert.alert('Couldn’t attach receipt', err instanceof Error ? err.message : 'Try again.')
    }
  }

  return (
    <View style={styles.section}>
      <SectionLabel label="Category & records" />
      <Card tone="surface" padding="md" style={styles.section}>
        <Button variant="secondary" size="sm" wrapLabel style={styles.action}
          label={`Category · ${categoryNames[details.category]}`} icon="chevronDown"
          onPress={() => setPanel(panel === 'category' ? null : 'category')} />
        {panel === 'category' && (
          <View accessibilityRole="radiogroup" accessibilityLabel="Expense category">
            {(Object.keys(categoryNames) as ExpenseCategory[]).map(category => (
              <SelectableRow key={category} title={categoryNames[category]} selected={details.category === category}
                avatar={false} accessibilityRole="radio" onToggle={() => update({ category })} />
            ))}
          </View>
        )}
        <Button variant="secondary" size="sm" wrapLabel style={styles.action}
          label={selectedRow ? t('fieldEditor.jobLabel', { title: selectedRow.job.title }) + '\n' + selectedRow.subtitle
            : t('fieldEditor.jobLink')}
          onPress={() => {
            if (panel === 'job') return setPanel(null)
            setQuery('')
            setCursor(null)
            setPanel('job')
            loadJobs()
          }} />
        {panel === 'job' && (
          <View>
            {(rows.length > 1 || cursor || query) ? (
              <SearchField accessibilityLabel={t('fieldEditor.jobSearch')} placeholder={t('fieldEditor.jobSearch')}
                value={query} onChangeText={setQuery} />
            ) : null}
            <View accessibilityRole="radiogroup" accessibilityLabel={t('fieldEditor.jobPicker')}>
              <SelectableRow title={t('fieldEditor.noJob')} selected={!selected} avatar={false} accessibilityRole="radio"
                onToggle={() => { Keyboard.dismiss(); update({ job: undefined }) }} />
              {matches.map(({ job, subtitle }) => (
                <SelectableRow key={job.id} title={job.title} subtitle={subtitle}
                  selected={selectedRow?.job.id === job.id} avatar={false} accessibilityRole="radio"
                  onToggle={() => { Keyboard.dismiss(); update({ job }) }} />
              ))}
            </View>
            {!loading && !error && !matches.length && (
              <AppText tone="muted" accessibilityLiveRegion="polite">
                {t(needle ? 'fieldEditor.noneFound' : 'fieldEditor.noJobs')}
              </AppText>
            )}
            {(error || cursor || loading) && (
              <Button label={t(error ? 'fieldEditor.retryJobs' : 'fieldEditor.moreJobs')} variant="secondary" style={styles.action}
                size="sm" loading={loading} onPress={() => loadJobs(cursor ?? undefined)} />
            )}
          </View>
        )}
        <Button variant="secondary" size="sm" wrapLabel style={styles.action}
          label={details.receipt ? `Remove · ${details.receipt.name}` : 'Attach receipt'} icon="receipt"
          disabled={!online && !details.receipt} onPress={selectReceipt} />
        <AppText tone="muted" variant="caption">
          {online ? 'JPEG, PNG or PDF up to 5 MB. Cover card numbers and signatures before attaching a receipt.' : 'You can attach a receipt after the expense syncs.'}
        </AppText>
      </Card>
    </View>
  )
}

const useStyles = makeStyles(t => ({
  section: { gap: t.space.s },
  action: { minHeight: 48 },
}))
