"use client";

import { useEffect, useRef, useState } from "react";
import { createEnquiryBodySchema, type CustomerCandidate } from "@tradiemate/contracts/panel";
import { Icon, StatusDot, cn, focusRing, type StatusTone } from "@tradiemate/ui";
import { Avatar } from "../../../components/ui/avatar";
import { Tag } from "../../../components/ui/badge";
import { Button, ButtonLink } from "../../../components/ui/button";
import { DashCard, Group } from "../../../components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogTitle } from "../../../components/ui/dialog";
import { DashField } from "../../../components/ui/field";
import { NativeSelect } from "../../../components/ui/native-select";
import { Textarea } from "../../../components/ui/textarea";
import { ConfirmDialog } from "../../../components/confirm";
import { EntryField, FormDialog, fieldIssues, useIntentKey, type FormIssues } from "../../../components/form-dialog";
import { LoadMore } from "../../../components/load-more";
import { EmptyState, ErrorState, LoadingState } from "../../../components/states";
import {
  useAcceptEnquiry,
  useCloseEnquiry,
  useCreateEnquiry,
  useEnquiries,
  useEnquiry,
  useIntakeLink,
  useQuoteEnquiry,
  useReplyEnquiry,
  useRevokeIntakeLink,
  useRotateIntakeLink,
} from "../../../lib/queries/website";
import { toEnquiryRow, type EnquiryRow } from "../../../lib/adapters/website";
import { PanelApiError } from "../../../lib/api";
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
  { label: "Closed", status: "closed" },
];
const TONE: Record<EnquiryRow["statusTone"], StatusTone> = {
  positive: "positive", neutral: "neutral", warning: "warning", danger: "danger",
};
const CLOSE_REASONS: Array<{ value: "no_reply" | "not_interested" | "lost" | "duplicate" | "spam" | "other"; label: string }> = [
  { value: "no_reply", label: "Customer didn’t reply" },
  { value: "not_interested", label: "Customer not going ahead" },
  { value: "lost", label: "Went with another tradie" },
  { value: "duplicate", label: "Duplicate enquiry" },
  { value: "spam", label: "Spam" },
  { value: "other", label: "Other" },
];

function FilterChip({ children, selected, onSelect }: { children: string; selected: boolean; onSelect: () => void }) {
  return (
    <Button unstyled
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      data-on={selected}
      className={cn(
        "tm-chip inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors",
        selected ? "bg-tm-ink text-white" : "bg-tm-fill-button text-tm-ink hover:bg-tm-hairline",
        focusRing,
      )}
    >
      {children}
    </Button>
  );
}

function readCandidates(error: unknown): CustomerCandidate[] {
  if (!(error instanceof PanelApiError)) return []
  const details = error.details as { code?: string; candidates?: unknown } | undefined
  if (error.code !== "CONFLICT" || details?.code !== "CUSTOMER_AMBIGUOUS" || !Array.isArray(details.candidates)) {
    return []
  }
  return details.candidates.filter(
    (c): c is CustomerCandidate =>
      !!c && typeof c === "object" && typeof (c as CustomerCandidate).id === "string" && typeof (c as CustomerCandidate).name === "string",
  )
}

function NewEnquiryDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const create = useCreateEnquiry();
  const keyFor = useIntentKey();
  const [issues, setIssues] = useState<FormIssues>();

  function submit(formData: FormData) {
    const raw = {
      name: String(formData.get("name") ?? "").trim(),
      phone: String(formData.get("phone") ?? "").trim(),
      email: String(formData.get("email") ?? "").trim() || undefined,
      suburb: String(formData.get("suburb") ?? "").trim() || undefined,
      address: String(formData.get("address") ?? "").trim() || undefined,
      kind: String(formData.get("kind") ?? "quote") as "quote" | "booking",
      message: String(formData.get("message") ?? "").trim(),
    };
    const parsed = createEnquiryBodySchema.safeParse(raw);
    if (!parsed.success) {
      setIssues(fieldIssues(parsed.error));
      return;
    }
    setIssues(undefined);
    create.mutate(
      { body: parsed.data, key: keyFor(parsed.data) },
      {
        onSuccess: (created) => {
          onCreated(created.id);
          onClose();
        },
      },
    );
  }

  return (
    <FormDialog
      title="New enquiry"
      submitLabel="Save enquiry"
      pending={create.isPending}
      error={create.error?.message}
      issues={issues}
      onCancel={onClose}
      onSubmit={submit}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <EntryField label="Customer name" name="name" required autoComplete="name" error={issues?.name} />
        <EntryField label="Phone number" name="phone" type="tel" maxLength={20} required autoComplete="tel"
          hint="Up to 20 characters" error={issues?.phone} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <EntryField label="Suburb (optional)" name="suburb" error={issues?.suburb} />
        <DashField label="Request type">
          {(ids) => (
            <NativeSelect {...ids} name="kind" defaultValue="quote" className="min-h-11!">
              <option value="quote">Quote request</option>
              <option value="booking">Booking request</option>
            </NativeSelect>
          )}
        </DashField>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <EntryField label="Street address (optional)" name="address" error={issues?.address} />
        <EntryField label="Email (optional)" name="email" type="email" error={issues?.email} />
      </div>
      <DashField label="Job details" describedBy={issues?.message ? "new-enq-msg-err" : undefined}>
        {(ids) => (
          <>
            <Textarea {...ids} name="message" rows={3} required aria-invalid={!!issues?.message}
              placeholder="What does the customer need done?" />
            {issues?.message && <p id="new-enq-msg-err" className="mt-1 text-[13px] text-tm-danger-text">{issues.message}</p>}
          </>
        )}
      </DashField>
    </FormDialog>
  );
}

