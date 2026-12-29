import Link from "next/link";
import type { ReactNode } from "react";
import { cn, focusRing } from "@tradiemate/ui";

export { Container, Section, SectionHeader, SiteEyebrow as Eyebrow, type SectionTone } from "@tradiemate/ui";

interface DisplayProps {
  children: ReactNode;
  className?: string;
  id?: string;
}

/** Page H1 (64px desktop, 40px phone). One per page. */
export function Display({ children, className, id }: DisplayProps) {
  return (
    <h1 id={id} className={cn("font-display text-tm-hero text-forest-green text-balance", className)}>
      {children}
    </h1>
  );
}

export { BackLink } from "@tradiemate/ui";

/** Wordmark used in secondary headers and footers (Brand Pack 01A exact horizontal SVG). */
export function Wordmark({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link
      href={href}
      aria-label="TradieKite home"
      className={cn(
        "inline-flex min-h-11 items-center rounded-lg px-1 py-1",
        focusRing,
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/tradiekite-horizontal-on-light.svg"
        alt=""
        width={135}
        height={36}
        aria-hidden="true"
        className="block shrink-0"
      />
    </Link>
  );
}
