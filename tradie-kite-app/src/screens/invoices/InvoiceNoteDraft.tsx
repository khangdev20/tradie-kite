import React, { useCallback, useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, BackHandler, Pressable, View } from 'react-native'
import { AppText, Button, Card, Icon, makeStyles } from '@tradiemate/ui-native'
import api, { ApiError } from '../../services/apiService'
import { snapshotOwner } from '../../offline/snapshots'
import { formatAUD } from '../../utils/gst'
import { hasUnsavedNotes } from '../jobs/useJobNotes'
import { readInvoiceQuotes, type InvoiceQuote } from './AcceptedQuote'
import { Check, DraftLineFields } from './InvoiceDraftFields'
import { presets } from './InvoicePresets'
import { manualItem, possibleDuplicate, readSuggestions, type ManualItem, type ReviewLine } from './draftLines'

type Props = {
  jobId: string
  profileId: string
  initialOpen?: boolean
  quote?: InvoiceQuote
  quotes: InvoiceQuote[]
  gstRegistered: boolean
  items: ManualItem[]
  navigation: { addListener?(name: 'blur', onBlur: () => void): () => void }
  onApply: (lines: ManualItem[]) => void
  onRefresh: () => void
}
type Source = { notes: string; updatedAt: string }
type Stage = 'closed' | 'loading' | 'select' | 'sending' | 'review' | 'checking'
const announce = (message: string) => AccessibilityInfo.announceForAccessibility(message)

function ReviewItem({ line, index, duplicate, edit, remove, busy }: {
  line: ReviewLine; index: number; duplicate: boolean; edit: (patch: Partial<ReviewLine>) => void
  remove: () => void; busy: boolean
}) {
  const styles = useStyles()
  const [prices, showPrices] = useState(false)
  const name = 'Item ' + (index + 1)
  const valid = !!manualItem(line)
  const update = (patch: Partial<ReviewLine>) => edit({ ...patch, selected: false, confirmed: false })
  return (
    <View style={styles.section}>
      <View style={styles.row}>
        <AppText variant="bodyStrong" style={styles.grow} accessibilityRole="header">{name}</AppText>
        <Button label="Remove" variant="text" fullWidth={false} size="sm" accessibilityLabel={'Remove draft ' + name}
          disabled={busy} onPress={remove} />
      </View>
      <DraftLineFields line={line} index={index} update={update} busy={busy} />
      {!valid && <AppText variant="label" tone="muted">
        {!line.price.trim() ? 'Needs a price' : 'Check description, unit, quantity and price'} · Not added
      </AppText>}
      <Button variant="text" size="sm" label={prices ? 'Hide preset prices' : 'Choose a preset price'}
        disabled={busy} onPress={() => showPrices(!prices)} />
      {prices && presets.map(p => <Button key={p.label} size="sm" variant="secondary" wrapLabel
        label={p.label + ' · ' + formatAUD(p.price)} disabled={busy}
        onPress={() => { update({ price: (p.price / 100).toFixed(2) }); showPrices(false) }} />)}
      {duplicate && <Check label="Possible duplicate · Confirm this is additional work"
        checked={line.confirmed} disabled={busy} onPress={() => edit({ confirmed: !line.confirmed, selected: false })} />}
      <Check label={'Include ' + name.toLowerCase()} checked={line.selected} disabled={busy || !valid || (duplicate && !line.confirmed)}
        onPress={() => edit({ selected: !line.selected })} />
    </View>
  )
}

