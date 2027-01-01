'use client'

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { FileUp } from 'lucide-react'
import { importPreviewSchema, importResultSchema, type ImportCommit, type ImportPreview } from '@tradiemate/contracts/panel'
import { Button } from '../../../components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '../../../components/ui/dialog'
import { Input } from '../../../components/ui/input'
import { Label } from '../../../components/ui/label'
import { useIntentKey } from '../../../components/form-dialog'
import { request } from '../../../lib/api'
import { scopedKey, usePanelScope } from '../../../lib/queries/keys'

type Decision = ImportCommit['decisions'][number]
const pageSize = 20

export function CustomerImport() {
  const [open, setOpen] = useState(false)
  const [csv, setCsv] = useState('')
  const [preview, setPreview] = useState<ImportPreview>()
  const [choices, setChoices] = useState<Decision[]>([])
  const [page, setPage] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const { orgId, profileId } = usePanelScope()
  const client = useQueryClient()
  const keyFor = useIntentKey()
  const headers = { 'X-Expected-Profile-Id': profileId }
  const start = page * pageSize
  const creates = choices.filter(item => item.action === 'create').length
  const updates = choices.flatMap(item => item.action === 'update' ? [item.customerId] : [])
  const duplicate = new Set(updates).size !== updates.length

  function clear() {
    setPage(0)
    setError('')
    setPreview(undefined)
    setChoices([])
    setCsv('')
  }
  async function load(file: File) {
    clear()
    setBusy(true)
    try {
      if (file.size > 400000) throw new Error('Choose a CSV file up to 400 KB.')
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
      const response = await request('/v1/imports/preview', { method: 'POST', headers, body: JSON.stringify({ csv: text }) },
        { schema: importPreviewSchema, timeoutMs: 20000 })
      setCsv(text)
      setPreview(response)
      setChoices(response.rows.map(row => row.error || row.repeated || row.matches.length ? { action: 'skip' } : { action: 'create' }))
    } catch (err) {
      setError(err instanceof TypeError ? 'Save the file as UTF-8 CSV and try again.' : (err as Error).message)
    } finally { setBusy(false) }
  }
  async function commit() {
    if (!preview || busy || duplicate) return
    setBusy(true)
    setError('')
    try {
      const body = { csv, revision: preview.revision, decisions: choices }
      const result = await request('/v1/imports/commit', { method: 'POST', headers, body: JSON.stringify(body) },
        { schema: importResultSchema, idempotencyKey: keyFor(body), timeoutMs: 25000 })
      setSuccess(`${result.created} created, ${result.updated} updated, ${result.skipped} skipped.`)
      clear()
      for (const resource of ['customers', 'customer', 'overview']) {
        void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, resource) })
      }
    } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }
  return <Dialog open={open} onOpenChange={next => {
    if (!busy) { setOpen(next); clear(); setSuccess('') }
  }}>
    <DialogTrigger asChild><Button variant="outline"><FileUp aria-hidden="true" />Import CSV</Button></DialogTrigger>
    <DialogContent className="flex max-h-[90dvh] min-w-0 flex-col overflow-y-auto sm:max-w-3xl">
      <DialogHeader>
        <DialogTitle>{success ? 'Import complete' : preview ? 'Review customers' : 'Import customers'}</DialogTitle>
        <DialogDescription>{success || (preview
          ? 'Duplicates and errors are skipped by default. Updating a customer replaces only the fields supplied.'
          : 'Choose a UTF-8 CSV from TradieKite, ServiceM8 or Tradify. Include name and phone columns. Up to 2,000 rows and 400 KB.')}</DialogDescription>
      </DialogHeader>
      {!preview && !success && <div className="space-y-3">
        <a className="inline-flex min-h-11 items-center text-sm underline" download="customers.csv"
          href="data:text/csv;charset=utf-8,Name%2CPhone%2CEmail%2CAddress%2CSuburb%0A">Download CSV template</a>
        <Label htmlFor="customers-file">Customer file</Label>
        <Input id="customers-file" type="file" accept=".csv,text/csv" disabled={busy} className="h-11 py-2"
          onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void load(file)
          }} />
      </div>}
      {preview && <>
        <p role="status" className="text-sm font-medium">{creates} new · {updates.length} {updates.length === 1 ? 'update' : 'updates'} · {choices.length - creates - updates.length} skipped</p>
        <ol key={page} className="min-h-32 divide-y overflow-y-auto" aria-label="Customers in file">
          {preview.rows.slice(start, start + pageSize).map((row, offset) => {
            const index = start + offset
            const choice = choices[index]
            const customer = row.customer
            return <li key={row.row} className="grid min-w-0 items-center gap-2 py-3 text-sm sm:grid-cols-[1fr_14rem]">
              <div className="min-w-0 break-words">
                <p className="font-medium">Row {row.row} · {customer?.name || row.error}</p>
                {customer && <p className="text-muted-foreground">{[customer.phone, customer.email, customer.address, customer.suburb].filter(Boolean).join(' · ')}</p>}
                {!!row.matches.length && <p>Phone matches {row.matches.map(m => m.name).join(', ')}</p>}
                {row.repeated && <p>Repeated phone in file</p>}
              </div>
              <select className="h-11 w-full min-w-0 rounded-md border bg-background px-2" aria-label={`Action for row ${row.row}`}
                disabled={busy || !!row.error} value={choice.action === 'update' ? choice.customerId : choice.action}
                onChange={event => {
                  const value = event.target.value
                  setChoices(old => old.map((item, i) => i !== index ? item : value === 'skip' || value === 'create'
                    ? { action: value } : { action: 'update', customerId: value }))
                }}>
                <option value="skip">Skip</option>
                <option value="create">Create new</option>
                {row.matches.map(match => <option key={match.id} value={match.id}>Update {match.name}{row.matches.length > 1 && match.suburb ? ' · ' + match.suburb : ''}</option>)}
              </select>
            </li>
          })}
        </ol>
        {choices.length > pageSize && <div className="flex items-center justify-between gap-2 text-sm">
          <Button variant="outline" disabled={!page} onClick={() => setPage(page - 1)}>Previous</Button>
          <span>{page + 1} / {Math.ceil(choices.length / pageSize)}</span>
          <Button variant="outline" disabled={start + pageSize >= choices.length} onClick={() => setPage(page + 1)}>Next</Button>
        </div>}
      </>}
      {busy && <p role="status">{preview ? 'Importing customers…' : 'Checking file…'}</p>}
      {(duplicate || error) && <p role="alert" className="text-sm text-destructive">{duplicate ? 'Only one row can update each customer.' : error}</p>}
      <DialogFooter>
        <Button variant="outline" disabled={busy} onClick={() => { clear(); setOpen(false) }}>{success ? 'Done' : 'Cancel'}</Button>
        {preview && <>
          <Button variant="outline" disabled={busy} onClick={clear}>Choose another file</Button>
          <Button disabled={busy || duplicate || creates + updates.length === 0} onClick={() => void commit()}>Import {creates + updates.length} {creates + updates.length === 1 ? 'customer' : 'customers'}</Button>
        </>}
      </DialogFooter>
    </DialogContent>
  </Dialog>
}
