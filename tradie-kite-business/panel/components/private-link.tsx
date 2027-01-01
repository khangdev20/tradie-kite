'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Copy, Check } from 'lucide-react'
import { FormDialog } from './form-dialog'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Label } from './ui/label'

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
    <FormDialog
      title="Private link created"
      pending={false}
      dirty={false}
      hideCancel
      submitLabel="Done"
      onSubmit={onClose}
      onCancel={onClose}
    >
      <p className="break-words text-sm text-foreground">
        Copy this link and share it privately with <strong>{customerName}</strong>. {expiry}
      </p>
      <Button type="button" variant="outline" onClick={() => { void copy() }}>
        {status === 'copied' ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
        Copy link
      </Button>
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {status === 'copied' ? 'Link copied.' : ''}
      </p>
      {status === 'manual' && (
        <div className="space-y-1.5">
          <Label htmlFor="manual-private-link">Select the link and copy it manually.</Label>
          <Input
            id="manual-private-link"
            readOnly
            type="text"
            autoComplete="off"
            value={url}
            onFocus={event => event.target.select()}
          />
        </div>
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
      <FormDialog
        title="Check the latest version"
        pending={false}
        dirty={false}
        submitLabel="Reload"
        onCancel={onClose}
        onSubmit={onReload}
      >
        <p role="alert" className="text-sm text-destructive">
          We couldn’t confirm the link. Reload the latest details before deciding whether to create another one.
        </p>
      </FormDialog>
    )
  }
  return (
    <FormDialog
      title="Create a private link?"
      submitLabel="Create private link"
      pending={pending}
      dirty={false}
      onCancel={onCancel}
      onSubmit={() => { void issue() }}
    >
      {children}
    </FormDialog>
  )
}
