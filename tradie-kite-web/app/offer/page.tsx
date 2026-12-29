// Launch Offer page — prototype UI only (no API wiring).
// Design: design/Offer.dc.html. Built from src/components/ds.
import type { Metadata } from "next";
import {
  ButtonLink,
  Card,
  CheckList,
  KeyValue,
  KeyValueList,
  Pill,
  PriceLine,
  Section,
  SectionHeader,
  SiteFooter,
  SiteHeader,
  StepGrid,
} from "@/components/ds";

export const metadata: Metadata = {
  title: "Solo founding price · $19 a month | TradieKite",
  description: "Join Solo in the first 3 months after launch and keep the $19 monthly rate while subscribed. Standard price $29 a month, AUD.",
};

const NAV = [
  { label: "Home", href: "/" },
  { label: "Offer terms", href: "#fine" },
];

export default function OfferPage() {
  return (
    <div className="min-h-screen bg-tm-canvas text-tm-ink">
      <SiteHeader links={NAV} cta={{ label: "Start free", href: "/join" }} currentHref="/offer" />

      <main id="main">
        {/* Hero */}
        <Section tone="soft" grid labelledBy="offer-title">
          <div className="flex flex-wrap items-center justify-between gap-x-16 gap-y-14">
            <div className="min-w-0 max-w-[600px] flex-[1_1_480px]">
              <Pill tone="ink">Launch offer</Pill>
              <h1 id="offer-title" className="mt-6 text-tm-hero text-balance">
                Solo for $19 a month.
              </h1>
              <p className="mt-5 max-w-[480px] text-tm-lead text-tm-muted">
                Join Solo during the launch offer to keep this rate while you stay subscribed. The standard price is $29 a month.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <ButtonLink href="/join" size="xl">
                  Start free
                </ButtonLink>
                <ButtonLink href="#fine" size="xl" variant="secondary">
                  Read offer terms
                </ButtonLink>
              </div>
              <p className="mt-4 text-tm-small text-tm-muted">
                Open for the first 3 months after launch. Cancel any time.
              </p>
            </div>

            {/* Receipt-style summary card */}
            <Card tone="surface" shape="mock" className="w-[380px] max-w-full border border-tm-hairline">
              <div className="border-b border-dashed border-tm-hairline-strong pb-3.5 text-center">
                <p className="text-[12px] tracking-[1px] text-tm-muted">PLAN 02</p>
                <p className="mt-0.5 text-[26px] font-semibold tracking-[-0.6px]">Solo</p>
              </div>
              <div className="pt-3 pb-1">
                <PriceLine label="Standard price" value="$29.00 / mo" />
                <PriceLine label="Founding price" value="$19.00 / mo" />
              </div>
              <div className="mt-3 flex items-baseline justify-between border-t-2 border-tm-ink pt-3.5">
                <span className="text-[13px] font-semibold tracking-[0.6px]">MONTHLY SAVING</span>
                <span className="text-[44px] leading-none font-semibold tracking-[-1.4px] text-tm-cta tabular-nums">$10</span>
              </div>
              <p className="mt-1.5 text-right text-[12px] text-tm-muted">AUD, GST included</p>
            </Card>
          </div>
        </Section>

        {/* How to claim */}
        <Section labelledBy="how-title">
          <SectionHeader id="how-title" title="Getting started" />
          <StepGrid
            className="mt-8"
            steps={[
              { title: "Start free", body: "Verify your mobile number and submit your business details." },
              { title: "Get verified", body: "Upload your trade licence and insurance for review." },
              { title: "Choose Solo", body: "Check the monthly rate before you subscribe in Plan & billing." },
            ]}
          />
        </Section>

        {/* What's included + fine print */}
        <Section id="fine" labelledBy="included-title">
          <Card tone="outline" shape="feature" className="flex-row flex-wrap items-start gap-x-14 gap-y-8 border-dashed border-tm-hairline-strong">
            <div className="flex-[1_1_280px]">
              <SectionHeader id="included-title" title="Everything in Solo" />
            </div>
            <div className="flex-[1_1_360px]">
              <CheckList
                items={[
                  "Unlimited jobs and invoices",
                  "Tap to pay on site",
                  "Live arrival time for customers",
                  "Xero sync and tax-time report",
                  "Licence and insurance reminders",
                ]}
              />
            </div>
          </Card>
          <p className="mt-4 max-w-[820px] text-tm-caption text-tm-muted">
            The $19 monthly price applies to new Solo subscriptions started in the first 3 months after launch.
            Keep that rate for as long as you stay subscribed. After the offer closes, new subscriptions cost
            $29 per month. Prices are in AUD and include GST. Cancel any time.
          </p>
          <KeyValueList className="mt-8 max-w-[420px]">
            <KeyValue label="Free, up to 30 jobs a month" value="$0" />
            <KeyValue label="Solo, standard rate" value="$29 / mo" />
            <KeyValue label="Solo, founding rate" value="$19 / mo" strong />
          </KeyValueList>
        </Section>

        {/* Closing forest band */}
        <Section className="pt-0!">
          <Card tone="forest" shape="feature" className="tm-grid items-center px-10 py-16 text-center [--tm-grid-color:var(--tm-forest-line)]">
            <h2 className="text-tm-h2 text-white">Start with Free.</h2>
            <p className="mt-3 text-tm-lead text-tm-on-forest-muted">Manage up to 30 jobs a month and send unlimited invoices.</p>
            <div className="mt-7">
              <ButtonLink href="/join" variant="onForest" size="xl">
                Start free
              </ButtonLink>
            </div>
          </Card>
        </Section>

      </main>

      <SiteFooter
        links={[
          { label: "Home", href: "/" },
          { label: "Offer terms", href: "#fine" },
          { label: "Join", href: "/join" },
        ]}
        disclaimer="TradieKite is a software platform. Tradies are independent businesses."
        note="Made in Brisbane"
      />
    </div>
  );
}
