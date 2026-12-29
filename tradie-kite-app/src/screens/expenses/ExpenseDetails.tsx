import React, { useState } from 'react'
import { Alert, View } from 'react-native'
import { AppText, Button, Card, SectionLabel, SelectableRow, makeStyles } from '@tradiemate/ui-native'
import type { ExpenseCategory } from '@tradiemate/contracts'
import api from '../../services/apiService'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { pendingJobs } from '../../offline/jobs'
import { getLocalJobs } from '../../offline/repositories/jobRepository'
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

type Job = { id: string; title: string; customerName?: string | null; address?: string | null }
export type Details = { category: ExpenseCategory; job?: Job; receipt?: Receipt }

export function ExpenseDetails({ details, onChange, online }: {
  details: Details; onChange: (next: Details) => void; online: boolean
}) {
  const styles = useStyles()
  const [panel, setPanel] = useState<'category' | 'job' | null>(null)
  const [jobs, setJobs] = useState<Job[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(false)
  const { queue } = useOfflineQueue()

  const loadJobs = async (next?: string) => {
    if (loading) return
    setError(false)
    setLoading(true)
    try {
      if (!online) {
        setJobs(pendingJobs(await getLocalJobs(), queue))
        setCursor(null)
        return
      }
      const res = await api.get('/jobs?limit=8' + (next ? '&cursor=' + encodeURIComponent(next) : ''))
      const rows = res.data.jobs as Job[]
      setJobs(previous => next ? [...previous, ...rows] : rows)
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
      const selected = await chooseReceipt()
      if (selected) update({ receipt: selected })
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
          label={details.job ? `Job · ${details.job.title}` : 'Link job'}
          onPress={() => {
            if (panel === 'job') return setPanel(null)
            setPanel('job')
            loadJobs()
          }} />
        {panel === 'job' && (
          <View accessibilityRole="radiogroup" accessibilityLabel="Linked job">
            <SelectableRow title="No job" selected={!details.job} avatar={false} accessibilityRole="radio"
              onToggle={() => update({ job: undefined })} />
            {jobs.map(job => (
              <SelectableRow key={job.id} title={job.title} subtitle={job.customerName || job.address || undefined}
                selected={details.job?.id === job.id} avatar={false} accessibilityRole="radio"
                onToggle={() => update({ job })} />
            ))}
            {!loading && !error && !jobs.length && <AppText tone="muted">No jobs available.</AppText>}
            {(error || cursor || loading) && (
              <Button label={error ? 'Retry loading jobs' : 'Load more jobs'} variant="secondary" style={styles.action}
                size="sm" loading={loading} onPress={() => loadJobs(cursor ?? undefined)} />
            )}
          </View>
        )}
        <Button variant="secondary" size="sm" wrapLabel style={styles.action}
          label={details.receipt ? `Remove · ${details.receipt.name}` : 'Attach receipt'} icon="receipt"
          disabled={!online && !details.receipt} onPress={selectReceipt} />
        <AppText tone="muted" variant="caption">
          {online ? 'JPEG, PNG or PDF up to 5 MB.' : 'You can attach a receipt after the expense syncs.'}
        </AppText>
      </Card>
    </View>
  )
}

const useStyles = makeStyles(t => ({
  section: { gap: t.space.s },
  action: { minHeight: 48 },
}))
