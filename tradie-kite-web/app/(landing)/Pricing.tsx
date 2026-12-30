import Link from "next/link";
import { StartFreeLink } from "@/components/stitch/HomeActions";
import { StitchIcon } from "@/components/stitch/StitchIcon";

const plans = [
  {
    name: "Free",
    price: "A$0",
    features: [
      "Manage jobs and save site notes",
      "Send GST invoices",
      "Share a Stripe payment link",
    ],
  },
  {
    name: "Solo",
    price: "A$29",
    features: [
      "Unlimited jobs and invoices",
      "Track expenses and sync with Xero",
      "Tap to Pay on eligible phones",
    ],
  },
];

const comparison = [
  ["Monthly jobs", "Up to 30", "Unlimited"],
  ["Invoices and quotes", "Included", "Included"],
  ["Card payment links", "Included", "Included"],
  ["Tap to Pay on eligible phones", "No", "Included"],
  ["Xero integration", "No", "Included"],
  ["Expense receipts", "No", "Included"],
  ["Live trip tracking", "No", "Included"],
  ["Licence and insurance reminders", "No", "Included"],
];

export function Pricing() {
  return (
    <section
      id="pricing"
      tabIndex={-1}
      aria-labelledby="pricing-heading"
      className="home-width py-12 sm:py-16"
    >
      <div data-rise="">
        <h2 id="pricing-heading" className="heading-2 text-forest-green">
          Start free. Upgrade when you need more.
        </h2>
        <p className="mt-4 text-lg text-pretty text-muted-green">
          All prices are in Australian dollars and include GST.
        </p>
      </div>
      <div data-stagger="" className="mt-8 grid gap-6 md:grid-cols-2 lg:mt-12 lg:gap-8">
        {plans.map(({ name, price, features }) => {
          const free = name === "Free";
          return (
            <article
              key={name}
              data-rise="parts"
              className={`relative isolate flex flex-col rounded-3xl p-6 lg:p-8 ${free ? "" : "border border-transparent"}`}
            >
              <div
                aria-hidden="true"
                data-lift=""
                className={`pointer-events-none absolute -z-10 rounded-[inherit] ${
                  free ? "inset-0 bg-soft-sage" : "-inset-px border border-border bg-surface-elevated"
                }`}
              />
              <h3 data-lift="" className="heading-5">{name}</h3>
              <p data-lift="" className="my-4 flex items-baseline gap-4 text-muted-green">
                <span className="font-display text-5xl font-bold tracking-tight text-forest-green">
                  {price}
                </span>
                a month
              </p>
              {free ? (
                <div data-lift="" className="font-medium">
                  <p>Up to 30 jobs a month.</p>
                  <p className="mt-1 font-normal text-muted-green">No credit card required.</p>
                </div>
              ) : (
                <div>
                  <p className="overflow-clip text-pretty">
                    <span data-lift="" className="block">
                      <strong className="font-semibold">Founding rate of A$19 a month</strong> if you
                      start Solo in the first 3 months after launch. Keep this rate while you stay
                      subscribed.
                    </span>
                  </p>
                  <Link href="/offer#fine" className="text-link" data-home-action="offer">
                    Check offer terms
                  </Link>
                </div>
              )}
              <ul
                data-lift=""
                data-reveal="idle"
                className="plan-features mt-4 mb-6 flex flex-col gap-2 md:mt-auto md:pt-4"
              >
                {features.map((text) => (
                  <li key={text} className="flex items-start gap-3">
                    <StitchIcon name="check" size={20} className="mt-0.5 text-forest-green" />
                    {text}
                  </li>
                ))}
              </ul>
              <div className="flex min-h-14 items-center">
                {free ? (
                  <StartFreeLink placement="pricing" />
                ) : (
                  <Link href="/join" className="text-link" data-home-action="upgrade">
                    Start free, then upgrade
                    <StitchIcon name="arrow-right" />
                  </Link>
                )}
              </div>
            </article>
          );
        })}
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
        <table className="mb-4 w-full table-fixed text-left text-sm sm:text-[1rem]/6 [&_th]:py-3 [&_td]:py-3 [&_td]:pl-1">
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
      <p className="mt-6 text-sm text-muted-green">Team is in development for small trade crews.</p>
    </section>
  );
}
