import Image from "next/image";
import Link from "next/link";
import { StartFreeLink } from "@/components/stitch/HomeActions";
import { StitchIcon } from "@/components/stitch/StitchIcon";

const soloLink = "text-link text-warm-ivory decoration-warm-ivory/60 focus-visible:outline-kite-gold";

const sharedFeatures = [
  { label: "Scheduling and customer contacts", text: "Schedule jobs and save contacts" },
  { label: "Offline notes and photos", text: "Save site notes and photos offline" },
  { label: "Online quote approval", text: "Send quotes for online approval" },
  { label: "Unlimited invoices", text: "Unlimited invoices (GST if registered)" },
  { label: "Card payment links", text: "Share Stripe payment links" },
  { label: "Cash and bank transfer records", text: "Record cash and bank transfers" },
  { label: "Payment receipts", text: "Share receipts for paid invoices" },
];

const soloExtras = [
  { label: "Live trip tracking", text: "Share a live trip link with customers" },
  { label: "Tap to Pay on eligible phones", text: "Tap to Pay on eligible phones" },
  { label: "Expenses and receipts", text: "Log expenses and attach receipts" },
  { label: "GST and quarterly BAS estimates", text: "Check GST and BAS estimates" },
  { label: "Xero sync", text: "Sync invoices, payments and expenses with Xero" },
  { label: "Licence and insurance renewal reminders", text: "Licence and insurance reminders" },
];

const plans = [
  {
    name: "Free",
    price: "A$0",
    drawing: "/images/pricing/toolbox.svg",
    features: sharedFeatures.map(({ text }) => text),
  },
  {
    name: "Solo",
    price: "A$29",
    drawing: "/images/pricing/van.svg",
    features: ["Unlimited jobs each month", ...soloExtras.map(({ text }) => text)],
  },
];

const comparison = [
  ["Monthly jobs", "Up to 30", "Unlimited"],
  ...sharedFeatures.map(({ label }) => [label, "Included", "Included"]),
  ...soloExtras.map(({ label }) => [label, "No", "Included"]),
];

