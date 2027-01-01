'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { smsStoppedSchema } from '@tradiemate/contracts/panel'
import { Button } from '../../../components/ui/button'
import { Card, CardContent } from '../../../components/ui/card'

export default function UnsubscribePage() {
  const token = useRef('')
  const [state, setState] = useState<'pending' | 'done' | 'invalid' | 'retry'>('pending')
  const stop = useCallback(async () => {
    if (!token.current) { setState('invalid'); return }
    setState('pending')
    try {
      const response = await fetch('/public/panel/sms/unsubscribe', {
        method: 'POST', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: token.current }),
        signal: AbortSignal.timeout(12000),
      })
      if ([400, 404, 422].includes(response.status)) return setState('invalid')
      if (!response.ok || !smsStoppedSchema.safeParse(await response.json()).success) return setState('retry')
      token.current = ''
      setState('done')
    } catch { setState('retry') }
  }, [])
  useEffect(() => {
    // Fragments never reach the HTTP access log. A preview crawler requesting the bare page changes nothing.
    if (token.current) return
    token.current = window.location.hash.slice(1)
    window.history.replaceState(window.history.state, '', window.location.pathname)
    void stop()
  }, [stop])
  return <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-5 px-5 py-10">
    <p className="text-sm font-semibold">TradieKite</p>
    <Card>
      <CardContent className="space-y-4">
        <h1 className="text-2xl font-semibold">Text preferences</h1>
        <div role="status" className="leading-relaxed">
          {state === 'pending' && 'Updating your preference…'}
          {state === 'done' && 'You’ve unsubscribed from texts from this business. A text already on its way may still arrive.'}
        </div>
        {state === 'invalid' && <p role="alert">This link is incomplete or expired. Open the full link from your latest text or contact the business to stop texts.</p>}
        {state === 'retry' && <><p role="alert">We couldn’t confirm your request. Please try again.</p>
          <Button className="min-h-12 w-full" onClick={() => void stop()}>Try again</Button></>}
      </CardContent>
    </Card>
  </main>
}
