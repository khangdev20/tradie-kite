import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { StitchHeader } from "@/components/stitch/StitchHeader";
import { HomeActions, StartFreeLink } from "@/components/stitch/HomeActions";
import { StitchFooter } from "@/components/stitch/StitchFooter";
import { StitchKiteMark } from "@/components/stitch/StitchLogo";
import { StitchIcon } from "@/components/stitch/StitchIcon";
import { IndustriesGallery } from "./IndustriesGallery";
import { PhoneScreenshot, WalkthroughSection } from "@/components/stitch/HomepageInteractive";
import { PaymentMethodLogos } from "@/components/stitch/PartnerLogos";
import { DRAFT_INVOICE } from "@/components/stitch/sampleJob";
import { HomeMotion } from "./HomeMotion";
import { AiPreview } from "./AiPreview";
import { Pricing } from "./Pricing";
import "./home.css";

const title = "Job management and GST invoices for Australian tradies | TradieKite";
const description =
  "Quote jobs, send GST invoices and share payment links from your phone. Start free with up to 30 jobs a month. No credit card required.";
const shareImage = { url: "/og-image.png", width: 1200, height: 630, alt: "TradieKite" };

export const metadata: Metadata = {
  metadataBase: new URL(process.env.WEB_APP_URL || "https://tradiekite.com.au"),
  title,
  description,
  openGraph: { title, description, type: "website", images: [shareImage] },
  twitter: { title, description, card: "summary_large_image", images: [shareImage] },
};

function PenMark({ children }: { children: string }) {
  return (
    <span className="home-mark">
      {children}
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 236 16"
        preserveAspectRatio="none"
        className="pointer-events-none absolute left-0 w-full fill-kite-gold"
      >
        <path d="M1 9C15 3 138 -5 226 2C244 4 232 9 225 9C170 6 75 9 22 13C11 14 0 15 1 9Z" />
      </svg>
    </span>
  );
}

function Hero() {
  return (
    <section aria-labelledby="home-heading" className="home-hero">
      <div className="home-width grid gap-x-4 pt-8 pb-8 sm:pt-12 sm:pb-16 lg:grid-cols-2 lg:items-center lg:pt-14 lg:pb-18">
        <div className="max-sm:contents sm:max-lg:mx-auto sm:max-lg:w-full sm:max-lg:max-w-[38rem]">
          <div>
            <p className="text-sm font-semibold text-forest-green sm:text-[1rem]/6">
              For Australian tradies
            </p>
            <h1 id="home-heading" className="heading-1 mt-5 sm:mt-6">
              Send the invoice{" "}
              <span className="block">
                before you <PenMark>drive off.</PenMark>
              </span>
            </h1>
            <p className="mt-4 max-w-md text-lg text-pretty max-[22rem]:text-[1rem]/6 sm:mt-6 sm:text-xl">
              Quote the job, send a GST invoice and share a payment link from your phone.
            </p>
            <div className="mt-6 sm:mt-10">
              <HomeActions />
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3 text-sm font-medium text-muted-green max-sm:contents xl:gap-x-6">
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 min-[23rem]:gap-x-6 min-[26rem]:justify-start sm:contents">
              <p className="max-[26rem]:contents sm:w-full">
                <span>Up to 30 jobs a month on Free.</span>{" "}
                <span className="max-[26rem]:order-last max-[26rem]:w-full max-[26rem]:text-center">
                  No credit card required.
                </span>
              </p>
              <a
                className="text-link font-bold decoration-forest-green/70 max-[26rem]:-my-2.5"
                href="#pricing"
                data-home-action="plans"
              >
                See plans
              </a>
            </div>
            <a
              href="#ai-preview"
              data-home-action="ai-preview"
              className="text-link group justify-self-center text-center text-[1rem]/6 font-bold tracking-tight no-underline hover:text-deep-forest max-sm:mt-1 forced-colors:underline"
            >
              <PenMark>See 5 ways AI could help</PenMark>
              <StitchIcon
                name="arrow-right"
                size={20}
                className="rotate-90 motion-safe:transition-transform duration-500 ease-(--home-ease) motion-safe:group-hover:translate-y-0.5"
              />
            </a>
            <Link
              href="/find"
              data-home-action="find"
              className="group inline-flex min-h-11 w-fit items-center gap-1 max-sm:z-10 max-sm:max-w-1/2 max-sm:flex-col max-sm:items-start max-sm:gap-2 max-sm:self-end max-sm:[grid-area:4/1]"
            >
              <span>Need a local tradie?</span>
              <span className="inline-flex items-center gap-2 font-bold text-forest-green underline decoration-forest-green/70 underline-offset-4 group-hover:decoration-current">
                Find one <StitchIcon name="arrow-right" size={18} />
              </span>
            </Link>
          </div>
        </div>

        <figure className="job-art mt-4 max-sm:[grid-area:4/1] sm:mt-8 lg:mt-0">
          <figcaption className="job-caption flex flex-wrap items-center gap-x-4 text-sm text-muted-green">
            <strong className="font-semibold text-forest-green">Sample invoice</strong>
            Kitchen tap replacement
          </figcaption>
          <div className="job-photo relative w-full overflow-hidden rounded-3xl bg-soft-sage">
            <Image
              src="/images/stitch/trade_plumbing.jpg"
              alt="Plumber fitting a brass mixer tap in a kitchen"
              fill
              sizes="(min-width: 1280px) 408px, (min-width: 1024px) 32vw, (min-width: 640px) 408px, 57vw"
              loading="eager"
              fetchPriority="high"
              className="object-cover"
            />
          </div>
          <div className="job-invoice phone-frame w-full">
            <PhoneScreenshot
              src={DRAFT_INVOICE}
              alt="Draft invoice INV-0148 for the kitchen tap and labour, totalling A$485 including GST."
              sizes="(min-width: 1280px) 250px, (min-width: 1024px) 20vw, (min-width: 640px) 250px, 44vw"
              loading="eager"
            />
          </div>
        </figure>
      </div>
    </section>
  );
}

