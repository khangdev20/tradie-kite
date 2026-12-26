import Image from "next/image";
import Link from "next/link";

const PAYMENT_LOGOS = [
  { src: "/landing/logos/visa.png", alt: "Visa", width: 46, height: 15 },
  { src: "/landing/logos/mastercard.png", alt: "Mastercard", width: 30, height: 23 },
  { src: "/landing/logos/apple-pay.png", alt: "Apple Pay", width: 44, height: 18 },
  { src: "/landing/logos/google-pay.png", alt: "Google Pay", width: 44, height: 18 },
  { src: "/landing/logos/payid.png", alt: "PayID", width: 44, height: 20 },
] as const;

const SUPPLIER_LOGOS = [
  { src: "/landing/logos/reece.png", alt: "Reece", width: 52, height: 19 },
  { src: "/landing/logos/bunnings.png", alt: "Bunnings Warehouse", width: 26, height: 26 },
  { src: "/landing/logos/total-tools.png", alt: "Total Tools", width: 26, height: 26 },
  { src: "/landing/logos/ampol.png", alt: "Ampol", width: 24, height: 24 },
] as const;

export function PaymentMethodLogos({
  showStripe = false,
  compact = false,
}: {
  showStripe?: boolean;
  compact?: boolean;
}) {
  const items = compact ? PAYMENT_LOGOS.slice(0, 4) : PAYMENT_LOGOS;
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Supported payment methods">
      {items.map((logo) => (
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

export function SupplierLogos() {
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Common Australian trade suppliers">
      {SUPPLIER_LOGOS.map((logo) => (
        <span
          key={logo.alt}
          className="inline-flex h-9 items-center justify-center rounded-lg border border-border bg-white px-2.5 shadow-xs"
        >
          <Image
            src={logo.src}
            alt={logo.alt}
            width={logo.width}
            height={logo.height}
            className="h-auto max-h-6 w-auto object-contain"
          />
        </span>
      ))}
    </div>
  );
}

export function AppStoreBadges({ href = "/join" }: { href?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Link
        href={href}
        aria-label="Download TradieKite on the App Store"
        className="inline-flex min-h-[44px] items-center rounded-xl transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kite-gold"
      >
        <Image
          src="/landing/logos/app-store.png"
          alt="Download on the App Store"
          width={148}
          height={44}
          className="h-11 w-auto"
        />
      </Link>
      <Link
        href={href}
        aria-label="Get TradieKite on Google Play"
        className="inline-flex min-h-[44px] items-center rounded-xl transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kite-gold"
      >
        <Image
          src="/landing/logos/google-play.png"
          alt="Get it on Google Play"
          width={148}
          height={44}
          className="h-11 w-auto"
        />
      </Link>
    </div>
  );
}
