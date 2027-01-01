'use client'

import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Copy, ExternalLink, FileDown, Link2, QrCode, ShieldCheck } from 'lucide-react'
import { QRCodeCanvas } from 'qrcode.react'
import {
  complianceListSchema, complianceResultSchema, type ComplianceList, type ComplianceResult, type ComplianceWrite,
} from '@tradiemate/contracts/panel'
import { usePanelSession } from '../../panel-session'
import { ConfirmDialog } from '../../../components/confirm'
import { EntryField, FormDialog, useIntentKey } from '../../../components/form-dialog'
import { Button } from '../../../components/ui/button'
import { Card } from '../../../components/ui/card'
import { request } from '../../../lib/api'

type Profile = ComplianceList['profiles'][number]
type Share = Extract<ComplianceResult, { action: 'issue' }>
type Action = { person: Profile; revoke: boolean; opener: HTMLButtonElement }

function formatDate(value: string, timeZone: string, time = false) {
  return new Intl.DateTimeFormat('en-AU', {
    timeZone, dateStyle: 'medium', timeStyle: time ? 'short' : undefined,
  }).format(new Date(value))
}

function Receipt({ share, timezone }: { share: Share; timezone: string }) {
  const qr = useRef<HTMLCanvasElement>(null)
  const [notice, setNotice] = useState('')
  const pdf = new URL(share.url)
  pdf.searchParams.set('download', 'pdf')
  function downloadQr() {
    if (!qr.current) return
    const a = document.createElement('a')
    a.download = 'TradieKite-compliance.png'
    a.href = qr.current.toDataURL('image/png')
    a.click()
    setNotice('QR code download started.')
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(share.url)
      setNotice('Link copied.')
    } catch { setNotice('Open the profile and copy the address from your browser.') }
  }
  return (
    <>
      <p className="text-sm">Expires {formatDate(share.expiresAt, timezone, true)} ({timezone}). Copy the link or download the QR code before closing. A new link will replace this one.</p>
      <QRCodeCanvas value={share.url} size={512} level="M" marginSize={4} ref={qr} hidden aria-hidden="true" />
      <div className="grid gap-2 sm:grid-cols-2">
        <Button variant="outline" onClick={copy}><Copy aria-hidden />Copy link</Button>
        <Button variant="outline" onClick={downloadQr}><QrCode aria-hidden />Download QR</Button>
        <Button variant="outline" asChild><a href={share.url} target="_blank" rel="noreferrer"><ExternalLink aria-hidden />Open profile</a></Button>
        <Button variant="outline" asChild><a href={pdf.href} target="_blank" rel="noreferrer"><FileDown aria-hidden />Download PDF</a></Button>
      </div>
      <p role="status" className="text-sm">{notice}</p>
    </>
  )
}

function ShareDialog({ action, close, refresh }: { action: Action; close: () => void; refresh: () => void }) {
  const { profileId } = usePanelSession()
  const { person, revoke } = action
  const key = useIntentKey()
  const [share, setShare] = useState<Share>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [days, setDays] = useState('30')
  const valid = /^([1-9]|[12]\d|30)$/.test(days)
  async function save(body: ComplianceWrite) {
    setError('')
    setPending(true)
    try {
      // The plaintext link lives only in this dialog, outside the query cache.
      const result = await request<ComplianceResult>('/v1/compliance/' + person.profileId, {
        method: 'POST', headers: { 'X-Expected-Profile-Id': profileId }, body: JSON.stringify(body),
      }, { schema: complianceResultSchema, idempotencyKey: key({ ...body, profile: person.profileId }) })
      if (result.action === 'issue') setShare(result)
      else close()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update this link. Close and try again.')
    } finally {
      setPending(false)
      refresh()
    }
  }
  if (revoke) return (
    <ConfirmDialog open title="Revoke this link?" confirmLabel="Revoke link" destructive pending={pending}
      onCancel={close} onConfirm={() => save({ action: 'revoke', revision: person.revision })}>
      <p>The link and QR code for {person.holder} will stop working immediately. PDFs already downloaded will still exist.</p>
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </ConfirmDialog>
  )
  return (
    <FormDialog title={share ? 'Profile ready to share' : 'Share compliance profile'}
      submitLabel={share ? 'Done' : person.linkExpiresAt ? 'Replace link' : 'Create link'}
      onCancel={close} pending={pending} error={error} hideCancel={!!share} dirty={!share && days !== '30'}
      disabled={!share && !valid}
      onSubmit={() => share ? close() : save({ action: 'issue', revision: person.revision, days: Number(days) })}>
      {share ? <Receipt share={share} timezone={person.timezone} /> : (
        <>
          <p className="text-sm">Anyone with the link can view {person.holder}’s current verified credentials and download a one-page PDF.</p>
          <EntryField label="Link lifetime in days" name="days" inputMode="numeric" value={days}
            onChange={event => setDays(event.target.value)} hint="Choose 1 to 30 days. You can revoke the link at any time."
            error={valid ? undefined : 'Enter a whole number from 1 to 30.'} />
          {person.linkExpiresAt && <p className="text-sm font-medium">Replacing the link also deactivates the previous QR code.</p>}
        </>
      )}
    </FormDialog>
  )
}

