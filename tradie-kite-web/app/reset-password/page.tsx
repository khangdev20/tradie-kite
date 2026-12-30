import type { Metadata } from 'next'
import { StitchLogo } from '@/components/stitch/StitchLogo'
import { signInConfig } from '../sign-in/config'
import { ResetPasswordForm } from './reset-password-form'

export const metadata: Metadata = { title: 'Reset password | TradieKite', robots: { index: false } }

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>
}) {
  const params = await searchParams
  const config = signInConfig()
  const token = typeof params.token === 'string' && params.token.trim() ? params.token.trim() : null

  return (
    <main
      id="main"
      tabIndex={-1}
      className="account-form flex min-h-svh flex-col items-center justify-center bg-tm-canvas px-6 py-12 text-tm-ink"
    >
      <div className="w-full max-w-[400px]">
        <StitchLogo />
        {config ? (
          <ResetPasswordForm coreApiUrl={config.coreApiUrl} token={token} />
        ) : (
          <div>
            <h1 className="mt-8 text-2xl font-bold">Reset your password</h1>
            <p
              className="mt-4 rounded-xl bg-tm-danger-tint px-3.5 py-3 text-sm leading-5 text-tm-danger-text"
              role="alert"
            >
              Password reset is temporarily unavailable. Try again later.
            </p>
          </div>
        )}
      </div>
    </main>
  )
}
