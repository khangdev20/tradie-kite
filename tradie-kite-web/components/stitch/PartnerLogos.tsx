import Image from "next/image";

const PAYMENT_LOGOS = [
  { src: "/landing/logos/visa.png", alt: "Visa", width: 46, height: 15 },
  { src: "/landing/logos/mastercard.png", alt: "Mastercard", width: 30, height: 23 },
] as const;

export function PaymentMethodLogos({ showStripe = false }: { showStripe?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Supported payment methods">
      {PAYMENT_LOGOS.map((logo) => (
        <span
          key={logo.alt}
          className="inline-flex h-9 items-center justify-center rounded-lg border border-border bg-white px-2.5 shadow-xs"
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
        <span className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-white px-3 shadow-xs">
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
