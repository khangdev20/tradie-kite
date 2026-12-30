import Link from "next/link";
import { StitchIcon } from "./StitchIcon";

const button =
  "group inline-flex items-center justify-center rounded-xl font-semibold " +
  "transition-colors duration-300 ease-(--home-ease,cubic-bezier(0.22,1,0.36,1)) motion-safe:active:translate-y-px " +
  "focus-visible:outline-2 focus-visible:outline-offset-4 forced-colors:outline forced-colors:[&>svg]:text-current";
const forest =
  "bg-forest-green text-warm-ivory hover:bg-deep-forest active:bg-deep-forest focus-visible:outline-forest-green";
const gold =
  "bg-kite-gold text-deep-forest hover:bg-amber active:bg-amber focus-visible:outline-kite-gold";
const arrow =
  "motion-safe:transition-transform duration-500 ease-(--home-ease,cubic-bezier(0.22,1,0.36,1)) motion-safe:group-hover:translate-x-0.5";

export function StartFreeLink({
  placement,
}: {
  placement: "header" | "hero" | "pricing" | "payments" | "closing";
}) {
  const compact = placement === "header";
  const onDark = placement === "payments" || placement === "closing";
  const size = compact
    ? "button-sm min-h-12 gap-1 px-2 py-2 text-sm min-[23rem]:min-w-[120px] min-[23rem]:gap-3 min-[23rem]:px-3 sm:min-w-[136px] sm:gap-4"
    : "button-md min-h-14 min-w-[164px] gap-6 px-3 py-2";
  return (
    <Link
      href="/join"
      data-home-action={placement}
      className={`${button} ${onDark ? gold : forest} ${size}`}
    >
      Start free
      <StitchIcon
        name="arrow-right"
        size={compact ? 21 : 24}
        strokeWidth={2.2}
        className={`${arrow} ${compact ? "max-[23rem]:size-4" : ""} ${
          onDark ? "" : "text-kite-gold"
        }`}
      />
    </Link>
  );
}

export function NextStepButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${button} ${forest} min-h-12 gap-1.5 px-3 py-3 text-sm min-[27rem]:gap-4 min-[27rem]:pl-5 min-[27rem]:pr-4 min-[27rem]:text-[1rem]/6`}
    >
      {label}
      <StitchIcon
        name="arrow-right"
        size={22}
        strokeWidth={2.2}
        className={`${arrow} text-kite-gold`}
      />
    </button>
  );
}

export function HomeActions({ closing = false }: { closing?: boolean }) {
  const secondary =
    "group inline-flex min-h-12 items-center justify-center gap-2 font-semibold underline underline-offset-[5px] transition-colors";
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-2 max-[26rem]:flex-col max-[26rem]:items-stretch">
      <StartFreeLink placement={closing ? "closing" : "hero"} />
      {closing ? (
        <Link
          href="/for-tradies"
          data-home-action="features"
          className={`${secondary} text-warm-ivory decoration-warm-ivory/60 hover:decoration-current focus-visible:outline-kite-gold`}
        >
          See tradie features
          <StitchIcon name="arrow-right" size={20} className={arrow} />
        </Link>
      ) : (
        <a
          href="#walkthrough"
          data-home-action="sample"
          className={`${secondary} text-forest-green decoration-forest-green/50 hover:decoration-current`}
        >
          See a sample job
          <StitchIcon
            name="arrow-right"
            size={20}
            className="rotate-90 motion-safe:transition-transform duration-500 ease-(--home-ease) motion-safe:group-hover:translate-y-0.5"
          />
        </a>
      )}
    </div>
  );
}
