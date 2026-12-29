import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { StitchHeader } from "@/components/stitch/StitchHeader";
import { StitchFooter } from "@/components/stitch/StitchFooter";
import { StitchKiteMark } from "@/components/stitch/StitchLogo";
import { StitchIcon } from "@/components/stitch/StitchIcon";
import {
  IndustriesGallery,
  WalkthroughSection,
} from "@/components/stitch/HomepageInteractive";
import {
  PaymentMethodLogos,
} from "@/components/stitch/PartnerLogos";

export const metadata: Metadata = {
  title: "TradieKite — Less admin. More life.",
  description:
    "Manage jobs, send Australian GST invoices, and get paid on the spot from your phone. Built for independent Australian tradies.",
};

const FAQ_ITEMS = [
  {
    q: "Is TradieKite free to use?",
    a: "Yes. Our Free plan includes up to 30 jobs per month with essential invoicing and basic job management.",
  },
  {
    q: "Do I need a credit card?",
    a: "No credit card is required to start on the Free plan. You only add billing details if you choose to upgrade to Solo.",
  },
  {
    q: "Can I use it without internet?",
    a: "Open a saved schedule, add notes and take job photos offline. Reopen the app when reception returns to check pending changes. Card payments need a connection.",
  },
  {
    q: "Can I send GST invoices?",
    a: "If your business is registered for GST, invoices show your ABN, the GST amount and the total in Australian dollars. Issue the invoice, then share its private link.",
  },
  {
    q: "How do customers pay me?",
    a: "Once you connect Stripe, share a link for card payment. Solo also supports Tap to Pay on eligible devices. You can record cash or a bank transfer after you receive it. TradieKite takes 0%. Stripe fees may apply.",
  },
  {
    q: "Does it work with Xero?",
    a: "On Solo, connect your Xero organisation to sync invoices, payments and expenses in the background. Check the connection and sync status before relying on your figures.",
  },
  {
    q: "How does a booking request work?",
    a: "Publish your profile to receive enquiries. After you accept a request, contact the customer to agree on a time and street address, then save the appointment.",
  },
  {
    q: "Can I cancel anytime?",
    a: "Yes. Use the billing portal for your Solo subscription. You can keep using Free after your paid period ends.",
  },
  {
    q: "Can customers see my location all day?",
    a: "No. With Solo, a customer can follow an active trip using a private link. Once you end the trip, the link stops showing your location.",
  },
  {
    q: "Can I use TradieKite on both iPhone and Android?",
    a: "Yes. You can manage jobs and invoices on iPhone and Android. Tap to Pay depends on device and account eligibility.",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-warm-ivory text-ink">
      <StitchHeader />

      <main id="main">
        {/* SECTION 02: HERO */}
        <section className="relative overflow-hidden pb-20 pt-12 lg:pb-32 lg:pt-20">
          {/* Continuous Kite String Motif */}
          <svg
            className="pointer-events-none absolute inset-x-0 top-8 z-0 hidden h-72 w-full lg:block"
            viewBox="0 0 1440 280"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M 420 250 C 620 250, 680 65, 910 85 C 1080 100, 1180 55, 1300 45"
              stroke="#DCE5DE"
              strokeWidth="1.75"
              strokeDasharray="5 5"
            />
            <circle cx="1300" cy="45" r="4.5" fill="#EFAE22" />
          </svg>

          <div className="relative z-10 mx-auto grid max-w-[1280px] grid-cols-1 items-center gap-12 px-5 sm:px-6 lg:grid-cols-12 lg:gap-10">
            <div className="flex flex-col gap-6 lg:col-span-6">
              <h1 className="font-display text-[44px] font-extrabold leading-[1.08] tracking-[-0.03em] text-forest-green text-balance sm:text-[58px] lg:text-[74px]">
                Knock off on time.
                <br />
                Leave the admin to us.
              </h1>

              <p className="max-w-prose text-[18px] leading-[1.6] text-ink text-pretty sm:text-[19px]">
                Manage jobs, send invoices and get paid from your phone. Built for Australian tradies who&apos;d rather be on the tools than behind a desk.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2 sm:gap-4">
                <Link
                  href="/join"
                  className="inline-flex min-h-[54px] items-center justify-center rounded-xl bg-forest-green px-7 py-3.5 text-[15px] font-semibold text-warm-ivory transition-colors hover:bg-deep-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-2 focus-visible:ring-offset-warm-ivory sm:px-8"
                >
                  Start free
                </Link>
                <a
                  href="#walkthrough"
                  className="inline-flex min-h-[54px] items-center justify-center rounded-xl border border-border bg-surface-elevated px-6 py-3.5 text-[15px] font-semibold text-forest-green transition-colors hover:bg-soft-sage focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-2 focus-visible:ring-offset-warm-ivory sm:px-7"
                >
                  See how it works
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] font-semibold text-muted-green">
                <span>30 jobs a month. No credit card required.</span>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <Link
                  href="/find"
                  className="inline-flex min-h-[44px] items-center gap-1 text-forest-green underline decoration-border underline-offset-4 hover:decoration-forest-green"
                >
                  <span>Need a local tradie? Find one</span>
                  <StitchIcon name="arrow-right" size={14} />
                </Link>
              </div>
            </div>

            <div className="relative lg:col-span-6 lg:pl-6">
              <div className="relative h-[360px] overflow-hidden rounded-[20px] bg-warm-sand sm:h-[500px]">
                <Image
                  src="/images/stitch/hero_tradie_ute.jpg"
                  alt="Australian tradie beside a white work ute in a sunlit suburban driveway checking TradieKite on his phone"
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover object-center"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-deep-forest/25 via-transparent to-transparent" />
              </div>

              {/* Overlaid Mobile Device Mockup */}
              <div className="mt-4 overflow-hidden rounded-[20px] border-4 border-ink bg-surface-elevated shadow-float sm:absolute sm:-bottom-8 sm:-left-4 sm:mt-0 sm:w-[264px]">
                <div className="flex items-center justify-between bg-forest-green px-4 py-2.5 text-warm-ivory">
                  <div className="flex items-center gap-2">
                    <StitchKiteMark variant="dark" size={16} />
                    <span className="text-[13px] font-semibold">TradieKite</span>
                  </div>
                  <span className="text-[13px] font-semibold tabular-nums text-kite-gold">4:12 pm</span>
                </div>
                <div className="flex flex-col gap-2.5 p-4">
                  <span className="text-[13px] font-semibold text-forest-green">Paid · #INV-0148</span>
                  <div>
                    <p className="font-title text-[18px] font-bold text-ink">Kitchen tap replacement</p>
                    <p className="text-[14px] text-muted-green">Sarah Mitchell · Paddington</p>
                  </div>
                  <div className="flex items-baseline justify-between border-t border-border pt-2">
                    <span className="text-[14px] text-muted-green">GST incl.</span>
                    <span className="font-display text-[24px] font-extrabold tabular-nums text-forest-green">
                      $485.00
                    </span>
                  </div>
                </div>
              </div>

              {/* Floating Payment Notification */}
              <div className="absolute -top-4 right-3 flex items-center gap-3 rounded-xl border border-border bg-surface-elevated px-4 py-3 shadow-elevated sm:right-4">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-success" aria-hidden="true" />
                <div>
                  <p className="text-[12px] font-semibold text-muted-green">Payment received</p>
                  <p className="font-display text-[20px] font-extrabold tabular-nums text-forest-green">
                    $485.00
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 03: INTERACTIVE PRODUCT EXPERIENCE */}
        <WalkthroughSection />

        {/* SECTION 04: CORE PRODUCT BENEFITS */}
        <section id="benefits" aria-labelledby="benefits-heading" className="py-20 lg:py-32">
          <div className="mx-auto max-w-[1280px] px-5 sm:px-6">
            <div className="mb-12 max-w-2xl lg:mb-14">
              <h2
                id="benefits-heading"
                className="mb-4 font-headline text-[32px] font-extrabold leading-[1.15] tracking-[-0.025em] text-forest-green text-balance sm:text-[44px] lg:text-[52px]"
              >
                Everything you need to run your trade.
              </h2>
              <p className="text-[17px] leading-[1.6] text-muted-green sm:text-[19px]">
                No bloated menus. Just the practical tools that clear your evening.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* 1. Jobs and scheduling */}
              <article className="flex flex-col justify-between gap-8 overflow-hidden rounded-[20px] bg-soft-sage px-6 pt-8 sm:px-8 lg:col-span-7">
                <div>
                  <h3 className="mb-2 font-title text-[24px] font-bold text-forest-green sm:text-[26px]">
                    Jobs and scheduling
                  </h3>
                  <p className="max-w-md text-[16px] text-ink">
                    Check your week, confirm appointments and add job notes even when reception drops out.
                  </p>
                </div>
                <div className="flex flex-col divide-y divide-border rounded-t-2xl border-x border-t border-border bg-surface-elevated p-5 shadow-card">
                  <div className="flex items-center justify-between pb-3">
                    <span className="font-title text-[19px] font-bold text-forest-green">Tue, 21 Dec</span>
                    <span className="text-[13px] font-semibold tabular-nums text-muted-green">3 jobs today</span>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <div>
                      <p className="text-[15px] font-semibold text-ink">Hot water system service</p>
                      <p className="text-[14px] text-muted-green">New Farm, QLD · 8:30 am</p>
                    </div>
                    <span className="text-[13px] font-semibold text-forest-green">Done</span>
                  </div>
                  <div className="flex items-center justify-between pt-3">
                    <div>
                      <p className="text-[15px] font-semibold text-ink">Kitchen tap replacement</p>
                      <p className="text-[14px] text-muted-green">Paddington, QLD · 1:30 pm</p>
                    </div>
                    <span className="rounded-full bg-kite-gold px-2.5 py-0.5 text-[12px] font-semibold text-forest-green">
                      Up next
                    </span>
                  </div>
                </div>
              </article>

              {/* 2. Quotes and invoices */}
              <article className="flex flex-col justify-between gap-8 rounded-[20px] bg-warm-sand p-6 sm:p-8 lg:col-span-5">
                <div>
                  <h3 className="mb-2 font-title text-[24px] font-bold text-forest-green sm:text-[26px]">
                    Quotes and invoices
                  </h3>
                  <p className="text-[16px] text-ink">
                    Share an itemised quote for approval. After the job, create an invoice and check the GST before you issue it.
                  </p>
                </div>
                <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface-elevated p-5 shadow-card">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-semibold tabular-nums text-muted-green">
                    <span>TAX INVOICE #INV-0148</span>
                    <span>ABN 48 192 840 311</span>
                  </div>
                  <div className="flex flex-col gap-2 border-y border-border py-3 text-[14px]">
                    <div className="flex justify-between gap-2">
                      <span>Mixer tap supply &amp; fittings</span>
                      <span className="font-medium tabular-nums">$220.00</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>Licensed plumbing labour (1.5 hr)</span>
                      <span className="font-medium tabular-nums">$220.91</span>
                    </div>
                    <div className="flex justify-between gap-2 text-muted-green">
                      <span>GST (10%)</span>
                      <span className="tabular-nums">$44.09</span>
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-[15px] font-semibold text-ink">Total AUD</span>
                    <span className="font-display text-[24px] font-extrabold tabular-nums text-forest-green">
                      $485.00
                    </span>
                  </div>
                </div>
              </article>

              {/* 3. Payments */}
              <article className="flex flex-col justify-between gap-6 rounded-[20px] border border-border bg-surface-elevated p-6 sm:p-8 lg:col-span-5">
                <div>
                  <h3 className="mb-2 font-title text-[24px] font-bold text-forest-green sm:text-[26px]">
                    Payments
                  </h3>
                  <p className="text-[16px] text-ink">
                    Share a card payment link. Once payment is confirmed, the customer can save a receipt from the same link.
                  </p>
                </div>
                <div className="flex flex-col gap-4 border-t border-border pt-4">
                  <div className="flex items-center gap-3">
                    <StitchIcon name="verified" size={28} className="text-forest-green" />
                    <div>
                      <p className="font-title text-[20px] font-bold tabular-nums text-forest-green">
                        $485.00 Paid
                      </p>
                      <p className="text-[14px] text-muted-green">Card · Receipt available</p>
                    </div>
                  </div>
                  <PaymentMethodLogos />
                </div>
              </article>

              {/* 4. Expenses and receipts */}
              <article className="flex flex-col justify-between gap-6 rounded-[20px] bg-warm-sand p-6 sm:p-8 lg:col-span-7">
                <div>
                  <h3 className="mb-2 font-title text-[24px] font-bold text-forest-green sm:text-[26px]">
                    Expenses and receipts
                  </h3>
                  <p className="max-w-lg text-[16px] text-ink">
                    On Solo, enter the supplier, date and amount, attach a receipt and check the GST. See a BAS estimate for the current quarter.
                  </p>
                </div>
                <div className="grid grid-cols-1 items-center gap-6 border-t border-border pt-5 sm:grid-cols-2">
                  <div className="flex items-center gap-3">
                    <StitchIcon name="receipt" size={28} className="text-forest-green" />
                    <div>
                      <p className="text-[15px] font-semibold text-forest-green">Receipt attached</p>
                      <p className="text-[14px] tabular-nums text-muted-green">21/12/2026 · 10:14 am</p>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 sm:border-l sm:border-border sm:pl-6">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-[12px] font-semibold text-muted-green">Expense recorded</p>
                        <p className="font-title text-[19px] font-bold text-ink">Plumbing supplies</p>
                        <p className="text-[14px] tabular-nums text-forest-green">
                          $84.50 AUD (incl. $7.68 GST)
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </article>

              {/* 5. Customer communication */}
              <article className="flex flex-col justify-between gap-6 rounded-[20px] border border-border bg-surface-elevated p-6 sm:p-8 lg:col-span-6">
                <div>
                  <h3 className="mb-2 font-title text-[24px] font-bold text-forest-green sm:text-[26px]">
                    Customer communication
                  </h3>
                  <p className="text-[16px] text-ink">
                    On Solo, start a trip and share a private tracking link. Location sharing ends when you finish the trip.
                  </p>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
                  <div className="flex items-center gap-3">
                    <StitchIcon name="sms" size={22} className="text-forest-green" />
                    <div>
                      <p className="text-[15px] font-semibold text-forest-green">
                        On my way · Track my arrival
                      </p>
                      <p className="text-[14px] tabular-nums text-muted-green">
                        Tracking link for Sarah Mitchell
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/track/demo-tk-4821"
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl px-3 text-[14px] font-semibold text-forest-green hover:bg-soft-sage"
                  >
                    <span>Preview</span>
                    <StitchIcon name="arrow-right" size={14} />
                  </Link>
                </div>
              </article>

              {/* 6. Business insights */}
              <article className="flex flex-col justify-between gap-6 rounded-[20px] bg-soft-sage p-6 sm:p-8 lg:col-span-6">
                <div>
                  <h3 className="mb-2 font-title text-[24px] font-bold text-forest-green sm:text-[26px]">
                    Business insights
                  </h3>
                  <p className="text-[16px] text-ink">
                    Know what you&apos;ve earned, what&apos;s still owing, and where your week stands without opening a spreadsheet.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-6 border-t border-forest-green/15 pt-4">
                  <div>
                    <p className="text-[13px] font-semibold text-muted-green">Paid this month</p>
                    <p className="font-display text-[28px] font-extrabold tabular-nums text-forest-green sm:text-[34px]">
                      $14,820.00
                    </p>
                  </div>
                  <div>
                    <p className="text-[13px] font-semibold text-muted-green">Outstanding</p>
                    <p className="font-display text-[28px] font-extrabold tabular-nums text-ink sm:text-[34px]">
                      $1,240.00
                    </p>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* SECTION 05: GET PAID FASTER (Full-width Forest Green) */}
        <section id="payments" aria-labelledby="payments-heading" className="bg-forest-green py-20 text-warm-ivory lg:py-32">
          <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-center gap-12 px-5 sm:px-6 lg:grid-cols-12">
            <div className="flex flex-col gap-6 lg:col-span-6">
              <div className="inline-flex items-center gap-2 self-start rounded-full border border-kite-gold/40 bg-deep-forest px-3.5 py-1.5">
                <span className="text-[13px] font-semibold text-kite-gold">
                  Tap to Pay · Solo
                </span>
              </div>

              <h2
                id="payments-heading"
                className="font-headline text-[34px] font-extrabold leading-[1.12] tracking-[-0.025em] text-warm-ivory text-balance sm:text-[44px] lg:text-[52px]"
              >
                Finish the job.
                <br />
                Get paid on the spot.
              </h2>
              <p className="max-w-prose text-[18px] leading-[1.6] text-warm-ivory/90 text-pretty">
                Connect Stripe to take card payments. TradieKite takes 0% of each payment. Stripe processing fees may apply.
              </p>

              <ul className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
                {[
                  {
                    icon: "contactless" as const,
                    title: "Tap to Pay",
                    desc: "Take contactless payments on Solo with an eligible phone and a connection.",
                  },
                  {
                    icon: "link" as const,
                    title: "Payment links",
                    desc: "Choose how to share a private invoice link from your phone.",
                  },
                  {
                    icon: "card" as const,
                    title: "Cash and bank transfers",
                    desc: "Record cash or a transfer once you receive the money.",
                  },
                  {
                    icon: "receipt" as const,
                    title: "Receipts",
                    desc: "Share a receipt once the invoice shows as paid.",
                  },
                ].map((item) => (
                  <li key={item.title} className="flex items-start gap-3">
                    <StitchIcon name={item.icon} size={22} className="mt-0.5 text-kite-gold" />
                    <div>
                      <p className="font-title text-[15px] font-bold text-warm-ivory">{item.title}</p>
                      <p className="text-[14px] text-warm-ivory/80">{item.desc}</p>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="flex flex-col gap-4 pt-2">
                <div className="flex flex-wrap items-center gap-4">
                  <Link
                    href="/join"
                    className="inline-flex min-h-[52px] items-center justify-center rounded-xl bg-kite-gold px-7 py-3.5 text-[15px] font-semibold text-forest-green transition-colors hover:bg-amber focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kite-gold focus-visible:ring-offset-2 focus-visible:ring-offset-forest-green"
                  >
                    Start free
                  </Link>
                </div>
                <PaymentMethodLogos showStripe />
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-[340px] overflow-hidden rounded-[24px] border border-warm-ivory/20 shadow-2xl sm:h-[460px]">
                <Image
                  src="/images/stitch/tap_to_pay_closeup.jpg"
                  alt="Customer tapping a contactless bank card onto a tradie's smartphone on a sunny Australian porch"
                  fill
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 06: THE BUSINESS BEHIND THE TRADE */}
        <section id="business-panel" aria-labelledby="panel-heading" className="border-b border-border bg-warm-sand py-20 lg:py-32">
          <div className="mx-auto max-w-[1280px] px-5 sm:px-6">
            <div className="mb-12 max-w-2xl lg:mb-14">
              <h2
                id="panel-heading"
                className="mb-4 font-headline text-[32px] font-extrabold leading-[1.15] tracking-[-0.025em] text-forest-green text-balance sm:text-[44px] lg:text-[52px]"
              >
                Your business, organised.
              </h2>
              <p className="text-[17px] leading-[1.6] text-ink text-pretty sm:text-[19px]">
                Check jobs, invoices and payments on your phone. This example shows how a busy afternoon might look.
              </p>
            </div>

            <div className="relative pb-4 lg:pb-10">
              <div className="overflow-hidden rounded-[24px] border border-border bg-surface-elevated shadow-elevated lg:mr-16">
                <div className="flex items-center justify-between border-b border-border bg-soft-sage px-5 py-3">
                  <div className="flex items-center gap-2" aria-hidden="true">
                    <span className="h-3 w-3 rounded-full bg-border" />
                    <span className="h-3 w-3 rounded-full bg-border" />
                    <span className="h-3 w-3 rounded-full bg-border" />
                  </div>
                  <span className="text-[13px] font-semibold text-muted-green">
                    app.tradiekite.com.au/panel
                  </span>
                  <span className="text-[13px] font-semibold text-forest-green">Example</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12">
                  <div className="hidden flex-col gap-1.5 border-r border-border bg-warm-ivory p-5 md:col-span-3 md:flex">
                    <p className="mb-3 font-title text-[18px] font-bold text-forest-green">
                      Business Panel
                    </p>
                    {[
                      { icon: "dashboard" as const, label: "Overview", active: true },
                      { icon: "calendar" as const, label: "Today's schedule", active: false },
                      { icon: "users" as const, label: "Customers", active: false },
                      { icon: "receipt" as const, label: "Invoices", active: false },
                      { icon: "globe" as const, label: "Business website", active: false },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold ${
                          row.active
                            ? "bg-soft-sage text-forest-green"
                            : "text-ink"
                        }`}
                      >
                        <StitchIcon
                          name={row.icon}
                          size={16}
                          className={row.active ? "text-forest-green" : "text-muted-green"}
                        />
                        <span>{row.label}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-col gap-8 p-6 sm:p-7 md:col-span-9">
                    <div className="grid grid-cols-1 gap-6 border-b border-border pb-6 sm:grid-cols-3">
                      <div>
                        <p className="text-[13px] font-semibold text-muted-green">Revenue overview (Dec)</p>
                        <p className="mt-1 font-display text-[30px] font-extrabold tabular-nums text-forest-green">
                          $14,820.00
                        </p>
                      </div>
                      <div className="sm:border-l sm:border-border sm:pl-6">
                        <p className="text-[13px] font-semibold text-muted-green">Outstanding invoices</p>
                        <p className="mt-1 font-display text-[30px] font-extrabold tabular-nums text-ink">
                          $1,240.00
                        </p>
                      </div>
                      <div className="sm:border-l sm:border-border sm:pl-6">
                        <p className="text-[13px] font-semibold text-muted-green">Booking requests</p>
                        <p className="mt-1 font-display text-[30px] font-extrabold tabular-nums text-forest-green">
                          4 new
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
                      <div>
                        <p className="mb-3 font-title text-[19px] font-bold text-forest-green">
                          Today&apos;s schedule
                        </p>
                        <div className="flex flex-col divide-y divide-border text-[14px]">
                          <div className="flex justify-between py-2.5">
                            <span>8:30 am · Hot water service</span>
                            <span className="font-semibold text-forest-green">Completed</span>
                          </div>
                          <div className="flex justify-between py-2.5">
                            <span>1:30 pm · Sarah Mitchell</span>
                            <span className="font-semibold tabular-nums text-forest-green">$485.00 Paid</span>
                          </div>
                          <div className="flex justify-between py-2.5">
                            <span>3:30 pm · Bathroom rough-in</span>
                            <span className="text-muted-green">Scheduled</span>
                          </div>
                        </div>
                      </div>
                      <div>
                        <p className="mb-3 font-title text-[19px] font-bold text-forest-green">
                          Recent payments
                        </p>
                        <div className="flex flex-col divide-y divide-border text-[14px]">
                          <div className="flex justify-between py-2.5">
                            <span>Sarah Mitchell · #INV-0148</span>
                            <span className="font-semibold tabular-nums text-forest-green">+$485.00</span>
                          </div>
                          <div className="flex justify-between py-2.5">
                            <span>M. Henderson · #INV-0147</span>
                            <span className="font-semibold tabular-nums text-forest-green">+$310.00</span>
                          </div>
                          <div className="flex justify-between py-2.5">
                            <span>Bardon Café · #INV-0146</span>
                            <span className="font-semibold tabular-nums text-forest-green">+$890.00</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="hidden w-[236px] overflow-hidden rounded-[22px] border-4 border-ink bg-surface-elevated shadow-float lg:absolute lg:-bottom-2 lg:right-0 lg:block">
                <div className="flex items-center justify-between bg-forest-green px-4 py-2.5 text-warm-ivory">
                  <span className="text-[13px] font-semibold">On-site app</span>
                  <span className="h-2 w-2 rounded-full bg-kite-gold" aria-hidden="true" />
                </div>
                <div className="flex flex-col gap-3 p-4">
                  <div>
                    <p className="text-[12px] font-semibold text-muted-green">Next booking</p>
                    <p className="font-title text-[18px] font-bold text-ink">Bathroom rough-in</p>
                    <p className="text-[14px] text-muted-green">3:30 pm · Bardon, QLD</p>
                  </div>
                  <div className="flex items-center justify-between border-t border-border pt-2.5">
                    <span className="text-[13px] font-semibold text-forest-green">On your schedule</span>
                    <StitchIcon name="sync" size={16} className="text-forest-green" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 07: BUILT FOR AUSTRALIAN TRADIES */}
        <IndustriesGallery />

        {/* SECTION 08: AUSTRALIAN BUSINESS EXPERIENCE */}
        <section aria-labelledby="au-heading" className="border-y border-border bg-soft-sage py-20 lg:py-32">
          <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-start gap-12 px-5 sm:px-6 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <h2
                id="au-heading"
                className="mb-4 font-headline text-[32px] font-extrabold leading-[1.15] tracking-[-0.025em] text-forest-green text-balance sm:text-[44px] lg:text-[52px]"
              >
                Made for the way Australia works.
              </h2>
              <p className="text-[17px] leading-[1.6] text-ink text-pretty sm:text-[19px]">
                Built from the ground up for Australian tax rules, local banking, and patchy job-site reception.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-x-10 gap-y-10 sm:grid-cols-2 lg:col-span-7">
              {[
                {
                  title: "GST & ABN ready",
                  desc: "Invoices use your business GST setting and show your ABN and totals in Australian dollars.",
                },
                {
                  title: "Xero integration",
                  desc: "Connect Xero on Solo to sync invoices, payments and expenses in the background.",
                },
                {
                  title: "Licence & insurance reminders",
                  desc: "Store your trade licence and public liability policy dates with timely renewal nudges.",
                },
                {
                  title: "Works offline on site",
                  desc: "Save job notes and photos offline. Check for pending uploads when you reconnect.",
                },
              ].map((pillar) => (
                <div key={pillar.title} className="border-t border-forest-green/25 pt-5">
                  <div className="mb-2 flex items-center gap-2.5">
                    {pillar.title === "Xero integration" && (
                      <Image
                        src="/landing/logos/xero.png"
                        alt="Xero"
                        width={26}
                        height={26}
                        className="h-6 w-6 shrink-0 rounded-full"
                      />
                    )}
                    <h3 className="font-title text-[20px] font-bold text-forest-green">
                      {pillar.title}
                    </h3>
                  </div>
                  <p className="text-[16px] text-ink">{pillar.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 09: PRICING */}
        <section id="pricing" aria-labelledby="pricing-heading" className="py-20 lg:py-32">
          <div className="mx-auto max-w-[1280px] px-5 sm:px-6">
            <div className="mb-12 max-w-2xl lg:mb-14">
              <h2
                id="pricing-heading"
                className="mb-4 font-headline text-[32px] font-extrabold leading-[1.15] tracking-[-0.025em] text-forest-green text-balance sm:text-[44px] lg:text-[52px]"
              >
                Simple pricing. No surprises.
              </h2>
              <p className="text-[17px] leading-[1.6] text-muted-green sm:text-[19px]">
                Start free with 30 jobs a month. Upgrade only when you&apos;re ready. Prices in AUD.
              </p>
            </div>

            <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-3">
              {/* FREE */}
              <article className="flex flex-col justify-between gap-8 rounded-[20px] bg-warm-sand p-7 sm:p-8">
                <div className="flex flex-col gap-4">
                  <div className="flex items-baseline justify-between">
                    <h3 className="font-title text-[26px] font-bold text-forest-green">Free</h3>
                    <span className="text-[13px] font-semibold text-muted-green">No card needed</span>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="font-display text-[48px] font-extrabold tabular-nums text-forest-green">
                      $0
                    </span>
                    <span className="text-[16px] text-muted-green">/month</span>
                  </div>
                  <p className="text-[16px] text-ink">
                    Everything you need to test TradieKite on real jobs.
                  </p>
                  <ul className="flex flex-col gap-3 border-t border-border pt-4 text-[15px] text-ink">
                    {["30 jobs a month", "Essential GST invoicing", "Basic job management"].map((feat) => (
                      <li key={feat} className="flex items-center gap-2.5">
                        <StitchIcon name="check" size={18} className="text-forest-green" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <Link
                  href="/join"
                  className="inline-flex min-h-[52px] w-full items-center justify-center rounded-xl border border-border bg-surface-elevated px-6 py-3 text-[15px] font-semibold text-forest-green transition-colors hover:bg-soft-sage"
                >
                  Start free
                </Link>
              </article>

              {/* SOLO */}
              <article className="flex flex-col justify-between gap-8 rounded-[20px] bg-forest-green p-7 text-warm-ivory shadow-elevated sm:p-8">
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-title text-[26px] font-bold text-warm-ivory">Solo</h3>
                    <span className="rounded-full bg-kite-gold px-3 py-1 text-[12px] font-semibold text-forest-green">
                      Founding price
                    </span>
                  </div>
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="font-display text-[48px] font-extrabold tabular-nums text-warm-ivory">
                        $19
                      </span>
                      <span className="text-[16px] text-warm-ivory/80">/month</span>
                    </div>
                    <p className="mt-1 text-[13px] font-semibold tabular-nums text-kite-gold">
                      Founding price (standard $29/month)
                    </p>
                  </div>
                  <p className="text-[16px] text-warm-ivory/90">
                    Unlimited jobs, live trip tracking and expense records for sole traders.
                  </p>
                  <ul className="flex flex-col gap-3 border-t border-warm-ivory/20 pt-4 text-[15px] text-warm-ivory">
                    {[
                      "Unlimited jobs and invoices",
                      "Expense receipts & Xero sync",
                      "Tap to Pay on eligible phones",
                      "Licence & insurance reminders",
                    ].map((feat) => (
                      <li key={feat} className="flex items-center gap-2.5">
                        <StitchIcon name="check" size={18} className="text-kite-gold" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <Link
                  href="/join"
                  className="inline-flex min-h-[52px] w-full items-center justify-center rounded-xl bg-kite-gold px-6 py-3 text-[15px] font-semibold text-forest-green transition-colors hover:bg-amber focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kite-gold focus-visible:ring-offset-2 focus-visible:ring-offset-forest-green"
                >
                  Start free, then upgrade
                </Link>
              </article>

              {/* TEAM */}
              <article className="flex flex-col justify-between gap-8 rounded-[20px] border border-border bg-surface-elevated p-7 sm:p-8">
                <div className="flex flex-col gap-4">
                  <div className="flex items-baseline justify-between">
                    <h3 className="font-title text-[26px] font-bold text-forest-green">Team</h3>
                    <span className="text-[13px] font-semibold text-muted-green">Coming soon</span>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="font-display text-[34px] font-extrabold text-ink">In development</span>
                  </div>
                  <p className="text-[16px] text-muted-green">
                    Built for small Australian trade crews sharing a calendar.
                  </p>
                  <ul className="flex flex-col gap-3 border-t border-border pt-4 text-[15px] text-ink">
                    {[
                      "Multiple tradie accounts",
                      "Shared team scheduling",
                      "Shared business management",
                    ].map((feat) => (
                      <li key={feat} className="flex items-center gap-2.5">
                        <StitchIcon name="clock" size={18} className="text-muted-green" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            </div>

            {/* Feature Comparison Accordion */}
            <div className="mx-auto mt-10 max-w-3xl">
              <details className="group overflow-hidden rounded-2xl border border-border bg-surface-elevated">
                <summary className="flex min-h-[56px] cursor-pointer items-center justify-between gap-4 px-6 py-5 font-title text-[19px] font-bold text-forest-green transition-colors hover:bg-soft-sage">
                  <span>Compare all plan features</span>
                  <StitchIcon
                    name="chevron-down"
                    size={20}
                    className="text-forest-green transition-transform group-open:rotate-180"
                  />
                </summary>
                <div className="overflow-x-auto border-t border-border px-6 pb-6 pt-2">
                  <table className="w-full text-left text-[14px]">
                    <thead>
                      <tr className="border-b border-border text-muted-green">
                        <th className="py-3 font-semibold">Feature</th>
                        <th className="py-3 font-semibold">Free</th>
                        <th className="py-3 font-semibold text-forest-green">Solo</th>
                        <th className="py-3 font-semibold">Team</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      <tr>
                        <td className="py-3">Monthly jobs</td>
                        <td className="py-3 tabular-nums">Up to 30</td>
                        <td className="py-3 font-semibold text-forest-green">Unlimited</td>
                        <td className="py-3">Unlimited</td>
                      </tr>
                      <tr>
                        <td className="py-3">Invoices &amp; quotes</td>
                        <td className="py-3">Included</td>
                        <td className="py-3 font-semibold text-forest-green">Included</td>
                        <td className="py-3">Included</td>
                      </tr>
                      <tr>
                        <td className="py-3">Xero integration</td>
                        <td className="py-3 text-muted-green">—</td>
                        <td className="py-3 font-semibold text-forest-green">Included</td>
                        <td className="py-3">Included</td>
                      </tr>
                      <tr>
                        <td className="py-3">Expense receipts</td>
                        <td className="py-3 text-muted-green">—</td>
                        <td className="py-3 font-semibold text-forest-green">Included</td>
                        <td className="py-3">Included</td>
                      </tr>
                      <tr>
                        <td className="py-3">Multi-user dispatch</td>
                        <td className="py-3 text-muted-green">—</td>
                        <td className="py-3 text-muted-green">—</td>
                        <td className="py-3">Coming soon</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </details>
            </div>
          </div>
        </section>

        {/* SECTION 10: ILLUSTRATIVE DAY-IN-THE-LIFE SCENARIO */}
        <section aria-labelledby="scenario-heading" className="border-y border-border bg-warm-sand py-20 lg:py-32">
          <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-center gap-12 px-5 sm:px-6 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="relative h-[320px] overflow-hidden rounded-[24px] sm:h-[440px]">
                <Image
                  src="/images/stitch/day_in_life_story.jpg"
                  alt="Australian sole-trader plumber smiling beside his white work ute in late afternoon sunlight"
                  fill
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover"
                />
              </div>
            </div>
            <div className="flex flex-col gap-5 lg:col-span-6">
              <p className="text-[12px] font-semibold uppercase tracking-wider text-muted-green">
                Illustrative day-in-the-life scenario
              </p>
              <h2
                id="scenario-heading"
                className="font-headline text-[30px] font-bold leading-[1.18] tracking-[-0.02em] text-forest-green text-balance sm:text-[36px]"
              >
                A Tuesday on the tools without the 8 pm paperwork.
              </h2>
              <p className="text-[17px] leading-[1.6] text-ink text-pretty sm:text-[19px]">
                Sarah accepts the quote online. You pick up a new tap, attach the receipt to an expense and fit the mixer. Before you leave, you share the $485.00 invoice link. Sarah pays by card and saves her receipt.
              </p>
              <p className="text-[15px] text-muted-green">
                Sole trader · Plumbing &amp; gas · Brisbane, QLD (illustrative workflow)
              </p>
            </div>
          </div>
        </section>

        {/* SECTION 11: FAQ */}
        <section id="faq" aria-labelledby="faq-heading" className="py-20 lg:py-32">
          <div className="mx-auto max-w-[900px] px-5 sm:px-6">
            <h2
              id="faq-heading"
              className="mb-10 font-headline text-[32px] font-extrabold leading-[1.15] tracking-[-0.025em] text-forest-green text-balance sm:text-[44px] lg:text-[52px]"
            >
              Good questions. Straight answers.
            </h2>

            <div className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface-elevated">
              {FAQ_ITEMS.map((item) => (
                <details key={item.q} className="group">
                  <summary className="flex min-h-[56px] cursor-pointer items-center justify-between gap-4 px-6 py-5 text-forest-green transition-colors hover:bg-soft-sage">
                    <span className="font-title text-[18px] font-bold sm:text-[20px]">{item.q}</span>
                    <StitchIcon
                      name="chevron-down"
                      size={20}
                      className="text-forest-green transition-transform group-open:rotate-180"
                    />
                  </summary>
                  <div className="px-6 pb-5 pt-1">
                    <p className="text-[16px] leading-[1.6] text-muted-green">{item.a}</p>
                  </div>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 12: FINAL CTA */}
        <section aria-labelledby="final-cta-heading" className="relative overflow-hidden bg-deep-forest text-warm-ivory">
          <Image
            src="/images/stitch/final_cta_ute.jpg"
            alt="Australian tradie packing up their white work ute at the end of the day in golden afternoon sunlight"
            fill
            sizes="100vw"
            className="object-cover opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-deep-forest via-deep-forest/85 to-deep-forest/35" />

          <div className="pointer-events-none absolute right-12 top-12 opacity-65">
            <StitchKiteMark variant="dark" size={48} />
          </div>

          <div className="relative z-10 mx-auto max-w-[1280px] px-5 py-20 sm:px-6 lg:py-32">
            <div className="flex max-w-xl flex-col gap-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-warm-ivory/20 bg-forest-green">
                <StitchKiteMark variant="dark" size={28} />
              </div>
              <h2
                id="final-cta-heading"
                className="font-headline text-[34px] font-extrabold leading-[1.12] tracking-[-0.025em] text-warm-ivory text-balance sm:text-[44px] lg:text-[52px]"
              >
                More time for the good stuff.
              </h2>
              <p className="text-[18px] leading-[1.6] text-warm-ivory/90 text-pretty sm:text-[19px]">
                Get the paperwork sorted before you leave the driveway.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Link
                  href="/join"
                  className="inline-flex min-h-[52px] items-center justify-center rounded-xl bg-kite-gold px-7 py-3.5 text-[15px] font-semibold text-forest-green transition-colors hover:bg-amber focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kite-gold focus-visible:ring-offset-2 focus-visible:ring-offset-deep-forest"
                >
                  Start free today
                </Link>
                <Link
                  href="/for-tradies"
                  className="inline-flex min-h-[52px] items-center justify-center rounded-xl border border-warm-ivory/40 px-7 py-3.5 text-[15px] font-semibold text-warm-ivory transition-colors hover:bg-forest-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kite-gold"
                >
                  Explore TradieKite
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <StitchFooter />
    </div>
  );
}
