import type { Metadata } from 'next'
import Link from 'next/link'
import { StitchLogo } from '@/components/stitch/StitchLogo'
import { panelDestination, signInConfig } from './config'
import { SignInForm } from './sign-in-form'

export const metadata: Metadata = { title: 'Sign in | TradieKite Business', robots: { index: false } }

function InvoiceSlip() {
  return (
    <div aria-hidden className="relative mt-auto w-[260px] self-end pt-14 rotate-[4deg]">
      <svg viewBox="0 0 400 10" preserveAspectRatio="none" className="block h-2.5 w-full">
        <polygon points="0,0 21.1,10 42.1,0 63.2,10 84.2,0 105.3,10 126.3,0 147.4,10 168.4,0 189.5,10 210.5,0 231.6,10 252.6,0 273.7,10 294.7,0 315.8,10 336.8,0 357.9,10 378.9,0 400,10 400,10 0,10" fill="#FFFDF8" />
      </svg>
      <div className="bg-[#FFFDF8] px-[18px] pb-3 pt-3.5 text-tm-ink">
        <div className="flex justify-between text-[11px] font-semibold tracking-[1px] text-[#6B6962]">
          <span>INVOICE 1042</span>
          <span>TUE 2 DEC</span>
        </div>
        <div className="mt-2.5 flex items-baseline text-sm">
          <span>Hot water repair</span>
          <i className="mx-1.5 flex-1 -translate-y-0.5 border-b border-dotted border-tm-leader" />
          <span>$286.00</span>
        </div>
        <div className="mt-2.5 flex items-center justify-between border-t border-dashed border-tm-hairline-strong pt-2.5">
          <span className="text-[11px] font-semibold tracking-[1px] text-[#6B6962]">TOTAL INCL. GST</span>
          <span className="text-[17px] font-semibold">$286.00</span>
        </div>
      </div>
      <svg viewBox="0 0 400 10" preserveAspectRatio="none" className="block h-2.5 w-full">
        <polygon points="0,10 21.1,0 42.1,10 63.2,0 84.2,10 105.3,0 126.3,10 147.4,0 168.4,10 189.5,0 210.5,10 231.6,0 252.6,10 273.7,0 294.7,10 315.8,0 336.8,10 357.9,0 378.9,10 400,0 400,0 0,0" fill="#FFFDF8" />
      </svg>
      <div className="absolute right-10 -bottom-[22px] -rotate-12 rounded-lg border-2 border-tm-cta bg-[#FFFDF8]/94 px-3 py-1 text-sm font-semibold tracking-[2px] text-tm-cta">
        PAID
      </div>
    </div>
  )
}

export default async function SignInPage({ searchParams }: {
  searchParams: Promise<{ return_to?: string | string[]; error?: string | string[]; intent?: string | string[] }>;
}) {
  const params = await searchParams
  const solo = params.intent === 'solo'
  const config = signInConfig()
  // Solo has one fixed destination, separate from the panel return_to allowlist.
  const afterSignIn = config ? new URL(solo ? '/billing' : '/sign-in/complete', config.webOrigin) : null
  const errorReturn = config ? new URL('/sign-in', config.webOrigin) : null
  if (config && afterSignIn && errorReturn) {
    if (solo) {
      errorReturn.searchParams.set('intent', 'solo')
    } else {
      const destination = panelDestination(params.return_to, config.panelOrigin)
      afterSignIn.searchParams.set('return_to', destination)
      errorReturn.searchParams.set('return_to', destination)
    }
    errorReturn.searchParams.set('error', 'provider')
  }

  return (
    <div className="min-h-svh bg-tm-canvas text-tm-ink lg:grid lg:grid-cols-[5fr_7fr] lg:grid-rows-[auto_1fr]">
      <header className="bg-tm-forest px-5 py-4 sm:px-12 lg:px-[72px] lg:pt-14 lg:pb-0">
        <StitchLogo variant="dark" />
      </header>

      <main id="main" className="account-form flex min-w-0 flex-col items-center justify-center px-4 py-6 sm:px-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:py-12" aria-labelledby="sign-in-title">
        <div className="w-full max-w-[420px] rounded-[24px] border border-border bg-surface-elevated p-5 shadow-elevated sm:p-8">
          <h1 id="sign-in-title" className="font-headline text-[32px] font-extrabold leading-[38px] tracking-[-0.02em] text-forest-green">Sign in</h1>
          <p className="mt-2 text-base leading-[24px] text-muted-green">
            {solo ? 'Use your TradieKite account to review Solo before subscribing.' : 'Use the same account as the TradieKite app.'}
          </p>
          {config && afterSignIn && errorReturn ? (
            <SignInForm
              coreAuthUrl={config.coreAuthUrl}
              callbackUrl={afterSignIn.href}
              errorUrl={errorReturn.href}
              providerFailed={params.error !== undefined}
            />
          ) : (
            <p className="mt-6 rounded-xl bg-tm-danger-tint px-3.5 py-3 text-sm leading-5 text-tm-danger-text" role="alert">
              Sign-in is temporarily unavailable. Try again later.
            </p>
          )}
          <p className="mt-8 border-t border-border pt-5 text-sm leading-5 text-muted-green">
            New to TradieKite?{' '}
            <Link href={solo ? '/join?intent=solo' : '/join'} className="inline-flex min-h-11 items-center font-semibold text-forest-green hover:underline">
              Start free here
            </Link>
            .
          </p>
        </div>
      </main>

      <aside className="relative flex min-w-0 flex-col overflow-hidden bg-tm-forest px-6 pt-8 pb-14 text-warm-ivory sm:px-12 lg:px-[72px] lg:pt-0">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,.07)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.07)_1px,transparent_1px)] bg-size-[26px_26px]"
        />
        <p className="relative lg:mt-[72px] max-w-[480px] font-display text-[clamp(28px,4vw,54px)] font-extrabold leading-[1.06] tracking-[-0.03em] text-warm-ivory">
          Your website, your crew, your numbers.
        </p>
        <p className="relative mt-5 max-w-[380px] text-[17px] leading-[26px] text-warm-ivory/80">
          Enquiries, quotes, schedule and payments in one place.
        </p>
        <InvoiceSlip />
      </aside>
    </div>
  )
}
