"use client";

import { Avatar } from "../../../components/ui/avatar";
import { Button } from "../../../components/ui/button";
import { DashCard, Group } from "../../../components/ui/card";
import { useEffect, useRef, useState } from "react";
import { Icon, StatusDot, cn, focusRing, type StatusTone } from "@tradiemate/ui";
import { useAcceptEnquiry, useEnquiries, useEnquiry } from "../../../lib/queries/website";
import { toEnquiryRow, type EnquiryRow } from "../../../lib/adapters/website";
import { EmptyState, ErrorState, LoadingState } from "../../../components/states";
import { ConfirmDialog } from "../../../components/confirm";
import { LoadMore } from "../../../components/load-more";
import { usePanelSession } from "../../panel-session";
import { useMediaQuery } from "../../../lib/use-media-query";
import { formatDateTime } from "../../../lib/format";

// UI label -> API status value. "All" sends no status filter.
const FILTERS: { label: string; status?: string }[] = [
  { label: "All" },
  { label: "New", status: "new" },
  { label: "Replied", status: "replied" },
  { label: "Quoted", status: "quoted" },
  { label: "Booked", status: "booked" },
];
const TONE: Record<EnquiryRow["statusTone"], StatusTone> = {
  positive: "positive", neutral: "neutral", warning: "warning", danger: "danger",
};

/** Chip without a count — enquiry status totals are not returned by the API (ADR-0045). */
function FilterChip({ children, selected, onSelect }: { children: string; selected: boolean; onSelect: () => void }) {
  return (
    <Button unstyled
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      data-on={selected}
      className={cn(
        "tm-chip inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-[13px] font-medium whitespace-nowrap transition-colors",
        selected ? "bg-tm-ink text-white" : "bg-tm-fill-button text-tm-ink hover:bg-tm-hairline",
        focusRing,
      )}
    >
      {children}
    </Button>
  );
}

