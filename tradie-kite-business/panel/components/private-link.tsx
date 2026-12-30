'use client'

import { Button } from './ui/button'
import { FieldLabel } from './ui/field'
import { Input } from './ui/input'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { FormDialog } from './form-dialog'

/** Keep the private URL in this open dialog only. Never put it in a query or mutation cache. */
export function PrivateLink({ customerName, expiry, url, onClose }: {
  customerName: string
  expiry: string
  url: string
  onClose: () => void
}) {
  const [status, setStatus] = useState<'ready' | 'copied' | 'manual'>('ready')

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setStatus('copied')
    } catch {
      setStatus('manual')
    }
  }

  return (
    <FormDialog title="Private link created" pending={false} dirty={false} hideCancel
      submitLabel="Done" onSubmit={onClose} onCancel={onClose}>
      <p className="break-words">Copy this link and share it privately with <strong>{customerName}</strong>. {expiry}</p>
      <Button className="min-h-12!" variant="secondary" onClick={() => { void copy() }}>Copy link</Button>
      <p role="status" className="empty:hidden">{status === 'copied' ? 'Link copied.' : ''}</p>
      {status === 'manual' && (
        <FieldLabel unstyled className="block">
          Select the link and copy it manually.
          <Input unstyled readOnly type="text" autoComplete="off" value={url} onFocus={event => event.target.select()}
            className="mt-2 min-h-11 w-full rounded-tm-os-control border border-tm-os-control-line px-2" />
        </FieldLabel>
      )}
    </FormDialog>
  )
}

export function CreateLink({ customerName, onCreate, onCancel, onClose, onReload, children }: {
  customerName: string
  onCreate: (key: string) => Promise<{ url: string; expiry: string }>
  onCancel: () => void
  onClose: () => void
  onReload: () => void
  children: ReactNode
}) {
  const [link, setLink] = useState<{ url: string; expiry: string }>()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const active = useRef(false)
  const busy = useRef(false)

  useEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])

  async function issue() {
    if (busy.current) return
    busy.current = true
    setPending(true)
    try {
      const result = await onCreate(crypto.randomUUID())
      if (active.current) setLink(result)
    } catch {
      if (active.current) setFailed(true)
    } finally {
      if (active.current) setPending(false)
    }
  }

  if (link) return <PrivateLink {...link} customerName={customerName} onClose={onClose} />
  if (failed) {
    return (
      <FormDialog title="Check the latest version" pending={false} dirty={false}
        submitLabel="Reload" onCancel={onClose} onSubmit={onReload}>
        <p role="alert">We couldn’t confirm the link. Reload the latest details before deciding whether to create another one.</p>
      </FormDialog>
    )
  }
  return (
    <FormDialog title="Create a private link?" submitLabel="Create private link" pending={pending} dirty={false}
      onCancel={onCancel} onSubmit={() => { void issue() }}>
      {children}
    </FormDialog>
  )
}
