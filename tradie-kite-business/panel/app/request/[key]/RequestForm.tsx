'use client'

import { useEffect, useId, useRef, useState } from 'react'
import {
  publicPanelEnquiryBodySchema,
  publicPanelEnquiryResponseSchema,
  publicPanelIntakeInfoResponseSchema,
  type PublicPanelIntakeInfoResponse,
} from '@tradiemate/contracts/panel'
import { Button } from '../../../components/ui/button'
import { DashCard } from '../../../components/ui/card'
import { DashField } from '../../../components/ui/field'
import { Input } from '../../../components/ui/input'
import { NativeSelect } from '../../../components/ui/native-select'
import { Textarea } from '../../../components/ui/textarea'
import { LoadingState } from '../../../components/states'

type FormErrors = Partial<Record<'name' | 'phone' | 'email' | 'suburb' | 'address' | 'message' | 'privacyAccepted', string>>

export function RequestForm({ intakeKey }: { intakeKey: string }) {
  const [info, setInfo] = useState<PublicPanelIntakeInfoResponse | null>(null)
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [errors, setErrors] = useState<FormErrors>({})

  // Preserve form data across validation errors, legal-link tab visits, and network retries.
  const [kind, setKind] = useState<'quote' | 'booking'>('quote')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [suburb, setSuburb] = useState('')
  const [address, setAddress] = useState('')
  const [message, setMessage] = useState('')
  const [privacyAccepted, setPrivacyAccepted] = useState(false)
  const idempotencyKey = useRef<string>(crypto.randomUUID())

  const formRef = useRef<HTMLFormElement>(null)
  const doneHeading = useRef<HTMLHeadingElement>(null)
  const privacyId = useId()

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
    const payload = {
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
    <main className="mx-auto min-h-dvh max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
      <p className="mb-2 text-[13px] font-semibold tracking-wide text-tm-cta uppercase">TradieKite Request Form</p>

      {loadState === 'loading' && (
        <>
          <h1 className="text-[26px] font-semibold tracking-tight text-tm-ink">Loading request form</h1>
          <div className="mt-6">
            <LoadingState label="Checking request link" rows={3} />
          </div>
        </>
      )}

      {loadState === 'unavailable' && (
        <DashCard className="mt-4 space-y-3">
          <h1 className="text-[24px] font-semibold tracking-tight text-tm-ink">Request link unavailable</h1>
          <p className="text-[15px] leading-6 text-tm-muted">
            This request link is no longer active or the address is incorrect. Please contact the business directly for a current link.
          </p>
        </DashCard>
      )}

      {loadState === 'ready' && info && submitted && (
        <DashCard className="mt-4 space-y-3">
          <h1 ref={doneHeading} tabIndex={-1} className="text-[26px] font-semibold tracking-tight text-tm-ink outline-none">
            Request sent to {info.orgName}
          </h1>
          <p role="status" aria-live="polite" className="text-[15px] leading-6 text-tm-muted">
            Thank you. Your enquiry has been received by {info.orgName}, who will contact you using the details you provided.
          </p>
        </DashCard>
      )}

      {loadState === 'ready' && info && !submitted && (
        <>
          <h1 className="text-[26px] font-semibold tracking-tight text-tm-ink">
            Send a request to {info.orgName}
          </h1>
          <p className="mt-2 text-[15px] leading-6 text-tm-muted">
            Tell {info.orgName} what you need done. No account or app download required.
          </p>

          {/* APP 5 Collection Notice displayed prior to data entry (ADR-0172 / ADR-0173). */}
          <section aria-labelledby="app5-notice-title" className="mt-5 rounded-xl border border-tm-hairline-strong bg-tm-fill-soft p-4 text-[14px] leading-6 text-tm-ink">
            <h2 id="app5-notice-title" className="text-[14px] font-semibold text-tm-ink">
              Privacy collection notice
            </h2>
            <p className="mt-1 text-tm-muted">
              Your name, phone number, location details, and job description are collected on behalf of{' '}
              <strong className="font-medium text-tm-ink">{info.orgName}</strong> so they can respond with a quote or booking.
              Opening our policies in a new tab keeps everything you type here.
            </p>
            <div className="mt-2 flex flex-wrap gap-4">
              <a
                href={info.privacyUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center font-medium text-tm-cta underline"
              >
                Privacy Policy<span className="sr-only"> (opens in a new tab)</span>
              </a>
              <a
                href={info.termsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center font-medium text-tm-cta underline"
              >
                Terms &amp; Conditions<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </div>
          </section>

          <DashCard className="mt-5">
            <form ref={formRef} noValidate onSubmit={(e) => { void handleSubmit(e) }} className="space-y-4">
              <DashField label="What do you need?">
                {(ids) => (
                  <NativeSelect {...ids} value={kind} onChange={(e) => setKind(e.target.value as 'quote' | 'booking')} className="min-h-11!">
                    <option value="quote">Quote request</option>
                    <option value="booking">Booking request</option>
                  </NativeSelect>
                )}
              </DashField>

              <div className="grid gap-4 sm:grid-cols-2">
                <DashField label="Your name" describedBy={errors.name ? 'req-name-err' : undefined}>
                  {(ids) => (
                    <>
                      <Input {...ids} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required
                        aria-invalid={!!errors.name} />
                      {errors.name && <p id="req-name-err" className="mt-1 text-[13px] text-tm-danger-text">{errors.name}</p>}
                    </>
                  )}
                </DashField>

                <DashField label="Phone number" hint="Up to 20 characters" describedBy={errors.phone ? 'req-phone-err' : undefined}>
                  {(ids) => (
                    <>
                      <Input {...ids} type="tel" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" required
                        aria-invalid={!!errors.phone} />
                      {errors.phone && <p id="req-phone-err" className="mt-1 text-[13px] text-tm-danger-text">{errors.phone}</p>}
                    </>
                  )}
                </DashField>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <DashField label="Suburb (optional)">
                  {(ids) => <Input {...ids} value={suburb} onChange={(e) => setSuburb(e.target.value)} autoComplete="address-level2" />}
                </DashField>

                <DashField label="Email (optional)" describedBy={errors.email ? 'req-email-err' : undefined}>
                  {(ids) => (
                    <>
                      <Input {...ids} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email"
                        aria-invalid={!!errors.email} />
                      {errors.email && <p id="req-email-err" className="mt-1 text-[13px] text-tm-danger-text">{errors.email}</p>}
                    </>
                  )}
                </DashField>
              </div>

              <DashField label="Street address (optional)">
                {(ids) => <Input {...ids} value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="street-address" />}
              </DashField>

              <DashField label="How can we help?" describedBy={errors.message ? 'req-msg-err' : undefined}>
                {(ids) => (
                  <>
                    <Textarea {...ids} rows={4} value={message} onChange={(e) => setMessage(e.target.value)} required
                      placeholder="Describe the issue, timeframe, or any helpful details…"
                      aria-invalid={!!errors.message} />
                    {errors.message && <p id="req-msg-err" className="mt-1 text-[13px] text-tm-danger-text">{errors.message}</p>}
                  </>
                )}
              </DashField>

              {!info.photosEnabled && (
                <p className="text-[13px] text-tm-muted">
                  Photo uploads are currently unavailable for this link. You can still submit your request in text.
                </p>
              )}

              <div>
                <label htmlFor={privacyId} className="flex min-h-11 cursor-pointer items-start gap-3 text-[14px] leading-5 text-tm-ink">
                  <input
                    id={privacyId}
                    type="checkbox"
                    checked={privacyAccepted}
                    onChange={(e) => setPrivacyAccepted(e.target.checked)}
                    aria-invalid={!!errors.privacyAccepted}
                    aria-describedby={errors.privacyAccepted ? 'req-privacy-err' : undefined}
                    className="mt-1 size-5 shrink-0 accent-tm-cta"
                  />
                  <span>
                    I understand my details will be shared with {info.orgName} to respond to this request, in line with the Privacy Policy and Terms &amp; Conditions.
                  </span>
                </label>
                {errors.privacyAccepted && (
                  <p id="req-privacy-err" className="mt-1 text-[13px] text-tm-danger-text">{errors.privacyAccepted}</p>
                )}
              </div>

              {submitError && (
                <p role="alert" className="rounded-lg bg-tm-danger-tint p-3 text-[14px] text-tm-danger-text">
                  {submitError}
                </p>
              )}

              <Button type="submit" disabled={submitting} className="min-h-12! w-full sm:w-auto">
                {submitting ? 'Sending request…' : 'Send request'}
              </Button>
            </form>
          </DashCard>
        </>
      )}
    </main>
  )
}
