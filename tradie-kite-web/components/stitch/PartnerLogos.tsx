import Image from "next/image";

const PAYMENT_LOGOS = [
  { src: "/landing/logos/visa.png", alt: "Visa", width: 46, height: 15 },
  { src: "/landing/logos/mastercard.png", alt: "Mastercard", width: 30, height: 23 },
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
          ? "flex min-h-9 w-fit flex-wrap items-center gap-x-3 gap-y-2 self-center rounded-lg bg-white px-3 py-2"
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
            className="h-auto max-h-5 w-auto object-contain"
          />
        </span>
      ))}
      {showStripe && (
        <span
          className={
            grouped
              ? "inline-flex items-center gap-1.5 border-l border-border pl-3"
              : "inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-white px-3 shadow-xs"
          }
        >
          <span className="text-[11px] font-semibold text-muted-green">Powered by</span>
          <Image
            src="/landing/logos/stripe-wordmark.png"
            alt="Stripe"
            width={44}
            height={18}
            className="h-auto max-h-4 w-auto object-contain"
          />
        </span>
      )}
    </div>
  );
}
