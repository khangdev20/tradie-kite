"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, Link2, Plus } from "lucide-react";
import { createEnquiryBodySchema, type CustomerCandidate } from "@tradiemate/contracts/panel";
import { cn } from "../../../lib/utils";
import { LinkButton } from "../../../components/action-button";
import { ConfirmDialog } from "../../../components/confirm";
import { useEnquiryPhotos } from "../../../components/enquiry-photos";
import { MissedCalls } from "./MissedCalls";
import { TextField, TextareaField } from "../../../components/form-controls";
import { EntryField, FormDialog, fieldIssues, useIntentKey, type FormIssues } from "../../../components/form-dialog";
import { LoadMore } from "../../../components/load-more";
import { EmptyState, ErrorState, LoadingState } from "../../../components/states";
import { StatusBadge, type StatusTone } from "../../../components/status-badge";
import { Alert, AlertDescription } from "../../../components/ui/alert";
import { Avatar, AvatarFallback } from "../../../components/ui/avatar";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardContent, CardHeader } from "../../../components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { Label } from "../../../components/ui/label";
import { NativeSelect, NativeSelectOption } from "../../../components/ui/native-select";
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
import { JobScheduleLink } from "../../../components/job-schedule-link";
import { appointmentLabel, toEnquiryRow, type EnquiryRow } from "../../../lib/adapters/website";
import { PanelApiError } from "../../../lib/api";
import { usePanelSession } from "../../panel-session";
import { useMediaQuery } from "../../../lib/use-media-query";
import { formatDateTime } from "../../../lib/format";

const FILTERS: { label: string; status?: string }[] = [
  { label: "All" },
  { label: "New", status: "new" },
  { label: "Replied", status: "replied" },
  { label: "Quoted", status: "quoted" },
  { label: "Job created", status: "booked" },
  { label: "Closed", status: "closed" },
];

const TONE: Record<EnquiryRow["statusTone"], StatusTone> = {
  positive: "positive",
  neutral: "neutral",
  warning: "warning",
  danger: "danger",
};

const CLOSE_REASONS: Array<{ value: "no_reply" | "not_interested" | "lost" | "duplicate" | "spam" | "other"; label: string }> = [
  { value: "no_reply", label: "Customer didn’t reply" },
  { value: "not_interested", label: "Customer not going ahead" },
  { value: "lost", label: "Went with another tradie" },
  { value: "duplicate", label: "Duplicate enquiry" },
  { value: "spam", label: "Spam" },
  { value: "other", label: "Other" },
];

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() ?? "").join("") || "?";
}

function readCandidates(error: unknown): CustomerCandidate[] {
  if (!(error instanceof PanelApiError)) return [];
  const details = error.details as { code?: string; candidates?: unknown } | undefined;
  if (error.code !== "CONFLICT" || details?.code !== "CUSTOMER_AMBIGUOUS" || !Array.isArray(details.candidates)) {
    return [];
  }
  return details.candidates.filter(
    (c): c is CustomerCandidate =>
      !!c && typeof c === "object" && typeof (c as CustomerCandidate).id === "string" && typeof (c as CustomerCandidate).name === "string",
  );
}