export function EnquiryInbox() {
  const { timezone } = usePanelSession();
  const [filter, setFilter] = useState("All");
  const status = FILTERS.find((f) => f.label === filter)?.status;
  const enquiries = useEnquiries(status);
  const rows = enquiries.items.map(toEnquiryRow);
  const [selection, setSelection] = useState<string | null>(null);
  const stacked = useMediaQuery("(width < 64rem)");
  const selected = rows.find((r) => r.id === selection) ?? (stacked ? undefined : rows[0]);
  const detailOnly = stacked && !!selected;
  const list = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);
  const detail = useEnquiry(selected?.id);
  const accept = useAcceptEnquiry();
  const [intent, setIntent] = useState<{ id: string; name: string; key: string } | null>(null);
  const [booked, setBooked] = useState<{ enquiryId: string; jobId: string } | null>(null);
  const confirmationLink = useRef<HTMLAnchorElement>(null);
  const current = detail.data?.id === selected?.id && !detail.error ? detail.data : undefined;
  const acceptedJobId = booked?.enquiryId === selected?.id ? booked?.jobId : current?.jobId;

  function setStatus(label: string) {
    setFilter(label);
    setSelection(null);
    setBooked(null);
  }

  function backToList() {
    setSelection(null);
    requestAnimationFrame(() => {
      const target = opener.current?.isConnected ? opener.current : list.current;
      target?.focus();
    });
  }

  useEffect(() => {
    if (moveFocus.current && heading.current) {
      heading.current.focus();
      moveFocus.current = false;
    }
  }, [selection]);

  useEffect(() => {
    if (booked) confirmationLink.current?.focus();
  }, [booked]);

  return (
    <>
      <div role="status" aria-live="polite">
        {booked && (
          <p className="mb-3 text-tm-cta">
            Enquiry booked.{" "}
            <a ref={confirmationLink} className={cn("inline-flex min-h-11 items-center underline", focusRing)}
              href={`/dashboard/schedule#job-${booked.jobId}`}>View booked job</a>
          </p>
        )}
      </div>
      <div className={cn("grid items-start gap-4", selected && "lg:grid-cols-[minmax(0,42%)_minmax(0,1fr)]")}>
        <div ref={list} hidden={detailOnly} tabIndex={-1} className="min-w-0 scroll-mt-32 space-y-3">
          <h2 className="sr-only">Website requests</h2>
          <div className="flex flex-wrap gap-1.5 [&_button]:text-[13px]!" role="group" aria-label="Enquiry status">
            {FILTERS.map(({ label }) => (
              <FilterChip key={label} selected={filter === label} onSelect={() => setStatus(label)}>{label}</FilterChip>
            ))}
          </div>
          {enquiries.isLoading && <LoadingState label="Loading enquiries" />}
          {enquiries.error && <ErrorState message={enquiries.error.message} onRetry={() => enquiries.refetch()} />}
          {enquiries.data && !enquiries.error && !rows.length && (
            status ? (
              <EmptyState title={`No ${status} enquiries`}
                action={<Button variant="secondary" onClick={() => {
                  setStatus("All");
                  list.current?.querySelector("button")?.focus();
                }}>Show all enquiries</Button>}
              />
            ) : (
              <EmptyState title="No enquiries yet" message="Booking and quote requests from your website will appear here." />
            )
          )}
          {rows.length > 0 && (
            <Group as="div">
              <ul aria-label="Enquiries" className="divide-y divide-tm-os-row-line">
                {rows.map((item) => (
                  <li key={item.id}>
                    <Button unstyled type="button" aria-pressed={item.id === selected?.id}
                      onClick={(event) => {
                        opener.current = event.currentTarget;
                        moveFocus.current = item.id !== selection;
                        if (!moveFocus.current) heading.current?.focus();
                        setSelection(item.id);
                      }}
                      className={cn("flex w-full gap-3 px-3.5 py-3 text-left hover:bg-tm-os-row-hover focus-visible:-outline-offset-2!",
                        item.id === selected?.id && "bg-tm-os-row-on shadow-[inset_3px_0_0_var(--tm-cta)]", focusRing)}>
                      <Avatar name={item.name} tone="soft" size={28} />
                      <span className="grid min-w-0 flex-1 gap-1">
                        <span className="flex flex-wrap justify-between gap-x-2 text-[13px]">
                          <span className={cn("wrap-anywhere text-[15px] leading-5", item.status === "new" ? "font-semibold" : "font-medium")}>{item.name}</span>
                          <span className="whitespace-nowrap text-tm-muted">{item.received}</span>
                        </span>
                        {item.preview ? <span className="line-clamp-2 wrap-anywhere text-[14px] leading-5">{item.preview}</span> : null}
                        <span className="flex items-center gap-1.5 text-[13px]">
                          <StatusDot tone={TONE[item.statusTone]} />
                          {item.statusLabel} · {item.kindLabel}
                        </span>
                      </span>
                    </Button>
                  </li>
                ))}
              </ul>
            </Group>
          )}
          {enquiries.data && !!rows.length ? (
            <LoadMore loaded={rows.length} noun="enquiries" singular="enquiry" hasMore={!!enquiries.hasNextPage}
              loading={enquiries.isFetchingNextPage} onLoadMore={() => { void enquiries.fetchNextPage(); }} />
          ) : null}
        </div>
        {selected ? (
          <div className="min-w-0 space-y-3">
            {detailOnly && (
              <Button icon="chevronLeft" variant="secondary" onClick={backToList}>Back to enquiries</Button>
            )}
            <DashCard className="wrap-anywhere">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 ref={heading} tabIndex={-1} className={cn("scroll-mt-32 text-[16px]! font-semibold", focusRing)}>{selected.name}</h2>
                  {current?.phone && <p className="mt-1 text-[14px]">{current.phone}</p>}
                  {current?.email && <p className="mt-1 text-[14px]">{current.email}</p>}
                </div>
                <span className="inline-flex items-center gap-1.5 text-[13px] font-medium">
                  <StatusDot tone={TONE[selected.statusTone]} />
                  {acceptedJobId ? "Booked" : selected.statusLabel}
                </span>
              </div>
              <div className="mt-4 space-y-2 border-t border-tm-os-row-line pt-4">
                <p className="text-[13px] text-tm-os-muted">{selected.kindLabel}
                  {current && ` · ${formatDateTime(current.createdAt, timezone ?? undefined)}`}
                </p>
                {detail.isLoading ? <LoadingState label="Loading enquiry" rows={2} /> : null}
                {detail.error ? <ErrorState message={detail.error.message} onRetry={() => detail.refetch()} /> : null}
                {detail.data && !detail.error && !current && (
                  <ErrorState message="Couldn’t open this enquiry. Select it again or retry." onRetry={() => detail.refetch()} />
                )}
                {current?.name && current.message && <p className="max-w-prose whitespace-pre-line text-[15px] leading-6">{current.message}</p>}
                {current?.name && current.preferredTime && <p>Preferred time · {formatDateTime(current.preferredTime, timezone ?? undefined)}</p>}
                {current?.name && current.photoCount > 0 && (
                  <p className="text-tm-muted">{current.photoCount} {current.photoCount === 1 ? "photo" : "photos"} attached</p>
                )}
              </div>
              {selected.status === "booked" || current?.status === "booked" || acceptedJobId ? (
                <p className="mt-5 flex items-center gap-2 text-[14px] font-medium text-tm-cta">
                  <Icon name="check" size={16} />
                  Job created
                </p>
              ) : current && !current.name ? (
                <p className="mt-4 text-tm-muted">Contact details have been removed. You can’t book this enquiry.</p>
              ) : current ? (
                <div className="mt-[22px] flex flex-wrap gap-2.5">
                  <Button size="sm" className="min-h-12! text-[14px]!" onClick={() => {
                    accept.reset();
                    setIntent({ id: selected.id, name: selected.name, key: crypto.randomUUID() });
                  }}>Add to my jobs</Button>
                </div>
              ) : null}
            </DashCard>
          </div>
        ) : null}
      </div>
      <ConfirmDialog
        open={!!intent}
        title="Add this enquiry to your jobs?"
        confirmLabel="Add job"
        pending={accept.isPending}
        onCancel={() => setIntent(null)}
        onConfirm={() => {
          if (!intent) return;
          accept.mutate(intent, {
            onSuccess: ({ jobId }) => {
              setBooked({ enquiryId: intent.id, jobId });
              setIntent(null);
            },
          });
        }}
      >
        Create a job for {intent?.name} and mark the enquiry as booked.
        {accept.error && <p role="alert" className="mt-3 text-tm-danger-text">{accept.error.message}</p>}
      </ConfirmDialog>
    </>
  );
}
