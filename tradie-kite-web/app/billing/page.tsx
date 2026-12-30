import type { Metadata } from 'next'
import Link from 'next/link'
import { StitchIcon } from '@/components/stitch/StitchIcon'
import { StitchLogo } from '@/components/stitch/StitchLogo'
import { signInConfig } from '../sign-in/config'
import { Billing } from './Billing'

export const metadata: Metadata = {
  title: 'Solo billing | TradieKite',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default async function BillingPage({ searchParams }: {
  searchParams: Promise<{ return?: string | string[] }>
}) {
  const { return: result } = await searchParams
  const config = signInConfig()
  const returned = result === 'success' || result === 'cancel' || result === 'portal' ? result : null
  return (
    <>
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 sm:px-10 sm:py-6">
        <StitchLogo />
        <Link href="/#pricing" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-forest-green hover:underline">
          <StitchIcon name="arrow-left" size={18} /> All plans
        </Link>
      </header>
      <main id="main" className="mx-auto w-full max-w-[36rem] px-4 pt-4 pb-14 sm:pt-10">
        {config ? (
          <Billing key={returned} base={config.coreApiUrl + '/api/v1/billing'} returned={returned} />
        ) : (
          <>
            <h1 className="font-display text-3xl font-extrabold text-forest-green">Solo billing</h1>
            <p className="mt-3" role="alert">Billing is temporarily unavailable. Please try again later.</p>
          </>
        )}
      </main>
    </>
  )
}
