import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { StitchHeader } from "@/components/stitch/StitchHeader";
import { StitchFooter } from "@/components/stitch/StitchFooter";
import { StitchIcon } from "@/components/stitch/StitchIcon";
import { AppStoreBadges, PaymentMethodLogos } from "@/components/stitch/PartnerLogos";

export const metadata: Metadata = {
  title: "For Tradies — Run your trade. Grow your business. | TradieKite",
  description:
    "Start with effortless jobs, GST invoicing, and on-the-spot payments. Add local customer discovery whenever you want more work.",
};

export default function ForTradiesPage() {
  return (
    <div className="min-h-screen bg-warm-ivory text-ink">
      <StitchHeader />

      <main id="main">
        {/* Hero */}
        <section className="border-b border-border bg-forest-green py-20 text-warm-ivory lg:py-28">
          <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-center gap-12 px-5 sm:px-6 lg:grid-cols-12">
            <div className="flex flex-col gap-6 lg:col-span-7">
              <span className="inline-flex w-fit items-center gap-2 rounded-full border border-kite-gold/40 bg-deep-forest px-3.5 py-1.5 text-[13px] font-semibold text-kite-gold">
                Built for Australian sole traders
              </span>
              <h1 className="font-display text-[40px] font-extrabold leading-[1.08] tracking-[-0.03em] text-warm-ivory text-balance sm:text-[54px] lg:text-[64px]">
                Run your trade.
                <br />
                Grow your business.
              </h1>
              <p className="max-w-xl text-[18px] leading-[1.6] text-warm-ivory/90 sm:text-[19px]">
                Manage jobs, quotes, GST invoices, and direct customer payments from your ute — with 0% cut on customer payments and no lock-in contracts.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Link
                  href="/join"
                  className="inline-flex min-h-[54px] items-center justify-center rounded-xl bg-kite-gold px-8 text-[15px] font-semibold text-forest-green transition-colors hover:bg-amber focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kite-gold"
                >
                  Start free — takes 2 mins
                </Link>
                <Link
                  href="/sign-in"
                  className="inline-flex min-h-[54px] items-center justify-center rounded-xl border border-warm-ivory/40 px-6 text-[15px] font-semibold text-warm-ivory transition-colors hover:bg-deep-forest"
                >
                  Sign in to Business Panel
                </Link>
              </div>
              <p className="text-[13px] font-semibold text-warm-ivory/75">
                Free for up to 30 jobs/month · Solo founding price $19/month AUD · No credit card required
              </p>
            </div>

            <div className="lg:col-span-5">
              <div className="relative h-[360px] overflow-hidden rounded-[24px] border border-warm-ivory/20 shadow-2xl sm:h-[440px]">
                <Image
                  src="/images/stitch/hero_tradie_ute.jpg"
                  alt="Australian tradie managing bookings beside his work ute"
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Dual Track: Run vs Grow */}
        <section id="benefits" aria-labelledby="dual-track-heading" className="py-20 lg:py-28">
          <div className="mx-auto max-w-[1280px] px-5 sm:px-6">
            <div className="mb-12 max-w-3xl">
              <h2
                id="dual-track-heading"
                className="font-headline text-[32px] font-extrabold leading-[1.15] tracking-[-0.025em] text-forest-green text-balance sm:text-[44px]"
              >
                Start with business admin. Add local discovery when you want more work.
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
              <article className="flex flex-col justify-between gap-6 rounded-[24px] bg-warm-sand p-8">
                <div>
                  <span className="inline-flex rounded-full bg-surface-elevated px-3 py-1 text-[12px] font-semibold text-forest-green">
                    Phase 1 · Everyday ops
                  </span>
                  <h3 className="mt-4 font-headline text-[30px] font-bold text-forest-green">
                    Run your business
                  </h3>
                  <p className="mt-2 text-[16px] text-ink">
                    Everything you need on site and at home to keep cash flow moving without late-night spreadsheets.
                  </p>
                  <ul className="mt-6 flex flex-col gap-3.5 text-[15px] text-ink">
                    {[
                      "Offline-ready mobile schedule, job notes, and site photos",
                      "1-tap quotes converted into ABN & GST tax invoices",
                      "Direct Stripe card & Apple Pay links with 0% TradieKite cut",
                      "Receipt scanning and clean Xero sync for BAS time",
                      "Automatic trade licence & insurance renewal reminders",
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-3">
                        <StitchIcon name="check-circle" size={20} className="mt-0.5 text-forest-green" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-6 flex flex-col gap-3 border-t border-border pt-5">
                    <div className="flex items-center gap-2.5">
                      <Image
                        src="/landing/logos/xero.png"
                        alt="Xero"
                        width={24}
                        height={24}
                        className="h-6 w-6 rounded-full"
                      />
                      <span className="text-[13px] font-semibold text-muted-green">
                        Works with Xero, Stripe, and major AU payment methods
                      </span>
                    </div>
                    <PaymentMethodLogos showStripe />
                  </div>
                </div>
                <Link href="/join" className="btn btn-p w-full sm:w-fit">
                  Set up my workspace
                </Link>
              </article>

              <article className="flex flex-col justify-between gap-6 rounded-[24px] bg-soft-sage p-8">
                <div>
                  <span className="inline-flex rounded-full bg-surface-elevated px-3 py-1 text-[12px] font-semibold text-forest-green">
                    Phase 2 · Optional growth
                  </span>
                  <h3 className="mt-4 font-headline text-[30px] font-bold text-forest-green">
                    Grow your business
                  </h3>
                  <p className="mt-2 text-[16px] text-ink">
                    Turn on your verified public profile and instant booking slots whenever you have gaps in your week.
                  </p>
                  <ul className="mt-6 flex flex-col gap-3.5 text-[15px] text-ink">
                    {[
                      "Your own clean tradie webpage with verified licence badges",
                      "Live arrival ETA texts that build 5-star local reviews",
                      "No bidding wars, no pay-per-lead junk enquiries",
                      "Control your own suburbs, hourly rate, and available hours",
                      "Customers pay you directly — never held in platform escrow",
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-3">
                        <StitchIcon name="check-circle" size={20} className="mt-0.5 text-forest-green" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <Link href="/p/daves-plumbing-co" className="btn btn-o w-full sm:w-fit">
                  See a sample public profile
                </Link>
              </article>
            </div>
          </div>
        </section>

        {/* How it works 3 steps */}
        <section id="how-it-works" aria-labelledby="faster-heading" className="border-y border-border bg-warm-sand py-20 lg:py-28">
          <div className="mx-auto max-w-[1280px] px-5 sm:px-6">
            <h2
              id="faster-heading"
              className="mb-12 font-headline text-[32px] font-extrabold text-forest-green sm:text-[42px]"
            >
              Designed to get you on the tools faster.
            </h2>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {[
                {
                  num: "01",
                  title: "Set up your workspace in under 2 minutes",
                  desc: "Verify your mobile, pick your trade, and check your ABN automatically.",
                },
                {
                  num: "02",
                  title: "Use your Business Panel straight away",
                  desc: "Start logging jobs, sending GST quotes, and taking direct Stripe payments immediately.",
                },
                {
                  num: "03",
                  title: "Publish your public profile when ready",
                  desc: "Upload your trade licence & insurance to unlock verified badges and shareable booking links.",
                },
              ].map((step) => (
                <div key={step.num} className="rounded-[20px] border border-border bg-surface-elevated p-7">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-soft-sage font-display text-[15px] font-extrabold tabular-nums text-forest-green">
                    {step.num}
                  </span>
                  <h3 className="mt-4 font-title text-[20px] font-bold text-ink">{step.title}</h3>
                  <p className="mt-2 text-[15px] text-muted-green">{step.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="bg-deep-forest py-20 text-warm-ivory">
          <div className="mx-auto flex max-w-[900px] flex-col items-center gap-6 px-5 text-center sm:px-6">
            <h2 className="font-headline text-[36px] font-extrabold sm:text-[48px]">
              Less admin. More life.
            </h2>
            <p className="max-w-xl text-[18px] text-warm-ivory/85">
              Start free with 30 jobs a month. Upgrade to Solo ($19/month founding price, standard $29/month) only when you&apos;re ready.
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <Link
                href="/join"
                className="inline-flex min-h-[52px] items-center justify-center rounded-xl bg-kite-gold px-8 text-[15px] font-semibold text-forest-green hover:bg-amber"
              >
                Create free account
              </Link>
              <Link
                href="/#pricing"
                className="inline-flex min-h-[52px] items-center justify-center rounded-xl border border-warm-ivory/40 px-7 text-[15px] font-semibold text-warm-ivory hover:bg-forest-green"
              >
                Compare plans
              </Link>
            </div>
            <AppStoreBadges href="/join" />
          </div>
        </section>
      </main>

      <StitchFooter />
    </div>
  );
}
