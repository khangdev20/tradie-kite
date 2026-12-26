import Link from "next/link";

interface StitchLogoProps {
  variant?: "light" | "dark";
  size?: "sm" | "md";
  href?: string;
}

/**
 * Canonical TradieKite 01A (Lift) kite mark — paths verbatim from
 * branding/tradiekite/01a/01-Logos/mark/tradiekite-mark-on-{light,dark}.svg.
 * Use below 120px width or as a decorative mark inside compact UI mockups.
 */
export function StitchKiteMark({
  variant = "light",
  size = 34,
}: {
  variant?: "light" | "dark";
  size?: number;
}) {
  const primary = variant === "dark" ? "#FFFDF2" : "#104B38";
  const accent = variant === "dark" ? "#FFCB4B" : "#EFAE22";
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" aria-hidden="true">
      <path
        d="M42 69 C39 79 24 68 19 81"
        fill="none"
        stroke={primary}
        strokeWidth="6.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path fill={primary} d="M14 37 L84 13 L44 51 L35 42 L29 48 L45.5 64.5 L40 70 Z" />
      <path fill={accent} d="M40 70 L77 32 L68 74 Z" />
    </svg>
  );
}

/**
 * Canonical TradieKite 01A (Lift) horizontal lockup using the exact supplied
 * outlined-lettering SVG (aspect ratio 330:88). Exposes a single accessible name.
 */
export function StitchLogo({ variant = "light", size = "md", href = "/" }: StitchLogoProps) {
  const src =
    variant === "dark"
      ? "/brand/tradiekite-horizontal-on-dark.svg"
      : "/brand/tradiekite-horizontal-on-light.svg";
  const height = size === "sm" ? 32 : 38;
  const width = Math.round((height * 330) / 88);
  const ringClass =
    variant === "dark"
      ? "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kite-gold focus-visible:ring-offset-2 focus-visible:ring-offset-deep-forest"
      : "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-2 focus-visible:ring-offset-warm-ivory";

  if (!href) {
    return (
      <span className="inline-flex items-center px-1.5 py-1">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt="TradieKite"
          width={width}
          height={height}
          className="block h-auto shrink-0"
          style={{ width, height }}
        />
      </span>
    );
  }

  return (
    <Link
      href={href}
      aria-label="TradieKite home"
      className={`inline-flex min-h-[44px] items-center rounded-lg px-1.5 py-1 ${ringClass}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        width={width}
        height={height}
        aria-hidden="true"
        className="block shrink-0"
        style={{ width, height }}
      />
    </Link>
  );
}
