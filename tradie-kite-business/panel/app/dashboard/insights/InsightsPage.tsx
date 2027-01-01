import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "../../../lib/utils";
import { PanelPage } from "../../../components/panel-page";
import { SegmentedControl } from "../../../components/segmented-control";
import { SampleDataTag } from "../../../components/states";

const sections = [
  { href: "/dashboard/insights", label: "Money" },
  { href: "/dashboard/insights/leads", label: "Where work comes from" },
  { href: "/dashboard/insights/crew", label: "Crew" },
  { href: "/dashboard/insights/repeat", label: "Repeat work" },
] as const;

const periods = ["This month", "Last 90 days", "This year"].map((label) => ({ label, value: label }));

export function InsightsPage({ currentHref, children }: { currentHref: (typeof sections)[number]["href"]; children: ReactNode }) {
  return (
    <PanelPage
      title="Insights"
      description="What is making you money, what is costing you, and what to do about it."
      badge={<SampleDataTag />}
      actions={<SegmentedControl label="Sample insights period" options={periods} value="Last 90 days" />}
    >
      <nav aria-label="Insights sections" className="flex flex-wrap gap-1 border-b">
        {sections.map(({ href, label }) => {
          const active = href === currentHref;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center border-b-2 px-4 text-sm transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                active
                  ? "border-primary font-semibold text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </Link>
          );
        })}
      </nav>
      <div>{children}</div>
    </PanelPage>
  );
}
