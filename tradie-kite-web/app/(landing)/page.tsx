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

function DaySchedule() {
  return (
    <div
      className="day-schedule @container bg-forest-green text-warm-ivory forced-colors:[&_svg]:text-current"
      data-rise="parts"
    >
      <div data-lift="" className="day-caption border-warm-ivory/25">
        <h3>Today’s schedule</h3>
        <p className="text-soft-sage">Example day</p>
      </div>
      <ol className="mt-4 @min-[24rem]:mt-6">
        {[
          { time: "08:30", label: "8:30 am", job: "Hot water service", status: "Completed" },
          { time: "13:30", label: "1:30 pm", job: "Sarah Mitchell", status: "Paid" },
        ].map(({ time, label, job, status }) => (
          <li key={time} data-lift="" className="day-visit flex flex-wrap items-baseline gap-x-3 pb-6">
            <StitchIcon
              name="check-circle"
              size={22}
              strokeWidth={1.5}
              className="absolute top-0.5 -left-px text-soft-sage/85"
            />
            <time dateTime={time} className="w-full text-sm font-semibold text-soft-sage @min-[24rem]:w-[5.75rem] @min-[24rem]:text-base">
              {label}
            </time>
            <span className="font-semibold @min-[24rem]:text-[1.0625rem]">{job}</span>
            <span className="text-sm font-medium text-soft-sage @min-[15rem]:ml-auto @min-[24rem]:text-[0.9375rem]">
              {status}
            </span>
          </li>
        ))}
        <li className="day-visit day-next pt-3.5">
          <div data-lift="">
            <p className="relative text-[1.0625rem]/6 font-bold text-kite-gold">
              <span aria-hidden="true" className="day-marker" />
              <time dateTime="15:30">3:30 pm</time> · Up next
            </p>
            <p className="mt-1.5 font-display text-2xl/7 font-extrabold tracking-[-0.04em] @max-[15rem]:text-xl @min-[28rem]:text-[2rem]/10">
              Bathroom rough-in
            </p>
            <p className="mt-2 max-w-[17rem] leading-[1.45] font-medium text-pretty @min-[28rem]:mt-4 @min-[28rem]:leading-[1.6]">
              On Solo, share a private link when you set off. Tracking stops when you end the trip.
            </p>
          </div>
          <Link
            href="/track/demo-tk-4821"
            data-home-action="tracking"
            className="text-link mt-0.5 max-w-full font-bold text-warm-ivory decoration-warm-ivory/60 focus-visible:outline-kite-gold"
          >
            Preview trip tracking <StitchIcon name="arrow-right" size={24} className="text-kite-gold" />
          </Link>
        </li>
      </ol>
    </div>
  );
}

function DecemberReport() {
  return (
    <div className="day-report @container bg-white" data-rise="">
      <div className="day-caption border-border">
        <h3>December overview</h3>
        <p className="text-muted-green">Example report</p>
      </div>
      <dl className="grid gap-3.5 border-b border-border py-4 @min-[29rem]:grid-cols-[1fr_1fr_0.78fr] @min-[29rem]:py-[1.6875rem]">
        {[
          ["Paid this month", "$14,820.00"],
          ["Outstanding", "$1,240.00"],
          ["Booking requests", "4 new"],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-3 @min-[29rem]:block">
            <dt className="text-[0.9375rem]/5 font-medium text-muted-green">{label}</dt>
            <dd className="font-display text-lg/6 font-extrabold tracking-tight whitespace-nowrap text-forest-green tabular-nums @min-[29rem]:mt-1 @min-[29rem]:text-[1.75rem]/9">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <h4 className="mt-5 font-display text-xl font-extrabold tracking-tight text-forest-green @min-[24rem]:text-[1.3125rem]">
        Recent payments
      </h4>
      <ul className="mt-2 divide-y divide-border">
        {[
          ["Sarah Mitchell", "INV-0148", "+$485.00"],
          ["M. Henderson", "INV-0147", "+$310.00"],
          ["Bardon Café", "INV-0146", "+$890.00"],
        ].map(([name, invoice, amount]) => (
          <li key={invoice} className="flex flex-wrap items-center justify-between gap-x-3 py-2 leading-6 @min-[24rem]:py-3 @min-[24rem]:leading-[1.625rem]">
            <div className="grid grow @min-[24rem]:grid-cols-2 @min-[24rem]:items-baseline">
              <span className="font-medium">{name}</span>
              <span className="text-sm text-muted-green @min-[24rem]:text-[0.9375rem]">{invoice}</span>
            </div>
            <span className="font-semibold whitespace-nowrap text-forest-green tabular-nums @min-[24rem]:text-[1.0625rem]">{amount}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function BusinessPanel() {
  return (
    <section
      id="business-panel"
      aria-labelledby="panel-heading"
      className="border-y border-border bg-warm-sand pt-10 pb-11 text-[1rem]/[1.6] lg:pt-11 lg:pb-16"
    >
      <div className="home-width @container/day">
        <div data-rise="">
          <h2 id="panel-heading" className="heading-2 font-extrabold text-forest-green min-[23rem]:max-sm:text-[2rem]/9" data-reveal="idle">
            Your day, <PenMark>at a glance.</PenMark>
          </h2>
          <p className="mt-6 max-w-[21rem] text-[1.0625rem]/6 text-pretty sm:max-w-none sm:text-lg lg:mt-7 lg:text-[1.1875rem]/7">
            Sarah’s paid for the new tap. You’ve got one more job this afternoon.
          </p>
        </div>
        <div className="mt-7 grid grid-cols-1 overflow-clip rounded-3xl @min-[58rem]/day:mt-10 @min-[58rem]/day:grid-cols-[1.026fr_1fr] forced-colors:border">
          <DaySchedule />
          <DecemberReport />
        </div>
        <div data-stagger="" className="mt-10 grid grid-cols-1 gap-6 @min-[44rem]/day:grid-cols-2 @min-[44rem]/day:gap-12 @min-[58rem]/day:mt-12 @min-[58rem]/day:gap-20">
          <div data-rise="" className="flex items-start gap-4 lg:gap-5">
            <svg aria-hidden="true" viewBox="0 0 40 40" className="day-symbol">
              <path d="M6 3H34V38L29 34L24 38L19 34L14 38L10 34L6 38ZM12 11H20M12 16H27M12 21H23" />
              <path d="M12 30L16 27L37 24L38 27L16 30Z" className="fill-kite-gold" />
            </svg>
            <div>
              <h3 className="heading-5 font-extrabold">Expenses and receipts</h3>
              <p className="mt-2 text-balance lg:mt-3">
                On Solo, attach receipts and check GST and your quarterly BAS estimate.
                Sync invoices, payments and expenses with Xero.
              </p>
            </div>
          </div>
          <div data-rise="" className="flex items-start gap-4 border-border lg:gap-5 @max-[44rem]/day:border-t @max-[44rem]/day:pt-6">
            <svg aria-hidden="true" viewBox="0 0 40 40" className="day-symbol">
              <path d="M20 3Q13 8 4 9V20Q4 31 20 39Q36 31 36 20V9Q27 8 20 3Z" />
              <circle cx="24" cy="20" r="8" className="fill-kite-gold stroke-none" />
              <path d="M13 20L19 26L29 14" strokeWidth="2.5" />
            </svg>
            <div>
              <h3 className="heading-5 font-extrabold">Licence and insurance reminders</h3>
              <p className="mt-2 text-balance lg:mt-3">
                Save the renewal dates for your trade licence and public liability insurance.
                Solo reminds you when they’re due.
              </p>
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