function NewEnquiryDialog({ photosEnabled, onClose, onCreated }: { photosEnabled: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const attachments = useEnquiryPhotos();
  const create = useCreateEnquiry();
  const keyFor = useIntentKey();
  const [issues, setIssues] = useState<FormIssues>();

  function submit(formData: FormData) {
    const raw = {
      photos: attachments.photos,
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
      disabled={attachments.blocked}
      pending={create.isPending}
      error={create.error?.message}
      issues={issues}
      onCancel={onClose}
      onSubmit={submit}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <EntryField label="Customer name" name="name" required autoComplete="name" error={issues?.name} />
        <EntryField
          label="Phone number"
          name="phone"
          type="tel"
          maxLength={20}
          required
          autoComplete="tel"
          hint="Up to 20 characters"
          error={issues?.phone}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <EntryField label="Suburb (optional)" name="suburb" error={issues?.suburb} />
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="new-enq-kind">Request type</Label>
          <NativeSelect id="new-enq-kind" name="kind" defaultValue="quote" className="w-full">
            <NativeSelectOption value="quote">Quote request</NativeSelectOption>
            <NativeSelectOption value="booking">Booking request</NativeSelectOption>
          </NativeSelect>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <EntryField label="Street address (optional)" name="address" error={issues?.address} />
        <EntryField label="Email (optional)" name="email" type="email" error={issues?.email} />
      </div>
      <TextareaField
        label="Job details"
        name="message"
        rows={3}
        required
        error={issues?.message}
        placeholder="What does the customer need done?"
      />
      {photosEnabled && attachments.field}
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
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Shareable TradieKite request link</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 text-sm">
          <p className="text-muted-foreground">
            Share this link in SMS replies, quotes, or social profiles so customers can send requests straight to your Inbox—no website needed.
          </p>
          {link.isLoading && <LoadingState label="Loading request link" rows={2} />}
          {link.error && <ErrorState message={link.error.message} onRetry={() => link.refetch()} />}
          {link.data && (
            <>
              {link.data.enabled && link.data.url ? (
                <div className="space-y-3 rounded-lg border bg-muted/40 p-4">
                  <div className="flex items-center gap-2">
                    <StatusBadge tone="positive">Active · Version {link.data.version}</StatusBadge>
                  </div>
                  <p className="break-all font-mono text-xs text-foreground">{link.data.url}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" onClick={() => { void copyUrl(link.data.url!); }}>
                      {copied ? "Link copied" : "Copy link"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={rotate.isPending || revoke.isPending}
                      onClick={() => setConfirmAction("rotate")}
                    >
                      Rotate link
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={rotate.isPending || revoke.isPending}
                      onClick={() => setConfirmAction("revoke")}
                    >
                      Disable link
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 rounded-lg border p-4">
                  <p className="font-medium text-foreground">Request link is turned off</p>
                  <p className="text-muted-foreground">
                    Turn on your link to accept customer job requests directly into your Enquiries inbox.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    disabled={rotate.isPending}
                    onClick={() => rotate.mutate(crypto.randomUUID())}
                  >
                    {rotate.isPending ? "Enabling…" : "Enable request link"}
                  </Button>
                </div>
              )}
              <div role="status" aria-live="polite" className="sr-only">
                {copied ? "Request link copied to clipboard." : ""}
              </div>
              {confirmAction === "rotate" && (
                <div role="region" aria-label="Confirm rotate link" className="space-y-3 rounded-lg border border-warning/25 bg-warning-container p-3.5">
                  <p className="text-xs text-warning-container-foreground">
                    Rotating creates a new link and immediately stops the previous link from accepting requests.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={rotate.isPending}
                      onClick={() => rotate.mutate(crypto.randomUUID(), { onSuccess: () => setConfirmAction(null) })}
                    >
                      {rotate.isPending ? "Rotating…" : "Confirm rotate"}
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setConfirmAction(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
              {confirmAction === "revoke" && (
                <div role="region" aria-label="Confirm disable link" className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3.5">
                  <p className="text-xs text-destructive">
                    Disabling immediately revokes the current link. Existing enquiries stay in your inbox.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={revoke.isPending}
                      onClick={() => revoke.mutate(crypto.randomUUID(), { onSuccess: () => setConfirmAction(null) })}
                    >
                      {revoke.isPending ? "Disabling…" : "Confirm disable"}
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setConfirmAction(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
              {(rotate.error || revoke.error) && (
                <Alert variant="destructive">
                  <AlertDescription>{(rotate.error ?? revoke.error)?.message}</AlertDescription>
                </Alert>
              )}
            </>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Done</Button>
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
  const [intent, setIntent] = useState<{ id: string; name: string; key: string; quote?: boolean } | null>(null);
  const [amount, setAmount] = useState("");
  const amountCents = /^\d{1,7}(?:\.\d{1,2})?$/.test(amount) ? Math.round(Number(amount) * 100) : 0;
  const quoteKey = useIntentKey();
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
    if (intent.quote) {
      const body = { ...opts, amountCents };
      quote.mutate({ id: intent.id, key: quoteKey({ intent, body }), body }, {
        onSuccess: res => {
          setQuoted({ enquiryId: intent.id, quoteId: res.quoteId });
          setIntent(null);
          setCandidates([]);
          setStatusNotice("Quote draft created from enquiry.");
        },
        onError: err => {
          const found = readCandidates(err);
          if (found.length) {
            setCandidates(found);
            setCustomerChoice("");
          }
        },
      });
      return;
    }
    accept.mutate(
      { id: intent.id, key: resolvingConflict ? quoteKey({ intent, opts }) : intent.key, opts },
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
            setCustomerChoice("");
          }
        },
      },
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Enquiry status">
          {FILTERS.map(({ label }) => {
            const active = filter === label;
            return (
              <Button
                key={label}
                type="button"
                size="sm"
                variant={active ? "default" : "outline"}
                aria-pressed={active}
                data-on={active || undefined}
                onClick={() => setStatusFilter(label)}
              >
                {label}
              </Button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2">
          <MissedCalls onOpen={(call, isQuote) => {
            setStatusFilter("All");
            setSelection(call.id);
            setAmount("");
            accept.reset();
            quote.reset();
            setCandidates([]);
            setIntent({ id: call.id, name: call.name, key: crypto.randomUUID(), quote: isQuote });
          }} />
          {role === "owner" && (
            <Button type="button" variant="outline" size="sm" onClick={() => setLinkOpen(true)}>
              <Link2 className="size-4" aria-hidden="true" />
              Share request link
            </Button>
          )}
          <Button type="button" size="sm" onClick={() => setNewOpen(true)}>
            <Plus className="size-4" aria-hidden="true" />
            New enquiry
          </Button>
        </div>
      </div>

      <div role="status" aria-live="polite" className="space-y-2 empty:hidden">
        {booked && (
          <Alert>
            <Check className="size-4" aria-hidden="true" />
            <AlertDescription className="flex flex-wrap items-center gap-2">
              <span>Job created.</span>
              <a
                ref={confirmationLink}
                className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4"
                href={`/dashboard/schedule#job-${booked.jobId}`}
              >
                View job in Schedule
              </a>
            </AlertDescription>
          </Alert>
        )}
        {statusNotice && (
          <Alert>
            <AlertDescription>{statusNotice}</AlertDescription>
          </Alert>
        )}
      </div>

      <div className={cn("grid items-start gap-6", selected && "lg:grid-cols-[minmax(0,42%)_minmax(0,1fr)]")}>
        <div ref={list} hidden={detailOnly} tabIndex={-1} className="min-w-0 space-y-3 outline-none">
          <h2 className="sr-only">Enquiries list</h2>
          {enquiries.isLoading && <LoadingState label="Loading enquiries" />}
          {enquiries.error && <ErrorState message={enquiries.error.message} onRetry={() => enquiries.refetch()} />}
          {enquiries.data && !enquiries.error && !rows.length && (
            status ? (
              <EmptyState
                title={status === "booked" ? "No converted enquiries" : `No ${status} enquiries`}
                action={
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setStatusFilter("All");
                      list.current?.querySelector("button")?.focus();
                    }}
                  >
                    Show all enquiries
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title="No enquiries yet"
                message="Requests from your TradieKite link, phone calls, and manual entries appear here."
                action={<Button type="button" onClick={() => setNewOpen(true)}>Add first enquiry</Button>}
              />
            )
          )}
          {rows.length > 0 && (
            <Card className="overflow-hidden py-0">
              <ul aria-label="Enquiries" className="divide-y">
                {rows.map((item) => {
                  const isSelected = item.id === selected?.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={(event) => {
                          opener.current = event.currentTarget;
                          moveFocus.current = item.id !== selection;
                          if (!moveFocus.current) heading.current?.focus();
                          setSelection(item.id);
                        }}
                        className={cn(
                          "flex w-full gap-3 px-4 py-3.5 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                          isSelected && "bg-accent",
                        )}
                      >
                        <Avatar className="mt-0.5 size-8 shrink-0">
                          <AvatarFallback className="text-xs font-medium">{initials(item.name)}</AvatarFallback>
                        </Avatar>
                        <span className="grid min-w-0 flex-1 gap-1">
                          <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                            <span className={cn("break-words text-sm text-foreground", item.status === "new" ? "font-semibold" : "font-medium")}>
                              {item.name}
                            </span>
                            <span className="whitespace-nowrap text-xs text-muted-foreground">{item.received}</span>
                          </span>
                          {item.preview && (
                            <span className="line-clamp-2 break-words text-sm text-muted-foreground">{item.preview}</span>
                          )}
                          <span className="flex flex-wrap items-center gap-1.5 pt-0.5 text-xs text-muted-foreground">
                            <StatusBadge tone={TONE[item.statusTone]}>{item.statusLabel}</StatusBadge>
                            <span>{item.kindLabel}</span>
                            {item.suburb && <span>· {item.suburb}</span>}
                            <span>· {item.channelLabel}</span>
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
          {enquiries.data && !!rows.length && (
            <LoadMore
              loaded={rows.length}
              noun="enquiries"
              singular="enquiry"
              hasMore={!!enquiries.hasNextPage}
              loading={enquiries.isFetchingNextPage}
              onLoadMore={() => { void enquiries.fetchNextPage(); }}
            />
          )}
        </div>

        {selected && (
          <div className="min-w-0 space-y-3">
            {detailOnly && (
              <Button type="button" variant="outline" onClick={backToList}>
                <ChevronLeft className="size-4" aria-hidden="true" />
                Back to enquiries
              </Button>
            )}
            <Card className="break-words">
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4 border-b pb-4">
                <div className="min-w-0 space-y-1">
                  <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold tracking-tight outline-none">
                    {selected.name}
                  </h2>
                  {current?.phone && <p className="text-sm text-foreground">{current.phone}</p>}
                  {current?.email && <p className="text-sm text-foreground">{current.email}</p>}
                  {(current?.address || current?.suburb) && (
                    <p className="text-sm text-muted-foreground">
                      {[current.address, current.suburb].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">{selected.channelLabel}</Badge>
                  <StatusBadge tone={acceptedJobId ? "positive" : TONE[selected.statusTone]}>
                    {current?.linkedJob ? appointmentLabel(current.linkedJob) : acceptedJobId ? "Job created" : selected.statusLabel}
                  </StatusBadge>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <p className="text-xs text-muted-foreground">
                  {selected.kindLabel}
                  {current && ` · ${formatDateTime(current.createdAt, timezone ?? undefined)}`}
                </p>

                {detail.isLoading && <LoadingState label="Loading enquiry" rows={2} />}
                {detail.error && <ErrorState message={detail.error.message} onRetry={() => detail.refetch()} />}
                {detail.data && !detail.error && !current && (
                  <ErrorState message="Couldn’t open this enquiry. Select it again or retry." onRetry={() => detail.refetch()} />
                )}
                {current?.name && current.message && (
                  <p className="max-w-prose whitespace-pre-line text-sm leading-relaxed text-foreground">{current.message}</p>
                )}
                {current?.name && current.preferredTime && (
                  <p className="text-sm text-foreground">
                    Preferred time · {formatDateTime(current.preferredTime, timezone ?? undefined)}
                  </p>
                )}
                {current?.name && current.photoCount > 0 && (
                  <p className="text-sm text-muted-foreground">
                    {current.photoCount} {current.photoCount === 1 ? "photo" : "photos"} attached
                  </p>
                )}
                {!!current?.photos.length && (
                  <div className="flex flex-wrap gap-2">
                    {current.photos.map((photo, index) => photo.url ? (
                      <a key={photo.id} className="rounded-md border p-1 focus-visible:ring-2" href={photo.url}
                        target="_blank" rel="noreferrer" aria-label={`Open photo ${index + 1} in a new tab`}>
                        {/* Authenticated image requests must include the current Panel cookie. */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img alt={`Enquiry photo ${index + 1}`} className="size-20 rounded object-cover" src={photo.url} />
                      </a>
                    ) : <span key={photo.id}>Photo unavailable</span>)}
                    <Button variant="ghost" className="min-h-11" onClick={() => void detail.refetch()}>Refresh photos</Button>
                  </div>
                )}
                {current?.name && !linkedQuoteId && !isClosed && (!current.linkedJob || current.linkedJob.status === "UPCOMING") && (
                  <Button type="button" variant="outline" onClick={() => {
                    quote.reset();
                    setAmount("");
                    setCandidates([]);
                    setIntent({ id: selected.id, name: selected.name, key: crypto.randomUUID(), quote: true });
                  }}>Create quote</Button>
                )}
                {linkedQuoteId && (
                  <div>
                    <LinkButton variant="outline" size="sm" href={`/dashboard/quotes?quote=${encodeURIComponent(linkedQuoteId)}`}>
                      Open linked quote
                    </LinkButton>
                  </div>
                )}

                {selected.status === "booked" || current?.status === "booked" || acceptedJobId ? (
                  current?.linkedJob?.status === "UPCOMING" ? (
                    <JobScheduleLink id={current.linkedJob.jobId} scheduledAt={current.linkedJob.scheduledAt} />
                  ) : (
                    <p className="flex items-center gap-2 pt-2 text-sm font-medium text-success">
                      <Check className="size-4" aria-hidden="true" />
                      {current?.linkedJob ? appointmentLabel(current.linkedJob) : "Job created"}
                    </p>
                  )
                ) : current && !current.name ? (
                  <p className="pt-2 text-sm text-muted-foreground">
                    Contact details have been removed. You can’t book this enquiry.
                  </p>
                ) : current ? (
                  <div className="flex flex-wrap gap-2 pt-2">
                    <Button
                      type="button"
                      disabled={isClosed}
                      onClick={() => {
                        accept.reset();
                        setCandidates([]);
                        quote.reset();
                        setIntent({ id: selected.id, name: selected.name, key: crypto.randomUUID() });
                      }}
                    >
                      Add to my jobs
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        reply.reset();
                        setReplyOpen(true);
                      }}
                    >
                      Reply by SMS
                    </Button>
                    {!isClosed && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          close.reset();
                          setCloseOpen(true);
                        }}
                      >
                        Close
                      </Button>
                    )}
                  </div>
                ) : null}

              </CardContent>
            </Card>
          </div>
        )}
      </div>

      {newOpen && (
        <NewEnquiryDialog
          photosEnabled={!!enquiries.data?.pages[0]?.photosEnabled}
          onClose={() => setNewOpen(false)}
          onCreated={(id) => {
            setStatusFilter("All");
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
          <TextareaField
            label={`SMS to ${current.phone ?? "customer"}`}
            hint="Up to 480 characters"
            name="text"
            rows={4}
            maxLength={480}
            required
            placeholder="Hi, thanks for reaching out…"
          />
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
          <div className="space-y-1.5">
            <Label htmlFor="close-enquiry-reason">Reason</Label>
            <NativeSelect id="close-enquiry-reason" name="reason" defaultValue="no_reply" className="w-full">
              {CLOSE_REASONS.map((r) => (
                <NativeSelectOption key={r.value} value={r.value}>{r.label}</NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        </FormDialog>
      )}

      <ConfirmDialog
        open={!!intent}
        title={candidates.length ? "Choose matching customer" : intent?.quote ? "Create a quote draft" : "Add this enquiry to your jobs?"}
        confirmLabel={intent?.quote ? "Save draft" : candidates.length ? "Confirm & add job" : "Add job"}
        disabled={(!!intent?.quote && !amountCents) || (!!candidates.length && !customerChoice)}
        pending={accept.isPending || quote.isPending}
        onCancel={() => {
          setIntent(null);
          setCandidates([]);
        }}
        onConfirm={submitAccept}
      >
        {intent?.quote && <TextField label="Labour amount (AUD, excluding GST)" inputMode="decimal"
          value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00"
          error={amount && !amountCents ? "Enter a positive price with up to two decimal places." : undefined} />}
        {candidates.length > 0 ? (
          <div className="space-y-3">
            <p>
              Another customer record uses this phone number. Select which customer to link, or create a new customer for{" "}
              <strong className="text-foreground">{intent?.name}</strong>:
            </p>
            <fieldset className="max-h-[32dvh] space-y-2 overflow-y-auto">
              <legend className="sr-only">Customer selection</legend>
              {candidates.map((c) => (
                <label
                  key={c.id}
                  className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-foreground"
                >
                  <input
                    type="radio"
                    name="customerChoice"
                    value={c.id}
                    checked={customerChoice === c.id}
                    onChange={() => setCustomerChoice(c.id)}
                  />
                  <span>
                    <strong className="font-medium">{c.name}</strong> · {c.phone}
                    {c.suburb ? ` · ${c.suburb}` : ""}
                  </span>
                </label>
              ))}
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-foreground">
                <input
                  type="radio"
                  name="customerChoice"
                  value="new"
                  checked={customerChoice === "new"}
                  onChange={() => setCustomerChoice("new")}
                />
                <span>Create a new customer record for {intent?.name}</span>
              </label>
            </fieldset>
          </div>
        ) : (
          intent?.quote ? <p>Save a draft for {intent.name}. You can edit it before sharing. No message will be sent.</p> :
          <p>Add a job for {intent?.name} to Waiting to schedule. You can confirm the appointment later.</p>
        )}
        {intent?.quote && quote.error && !readCandidates(quote.error).length && <p role="alert">{quote.error.message}</p>}
        {!intent?.quote && accept.error && !readCandidates(accept.error).length && (
          <p role="alert" className="mt-2 font-medium text-destructive">{accept.error.message}</p>
        )}
      </ConfirmDialog>
    </div>
  );
}