export function InvoiceNoteDraft({ jobId, profileId, initialOpen, quote, quotes, items, gstRegistered, onApply, onRefresh, navigation }: Props) {
  const styles = useStyles()
  const [stage, setStage] = useState<Stage>('closed')
  const [source, setSource] = useState<Source>()
  const [excerpts, select] = useState<string[]>([])
  const [lines, setLines] = useState<ReviewLine[]>([])
  const [notice, setNotice] = useState('')
  // Manual rows remain editable while the settings and job are being rechecked.
  const currentItems = useRef(items)
  React.useLayoutEffect(() => { currentItems.current = items }, [items])
  const button = useRef<View>(null)
  const [focused, setFocus] = useState(false)
  const suggestionKey = useRef<string | undefined>(undefined)
  const pending = useRef<AbortController | null>(null)
  const owner = snapshotOwner()
  const headers = { 'X-Expected-Profile-Id': profileId }
  const busy = stage === 'sending' || stage === 'loading' || stage === 'checking'
  const opened = stage !== 'closed'

  const close = useCallback((focus = true) => {
    pending.current?.abort()
    pending.current = null
    suggestionKey.current = undefined
    setStage('closed')
    setSource(undefined)
    setLines([])
    select([])
    setNotice('')
    if (focus) requestAnimationFrame(() => {
      if (button.current) {
        button.current.focus()
        AccessibilityInfo.sendAccessibilityEvent(button.current, 'focus')
      }
    })
  }, [])

  // The Debug picker is an explicit request to open the selector. Sending still requires a separate tap.
  const openOnMount = useRef(initialOpen ? () => run('open') : undefined)
  useEffect(() => { openOnMount.current?.() }, [])

  useEffect(() => {
    const unsubscribe = navigation.addListener?.('blur', () => close(false))
    return () => {
      unsubscribe?.()
      pending.current?.abort()
      pending.current = null
    }
  }, [navigation, close])
  useEffect(() => {
    if (!opened) return
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true })
    return () => listener.remove()
  }, [opened, close])

  const collisions = lines.map((line, i) => possibleDuplicate(line, [
    ...(quote?.items ?? []), ...items, ...lines.filter((_, j) => i !== j),
  ]))
  const chosen = lines.filter((l, i) => l.selected && (!collisions[i] || l.confirmed))
  const candidates = [...new Set((source?.notes ?? '').split(/[\r\n;]+/).map(s => s.trim()).filter(Boolean))]
  const tooLong = excerpts.length > 8 || excerpts.join('').length > 2000

  async function run(action: 'open' | 'send' | 'apply') {
    if (pending.current || (action === 'send' && (!excerpts.length || tooLong))) return
    const controller = new AbortController()
    const { signal } = controller
    pending.current = controller
    setNotice('')
    setStage(action === 'open' ? 'loading' : action === 'send' ? 'sending' : 'checking')
    const current = () => pending.current === controller && snapshotOwner() === owner
    const timeout = setTimeout(() => controller.abort(), 15000)
    try {
      if (action === 'send' && source) {
        announce('Drafting invoice items')
        const key = 'suggest:' + Date.now() + ':' + Math.random().toString(36).slice(2)
        const response = await api.post('/invoices/line-suggestions', {
          jobId, jobUpdatedAt: source.updatedAt, quoteId: quote?.id, excerpts,
        }, { signal, timeout: 15000, headers: {
          ...headers, 'Idempotency-Key': key,
        } })
        if (!current() || signal.aborted) return
        const result = readSuggestions(response.data.lines, excerpts)
        suggestionKey.current = result.length ? key : undefined
        setLines(result)
        setStage(result.length ? 'review' : 'select')
        if (result.length) announce(result.length + ' items to review. Nothing added.')
        else setNotice('No billable items found. Select another note or add items manually.')
        return
      }
      const [jobResponse, settingsResponse] = await Promise.all([
        api.get('/jobs/' + jobId, { signal, headers }),
        api.get('/invoices/settings', { params: { jobId }, signal,
          headers: action === 'apply' && suggestionKey.current
            ? { ...headers, 'Idempotency-Key': suggestionKey.current } : headers,
        }),
      ])
      if (!current() || signal.aborted) return
      const job = jobResponse.data
      const settings = settingsResponse.data
      if (job?.id !== jobId || job.status !== 'COMPLETED' || job.invoice || !job.notes?.trim() ||
          !job.updatedAt || hasUnsavedNotes(jobId) || settings?.hasAbn !== true ||
          settings.canSuggestInvoiceLines !== true || settings.gstRegistered !== gstRegistered ||
          JSON.stringify(readInvoiceQuotes(settings.acceptedQuotes)) !== JSON.stringify(quotes) ||
          (source && (source.updatedAt !== job.updatedAt || source.notes !== job.notes))) {
        close(false)
        setNotice('Job or settings changed. Check the latest details before drafting.')
        onRefresh()
        return
      }
      if (action === 'open') {
        setSource({ notes: job.notes, updatedAt: job.updatedAt })
        setStage('select')
      } else if (currentItems.current !== items) {
        setLines(prev => prev.map(line => ({ ...line, selected: false, confirmed: false })))
        setStage('review')
        setNotice('Invoice items changed. Review your selections again.')
      } else if (chosen.length) {
        const rows = chosen.map(manualItem)
        if (rows.some(row => !row)) throw new Error('Invalid draft')
        close(false)
        onApply(rows as ManualItem[])
        announce(rows.length + ' items added. Invoice not created.')
      }
    } catch (error) {
      if (!current() || signal.aborted) return
      if (error instanceof ApiError && [401, 403, 404, 409].includes(error.status ?? 0)) {
        close(false)
        setNotice('Not added. Check the job and your access, or enter items manually.')
        onRefresh()
      } else {
        setStage(action === 'open' ? 'closed' : action === 'apply' ? 'review' : 'select')
        setNotice(error instanceof ApiError && error.status === 422
          ? 'Select shorter notes without contact details, addresses or private codes.'
          : 'Not added. Try again or enter items manually.')
      }
    } finally {
      clearTimeout(timeout)
      if (current() && signal.aborted) {
        close(false)
        setNotice('Draft timed out. Enter items manually or try again.')
      }
      if (pending.current === controller) pending.current = null
    }
  }

  return (
    <View style={styles.stack} onAccessibilityEscape={() => close()}>
      {!opened ? (
        <Pressable ref={button} accessibilityRole="button" accessibilityLabel="Draft from notes"
          onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
          onPress={() => run('open')} style={({ pressed }) =>
            [styles.row, styles.trigger, focused && styles.focus, pressed && styles.pressed]}>
          <AppText variant="bodyStrong" tone="accent" style={styles.grow}>Draft from notes</AppText>
          <Icon name="arrowRight" size={18} />
        </Pressable>
      ) : (
        <Card tone="surface" padding="sm" style={styles.stack}>
          <View style={styles.row}>
            <AppText variant="navTitle" accessibilityRole="header" style={styles.grow}>
              {lines.length ? 'Review draft' : 'Select job notes'}
            </AppText>
            <Button label="Cancel" variant="text" fullWidth={false} size="sm" onPress={() => close()} />
          </View>
          {stage === 'loading' && <AppText variant="label">Checking saved notes…</AppText>}
          {source && !lines.length && (
            <>
              <AppText variant="label" tone="muted">
                Only checked notes go to OpenAI. Leave out private details. Use test jobs only.
              </AppText>
              {candidates.map((text, index) => (
                <Check key={index} label={text} checked={excerpts.includes(text)} disabled={busy}
                  onPress={() => select(prev => prev.includes(text) ? prev.filter(x => x !== text) : [...prev, text])} />
              ))}
              {tooLong && <AppText accessibilityRole="alert" variant="label">Select up to 8 notes and 2,000 characters.</AppText>}
              <Button label="Send selected notes to OpenAI" wrapLabel disabled={!excerpts.length || tooLong || busy}
                loading={stage === 'sending'} onPress={() => run('send')} />
            </>
          )}
          {!!lines.length && (
            <>
              <AppText variant="label" tone="muted">Check each item against the note. Nothing is added until you confirm.</AppText>
              {lines.map((line, i) => (
                <ReviewItem key={i} index={i} line={line} duplicate={collisions[i]} busy={busy}
                  edit={patch => setLines(prev => prev.map((row, j) => i === j ? { ...row, ...patch } : row))}
                  remove={() => {
                    setLines(lines.filter((_, j) => i !== j))
                    if (lines.length === 1) setStage('select')
                  }} />
              ))}
              <Button label="Add selected lines" wrapLabel disabled={!chosen.length || busy}
                loading={stage === 'checking'} onPress={() => run('apply')} />
            </>
          )}
        </Card>
      )}
      {!!notice && <AppText variant="label" accessibilityRole="alert" accessibilityLiveRegion="polite">{notice}</AppText>}
    </View>
  )
}

const useStyles = makeStyles(t => ({
  stack: { gap: t.space.s },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: t.space.s },
  grow: { flex: 1 },
  section: { borderTopWidth: 1, borderTopColor: t.colors.hairline, gap: t.space.s },
  trigger: { paddingHorizontal: t.space.sm, backgroundColor: t.colors.ctaTint, borderRadius: 12 },
  focus: { outlineWidth: 2, outlineColor: t.colors.accentText },
  pressed: { opacity: 0.72 },
}))