export function Pricing() {
  return (
    <section
      id="pricing"
      tabIndex={-1}
      aria-labelledby="pricing-heading"
      className="home-width @container/pricing py-12 sm:py-16 forced-colors:[&_svg]:text-current"
    >
      <div data-rise="">
        <h2 id="pricing-heading" className="heading-2 text-forest-green">
          Start free. Upgrade when you need more.
        </h2>
        <p className="mt-4 text-lg text-pretty text-muted-green">
          All prices are in Australian dollars and include GST.
        </p>
      </div>
      <div data-stagger="" className="plan-grid mt-8 lg:mt-12">
        {plans.map(({ name, price, drawing, features }) => {
          const free = name === "Free";
          return (
            <article
              key={name}
              data-rise="parts"
              className={`grid grid-cols-1 rounded-3xl p-6 max-[23rem]:px-4 md:row-span-4 md:grid-rows-subgrid lg:p-7 forced-colors:border ${
                free ? "bg-soft-sage" : "bg-deep-forest text-warm-ivory"
              }`}
            >
              <div className="@container mb-4 flex items-center justify-between gap-3">
                <div className="shrink-0">
                  <h3 data-lift="" className={`heading-5 ${free ? "" : "text-warm-ivory"}`}>
                    {name}
                  </h3>
                  <p
                    data-lift=""
                    className="mt-2 flex flex-col gap-x-3 @min-[18rem]:flex-row @min-[18rem]:items-baseline"
                  >
                    <span
                      className={`font-display text-5xl font-bold tracking-tight @max-[12rem]:text-4xl @sm:text-6xl ${
                        free ? "text-forest-green" : ""
                      }`}
                    >
                      {price}
                    </span>
                    <span className={free ? "text-muted-green" : "text-soft-sage"}>a month</span>
                  </p>
                </div>
                <Image
                  data-lift=""
                  src={drawing}
                  alt=""
                  width={240}
                  height={120}
                  className="h-auto w-[44%] max-w-60 min-w-0 @max-[13rem]:hidden forced-colors:hidden"
                />
              </div>
              {free ? (
                <div data-lift="" className="mb-4 font-medium">
                  <p>Up to 30 jobs a month.</p>
                  <p className="mt-1 font-normal text-muted-green">No credit card required.</p>
                </div>
              ) : (
                <div className="mb-2">
                  <p className="overflow-clip text-pretty">
                    <span data-lift="" className="block">
                      <strong className="font-semibold text-kite-gold">Founding rate of A$19 a month</strong>{" "}
                      if you start Solo in the first 3 months after launch. Keep this rate while
                      you stay subscribed.
                    </span>
                  </p>
                  <Link href="/offer#fine" className={soloLink} data-home-action="offer">
                    Check offer terms
                  </Link>
                </div>
              )}
              <div
                data-lift=""
                className={`mb-6 grid grid-rows-[auto_1fr] gap-3 border-t pt-5 ${
                  free ? "border-forest-green/25" : "border-warm-ivory/30"
                }`}
              >
                <p className="font-semibold">{free ? "Included in Free" : "Everything in Free, plus"}</p>
                <ul data-reveal="idle" className="plan-features grid content-between gap-2">
                  {features.map((text) => (
                    <li key={text} className="flex items-start gap-2 text-pretty lg:gap-3">
                      <StitchIcon
                        name="check"
                        size={20}
                        className={`mt-0.5 ${free ? "text-forest-green" : "text-kite-gold"}`}
                      />
                      {text}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex min-h-14 items-center">
                {free ? (
                  <StartFreeLink placement="pricing" />
                ) : (
                  <Link href="/billing" className={`${soloLink} gap-3`} data-home-action="upgrade">
                    Review Solo
                    <StitchIcon name="arrow-right" size={20} className="text-kite-gold" />
                  </Link>
                )}
              </div>
            </article>
          );
        })}
        {/* Team is a notice, separate from the plans available for comparison and sign-up. */}
        <div className="team-notice rounded-3xl border border-forest-green/20 bg-white">
          <div className="min-w-0">
            <h3 className="heading-5">Team</h3>
            <p className="team-status mt-2 font-display font-bold tracking-tight text-forest-green @max-[17rem]/pricing:text-2xl">
              Coming soon
            </p>
            <p className="text-pretty">For tradies who run a small crew.</p>
          </div>
          <span aria-hidden="true" className="team-locker @max-[17rem]/pricing:hidden forced-colors:hidden" />
        </div>
      </div>
      <p className="mt-6 text-pretty text-muted-green">
        TradieKite takes 0% of customer payments. Stripe processing fees may apply.
      </p>
      <details className="group mt-8 border-y border-border">
        <summary className="flex min-h-16 cursor-pointer items-center justify-between gap-4 py-3 text-lg font-semibold text-forest-green hover:underline">
          Compare all plan features
          <StitchIcon
            name="chevron-down"
            className="motion-safe:transition-transform group-open:rotate-180"
          />
        </summary>
        <table className="mb-4 w-full table-fixed text-left text-sm wrap-anywhere sm:text-[1rem]/6 [&_th]:py-3 [&_td]:py-3 [&_td]:pl-1">
          <caption className="sr-only">Monthly plan features</caption>
          <thead>
            <tr className="border-b border-border text-forest-green">
              <th scope="col" className="w-[44%]">
                Feature
              </th>
              {plans.map(({ name }) => (
                <th scope="col" key={name} className="pl-1">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {comparison.map(([feature, free, solo]) => (
              <tr key={feature}>
                <th scope="row" className="pr-2 font-medium">
                  {feature}
                </th>
                <td>{free}</td>
                <td className="font-semibold text-forest-green">{solo}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