function IntakeLinkDialog({ onClose }: { onClose: () => void }) {
  const link = useIntakeLink(true);
  const rotate = useRotateIntakeLink();
  const revoke = useRevokeIntakeLink();
  const [copied, setCopied] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"rotate" | "revoke" | null>(null);

  async function copyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 3000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-lg shadow-lg">
        <DialogTitle className="px-5 pt-5 text-lg!">Shareable TradieKite request link</DialogTitle>
        <div className="space-y-4 p-5 text-[14px] leading-5">
          <p className="text-tm-os-muted">
            Share this link in SMS replies, quotes, or social profiles so customers can send requests straight to your Inbox—no website needed.
          </p>
          {link.isLoading && <LoadingState label="Loading request link" rows={2} />}
          {link.error && <ErrorState message={link.error.message} onRetry={() => link.refetch()} />}
          {link.data && (
            <>
              {link.data.enabled && link.data.url ? (
                <div className="space-y-3 rounded-lg border border-tm-os-line bg-tm-fill-soft p-3.5">
                  <p className="text-[12px] font-semibold uppercase tracking-wide text-tm-cta">Active · Version {link.data.version}</p>
                  <p className="break-all font-mono text-[13px] text-tm-ink">{link.data.url}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" className="min-h-11!" onClick={() => { void copyUrl(link.data.url!); }}>
                      {copied ? "Link copied" : "Copy link"}
                    </Button>
                    <Button size="sm" variant="secondary" className="min-h-11!" disabled={rotate.isPending || revoke.isPending}
                      onClick={() => setConfirmAction("rotate")}>
                      Rotate link
                    </Button>
                    <Button size="sm" variant="secondary" className="min-h-11!" disabled={rotate.isPending || revoke.isPending}
                      onClick={() => setConfirmAction("revoke")}>
                      Disable link
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 rounded-lg border border-tm-os-line p-3.5">
                  <p className="font-medium text-tm-ink">Request link is turned off</p>
                  <p className="text-tm-os-muted">
                    Turn on your link to accept customer job requests directly into your Enquiries inbox.
                  </p>
                  <Button size="sm" className="min-h-11!" disabled={rotate.isPending}
                    onClick={() => rotate.mutate(crypto.randomUUID())}>
                    {rotate.isPending ? "Enabling…" : "Enable request link"}
                  </Button>
                </div>
              )}
              <div role="status" aria-live="polite" className="sr-only">
                {copied ? "Request link copied to clipboard." : ""}
              </div>
              {confirmAction === "rotate" && (
                <div role="region" aria-label="Confirm rotate link" className="space-y-2.5 rounded-lg border border-tm-warn-text/30 bg-tm-warn-tint p-3">
                  <p className="text-[13px] text-tm-warn-text">
                    Rotating creates a new link and immediately stops the previous link from accepting requests.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" className="min-h-11!" disabled={rotate.isPending}
                      onClick={() => rotate.mutate(crypto.randomUUID(), { onSuccess: () => setConfirmAction(null) })}>
                      {rotate.isPending ? "Rotating…" : "Confirm rotate"}
                    </Button>
                    <Button size="sm" variant="secondary" className="min-h-11!" onClick={() => setConfirmAction(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
              {confirmAction === "revoke" && (
                <div role="region" aria-label="Confirm disable link" className="space-y-2.5 rounded-lg border border-tm-danger-text/30 bg-tm-danger-tint p-3">
                  <p className="text-[13px] text-tm-danger-text">
                    Disabling immediately revokes the current link. Existing enquiries stay in your inbox.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" className="min-h-11!" disabled={revoke.isPending}
                      onClick={() => revoke.mutate(crypto.randomUUID(), { onSuccess: () => setConfirmAction(null) })}>
                      {revoke.isPending ? "Disabling…" : "Confirm disable"}
                    </Button>
                    <Button size="sm" variant="secondary" className="min-h-11!" onClick={() => setConfirmAction(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
              {(rotate.error || revoke.error) && (
                <p role="alert" className="text-[13px] text-tm-danger-text">
                  {(rotate.error ?? revoke.error)?.message}
                </p>
              )}
            </>
          )}
        </div>
        <DialogFooter className="border-t border-tm-os-line p-4">
          <Button type="button" variant="secondary" className="min-h-11!" onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EnquiryInbox() {
  const { role, timezone } = usePanelSession();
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
  const reply = useReplyEnquiry();
  const quote = useQuoteEnquiry();
  const close = useCloseEnquiry();

  const [newOpen, setNewOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [intent, setIntent] = useState<{ id: string; name: string; key: string } | null>(null);
  const [candidates, setCandidates] = useState<CustomerCandidate[]>([]);
  const [customerChoice, setCustomerChoice] = useState<string>("new");
  const [booked, setBooked] = useState<{ enquiryId: string; jobId: string } | null>(null);
  const [quoted, setQuoted] = useState<{ enquiryId: string; quoteId?: string } | null>(null);
  const confirmationLink = useRef<HTMLAnchorElement>(null);

  const current = detail.data?.id === selected?.id && !detail.error ? detail.data : undefined;
  const acceptedJobId = booked?.enquiryId === selected?.id ? booked?.jobId : current?.jobId;
  const linkedQuoteId = quoted?.enquiryId === selected?.id ? quoted?.quoteId : current?.quoteId;
  const isClosed = selected?.status === "closed" || selected?.status === "spam" || current?.status === "closed" || current?.status === "spam";

  function setStatusFilter(label: string) {
    setFilter(label);
    setSelection(null);
    setBooked(null);
    setQuoted(null);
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

  function submitAccept() {
    if (!intent) return;
    const resolvingConflict = candidates.length > 0;
    const opts = resolvingConflict
      ? (customerChoice === "new" ? { createNewCustomer: true } : { customerId: customerChoice })
      : undefined;
    const key = resolvingConflict ? crypto.randomUUID() : intent.key;
    accept.mutate(
      { id: intent.id, key, opts },
      {
        onSuccess: ({ jobId }) => {
          setBooked({ enquiryId: intent.id, jobId });
          setIntent(null);
          setCandidates([]);
          setStatusNotice(null);
        },
        onError: (err) => {
          const found = readCandidates(err);
          if (found.length > 0) {
            setCandidates(found);
            setCustomerChoice(found[0].id);
          }
        },
      },
    );
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5 [&_button]:text-[13px]!" role="group" aria-label="Enquiry status">
          {FILTERS.map(({ label }) => (
            <FilterChip key={label} selected={filter === label} onSelect={() => setStatusFilter(label)}>{label}</FilterChip>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {role === "owner" && (
            <Button variant="secondary" size="sm" className="min-h-11!" onClick={() => setLinkOpen(true)}>
              Share request link
            </Button>
          )}
          <Button size="sm" className="min-h-11!" onClick={() => setNewOpen(true)}>
            New enquiry
          </Button>
        </div>
      </div>

      <div role="status" aria-live="polite">
        {booked && (
          <p className="mb-3 text-tm-cta">
            Enquiry booked.{" "}
            <a ref={confirmationLink} className={cn("inline-flex min-h-11 items-center underline", focusRing)}
              href={`/dashboard/schedule#job-${booked.jobId}`}>View booked job</a>
          </p>
        )}
        {statusNotice && <p className="mb-3 text-tm-cta">{statusNotice}</p>}
      </div>

      <div className={cn("grid items-start gap-4", selected && "lg:grid-cols-[minmax(0,42%)_minmax(0,1fr)]")}>
        <div ref={list} hidden={detailOnly} tabIndex={-1} className="min-w-0 scroll-mt-32 space-y-3">
          <h2 className="sr-only">Enquiries list</h2>
          {enquiries.isLoading && <LoadingState label="Loading enquiries" />}
          {enquiries.error && <ErrorState message={enquiries.error.message} onRetry={() => enquiries.refetch()} />}
          {enquiries.data && !enquiries.error && !rows.length && (
            status ? (
              <EmptyState title={`No ${status} enquiries`}
                action={<Button variant="secondary" onClick={() => {
                  setStatusFilter("All");
                  list.current?.querySelector("button")?.focus();
                }}>Show all enquiries</Button>}
              />
            ) : (
              <EmptyState
                title="No enquiries yet"
                message="Requests from your TradieKite link, phone calls, and manual entries appear here."
                action={<Button onClick={() => setNewOpen(true)}>Add first enquiry</Button>}
              />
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
                        <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px]">
                          <StatusDot tone={TONE[item.statusTone]} />
                          <span>{item.statusLabel} · {item.kindLabel}</span>
                          {item.suburb ? <span className="text-tm-muted">· {item.suburb}</span> : null}
                          <span className="text-tm-muted">· {item.channelLabel}</span>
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
                  {(current?.address || current?.suburb) && (
                    <p className="mt-1 text-[13px] text-tm-os-muted">
                      {[current.address, current.suburb].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Tag tone="neutral">{selected.channelLabel}</Tag>
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-medium">
                    <StatusDot tone={TONE[selected.statusTone]} />
                    {acceptedJobId ? "Booked" : selected.statusLabel}
                  </span>
                </div>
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
                {linkedQuoteId && (
                  <p className="text-[14px]">
                    <ButtonLink variant="secondary" size="sm" className="min-h-11!" href={`/dashboard/quotes?quote=${encodeURIComponent(linkedQuoteId)}`}>
                      Open linked quote draft
                    </ButtonLink>
                  </p>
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
                    setCandidates([]);
                    setIntent({ id: selected.id, name: selected.name, key: crypto.randomUUID() });
                  }}>Add to my jobs</Button>
                  <Button size="sm" variant="secondary" className="min-h-11! text-[14px]!" onClick={() => {
                    reply.reset();
                    setReplyOpen(true);
                  }}>Reply by SMS</Button>
                  <Button size="sm" variant="secondary" className="min-h-11! text-[14px]!" disabled={quote.isPending} onClick={() => {
                    quote.mutate(
                      { id: selected.id, key: crypto.randomUUID() },
                      {
                        onSuccess: (res) => {
                          setQuoted({ enquiryId: selected.id, quoteId: res.quoteId });
                          setStatusNotice(res.quoteId ? "Quote draft created from enquiry." : "Enquiry marked as quoted.");
                        },
                      },
                    );
                  }}>{quote.isPending ? "Creating quote…" : "Create quote"}</Button>
                  {!isClosed && (
                    <Button size="sm" variant="secondary" className="min-h-11! text-[14px]!" onClick={() => {
                      close.reset();
                      setCloseOpen(true);
                    }}>Close</Button>
                  )}
                </div>
              ) : null}
              {quote.error && <p role="alert" className="mt-3 text-[13px] text-tm-danger-text">{quote.error.message}</p>}
            </DashCard>
          </div>
        ) : null}
      </div>

      {newOpen && (
        <NewEnquiryDialog
          onClose={() => setNewOpen(false)}
          onCreated={(id) => {
            setSelection(id);
            setStatusNotice("Enquiry saved to your inbox.");
          }}
        />
      )}

      {linkOpen && <IntakeLinkDialog onClose={() => setLinkOpen(false)} />}

      {replyOpen && current && (
        <FormDialog
          title={`Reply to ${selected?.name ?? "customer"}`}
          submitLabel="Send SMS"
          pending={reply.isPending}
          error={reply.error?.message}
          onCancel={() => setReplyOpen(false)}
          onSubmit={(formData) => {
            const text = String(formData.get("text") ?? "").trim();
            if (!text) return;
            reply.mutate(
              { id: current.id, text, key: crypto.randomUUID() },
              {
                onSuccess: () => {
                  setReplyOpen(false);
                  setStatusNotice(`Reply sent to ${selected?.name ?? "customer"}.`);
                },
              },
            );
          }}
        >
          <DashField label={`SMS to ${current.phone ?? "customer"}`} hint="Up to 480 characters">
            {(ids) => <Textarea {...ids} name="text" rows={4} maxLength={480} required placeholder="Hi, thanks for reaching out…" />}
          </DashField>
        </FormDialog>
      )}

      {closeOpen && current && (
        <FormDialog
          title="Close enquiry"
          submitLabel="Close enquiry"
          pending={close.isPending}
          error={close.error?.message}
          onCancel={() => setCloseOpen(false)}
          onSubmit={(formData) => {
            const reason = String(formData.get("reason") ?? "no_reply") as
              | "no_reply" | "not_interested" | "lost" | "duplicate" | "spam" | "other";
            close.mutate(
              { id: current.id, reason },
              {
                onSuccess: () => {
                  setCloseOpen(false);
                  setStatusNotice("Enquiry closed.");
                },
              },
            );
          }}
        >
          <DashField label="Reason">
            {(ids) => (
              <NativeSelect {...ids} name="reason" defaultValue="no_reply" className="min-h-11!">
                {CLOSE_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </NativeSelect>
            )}
          </DashField>
        </FormDialog>
      )}

      <ConfirmDialog
        open={!!intent}
        title={candidates.length > 0 ? "Choose matching customer" : "Add this enquiry to your jobs?"}
        confirmLabel={candidates.length > 0 ? "Confirm & add job" : "Add job"}
        pending={accept.isPending}
        onCancel={() => {
          setIntent(null);
          setCandidates([]);
        }}
        onConfirm={submitAccept}
      >
        {candidates.length > 0 ? (
          <div className="space-y-3">
            <p>
              Another customer record uses this phone number. Select which customer to link, or create a new customer for{" "}
              <strong>{intent?.name}</strong>:
            </p>
            <fieldset className="space-y-2">
              <legend className="sr-only">Customer selection</legend>
              {candidates.map((c) => (
                <label key={c.id} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-tm-os-line px-3 py-2">
                  <input type="radio" name="customerChoice" value={c.id}
                    checked={customerChoice === c.id} onChange={() => setCustomerChoice(c.id)} />
                  <span>
                    <strong className="font-medium">{c.name}</strong> · {c.phone}
                    {c.suburb ? ` · ${c.suburb}` : ""}
                  </span>
                </label>
              ))}
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-tm-os-line px-3 py-2">
                <input type="radio" name="customerChoice" value="new"
                  checked={customerChoice === "new"} onChange={() => setCustomerChoice("new")} />
                <span>Create a new customer record for {intent?.name}</span>
              </label>
            </fieldset>
          </div>
        ) : (
          <>Create an unscheduled job for {intent?.name} and mark the enquiry as booked.</>
        )}
        {accept.error && candidates.length === 0 && (
          <p role="alert" className="mt-3 text-tm-danger-text">{accept.error.message}</p>
        )}
      </ConfirmDialog>
    </>
  );
}
