// Tradie sign-up route (ADR-0056 Core wiring preserved + ADR-0076 Stitch Brand Pack 01A visual shell).
import type { Metadata } from "next";
import Link from "next/link";
import { StitchLogo } from "@/components/stitch/StitchLogo";
import { StitchIcon } from "@/components/stitch/StitchIcon";
import { signInConfig } from "../sign-in/config";
import { JoinWizard } from "./JoinWizard";

export const metadata: Metadata = {
  title: "Start free — Set up your tradie workspace | TradieKite",
  description:
    "Quotes, GST invoices, and direct customer payments built for Australian tradies. Free to start. No lock-in.",
};

export default async function JoinPage({ searchParams }: {
  searchParams: Promise<{ intent?: string | string[] }>;
}) {
  const solo = (await searchParams).intent === "solo";
  const signIn = solo ? "/sign-in?intent=solo" : "/sign-in";
  const config = signInConfig();
  return (
    <main
      id="main"
      className="min-h-screen bg-warm-ivory text-ink lg:grid lg:grid-cols-[480px_1fr] lg:grid-rows-[auto_1fr] xl:grid-cols-[540px_1fr]"
    >
      {/* Left Brand Pack 01A Forest Green Promo Rail */}
      <header className="bg-forest-green px-5 py-5 text-warm-ivory sm:px-12 lg:pt-14">
        <div className="flex items-center justify-between">
          <StitchLogo variant="dark" />
          <Link
            href={signIn}
            className="inline-flex min-h-[44px] items-center rounded-xl px-3 text-[14px] font-semibold text-kite-gold hover:bg-deep-forest/60 lg:hidden"
          >
            Sign in
          </Link>
        </div>

        <div className="mt-4 flex flex-col gap-3 lg:mt-12 lg:gap-6">
          <span className="hidden w-fit rounded-full lg:inline-flex border border-kite-gold/40 bg-deep-forest px-3 py-1 text-[12px] font-semibold text-kite-gold">
            Workspace setup
          </span>
          <h1 className="font-display text-[28px] font-extrabold leading-[1.1] tracking-[-0.025em] text-warm-ivory text-balance sm:text-[44px]">
            Set up your free account.
          </h1>
          <p className="text-[15px] leading-relaxed sm:text-[17px] text-warm-ivory/85">
            Have your mobile, ABN, trade licence and public liability insurance details ready. Your account
            opens for work once the checks are complete.
            {solo && " You can review Solo before subscribing."}
          </p>
        </div>
      </header>

      {/* Right Wizard Surface (preserves 100% ADR-0056 Core wiring) */}
      <section className="flex min-w-0 flex-col items-center justify-center px-4 py-5 sm:px-8 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:py-14">
        <div className="mb-6 hidden w-full max-w-[480px] justify-end lg:flex">
          <p className="text-[14px] text-muted-green">
            Already have an account?{" "}
            <Link
              href={signIn}
              className="inline-flex min-h-11 min-w-11 items-center font-semibold text-forest-green hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>

        <div className="w-full max-w-[480px] rounded-[24px] border border-border bg-surface-elevated p-4 shadow-elevated sm:p-8">
          {config ? (
            <JoinWizard
              coreAuthUrl={config.coreAuthUrl}
              coreApiUrl={config.coreApiUrl}
              panelOrigin={config.panelOrigin}
              solo={solo}
            />
          ) : (
            <p
              className="rounded-xl bg-danger-pale px-4 py-3 text-[14px] font-medium text-danger"
              role="alert"
            >
              Sign-up is temporarily unavailable. Try again later.
            </p>
          )}
        </div>
      </section>
      <aside className="flex flex-col justify-between gap-8 bg-forest-green px-5 py-8 text-warm-ivory sm:px-12 lg:pt-0 lg:pb-14">
        <ul className="mt-2 flex flex-col gap-4 text-[15px] text-warm-ivory">
          {[
            "Share card payment links with Stripe connected",
            "Issue invoices using your business GST setting",
            "Upload your licence and insurance for review",
            "Save job notes offline and sync when you reconnect",
          ].map((item) => (
            <li key={item} className="flex items-start gap-3">
              <StitchIcon name="check-circle" size={20} className="mt-0.5 text-kite-gold" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-warm-ivory/15 pt-5 text-[13px] text-warm-ivory/75">
          <span>Free for up to 30 jobs/month · No lock-in.</span>
          <Link
            href="/for-tradies"
            className="inline-flex min-h-11 items-center font-semibold text-kite-gold hover:underline"
          >
            Learn more →
          </Link>
        </div>
      </aside>
    </main>
  );
}
