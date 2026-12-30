'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { StitchIcon } from '@/components/stitch/StitchIcon'
import { CoreError } from '@/lib/core-client'
import {
  billingError, getSoloPrice, getSubscription, openStripe,
  type Action, type BillingReturn, type Subscription,
} from './billing-client'

const primary = 'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-forest-green px-5 py-3 text-center font-semibold text-white hover:bg-deep-forest disabled:cursor-wait disabled:opacity-70'
const secondary = 'inline-flex min-h-11 items-center justify-center rounded-lg px-3 text-sm font-semibold text-forest-green underline underline-offset-4 hover:text-deep-forest'

function renewalText(subscription: Subscription) {
  if (subscription.status === 'PAST_DUE') return 'Your payment is overdue. Update your payment method in Stripe to keep Solo.'
  const date = new Date(subscription.currentPeriodEnd)
  if (Number.isNaN(date.valueOf())) return 'Check your next billing date in Stripe.'
  const end = date.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Australia/Brisbane' })
  return subscription.cancelAtPeriodEnd
    ? 'You’ll switch to Free on ' + end + '. You can keep using Solo until then.'
    : 'Your next billing date is ' + end + '.'
}

function Offer({ price }: { price: number }) {
  return (
    <div className="mb-6 border-b border-dashed border-border pb-6">
      <p className="flex flex-wrap items-baseline gap-x-2 text-muted-green">
        <span className="font-display text-5xl font-extrabold tracking-tight text-forest-green">A${price}</span>
        per month
      </p>
      {price === 19 && (
        <p className="mt-3 text-sm leading-5 text-muted-green">
          Keep the founding price while you stay subscribed. The standard price is A$29 a month.
        </p>
      )}
      <ul className="mt-5 space-y-2">
        {['Unlimited jobs and invoices', 'Xero sync and live trip tracking', 'Tap to Pay on eligible phones'].map(item => (
          <li key={item} className="flex items-center gap-3">
            <StitchIcon name="check" size={18} className="text-forest-green" /> {item}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Billing({ base, returned }: { base: string; returned: BillingReturn }) {
  const heading = useRef<HTMLHeadingElement>(null)
  const busy = useRef(false)
  const [opening, setOpening] = useState(false)
  const [failure, setFailure] = useState<Error | null>(null)
  const account = useQuery({
    queryKey: ['billing', base, returned],
    queryFn: () => getSubscription(base),
    retry: false,
    networkMode: 'always',
    gcTime: 0,
    refetchInterval: query => {
      // Give the signed webhook time to arrive. A return URL alone never grants access.
      const { data, dataUpdateCount, error } = query.state
      if (error || !data || dataUpdateCount >= 6) return false
      if (returned === 'success' && data.planCode === 'FREE') return 2500
      if (returned === 'portal' && dataUpdateCount < 3) return 2500
      return false
    },
  })
  const subscription = account.isError ? undefined : account.data
  const denied = account.error instanceof CoreError ? account.error : null
  const guest = denied?.status === 401
  const setup = denied?.code === 'ONBOARDING_INCOMPLETE' || denied?.code === 'FORBIDDEN'
  const solo = subscription?.planCode === 'SOLO'
  const waiting = returned === 'success' && subscription?.planCode === 'FREE'
  const resume = subscription?.checkoutPending
  const manage = subscription?.canManageBilling && !resume
  const offer = guest || (subscription?.planCode === 'FREE' && !waiting && !manage)
  const price = useQuery({
    queryKey: ['solo-price', base],
    queryFn: () => getSoloPrice(base),
    enabled: offer,
    retry: false,
    networkMode: 'always',
    gcTime: 0,
  })
  const monthlyPrice = offer && price.isSuccess ? price.data : null
  const title = solo ? 'Your Solo plan'
    : waiting ? 'Confirming your plan'
    : manage ? 'Manage billing'
    : setup ? 'Finish setting up'
    : offer ? 'Review Solo'
    : 'Solo billing'

  useEffect(() => {
    if (returned && !account.isPending) heading.current?.focus()
  }, [returned, account.isPending])

  useEffect(() => {
    // The browser can restore the page from memory on Back, including disabled controls.
    function restore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload()
    }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])

  async function start(action: Action) {
    if (busy.current || !subscription || (action === 'checkout' && !monthlyPrice)) return
    busy.current = true
    setOpening(true)
    try {
      await openStripe(base, action, subscription.profileId)
    } catch (error) {
      if (error instanceof CoreError && error.status === 401) {
        await account.refetch()
      } else {
        setFailure(error instanceof Error ? error : new Error())
      }
      busy.current = false
      setOpening(false)
    }
  }

  async function refresh() {
    await Promise.all([account.refetch(), offer && price.refetch()])
    setFailure(null)
  }

  const canRetry = waiting || !!failure || (offer && !price.isPending && !monthlyPrice) ||
    (account.isError && !guest && !setup) || returned === 'portal'
  const message = solo ? 'Solo is active. ' + renewalText(subscription)
    : waiting ? 'We’re waiting for payment confirmation. You can leave this page and check back later. Please don’t pay again.'
    : manage ? 'Your plan is Free. Check the existing subscription in Stripe before making another payment.'
    : resume ? 'You’re still on Free. Resume checkout in Stripe to finish your payment.'
    : returned === 'cancel' && subscription ? 'You left checkout. Your plan is still Free.'
    : subscription ? 'Your current plan is Free.' : ''

  return (
    <section className="overflow-hidden rounded-3xl border border-border bg-surface-elevated shadow-card" aria-labelledby="billing-title">
      <div className="relative isolate overflow-hidden bg-forest-green p-6 text-warm-ivory sm:px-9 sm:py-8">
        <svg aria-hidden="true" className="absolute top-1/2 right-3 -z-10 size-[80px] -translate-y-1/2 sm:right-6 sm:size-[96px]" viewBox="0 0 124 120" fill="none">
          <path d="M97 8 47 53l16 43 54-12z" fill="#FFCB4B" />
          <path d="m97 8-34 88 54-12z" fill="#EFAE22" />
          <path d="m47 53 70 31L97 8z" fill="#FAFAF7" />
          <path d="M63 96c-20 17-32-8-52 13" stroke="#FAFAF7" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <h1 ref={heading} id="billing-title" tabIndex={-1} className="pr-[76px] sm:pr-[96px] font-display text-3xl leading-tight font-extrabold tracking-tight [overflow-wrap:anywhere] outline-none">
          {title}
        </h1>
      </div>
      <div className="p-6 sm:p-9">
        {subscription?.billingEmail && <p className="mb-4 text-sm [overflow-wrap:anywhere] text-muted-green">{subscription.billingEmail}</p>}
        <div role="status" aria-atomic="true">
          {account.isPending && <p>Checking your plan…</p>}
          {message && <p className="mb-5 rounded-xl bg-soft-sage px-4 py-3 text-forest-green">{message}</p>}
          {offer && price.isPending && <p>Checking the monthly price…</p>}
        </div>
        {monthlyPrice && <Offer price={monthlyPrice} />}
        {offer && !price.isPending && !monthlyPrice && (
          <p role="alert" className="mb-4">Solo checkout is temporarily unavailable. Please check again later.</p>
        )}
        {guest ? (
          <>
            <p className="mb-5 text-muted-green">Use your TradieKite account to check your plan before paying.</p>
            <Link className={primary} href="/sign-in?intent=solo">Sign in to continue</Link>
            <div className="mt-2 text-center"><Link className={secondary} href="/join?intent=solo">Create a free account</Link></div>
          </>
        ) : setup ? (
          <>
            <p className="mb-5">Complete your tradie profile or check its review status before subscribing.</p>
            <Link className={primary} href="/join?intent=solo">Check account setup</Link>
          </>
        ) : account.error ? (
          <p role="alert">{billingError(account.error)}</p>
        ) : failure ? (
          <p role="alert">{billingError(failure)}</p>
        ) : monthlyPrice ? (
          <>
            <p className="mb-5 text-sm leading-5 text-muted-green">
              Payment starts when you confirm in Stripe. Solo renews monthly until you cancel. You can cancel here at any time.
            </p>
            <button className={primary} disabled={opening} onClick={() => start('checkout')}>
              <StitchIcon name="lock" size={18} />
              {opening ? 'Opening Stripe…' : resume ? 'Resume checkout' : 'Continue to Stripe'}
            </button>
          </>
        ) : manage && !waiting ? (
          <button className={primary} disabled={opening} onClick={() => start('portal')}>
            <StitchIcon name="card" />
            {opening ? 'Opening Stripe…' : 'Manage subscription'}
          </button>
        ) : null}
        {canRetry && !guest && !setup && (
          <div className="mt-3 text-center">
            <button className={secondary} onClick={refresh} disabled={account.isFetching || price.isFetching || opening}>
              Check again
            </button>
          </div>
        )}
        <p className="mt-5 text-center text-sm text-muted-green">Stripe Sandbox · Test cards only</p>
      </div>
    </section>
  )
}
