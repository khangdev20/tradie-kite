'use client'

import { useEnquiryPhotos } from '../../../components/enquiry-photos'
import Image from 'next/image'
import { useEffect, useId, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import {
  publicPanelEnquiryBodySchema,
  publicPanelEnquiryResponseSchema,
  publicPanelIntakeInfoResponseSchema,
  type PublicPanelIntakeInfoResponse,
} from '@tradiemate/contracts/panel'
import { TextField, TextareaField } from '../../../components/form-controls'
import { LoadingState } from '../../../components/states'
import { Alert, AlertDescription } from '../../../components/ui/alert'
import { Button } from '../../../components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card'
import { Label } from '../../../components/ui/label'
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select'

type FormErrors = Partial<Record<'name' | 'phone' | 'email' | 'suburb' | 'address' | 'message' | 'privacyAccepted', string>>

export function RequestForm({ intakeKey }: { intakeKey: string }) {
  const [info, setInfo] = useState<PublicPanelIntakeInfoResponse | null>(null)
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [errors, setErrors] = useState<FormErrors>({})

  const [kind, setKind] = useState<'quote' | 'booking'>('quote')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [suburb, setSuburb] = useState('')
  const [address, setAddress] = useState('')
  const [message, setMessage] = useState('')
  const [privacyAccepted, setPrivacyAccepted] = useState(false)
  const idempotencyKey = useRef<string>(crypto.randomUUID())

  const attachments = useEnquiryPhotos()
  const formRef = useRef<HTMLFormElement>(null)
  const doneHeading = useRef<HTMLHeadingElement>(null)
  const privacyId = useId()
  const kindId = useId()

  useEffect(() => {
    let active = true
    fetch(`/public/panel/enquiries/${encodeURIComponent(intakeKey)}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error('unavailable')
        const json = await res.json()
        const parsed = publicPanelIntakeInfoResponseSchema.safeParse(json)
        if (!parsed.success) throw new Error('invalid')
        if (active) {
          setInfo(parsed.data)
          setLoadState('ready')
        }
      })
      .catch(() => {
        if (active) setLoadState('unavailable')
      })
    return () => { active = false }
  }, [intakeKey])

  useEffect(() => {
    if (submitted) doneHeading.current?.focus()
  }, [submitted])

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitError(null)
    if (attachments.blocked || submitting) return
    const payload = {
      photos: attachments.photos,
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim() || undefined,
      suburb: suburb.trim() || undefined,
      address: address.trim() || undefined,
      kind,
      message: message.trim(),
      privacyAccepted,
      idempotencyKey: idempotencyKey.current,
    }

    const parsed = publicPanelEnquiryBodySchema.safeParse(payload)
    if (!parsed.success) {
      const next: FormErrors = {}
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0]) as keyof FormErrors
        if (field === 'phone') next.phone = 'Enter a phone number between 5 and 20 characters.'
        else if (field === 'email') next.email = 'Enter a valid email address.'
        else if (field === 'privacyAccepted') next.privacyAccepted = 'Confirm the privacy collection notice before sending.'
        else if (field === 'name') next.name = 'Enter your name.'
        else if (field === 'message') next.message = 'Describe what you need done.'
        else next[field] = 'Check this value and try again.'
      }
      setErrors(next)
      requestAnimationFrame(() => {
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      })
      return
    }

    setErrors({})
    setSubmitting(true)
    try {
      const res = await fetch(`/public/panel/enquiries/${encodeURIComponent(intakeKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
        cache: 'no-store',
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        if (res.status === 429) {
          setSubmitError('Too many requests sent recently. Please wait a few minutes and try again.')
        } else if (res.status === 404) {
          setLoadState('unavailable')
        } else {
          setSubmitError(typeof json?.error === 'string' ? json.error : 'Could not send your request. Please try again.')
        }
        return
      }
      const ok = publicPanelEnquiryResponseSchema.safeParse(json)
      if (!ok.success) {
        setSubmitError('Could not confirm your request. Please try again.')
        return
      }
      setSubmitted(true)
    } catch {
      setSubmitError('Connection error. Your details are still here—please try sending again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="mx-auto min-h-dvh max-w-2xl bg-background px-4 py-8 sm:px-6 sm:py-12">
      <div className="mb-4 flex items-center gap-2">
        <Image src="/brand/tradiekite-mark-on-light.svg" alt="" width={24} height={24} unoptimized />
        <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          TradieKite Request Form
        </p>
      </div>

      {loadState === 'loading' && (
        <div className="space-y-6">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Loading request form</h1>
          <LoadingState label="Checking request link" rows={3} />
        </div>
      )}

      {loadState === 'unavailable' && (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle>
              <h1 className="text-2xl font-semibold tracking-tight">Request link unavailable</h1>
            </CardTitle>
            <CardDescription className="text-sm leading-relaxed">
              This request link is no longer active or the address is incorrect. Please contact the business directly for a current link.
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      {loadState === 'ready' && info && submitted && (
        <Card className="mt-4">
          <CardHeader className="space-y-2">
            <div className="flex items-center gap-2.5 text-emerald-700">
              <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
              <span className="text-sm font-medium">Enquiry received</span>
            </div>
            <h1 ref={doneHeading} tabIndex={-1} className="text-2xl font-semibold tracking-tight text-foreground outline-none">
              Request sent to {info.orgName}
            </h1>
            <p role="status" aria-live="polite" className="text-sm leading-relaxed text-muted-foreground">
              Thank you. Your enquiry has been received by {info.orgName}, who will contact you using the details you provided.
            </p>
          </CardHeader>
        </Card>
      )}

      {loadState === 'ready' && info && !submitted && (
        <div className="space-y-6">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Send a request to {info.orgName}
            </h1>
            <p className="text-sm text-muted-foreground">
              Tell {info.orgName} what you need done. No account or app download required.
            </p>
          </div>

          {/* APP 5 Collection Notice displayed prior to data entry (ADR-0172 / ADR-0173). */}
          <section
            aria-labelledby="app5-notice-title"
            className="rounded-lg border bg-muted/40 p-4 text-sm leading-relaxed"
          >
            <h2 id="app5-notice-title" className="font-semibold text-foreground">
              Privacy collection notice
            </h2>
            <p className="mt-1 text-muted-foreground">
              Your contact details, location, job description{info.photosEnabled ? ' and any photos you choose to share' : ''} are collected on behalf of{' '}
              <strong className="font-medium text-foreground">{info.orgName}</strong> so they can respond with a quote or booking.
              Opening our policies in a new tab keeps everything you type here.
            </p>
            <div className="mt-2 flex flex-wrap gap-4">
              <a
                href={info.privacyUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4"
              >
                Privacy Policy<span className="sr-only"> (opens in a new tab)</span>
              </a>
              <a
                href={info.termsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4"
              >
                Terms &amp; Conditions<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </div>
          </section>

          <Card>
            <CardContent className="pt-6">
              <form ref={formRef} noValidate onSubmit={(e) => { void handleSubmit(e) }} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor={kindId}>What do you need?</Label>
                  <NativeSelect
                    id={kindId}
                    value={kind}
                    onChange={(e) => setKind(e.target.value as 'quote' | 'booking')}
                    className="w-full"
                  >
                    <NativeSelectOption value="quote">Quote request</NativeSelectOption>
                    <NativeSelectOption value="booking">Booking request</NativeSelectOption>
                  </NativeSelect>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    label="Your name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    required
                    error={errors.name}
                  />
                  <TextField
                    label="Phone number"
                    type="tel"
                    maxLength={20}
                    hint="Up to 20 characters"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    autoComplete="tel"
                    required
                    error={errors.phone}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    label="Suburb (optional)"
                    value={suburb}
                    onChange={(e) => setSuburb(e.target.value)}
                    autoComplete="address-level2"
                  />
                  <TextField
                    label="Email (optional)"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    error={errors.email}
                  />
                </div>

                <TextField
                  label="Street address (optional)"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  autoComplete="street-address"
                />

                <TextareaField
                  label="How can we help?"
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                  placeholder="Describe the issue, timeframe, or any helpful details…"
                  error={errors.message}
                />

                {info.photosEnabled ? attachments.field : (
                  <p className="text-xs text-muted-foreground">
                    Photo uploads are currently unavailable for this link. You can still submit your request in text.
                  </p>
                )}

                <div className="space-y-1.5">
                  <label htmlFor={privacyId} className="flex min-h-11 cursor-pointer items-start gap-3 text-sm leading-relaxed text-foreground">
                    <input
                      id={privacyId}
                      type="checkbox"
                      checked={privacyAccepted}
                      onChange={(e) => setPrivacyAccepted(e.target.checked)}
                      aria-invalid={!!errors.privacyAccepted}
                      aria-describedby={errors.privacyAccepted ? 'req-privacy-err' : undefined}
                      className="mt-1 size-5 shrink-0 accent-primary"
                    />
                    <span>
                      I understand my details will be shared with {info.orgName} to respond to this request, in line with the Privacy Policy and Terms &amp; Conditions.
                    </span>
                  </label>
                  {errors.privacyAccepted && (
                    <p id="req-privacy-err" className="text-xs font-medium text-destructive">{errors.privacyAccepted}</p>
                  )}
                </div>

                {submitError && (
                  <Alert variant="destructive">
                    <AlertCircle className="size-4" aria-hidden="true" />
                    <AlertDescription>{submitError}</AlertDescription>
                  </Alert>
                )}

                <Button type="submit" size="lg" disabled={submitting || attachments.blocked} className="w-full sm:w-auto">
                  {submitting ? 'Sending request…' : 'Send request'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </main>
  )
}
