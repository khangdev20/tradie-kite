"use client";

import { Button, IconButton } from "../../../components/ui/button";
import { Group, GroupHeader } from "../../../components/ui/card";
import { Segmented } from "../../../components/ui/radio-group";
import { FieldLabel } from "../../../components/ui/field";
import { NativeSelect } from "../../../components/ui/native-select";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { DashboardPage, cn, focusRing } from "@tradiemate/ui";
import { useSchedule, useAssignJob } from "../../../lib/queries/facade";
import { schedulePeople, scheduleJobsFor, scheduleUnassigned } from "../../../lib/adapters/wave23";
import { ConfirmDialog } from "../../../components/confirm";
import { ErrorState, LoadingState } from "../../../components/states";
import { businessDay, formatDay, shiftDay, BUSINESS_TZ } from "../../../lib/format";
import { NewJobButton } from "../../../components/new-job";
import { usePanelSession } from "../../panel-session";
import { PanelApiError } from "../../../lib/api";

const VIEWS = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
] as const;

const PERSON_ROLE = { owner: "Owner", manager: "Manager", tradie: "Tradie" } as const;
/** Licence state as text + a stripe tone, never colour alone (ADR-0042 §3.1/§3.3). */
const LICENCE_TONE = {
  ok: { text: "text-tm-os-muted", dot: "bg-tm-cta" },
  expiring: { text: "text-tm-os-tag-amber-text", dot: "bg-tm-os-tag-amber-dot" },
  blocked: { text: "text-tm-danger-text", dot: "bg-tm-danger-text" },
  none: { text: "text-tm-os-muted", dot: "bg-tm-os-control-line" },
} as const;

