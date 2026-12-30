'use client'

import { ButtonLink } from "../../components/ui/button";
import { Group, GroupHeader } from "../../components/ui/card";
import { Tag } from "../../components/ui/badge";
import { DashboardPage, GroupRow, Icon, StatBand } from "@tradiemate/ui";
import { NewJobButton } from "../../components/new-job";
import { usePanelSession } from "../panel-session";
import { useOverview } from "../../lib/queries/facade";
import { overviewTiles, overviewToday, overviewTasks, overviewPayments, overviewWebsite } from "../../lib/adapters/wave23";
import { ErrorState, LoadingState } from "../../components/states";
import { BUSINESS_TZ } from "../../lib/format";
import { editorHref } from "./_links";

const CHIP: Record<string, string> = {
  green: "bg-tm-os-tag-green-bg text-tm-forest",
  neutral: "bg-tm-os-row-line text-tm-os-tag-neutral-text",
  red: "bg-tm-danger-tint text-tm-danger-text",
  amber: "bg-tm-os-tag-amber-bg text-tm-os-tag-amber-text",
};

/** Revenue-style deltas: up is good (CTA), down is bad (danger). Words stay in the note. */
const REVENUE_SUB_TONE = { positive: "text-tm-cta", warning: "text-tm-danger-text" } as const;
const WARN_SUB = "text-tm-warn-text";

function overviewDateLine(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);
}

export default function OverviewPage() {
  const overview = useOverview();
  const timeZone = usePanelSession().timezone ?? BUSINESS_TZ;
  // `/v1/overview` sends `{ core, native }` (ADR-0042 D1).
  const data = overview.data?.core;
  const native = overview.data?.native;
  const tiles = data ? overviewTiles(data) : [];
  const website = native?.sitesLive ? overviewWebsite(native) : null;
  return (
    <DashboardPage
      title="Overview"
      actions={<NewJobButton />}
    >
      {overview.isLoading && <LoadingState label="Loading overview" />}
      {overview.error && <ErrorState message={overview.error.message} onRetry={() => overview.refetch()} />}
      {data && (
        <>
          <p className="mb-3 text-[13px] text-tm-os-muted">{overviewDateLine(timeZone)}</p>
          {tiles.length ? (
            <StatBand
              items={tiles.map(({ label, value, sub, subTone }) => ({
                label,
                value,
                sub: subTone === "warning" && label === "Owed to you"
                  ? <span className={WARN_SUB}>{sub}</span>
                  : subTone
                    ? <span className={REVENUE_SUB_TONE[subTone]}>{sub}</span>
                    : sub,
              }))}
            />
          ) : null}
          <div className={`${tiles.length ? "mt-4 " : ""}grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_420px]`}>
            <div className="flex min-w-0 flex-col gap-4">
              <Group aria-label="Today">
                <GroupHeader actions={<ButtonLink href="/dashboard/schedule" size="sm" variant="secondary">Week view</ButtonLink>}>
                  Today
                </GroupHeader>
                {overviewToday(data, timeZone).map((job) => (
                  <GroupRow key={job.id}>
                    <span className="w-16 shrink-0 text-tm-os-muted tabular-nums">{job.time}</span>
                    <span className="min-w-0 flex-1 break-words font-medium">
                      {job.work}{job.suburb && <span className="font-normal text-tm-os-muted"> · {job.suburb}</span>}
                    </span>
                    <span className="hidden w-16 shrink-0 text-tm-os-muted sm:block">{job.person}</span>
                    <span className="flex shrink-0 justify-end sm:w-[132px]">
                      <Tag tone={job.tone}>{job.status}</Tag>
                    </span>
                  </GroupRow>
                ))}
                {!data.today.length && <GroupRow><span className="text-tm-os-muted">No jobs today.</span></GroupRow>}
              </Group>
              {website && website.length ? (
                <Group aria-label="Your website">
                  <GroupHeader
                    actions={
                      <>
                        <ButtonLink href={editorHref} size="sm" variant="secondary">Edit site</ButtonLink>
                        <ButtonLink href="/dashboard/traffic" size="sm" variant="secondary">Traffic</ButtonLink>
                      </>
                    }
                  >
                    Your website
                  </GroupHeader>
                  {website.map((stat) => (
                    <GroupRow key={stat.label}>
                      <span className="min-w-0 flex-1 truncate text-tm-os-muted">{stat.label}</span>
                      <span className="shrink-0 font-medium tabular-nums">{stat.value}</span>
                    </GroupRow>
                  ))}
                </Group>
              ) : null}
            </div>
            <div className="flex min-w-0 flex-col gap-4">
              <Group aria-label="Needs you">
                <GroupHeader actions={data.needsAttention.length ? <Tag tone="danger" dot={false}>{data.needsAttention.length}</Tag> : null}>Needs you</GroupHeader>
                {overviewTasks(data).map((task) => (
                  <GroupRow key={task.id} className="min-h-[52px]!">
                    <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-[7px] ${CHIP[task.chip]}`}>
                      <Icon name={task.icon} size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{task.title}</span>
                      {task.detail ? <span className="mt-px block wrap-anywhere text-[12px] text-tm-os-muted">{task.detail}</span> : null}
                    </span>
                    <ButtonLink href={task.href} size="sm" variant="secondary" aria-label={`${task.action}: ${task.title}`}>
                      {task.action}
                    </ButtonLink>
                  </GroupRow>
                ))}
                {!data.needsAttention.length && <GroupRow><span className="text-tm-os-muted">Nothing needs you right now.</span></GroupRow>}
              </Group>
              {data.money ? (
              <Group aria-label="Recent payments">
                <GroupHeader actions={<ButtonLink href="/dashboard/payments" size="sm" variant="secondary">All payments</ButtonLink>}>
                  Recent payments
                </GroupHeader>
                {overviewPayments(data).map((payment) => (
                  <GroupRow key={payment.id} href={`/dashboard/payments?invoice=${encodeURIComponent(payment.id)}`}>
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-medium">{payment.name}</span>
                      {payment.meta ? <span className="text-tm-os-muted"> · {payment.meta}</span> : null}
                    </span>
                    <span className="shrink-0 font-medium tabular-nums">{payment.amount}</span>
                    <span className="w-14 shrink-0 text-right text-tm-os-muted">{payment.when}</span>
                  </GroupRow>
                ))}
                {!data.recentPayments.length && <GroupRow><span className="text-tm-os-muted">No recent payments.</span></GroupRow>}
              </Group>
              ) : null}
            </div>
          </div>
        </>
      )}
    </DashboardPage>
  );
}
