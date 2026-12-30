import Image from "next/image";

// Use black wordmarks if High Contrast replaces the green section with a light canvas.
const wordmark = "brightness-0 invert forced-colors:not-dark:invert-0 print:filter-none";

const PAYMENT_LOGOS = [
  {
    src: "/landing/logos/visa.png",
    alt: "Visa",
    width: 46,
    height: 15,
    onDark: `h-4 w-auto ${wordmark}`,
  },
  {
    src: "/landing/logos/mastercard.png",
    alt: "Mastercard",
    width: 30,
    height: 23,
    // The top 400 × 248 px contain the symbol, above the small black wordmark.
    onDark: "h-5 w-8 object-cover object-top",
  },
] as const;

export function PaymentMethodLogos({
  showStripe = false,
  grouped = false,
}: {
  showStripe?: boolean;
  grouped?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label="Supported payment methods"
      className={
        grouped
          ? "flex min-h-9 w-fit flex-wrap items-center justify-center gap-x-4 gap-y-2 self-center"
          : "flex flex-wrap items-center gap-2"
      }
    >
      {PAYMENT_LOGOS.map((logo) => (
        <span
          key={logo.alt}
          className={
            grouped
              ? "inline-flex items-center"
              : "inline-flex h-9 items-center justify-center rounded-lg border border-border bg-white px-2.5 shadow-xs"
          }
        >
          <Image
            src={logo.src}
            alt={logo.alt}
            width={logo.width}
            height={logo.height}
            className={grouped ? logo.onDark : "h-auto max-h-5 w-auto object-contain"}
          />
        </span>
      ))}
      {showStripe && (
        <span
          className={
            grouped
              ? "inline-flex items-center gap-1.5 border-l border-white/30 pl-4"
              : "inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-white px-3 shadow-xs"
          }
        >
          <span
            className={grouped
              ? "text-xs font-medium text-warm-ivory/85 print:text-black"
              : "text-[11px] font-semibold text-muted-green"}
          >
            Powered by
          </span>
          <Image
            src="/landing/logos/stripe-wordmark.png"
            alt="Stripe"
            width={44}
            height={18}
            className={grouped ? `h-auto w-11 ${wordmark}` : "h-auto max-h-4 w-auto object-contain"}
          />
        </span>
      )}
    </div>
  );
}