export function ComplianceBoard() {
  const { orgId, profileId } = usePanelSession()
  const [action, setAction] = useState<Action>()
  const board = useRef<HTMLDivElement>(null)
  const profiles = useQuery({
    queryKey: ['compliance', orgId, profileId],
    queryFn: () => request<ComplianceList>('/v1/compliance', { headers: { 'X-Expected-Profile-Id': profileId } },
      { schema: complianceListSchema }),
    refetchInterval: 60000,
  })
  function close() {
    const opener = action?.opener
    setAction(undefined)
    requestAnimationFrame(() => (opener?.isConnected ? opener : board.current)?.focus())
  }
  if (profiles.isPending) return <p role="status">Checking credentials…</p>
  if (!profiles.data) return <div role="alert">Could not load profiles. <Button variant="outline" onClick={() => profiles.refetch()}>Try again</Button></div>
  return (
    <div className="space-y-5" ref={board} tabIndex={-1}>
      {profiles.isError && <p role="alert">Could not refresh credentials. Check your connection.</p>}
      {!profiles.data.profiles.length && <p>No active profiles.</p>}
      {profiles.data.profiles.map(person => (
        <Card key={person.profileId} className="gap-4 p-5 [overflow-wrap:anywhere]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold">{person.holder}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{person.businessName}{person.abn && ' · ABN ' + person.abn}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {person.linkExpiresAt && <Button variant="ghost" onClick={e => setAction({ person, revoke: true, opener: e.currentTarget })}>Revoke link</Button>}
              <Button variant="outline" disabled={!person.documents.length || profiles.isError}
                onClick={e => setAction({ person, revoke: false, opener: e.currentTarget })}>
                <Link2 aria-hidden />{person.linkExpiresAt ? 'Replace link' : 'Share profile'}
              </Button>
            </div>
          </div>
          {person.documents.length ? (
            <ul className="divide-y border-y">
              {person.documents.map((doc, index) => (
                <li key={index} className="grid grid-cols-[1fr_auto] items-center gap-2 py-3 text-sm md:grid-cols-[1fr_8rem_12rem]">
                  <div className="col-span-2 flex items-center gap-3 md:col-span-1">
                    <span className="rounded-full bg-success-container p-2 text-success-container-foreground"><ShieldCheck className="size-4" aria-hidden /></span>
                    <div className="min-w-0">
                      <h3 className="font-medium">{doc.label}</h3>
                      {doc.issuer && <p className="text-xs text-muted-foreground">{doc.issuer}</p>}
                    </div>
                  </div>
                  <span className="pl-11 text-muted-foreground md:pl-0">{doc.number}</span>
                  <span className="text-right">Expires {formatDate(doc.expiresAt, person.timezone)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">No verified, unexpired credentials shared with this business.</p>}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            {!!person.documents.length && <span className="rounded-full bg-success-container px-2.5 py-1 font-medium text-success-container-foreground">Verified &amp; unexpired</span>}
            <p role="status" className="text-muted-foreground">{person.linkExpiresAt
              ? 'Link active until ' + formatDate(person.linkExpiresAt, person.timezone, true) + ' (' + person.timezone + ')'
              : 'No active link'}</p>
          </div>
        </Card>
      ))}
      {action && <ShareDialog action={action} close={close} refresh={() => void profiles.refetch()} />}
    </div>
  )
}