export function ScheduleBoard({ initialDay }: { initialDay?: string }) {
  const { timezone } = usePanelSession();
  const zone = timezone ?? BUSINESS_TZ;
  const [view, setView] = useState<"day" | "week">("week");
  const [dayIndex, setDayIndex] = useState(0);
  // Days are business-timezone days, not UTC days (ADR-0042 D10).
  const [from, setFrom] = useState(() => initialDay ?? businessDay(0, new Date(), zone));
  const to = shiftDay(from, 6);
  const schedule = useSchedule(from, to);
  const assign = useAssignJob();
  const [picked, setPicked] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropCell, setDropCell] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [pending, setPending] = useState<{
    jobId: string; personId: string; personName: string; jobTitle: string; customer: string | null; day: string; time: string;
  } | null>(null);
  const [keyboardDay, setKeyboardDay] = useState<string>("");
  // One Idempotency-Key per assignment intent, reused if the same assignment is retried (ADR-0042 D8).
  const intent = useRef<{ value: string; key: string } | null>(null);
  const picker = useRef<HTMLSelectElement>(null);
  const focusJob = useRef<string | undefined>(undefined);

  const data = schedule.data;

  useEffect(() => {
    if (!data || focusJob.current === "") return;
    const id = focusJob.current ?? window.location.hash.slice(1);
    const target = id.startsWith("job-") ? document.getElementById(id) : null;
    if (!target && schedule.isFetching) return;
    target?.focus();
    focusJob.current = "";
  }, [data, announcement, schedule.isFetching]);

  useEffect(() => {
    if (picked && !draggingId) picker.current?.focus();
  }, [picked, draggingId]);

  const people = data ? schedulePeople(data) : [];
  const days = data?.days.map((d) => d.day) ?? [];
  const activeDay = days[dayIndex] ?? shiftDay(from, dayIndex);
  const unassigned = data ? scheduleUnassigned(data, zone).filter((job) =>
    view === "week" || !job.scheduledAt || businessDay(0, new Date(job.scheduledAt), zone) === activeDay) : [];
  const dayLabels = days.map((d) => formatDay(d, "UTC"));

  function navigate(start: string, index = 0) {
    setFrom(start);
    setDayIndex(index);
    setPicked(null);
    setAnnouncement("");
    assign.reset();
  }

  function shift(direction: number) {
    if (view === "week") navigate(shiftDay(from, 7 * direction));
    else if (dayIndex + direction < 0) navigate(shiftDay(from, -7), 6);
    else if (dayIndex + direction > 6) navigate(shiftDay(from, 7));
    else navigate(from, dayIndex + direction);
  }

  function pickJob(id: string, day: string) {
    setPicked(picked === id ? null : id);
    setKeyboardDay(day);
    setAnnouncement("");
    assign.reset();
  }

  const conflict = assign.error instanceof PanelApiError
    ? ((assign.error.details as { reason?: string } | undefined)?.reason ?? assign.error.message)
    : assign.error?.message;

  /** Every assignment names a person and a day (ADR-0042 D2). */
  function requestPlace(jobId: string, personId: string, day: string) {
    const person = people.find((p) => p.id === personId && p.licenceStatus !== "blocked");
    const job = unassigned.find((j) => j.id === jobId)
      ?? days.flatMap((d) => people.flatMap((p) => scheduleJobsFor(data!, p.id, d, zone))).find((j) => j.id === jobId);
    if (!person || !job || !days.includes(day)) return;
    const value = [jobId, personId, day].join(":");
    if (intent.current?.value !== value) intent.current = { value, key: crypto.randomUUID() };
    setPending({ jobId, personId, personName: person.name, jobTitle: job.work, customer: job.customerName, day, time: job.time });
  }

  function onDragStart(jobId: string) { setDraggingId(jobId); setPicked(jobId); }
  function onDragEnd() { setDraggingId(null); setDropCell(null); }
  function allowDrop(event: DragEvent, cell: string) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; setDropCell(cell); }
  function onDrop(event: DragEvent, personId: string, day: string) {
    event.preventDefault();
    const jobId = event.dataTransfer.getData("text/plain") || draggingId || picked;
    if (jobId) requestPlace(jobId, personId, day);
  }

  return (
    <DashboardPage
      currentHref="/dashboard/schedule"
      title="Schedule"
      actions={
        <>
          <Segmented label="Schedule view" options={[...VIEWS]} value={view} onChange={(next) => { setView(next); setPicked(null); }} />
          <NewJobButton day={activeDay} onCreated={(id, day) => {
            navigate(day);
            focusJob.current = `job-${id}`;
            setAnnouncement(`Job created for ${formatDay(day, "UTC")}. Select it to assign a person.`);
          }} />
        </>
      }
    >
      <p role="status" className="mb-3 text-[13px] font-medium text-tm-cta empty:hidden">{announcement}</p>
      {schedule.isLoading && <LoadingState label="Loading schedule" />}
      {schedule.error && <ErrorState message={schedule.error.message} onRetry={() => schedule.refetch()} />}
      {conflict && (
        <p role="alert" className="mb-3 rounded-tm-os-control bg-tm-danger-tint px-3 py-2 text-[13px] text-tm-danger-text">
          {conflict} Check the schedule before trying again.
        </p>
      )}

      <div className="mb-3.5 flex flex-wrap items-center gap-2">
        <IconButton icon="chevronLeft" aria-label={view === "week" ? "Previous week" : "Previous day"}
          className="size-11!" onClick={() => shift(-1)} />
        <IconButton icon="chevronRight" aria-label={view === "week" ? "Next week" : "Next day"}
          className="size-11!" onClick={() => shift(1)} />
        <Button variant="secondary" className="min-h-11!" onClick={() => navigate(businessDay(0, new Date(), zone))}>Today</Button>
        <h2 aria-live="polite" className="ml-1 text-[13px]! font-semibold">{view === "week"
          ? `${formatDay(from, "UTC")} to ${formatDay(to, "UTC")}` : formatDay(activeDay, "UTC")}</h2>
        <span className="text-[12px] text-tm-os-muted">{zone}</span>
      </div>

      {picked != null ? (
        <p className="mb-3 rounded-tm-os-control bg-tm-cta-tint px-3 py-2 text-[13px] text-tm-cta-tint-text" role="status">
          Job selected. Choose a day and person to assign it.
        </p>
      ) : null}

      <div className="flex flex-wrap items-start gap-4 xl:flex-nowrap">
        <div className="w-full min-w-0 xl:flex-1">
          {view === "week" && data ? (
            <Group aria-label="Week schedule" tabIndex={0} className="overflow-x-auto!">
              <div role="grid" aria-label="Week schedule" className="min-w-[804px]">
                <div role="row" className="tm-th flex min-h-10 items-center border-b border-tm-os-row-line bg-tm-os-th-bg text-[12px] text-tm-os-muted">
                  <span role="columnheader" className="w-[104px] shrink-0 px-3.5"><span className="sr-only">Person</span></span>
                  {dayLabels.map((label) => <span key={label} role="columnheader" className="min-w-0 flex-1 px-2">{label}</span>)}
                </div>
                {people.map((person) => (
                  <div key={person.id} role="row" className="flex min-h-[116px] border-b border-tm-os-row-line last:border-b-0">
                    <div role="rowheader" className="w-[104px] shrink-0 px-3.5 py-2.5">
                      <p className="text-[13px] font-medium">{person.name}</p>
                      {person.role ? <p className="text-[11px] text-tm-os-muted">{PERSON_ROLE[person.role]}</p> : null}
                      {person.licenceText ? (
                        <p className={cn("mt-1 inline-flex items-center gap-1 text-[11px]", LICENCE_TONE[person.licenceTone].text)}>
                          <span aria-hidden className={cn("inline-block h-2 w-2 rounded-full", LICENCE_TONE[person.licenceTone].dot)} />
                          {person.licenceText}
                        </p>
                      ) : null}
                    </div>
                    {days.map((day, di) => {
                      const cell = `${person.id}:${day}`;
                      const cellJobs = scheduleJobsFor(data, person.id, day, zone);
                      // A blocked person's cells are not selectable, and say why (ADR-0042 §3.2).
                      const blocked = person.licenceStatus === "blocked";
                      const canPlace = picked != null && !blocked;
                      return (
                        <div
                          key={day}
                          role="gridcell"
                          aria-label={blocked
                            ? `${person.name}, ${dayLabels[di]}. Blocked: ${person.licenceText}`
                            : `${canPlace && !cellJobs.length ? "Put here, " : ""}${person.name}, ${dayLabels[di]}`}
                          aria-disabled={picked != null && blocked ? true : undefined}
                          onDragOver={(e) => { if (!blocked) allowDrop(e, cell); }}
                          onDragLeave={() => setDropCell((c) => (c === cell ? null : c))}
                          onDrop={(e) => { if (!blocked) onDrop(e, person.id, day); }}
                          onClick={() => { if (canPlace && picked) requestPlace(picked, person.id, day); }}
                          className={cn("min-w-0 flex-1 border-l border-tm-os-row-line p-1.5 transition-colors",
                            canPlace && "cursor-pointer bg-tm-os-cell-pick",
                            picked != null && blocked && "cursor-not-allowed opacity-60",
                            dropCell === cell && "bg-tm-cta-tint")}
                        >
                          {cellJobs.map((job) => (
                            <Button unstyled
                              type="button"
                              key={job.id}
                              id={`job-${job.id}`}
                              aria-pressed={picked === job.id}
                              onClick={(event) => { event.stopPropagation(); pickJob(job.id, day); }}
                              draggable
                              onDragStart={(e) => { e.dataTransfer.setData("text/plain", job.id); onDragStart(job.id); }}
                              onDragEnd={onDragEnd}
                              className={cn(focusRing, "mb-1 block min-h-12 w-full cursor-grab rounded-[5px] break-words text-left border-l-[3px] px-[7px] py-[5px] text-[12px] leading-[15px]",
                                job.status === "ok" ? "border-tm-cta bg-tm-os-ev-ok" : "border-tm-os-tag-amber-dot bg-tm-os-tag-amber-bg",
                                picked === job.id && "ring-2 ring-tm-cta")}
                            >
                              <b className="font-semibold">{job.time}</b><br />{[job.work, job.suburb].filter(Boolean).join(", ")}
                              {job.customerName ? <span className="mt-0.5 block truncate text-tm-os-muted">{job.customerName}{job.customerPhone ? ` · ${job.customerPhone}` : ""}</span> : null}
                              {job.notes ? <span className="mt-0.5 block truncate italic text-tm-os-muted">{job.notes}</span> : null}
                            </Button>
                          ))}
                          {canPlace && !cellJobs.length ? <p className="px-0.5 py-1.5 text-[12px] text-tm-cta">Put here</p> : null}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </Group>
          ) : view === "day" && data ? (
            <div role="region" aria-label={`Schedule for ${dayLabels[dayIndex]}`} className="space-y-3 rounded-tm-os-card border border-tm-os-line bg-tm-surface p-4">
              {people.flatMap((person) => scheduleJobsFor(data, person.id, activeDay, zone).map((job) => (
                <Button unstyled key={job.id} type="button" id={`job-${job.id}`} aria-pressed={picked === job.id}
                  className={cn("block min-h-12 w-full rounded-[5px] border-l-[3px] border-tm-cta bg-tm-os-ev-ok px-3 py-2 text-left text-[13px]",
                    picked === job.id && "ring-2 ring-tm-cta", focusRing)}
                  onClick={() => pickJob(job.id, activeDay)}>
                  <b>{job.time} · {person.name}</b>
                  <span className="block break-words">{[job.work, job.suburb].filter(Boolean).join(", ")}</span>
                  {job.customerName ? <span className="block text-[12px] text-tm-os-muted">{job.customerName}{job.customerPhone ? ` · ${job.customerPhone}` : ""}</span> : null}
                  {job.notes ? <span className="block text-[12px] italic text-tm-os-muted">{job.notes}</span> : null}
                </Button>
              )))}
              {!people.some((p) => scheduleJobsFor(data, p.id, activeDay, zone).length) && (
                <p className="text-[13px] text-tm-os-muted">{unassigned.length ? "No one has been assigned yet." : "No jobs on this day yet."}</p>
              )}
            </div>
          ) : null}
        </div>

        {data && <div className="w-full shrink-0 xl:w-[260px]">
          <Group aria-label="Not given out yet">
            <GroupHeader actions={<span className="font-normal text-tm-os-muted">{unassigned.length}</span>}>Not given out yet</GroupHeader>
            {unassigned.length ? unassigned.map((job) => (
              <Button unstyled
                key={job.id}
                id={`job-${job.id}`}
                type="button"
                aria-pressed={picked === job.id}
                draggable
                onDragStart={(e) => { e.dataTransfer.setData("text/plain", job.id); onDragStart(job.id); }}
                onDragEnd={onDragEnd}
                onClick={() => pickJob(job.id, job.scheduledAt ? businessDay(0, new Date(job.scheduledAt), zone) : activeDay)}
                className={cn("tm-row flex min-h-[52px] w-full items-center gap-3 border-b border-tm-os-row-line px-3.5 text-left text-[13px] last:border-b-0 hover:bg-tm-os-row-hover", picked === job.id && "bg-tm-os-row-on", focusRing)}
              >
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-medium">{[job.work, job.suburb].filter(Boolean).join(", ")}</span>
                  {job.customerName && <span className="block break-words text-[12px] text-tm-os-muted">{job.customerName}</span>}
                  <span className="mt-px block text-[12px] text-tm-os-muted">{job.scheduledAt ? `${formatDay(job.scheduledAt, zone)} · ${job.time}` : "No time yet"}</span>
                </span>
              </Button>
            )) : (
              <p className="tm-row flex min-h-10 items-center px-3.5 text-[13px] text-tm-os-muted">Every job has someone on it.</p>
            )}
          </Group>
          {picked != null && people.length > 0 && days.length > 0 ? (
            <div className="mt-4 space-y-2 border-t border-dashed border-tm-hairline-strong pt-3">
              <p className="text-[13px] text-tm-os-muted">Choose a day and person</p>
              <FieldLabel unstyled className="flex flex-col gap-1 text-[13px]">
                <span className="font-medium">Day</span>
                <NativeSelect unstyled
                  ref={picker}
                  className={cn("min-h-11 rounded-tm-os-control border border-tm-os-control-line bg-tm-surface px-2 text-[13px]", focusRing)}
                  value={days.includes(keyboardDay) ? keyboardDay : days[0]}
                  onChange={(event) => setKeyboardDay(event.target.value)}
                >
                  {days.map((d, i) => <option key={d} value={d}>{dayLabels[i]}</option>)}
                </NativeSelect>
              </FieldLabel>
              <div className="flex flex-wrap gap-2">
                {people.map((p) => {
                  const blocked = p.licenceStatus === "blocked";
                  return (
                    <Button key={p.id} size="sm" variant="secondary" className="min-h-12!" disabled={blocked}
                      aria-label={blocked ? `${p.name} is blocked: ${p.licenceText}` : p.name}
                      onClick={() => { if (!blocked && picked) requestPlace(picked, p.id, days.includes(keyboardDay) ? keyboardDay : days[0]!); }}>
                      {p.name}{blocked ? ` · ${p.licenceText}` : ""}
                    </Button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>}
      </div>

      <ConfirmDialog
        open={!!pending}
        title="Give out this job?"
        confirmLabel="Assign"
        pending={assign.isPending}
        onCancel={() => setPending(null)}
        onConfirm={() => {
          if (!pending || !intent.current) return;
          assign.mutate({ jobId: pending.jobId, profileId: pending.personId, day: pending.day, idempotencyKey: intent.current.key }, {
            onSuccess: () => {
              intent.current = null;
              focusJob.current = `job-${pending.jobId}`;
              setDayIndex(days.indexOf(pending.day));
              setAnnouncement(`${pending.jobTitle} assigned to ${pending.personName} on ${formatDay(pending.day, "UTC")}.`);
              setPending(null); setPicked(null);
            },
            onError: () => setPending(null),
          });
        }}
      >
        <strong>{pending?.jobTitle}</strong>{pending?.customer && ` for ${pending.customer}`} will be assigned to{" "}
        <strong>{pending?.personName}</strong> on <strong>{pending ? formatDay(pending.day, "UTC") : ""}</strong>
        {pending?.time && ` at ${pending.time} (${zone})`} and appear on their schedule in the app.
      </ConfirmDialog>
    </DashboardPage>
  );
}