const BENEFITS = [
  {
    title: "Keep the job details together",
    text: "Check your schedule and save site notes and photos offline. Check for pending uploads when reception returns.",
  },
  {
    title: "Agree on the price",
    text: "Send an itemised quote by private link. Your customer can review each cost and accept or decline online.",
  },
  {
    title: "Send the invoice on site",
    text: "Check your ABN, parts and labour before you send the invoice. If you’re registered for GST, your customer sees the tax and total in AUD.",
  },
];

function Benefits() {
  return (
    <section
      id="benefits"
      aria-labelledby="benefits-heading"
      className="bg-soft-sage py-12 sm:py-16"
    >
      <div className="home-width">
        <h2 id="benefits-heading" data-rise="" className="heading-2 text-forest-green">
          From the call to the invoice
        </h2>
        <ol data-stagger="" className="mt-8 grid gap-6 lg:mt-12 lg:grid-cols-3 lg:gap-10">
          {BENEFITS.map((item, index) => (
            <li
              key={item.title}
              data-rise=""
              className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2 border-t border-forest-green/25 pt-4 lg:block lg:pt-6"
            >
              <span
                aria-hidden="true"
                className="text-sm font-semibold tabular-nums text-forest-green"
              >
                0{index + 1}
              </span>
              <h3 className="mt-0 font-title text-xl font-bold tracking-tight text-forest-green lg:mt-3">
                {item.title}
              </h3>
              <p className="col-start-2 max-w-prose text-pretty lg:mt-3">{item.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const PAYMENT_METHODS = [
  {
    icon: "link",
    title: "Payment links",
    desc: "Send a private invoice link so your customer can pay by card.",
  },
  {
    icon: "contactless",
    title: "Tap to Pay",
    desc: "Take contactless payments on Solo with an eligible phone and a connection.",
  },
  {
    icon: "card",
    title: "Cash and bank transfers",
    desc: "Record cash or a transfer once you receive the money.",
  },
  { icon: "receipt", title: "Receipts", desc: "Share the receipt once the invoice shows as paid." },
] as const;

function Payments() {
  return (
    <section
      id="payments"
      aria-labelledby="payments-heading"
      className="bg-forest-green py-12 text-warm-ivory sm:py-16 lg:py-20 print:bg-transparent print:text-ink print:[&_p]:text-ink"
    >
      <div className="home-width grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
        <div>
          <div data-rise="">
            <h2 id="payments-heading" className="heading-2">
              Get paid on the spot.
            </h2>
            <p className="mt-4 max-w-prose text-lg text-pretty">
              Connect Stripe to take card payments. Your customer pays you directly. TradieKite takes
              0% of each payment. Stripe processing fees may apply.
            </p>
          </div>
          <ul data-stagger="" className="my-8 grid gap-6 sm:grid-cols-2">
            {PAYMENT_METHODS.map(({ icon, title, desc }) => (
              <li key={title} data-rise="" className="flex items-start gap-3">
                <StitchIcon name={icon} size={24} className="text-kite-gold" />
                <div>
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-1 text-sm text-pretty text-warm-ivory/90">{desc}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-4 max-[26rem]:flex-col max-[26rem]:items-stretch">
            <StartFreeLink placement="payments" />
            <PaymentMethodLogos showStripe grouped />
          </div>
        </div>
        <div
          data-reveal="idle"
          className="payment-photo relative aspect-[4/3] overflow-hidden rounded-3xl bg-deep-forest"
        >
          <Image
            src="/images/stitch/tap_to_pay_closeup.jpg"
            alt="A customer tapping a bank card on a tradie’s phone"
            fill
            sizes="(min-width: 1280px) 584px, (min-width: 1024px) 46vw, 96vw"
            className="object-cover"
          />
        </div>
      </div>
    </section>
  );
}

function BusinessPanel() {
  return (
    <section
      id="business-panel"
      aria-labelledby="panel-heading"
      className="border-y border-border bg-warm-sand py-12 lg:py-20"
    >
      <div className="home-width">
        <div data-rise="">
          <h2 id="panel-heading" className="heading-2 text-forest-green">
            Your business, organised.
          </h2>
          <p className="mt-4 max-w-prose text-lg text-pretty">
            Check jobs, invoices and payments on your phone. This example shows how a busy afternoon
            might look.
          </p>
        </div>
        <div className="my-8 grid items-start gap-8 lg:my-12 lg:grid-cols-2 lg:items-center lg:gap-12">
          <div className="divide-y divide-forest-green/20">
            <div data-rise="" className="pb-4">
              <h3 className="heading-5">Expenses and receipts</h3>
              <p className="mt-2 max-w-prose text-pretty">
                On Solo, attach supplier receipts and check your GST and quarterly BAS estimate.
                Connect Xero to sync invoices, payments and expenses.
              </p>
            </div>
            <div className="pt-4">
              <div data-rise="">
                <h3 className="heading-5">Customer communication</h3>
                <p className="mt-2 max-w-prose text-pretty">
                  With Solo, share a private link when you start a trip. Your customer can follow your
                  arrival until you end the trip.
                </p>
              </div>
              <Link
                href="/track/demo-tk-4821"
                data-home-action="tracking"
                className="text-link mt-1"
              >
                Preview trip tracking <StitchIcon name="arrow-right" size={18} />
              </Link>
            </div>
            <div data-rise="" className="pt-4">
              <h3 className="heading-5">Licence and insurance reminders</h3>
              <p className="mt-2 max-w-prose text-pretty">
                Save renewal dates for your trade licence and public liability insurance. Solo
                reminds you when they are coming up.
              </p>
            </div>
          </div>
          <div data-rise="">
            <p className="mb-2 text-sm font-medium text-muted-green">Example report</p>
            <article className="flex flex-col justify-between gap-6 bg-soft-sage px-4 py-6 max-sm:-mx-4 max-[22rem]:px-2 sm:rounded-3xl sm:p-8">
              <div>
                <h3 className="mb-2 font-title text-[24px] font-bold text-forest-green sm:text-[26px]">
                  Business insights
                </h3>
                <p className="text-[16px] text-ink">
                  Know what you&apos;ve earned, what&apos;s still owing, and where your week stands
                  without opening a spreadsheet.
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
        <div data-rise="" className="overflow-hidden rounded-[24px] border border-border bg-surface-elevated shadow-elevated">
          <div className="flex items-center justify-between border-b border-border bg-soft-sage px-3 py-3 sm:px-5">
            <div className="hidden items-center gap-2 sm:flex" aria-hidden="true">
              <span className="h-3 w-3 rounded-full bg-border" />
              <span className="h-3 w-3 rounded-full bg-border" />
              <span className="h-3 w-3 rounded-full bg-border" />
            </div>
            <span className="text-[13px] font-semibold text-muted-green">
              app.tradiekite.com.au/panel
            </span>
            <span className="text-[13px] font-semibold text-forest-green">Example</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="hidden flex-col gap-1.5 border-r border-border bg-warm-ivory p-5 lg:col-span-3 lg:flex">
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
                    row.active ? "bg-soft-sage text-forest-green" : "text-ink"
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

            <div className="flex flex-col gap-8 p-4 sm:p-5 lg:col-span-9 lg:p-7">
              <div className="grid grid-cols-1 gap-6 border-b border-border pb-6 sm:grid-cols-3">
                <div>
                  <p className="text-[13px] font-semibold text-muted-green">
                    Revenue overview (Dec)
                  </p>
                  <p className="mt-1 font-display text-[30px] font-extrabold tabular-nums text-forest-green">
                    $14,820.00
                  </p>
                </div>
                <div className="sm:border-l sm:border-border sm:pl-6">
                  <p className="text-[13px] font-semibold text-muted-green">
                    Outstanding invoices
                  </p>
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
                    <div className="flex justify-between gap-3 py-2.5">
                      <span>8:30 am · Hot water service</span>
                      <span className="font-semibold text-forest-green">Completed</span>
                    </div>
                    <div className="flex justify-between gap-3 py-2.5">
                      <span>1:30 pm · Sarah Mitchell</span>
                      <span className="font-semibold tabular-nums text-forest-green">
                        $485.00 Paid
                      </span>
                    </div>
                    <div className="flex justify-between gap-3 py-2.5">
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
                    <div className="flex justify-between gap-3 py-2.5">
                      <span>Sarah Mitchell · #INV-0148</span>
                      <span className="font-semibold tabular-nums text-forest-green">
                        +$485.00
                      </span>
                    </div>
                    <div className="flex justify-between gap-3 py-2.5">
                      <span>M. Henderson · #INV-0147</span>
                      <span className="font-semibold tabular-nums text-forest-green">
                        +$310.00
                      </span>
                    </div>
                    <div className="flex justify-between gap-3 py-2.5">
                      <span>Bardon Café · #INV-0146</span>
                      <span className="font-semibold tabular-nums text-forest-green">
                        +$890.00
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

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
    q: "Can I cancel anytime?",
    a: "Yes. Use the billing portal for your Solo subscription. You can keep using Free after your paid period ends.",
  },
  {
    q: "How do customers pay me?",
    a: "Once you connect Stripe, share a link for card payment. Solo also supports Tap to Pay on eligible devices. You can record cash or a bank transfer after you receive it. TradieKite takes 0%. Stripe fees may apply.",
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
    q: "Does it work with Xero?",
    a: "On Solo, connect your Xero organisation to sync invoices, payments and expenses in the background. Check the connection and sync status before relying on your figures.",
  },
  {
    q: "How does a booking request work?",
    a: "Publish your profile to receive enquiries. After you accept a request, contact the customer to agree on a time and street address, then save the appointment.",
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

function Questions() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="border-t border-border bg-soft-sage py-12 lg:py-20"
    >
      <div className="home-width grid items-start gap-8 lg:grid-cols-[2fr_3fr] lg:gap-16">
        <h2 id="faq-heading" data-rise="" className="heading-2 text-forest-green">
          Good questions. Straight answers.
        </h2>
        <div data-rise="parts" className="divide-y divide-forest-green/20 border-y border-forest-green/20">
          {FAQ_ITEMS.map(({ q, a }) => (
            <details key={q} className="group">
              <summary className="flex min-h-16 cursor-pointer items-center py-4 font-semibold text-forest-green hover:underline sm:text-lg">
                <span data-lift="" className="flex w-full items-center justify-between gap-4">
                  {q}
                  <StitchIcon
                    name="plus"
                    className="motion-safe:transition-transform group-open:rotate-45"
                  />
                </span>
              </summary>
              <p className="max-w-prose pb-6 text-pretty">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section
      aria-labelledby="final-cta-heading"
      className="relative overflow-hidden bg-deep-forest text-warm-ivory"
    >
      <Image
        src="/images/stitch/final_cta_ute.jpg"
        alt=""
        fill
        sizes="100vw"
        className="object-cover opacity-25"
      />
      <div className="home-width relative py-16 lg:py-24">
        <div className="max-w-xl">
          <div data-rise="">
            <StitchKiteMark variant="dark" size={48} />
            <h2 id="final-cta-heading" className="heading-2 my-6" data-reveal="idle">
              More time for the <PenMark>good stuff.</PenMark>
            </h2>
            <p className="mb-8 text-lg text-pretty">
              Get the paperwork sorted before you leave the driveway. Start with up to 30 jobs a month
              on Free.
            </p>
          </div>
          <HomeActions closing />
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  return (
    <div className="tk-home min-h-screen bg-warm-ivory pt-2 text-ink sm:pt-4">
      <StitchHeader />
      <HomeMotion>
        <Hero />
        <Benefits />
        <AiPreview />
        <WalkthroughSection />
        <Payments />
        <Pricing />
        <BusinessPanel />
        <IndustriesGallery />
        <Questions />
        <Closing />
      </HomeMotion>
      <StitchFooter />
    </div>
  );
}
