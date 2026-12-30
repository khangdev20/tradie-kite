import Image from "next/image";
import Link from "next/link";
import { directoryHref, tradeLabels } from "@/lib/public-tradies";
import { StitchIcon } from "@/components/stitch/StitchIcon";

const TRADE_EXAMPLES = [
  {
    title: tradeLabels.PLUMBER,
    example: "Quote a tap replacement with separate costs for parts and labour.",
    image: "/images/stitch/day_in_life_story.jpg",
    alt: "Plumber beside his work ute at the end of the day",
  },
  {
    title: tradeLabels.ELECTRICIAN,
    example: "Keep switchboard photos and test notes with the same job.",
    image: "/images/stitch/trade_electrical.jpg",
    position: "object-[center_27%] @min-[60rem]:object-[center_35%]",
    alt: "Australian electrician testing a residential switchboard",
  },
  {
    title: tradeLabels.CARPENTER,
    example: "Save deck measurements on site, even when you’re offline.",
    image: "/images/stitch/trade_carpentry.jpg",
    alt: "Australian carpenter measuring spotted gum timber decking",
  },
  {
    title: "Landscaping",
    example: "Invoice for pavers and labour before you leave the site.",
    image: "/images/stitch/trade_landscaping.jpg",
    alt: "Australian landscaper laying sandstone garden edging",
  },
];

// Only these five featured trades have a matching directory filter.
const DIRECTORY_TRADES = ["PLUMBER", "ELECTRICIAN", "CARPENTER", "HVAC", "PAINTER"] as const;

function TradeDirectory() {
  return (
    <nav
      aria-labelledby="trade-directory-heading"
      className="trade-directory"
    >
      <h3
        id="trade-directory-heading"
        className="flex items-center gap-3 font-display text-[1.3125rem]/7 font-extrabold tracking-tight text-forest-green"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 44 44"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-9 shrink-0 @max-[17rem]:hidden @min-[60rem]:size-11 forced-colors:hidden"
        >
          <path d="M2 14L14 9 29 14 41 9V35L29 40 14 35 2 40Z" className="fill-warm-ivory" />
          <path d="M14 9v26m15-21v26M8 30l5-4 8 3 6-6" strokeWidth="1.5" strokeDasharray="3 3" />
          <path d="M36 12Q36 18 26 28Q16 18 16 12A10 10 0 1 1 36 12Z" className="fill-kite-gold" />
          <circle cx="26" cy="12" r="3" fill="currentColor" />
        </svg>
        Find a local tradie
      </h3>
      <div className="trade-links">
        {DIRECTORY_TRADES.map((code) => (
          <Link
            key={code}
            href={directoryHref(code)}
            data-home-action={`trade-${code}`}
            className="text-link min-h-12 max-w-full cursor-pointer justify-self-start decoration-current focus-visible:outline-offset-4"
          >
            {tradeLabels[code]}
            <StitchIcon name="arrow-right" size={18} className="shrink-0 @max-[15rem]:hidden" />
          </Link>
        ))}
      </div>
    </nav>
  );
}

export function IndustriesGallery() {
  return (
    <section
      id="industries"
      aria-labelledby="industries-heading"
      className="home-width @container pt-6 pb-10 text-[1rem]/[1.6] lg:pb-14"
    >
      <div data-rise="" className="flex items-center justify-between gap-4">
        <h2 id="industries-heading" className="heading-2 font-extrabold text-forest-green @min-[60rem]:pt-2">
          Built for your trade.
        </h2>
        <span aria-hidden="true" className="trade-tape" />
      </div>
      <div data-stagger="" className="mt-7 grid grid-cols-1 gap-y-6 @min-[38rem]:mt-6 @min-[38rem]:grid-cols-2 @min-[60rem]:grid-cols-4">
        {TRADE_EXAMPLES.map(({ title, example, image, alt, position }) => (
          <div key={title} className="trade-story" data-rise="parts">
            <div data-lift="" className="trade-photo relative overflow-hidden bg-soft-sage">
              <Image
                src={image}
                alt={alt}
                fill
                sizes="(min-width: 1280px) 344px, (min-width: 1008px) 28vw, (min-width: 656px) 50vw, 112px"
                className={`object-cover ${position ?? ""}`}
              />
            </div>
            <div data-lift="" className="trade-copy">
              <h3 className="heading-5 font-extrabold @min-[16rem]:text-[1.375rem]/7 @min-[60rem]:text-[1.625rem]/8">
                {title}
              </h3>
              <p className="mt-1.5 text-[0.9375rem]/[1.5] text-balance @min-[38rem]:mt-2 @min-[38rem]:text-pretty @min-[38rem]:text-[1rem]/6">
                {example}
              </p>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-6 flex flex-wrap gap-x-4 gap-y-1 text-[0.9375rem]/6 text-balance text-muted-green @min-[38rem]:mt-10 @min-[38rem]:text-[1rem]/6">
        <span className="font-semibold text-forest-green">Also built for</span>
        <span>Building, air conditioning, painting and general maintenance.</span>
      </p>
      <TradeDirectory />
    </section>
  );
}
