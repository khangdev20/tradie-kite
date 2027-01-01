"use client";

import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { overlapSchema, type AssignJobBody, type AssignmentResult } from "@tradiemate/contracts/panel";
import { useIntentKey } from "../../../components/form-dialog";
import {
  AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../../../components/ui/alert-dialog";
import { Button } from "../../../components/ui/button";
import { Checkbox } from "../../../components/ui/checkbox";
import { Label } from "../../../components/ui/label";
import { PanelApiError } from "../../../lib/api";
import { assignJob } from "../../../lib/api/facade";
import { formatDay } from "../../../lib/format";
import { usePanelSession } from "../../panel-session";

type Overlap = NonNullable<AssignmentResult["review"]>["overlap"];

export function overlapFrom(error: unknown) {
  if (!(error instanceof PanelApiError) || (error.details as { code?: string })?.code !== "SCHEDULE_OVERLAP") return;
  return overlapSchema.safeParse(error.details).data;
}

export function OverlapWarning({ conflict, zone }: { conflict: NonNullable<Overlap>; zone: string }) {
  const time = new Intl.DateTimeFormat("en-AU", {
    timeZone: zone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
  }).format(new Date(conflict.scheduledAt));
  return (
    <div role="alert" className="space-y-1 rounded-lg border border-warning/25 bg-warning-container p-3 text-left text-sm text-warning-container-foreground">
      <p className="flex items-center gap-2 font-medium"><TriangleAlert aria-hidden className="size-4 shrink-0" />Schedule conflict</p>
      <p className="break-words">{conflict.title} · {time} · {conflict.durationMinutes} min</p>
      {conflict.count > 1 && <p>{conflict.count} appointments overlap in total.</p>}
      <p>Choose another slot or keep both appointments.</p>
    </div>
  );
}

export type Move = {
  opener: HTMLElement | null;
  jobId: string;
  jobTitle: string;
  personName: string;
  customer: string | null;
  time: string;
  day: string;
  body: AssignJobBody;
};

export function AssignmentDialog({ move, pending, zone, onCancel, onSave }: {
  move: Move; pending: boolean; zone: string; onCancel: () => void;
  onSave: (body: AssignJobBody, idempotencyKey: string) => void;
}) {
  const cancelled = useRef(false);
  const cancelButton = useRef<HTMLButtonElement>(null);
  function cancel() {
    if (pending) return;
    cancelled.current = true;
    onCancel();
  }
  const { profileId, orgId } = usePanelSession();
  const [previewKey] = useState(() => crypto.randomUUID());
  const [notify, setNotify] = useState(false);
  const [allowOverlap, setAllowOverlap] = useState(false);
  const intent = useIntentKey();
  const versioned = move.body.expectedVersion !== undefined;
  const preview = useQuery({
    queryKey: ["assignment-review", orgId, profileId, previewKey],
    queryFn: () => assignJob(move.jobId, move.body, profileId, previewKey, true),
    enabled: versioned, retry: false, gcTime: 0, staleTime: Infinity,
  });
  const { overlap, sms } = preview.data?.review ?? {};
  const blocked = pending || (!!overlap && !allowOverlap) || (versioned && !preview.data?.review);
  const withSms = !!sms && notify;
  function submit() {
    if (blocked) return;
    const body = {
      ...move.body,
      ...(overlap && { overrideRevision: overlap.revision }),
      ...(versioned && { notifyCustomer: withSms }),
      ...(withSms && { smsRevision: sms.revision }),
    };
    onSave(body, intent({ jobId: move.jobId, body }));
  }
  return (
    <AlertDialog open onOpenChange={open => { if (!open) cancel(); }}>
      <AlertDialogContent className="max-h-[90dvh] gap-4 overflow-y-auto p-5 sm:max-w-md"
        onOpenAutoFocus={event => { event.preventDefault(); cancelButton.current?.focus(); }}
        onCloseAutoFocus={event => {
          event.preventDefault();
          if (cancelled.current) {
            const target = move.opener?.isConnected ? move.opener : document.getElementById(`job-${move.jobId}`);
            target?.focus();
          }
        }}
        onEscapeKeyDown={event => { if (pending) event.preventDefault(); }}>
        <AlertDialogHeader className="text-left">
          <AlertDialogTitle>{versioned ? "Review appointment" : "Assign this job?"}</AlertDialogTitle>
          <AlertDialogDescription className="break-words">
            <strong className="font-medium text-foreground">{move.jobTitle}</strong>
            {move.customer && ` for ${move.customer}`} · {move.personName}
            <br />{formatDay(move.day, "UTC")}{move.time && ` at ${move.time} (${zone})`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {versioned && preview.isPending && <p role="status" className="text-sm">Checking this appointment…</p>}
        {(preview.error || (preview.data && !preview.data.review)) && (
          <p role="alert" className="text-sm text-destructive">{preview.error?.message ?? "Reload the schedule to check this appointment."}</p>
        )}
        {overlap && <div>
          <OverlapWarning conflict={overlap} zone={zone} />
          <Label className="min-h-11 cursor-pointer leading-5" htmlFor="allow-overlap">
            <Checkbox id="allow-overlap" disabled={pending} checked={allowOverlap} onCheckedChange={v => setAllowOverlap(v === true)} />
            Allow this overlap
          </Label>
        </div>}
        {sms ? (
          <div className="space-y-1 rounded-lg border bg-muted/40 px-3 pb-3 text-sm">
            <Label className="min-h-11 cursor-pointer leading-5" htmlFor="schedule-sms">
              <Checkbox id="schedule-sms" disabled={pending} checked={notify} onCheckedChange={v => setNotify(v === true)} />
              Send SMS to mobile ending in {sms.suffix}
            </Label>
            <p className="break-words rounded-md border bg-background p-3 leading-5">{sms.text}</p>
            <p className="pt-1 text-xs text-muted-foreground">{sms.segments} SMS segment{sms.segments === 1 ? "" : "s"} · Charges may apply</p>
          </div>
        ) : preview.data?.review && (
          <p className="text-sm text-muted-foreground">SMS unavailable for this change. Saving will only update the schedule.</p>
        )}
        <AlertDialogFooter className="flex-wrap">
          <Button type="button" ref={cancelButton} variant="outline" className="min-h-11" aria-disabled={pending}
            onClick={cancel}>Cancel</Button>
          <Button type="button" className="min-h-11" disabled={blocked} onClick={submit}>
            {pending ? "Saving…" : !versioned ? "Assign" : withSms ? "Save and send SMS" : "Save only"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
