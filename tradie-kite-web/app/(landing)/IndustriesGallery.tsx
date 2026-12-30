import Image from "next/image";
import Link from "next/link";
import { directoryHref, tradeCode, tradeLabels } from "@/lib/public-tradies";
import { StitchIcon } from "@/components/stitch/StitchIcon";

const TRADE_CARDS = [
  {
    title: tradeLabels.PLUMBER,
    subtitle: "Tap repairs, hot water & gas fitting",
    image: "/images/stitch/day_in_life_story.jpg",
    alt: "Plumber beside his work ute at the end of the day",
  },
  {
    title: tradeLabels.ELECTRICIAN,
    subtitle: "Switchboards, lighting & safety checks",
    image: "/images/stitch/trade_electrical.jpg",
    alt: "Australian electrician testing a residential switchboard",
  },
  {
    title: tradeLabels.CARPENTER,
    subtitle: "Decks, framing & renovations",
    image: "/images/stitch/trade_carpentry.jpg",
    alt: "Australian carpenter measuring spotted gum timber decking",
  },
  {
    title: "Landscaping",
    subtitle: "Paving, retaining walls & gardens",
    image: "/images/stitch/trade_landscaping.jpg",
    alt: "Australian landscaper laying sandstone garden edging",
  },
];

export function IndustriesGallery() {
  return (
    <section
      id="industries"
      aria-labelledby="industries-heading"
      className="home-width py-12 lg:py-20"
    >
      <h2 id="industries-heading" data-rise="" className="heading-2 text-forest-green">
        Built for your trade.
      </h2>
      <div data-stagger="" className="mt-8 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
        {TRADE_CARDS.map((card) => {
          const code = tradeCode(card.title);
          return (
            <div
              key={card.title}
              data-rise="parts"
              className="relative flex items-center gap-4 rounded-2xl focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-forest-green lg:block"
            >
              <div data-lift="" className="relative size-24 shrink-0 overflow-hidden rounded-2xl bg-soft-sage lg:aspect-[4/3] lg:h-auto lg:w-full">
                <Image
                  src={card.image}
                  alt={card.alt}
                  fill
                  sizes="(min-width: 1280px) 290px, (min-width: 1024px) 23vw, 96px"
                  className="object-cover"
                />
              </div>
              <div className="lg:mt-4">
                <h3 className="heading-5">
                  {code ? (
                    <Link
                      href={directoryHref(code)}
                      data-home-action={`trade-${code}`}
                      className="inline-flex min-h-11 items-center gap-2 after:absolute after:inset-0 hover:underline focus-visible:outline-none"
                    >
                      <span data-lift="" className="inline-flex items-center gap-2">
                        {card.title}
                        <StitchIcon name="arrow-right" size={18} />
                      </span>
                    </Link>
                  ) : (
                    <span data-lift="" className="inline-flex min-h-11 items-center">{card.title}</span>
                  )}
                </h3>
                <p data-lift="" className="text-sm text-pretty text-muted-green">{card.subtitle}</p>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-4 text-sm text-muted-green">
        <span className="font-semibold text-forest-green">Also built for</span>
        <span>Building</span>
        {(["HVAC", "PAINTER"] as const).map((trade) => (
          <Link
            key={trade}
            href={directoryHref(trade)}
            data-home-action={`trade-${trade}`}
            className="text-link"
          >
            {tradeLabels[trade]}
          </Link>
        ))}
        <span>General maintenance</span>
      </div>
    </section>
  );
}
