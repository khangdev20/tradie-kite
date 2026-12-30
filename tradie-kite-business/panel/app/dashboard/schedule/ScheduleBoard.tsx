"use client";

import { Button, IconButton } from "../../../components/ui/button";
import { Group } from "../../../components/ui/card";
import { Segmented } from "../../../components/ui/radio-group";
import { FieldLabel } from "../../../components/ui/field";
import { NativeSelect } from "../../../components/ui/native-select";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { DashboardPage, cn, focusRing } from "@tradiemate/ui";
import { useSchedule, useAssignJob } from "../../../lib/queries/facade";
import { schedulePeople, scheduleJobsFor, scheduleUnassigned } from "../../../lib/adapters/wave23";
import { ConfirmDialog } from "../../../components/confirm";
import { EmptyState, ErrorState, LoadingState } from "../../../components/states";
import { businessDay, formatDay, shiftDay, BUSINESS_TZ } from "../../../lib/format";
import { NewJobButton } from "../../../components/new-job";
import { usePanelSession } from "../../panel-session";
import { useMediaQuery } from "../../../lib/use-media-query";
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
  const compact = useMediaQuery("(width < 72rem)");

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
  const agenda = data ? (view === "week" ? days : [activeDay]).map(day => ({
    day,
    jobs: people.flatMap(person =>
      scheduleJobsFor(data, person.id, day, zone).map(job => ({ job, person }))
    ).sort((a, b) => a.job.time.localeCompare(b.job.time)),
  })).filter(group => group.jobs.length > 0) : [];
  const hasScheduledJobs = agenda.length > 0 || unassigned.some(job => job.scheduledAt);
  const showGrid = view === "week" && !compact && people.length > 0 && (agenda.length > 0 || !!picked);
  const showAside = !!unassigned.length || !!picked;
  const emptyTitle = view === "week" ? "No jobs scheduled this week" : "No jobs scheduled for this day";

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
      ?? agenda.flatMap((entry) => entry.jobs).find(({ job }) => job.id === jobId)?.job;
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
        <NewJobButton day={activeDay} onCreated={(id, day) => {
          navigate(day);
          focusJob.current = `job-${id}`;
          setAnnouncement(`Job created for ${formatDay(day, "UTC")}. Select it to assign a person.`);
        }} />
      }
    >
      <p role="status" className="mb-3 text-[13px] font-medium text-tm-cta empty:hidden">{announcement}</p>
      {conflict && (
        <p role="alert" className="mb-3 rounded-tm-os-control bg-tm-danger-tint px-3 py-2 text-[13px] text-tm-danger-text">
          {conflict} Check the schedule before trying again.
        </p>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="mr-auto flex-1 basis-60">
          <h2 aria-live="polite" className="text-[16px]! font-semibold leading-6">{view === "week"
            ? `${formatDay(from, "UTC")} to ${formatDay(to, "UTC")}` : formatDay(activeDay, "UTC")}</h2>
          <p className="text-[13px] text-tm-os-muted">{zone}</p>
        </div>
        <div className="flex items-center gap-1">
          <IconButton icon="chevronLeft" aria-label={view === "week" ? "Previous week" : "Previous day"}
            className="size-11!" onClick={() => shift(-1)} />
          <IconButton icon="chevronRight" aria-label={view === "week" ? "Next week" : "Next day"}
            className="size-11!" onClick={() => shift(1)} />
          <Button variant="secondary" onClick={() => navigate(businessDay(0, new Date(), zone))}>Today</Button>
        </div>
        <Segmented label="Schedule view" options={[...VIEWS]} value={view} className="mb-0! [&_button]:px-2! [&_button]:text-[13px]!"
          onChange={(next) => { setView(next); setPicked(null); setAnnouncement(""); }} />
      </div>

      {schedule.isLoading && <LoadingState label="Loading schedule" />}
      {schedule.error && <ErrorState message={schedule.error.message} onRetry={() => schedule.refetch()} />}
      {data && !schedule.error && !hasScheduledJobs && !picked && (
        <div className="mb-4">
          <EmptyState title={emptyTitle} message={unassigned.length
            ? "Select an unassigned job to choose a day and a team member."
            : "Select New job to book work for a customer."} />
        </div>
      )}

      {picked && people.length > 0 && days.length > 0 ? (
        <p className="mb-3 rounded-tm-os-control bg-tm-cta-tint px-3 py-2 text-[13px] text-tm-cta-tint-text" role="status">
          Job selected. Choose a day and a team member.
        </p>
      ) : null}

      <div className={cn("grid items-start gap-4", showAside && (showGrid || agenda.length > 0) && "2xl:grid-cols-[minmax(0,1fr)_280px]")}>
        {showGrid && data ? (
          <Group aria-label="Week schedule" tabIndex={0} className="overflow-x-auto!">
            <div role="grid" aria-label="Week schedule" className="min-w-[896px]">
              <div role="row" className="tm-th flex min-h-10 items-center border-b border-tm-os-row-line bg-tm-os-th-bg text-[13px] text-tm-os-muted">
                <span role="columnheader" className="w-[136px] shrink-0 px-3.5">Team member</span>
                {dayLabels.map((label) => <span key={label} role="columnheader" className="min-w-0 flex-1 px-2">{label}</span>)}
              </div>
              {people.map((person) => (
                <div key={person.id} role="row" className="flex min-h-[116px] border-b border-tm-os-row-line last:border-b-0">
                  <div role="rowheader" className="w-[136px] shrink-0 wrap-anywhere px-3.5 py-2.5">
                    <p className="text-[14px] font-medium">{person.name}</p>
                    {person.role ? <p className="text-[13px] text-tm-os-muted">{PERSON_ROLE[person.role]}</p> : null}
                    {person.licenceText ? (
                      <p className={cn("mt-1 inline-flex items-center gap-1 text-[13px]", LICENCE_TONE[person.licenceTone].text)}>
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
                            className={cn(focusRing, "mb-1 block min-h-12 w-full scroll-mt-32 cursor-grab rounded-[5px] border-l-[3px] px-2 py-2 text-left text-[14px] leading-5 wrap-anywhere",
                              job.status === "ok" ? "border-tm-cta bg-tm-os-ev-ok" : "border-tm-os-tag-amber-dot bg-tm-os-tag-amber-bg",
                              picked === job.id && "ring-2 ring-tm-cta")}
                          >
                            <b className="font-semibold">{job.time}</b><br />{[job.work, job.suburb].filter(Boolean).join(", ")}
                            {job.customerName ? <span className="mt-0.5 block text-[13px] text-tm-os-muted">{job.customerName}{job.customerPhone ? ` · ${job.customerPhone}` : ""}</span> : null}
                            {job.notes ? <span className="mt-0.5 block text-[13px] text-tm-os-muted">{job.notes}</span> : null}
                          </Button>
                        ))}
                        {canPlace && !cellJobs.length ? <p className="px-0.5 py-1.5 text-[13px] text-tm-cta">Put here</p> : null}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </Group>
        ) : agenda.length > 0 ? (
          <div className="min-w-0 space-y-3">
            {agenda.map(({ day, jobs }) => (
              <Group key={day} aria-label={`Schedule for ${formatDay(day, "UTC")}`} className="divide-y divide-tm-os-row-line">
                {view === "week" && (
                  <h3 className="bg-tm-os-th-bg px-4 py-2.5 font-semibold">{formatDay(day, "UTC")}</h3>
                )}
                {jobs.map(({ job, person }) => (
                  <Button unstyled key={job.id} type="button" id={`job-${job.id}`} aria-pressed={picked === job.id}
                    className={cn("grid min-h-12 w-full scroll-mt-32 gap-1 px-4 py-3 text-left text-[14px] leading-5 wrap-anywhere hover:bg-tm-os-row-hover focus-visible:-outline-offset-2!",
                      picked === job.id && "bg-tm-os-row-on", focusRing)}
                    onClick={() => pickJob(job.id, day)}>
                    <span className="text-[13px] font-medium tabular-nums">{job.time} · {person.name}</span>
                    <span className="text-[15px] font-semibold">{[job.work, job.suburb].filter(Boolean).join(", ")}</span>
                    {job.customerName && <span className="text-[13px] text-tm-os-muted">{[job.customerName, job.customerPhone].filter(Boolean).join(" · ")}</span>}
                    {job.notes && <span className="whitespace-pre-line text-[13px] text-tm-os-muted">{job.notes}</span>}
                    {person.licenceText && person.licenceTone !== "ok" && (
                      <span className={cn("text-[13px]", LICENCE_TONE[person.licenceTone].text)}>{person.licenceText}</span>
                    )}
                  </Button>
                ))}
              </Group>
            ))}
          </div>
        ) : null}

        {data && showAside && <div className="min-w-0 space-y-4">
          {!!unassigned.length && (
            <Group aria-label="Unassigned jobs">
              <h3 className="border-b border-tm-os-row-line bg-tm-os-th-bg px-4 py-3 text-[15px]! font-semibold">
                Unassigned jobs <span className="ml-1 font-normal text-tm-os-muted">{unassigned.length}</span>
              </h3>
              {unassigned.map((job) => (
                <Button unstyled
                  key={job.id}
                  id={`job-${job.id}`}
                  type="button"
                  aria-pressed={picked === job.id}
                  draggable
                  onDragStart={(e) => { e.dataTransfer.setData("text/plain", job.id); onDragStart(job.id); }}
                  onDragEnd={onDragEnd}
                  onClick={() => pickJob(job.id, job.scheduledAt ? businessDay(0, new Date(job.scheduledAt), zone) : activeDay)}
                  className={cn("flex min-h-[52px] w-full scroll-mt-32 items-center gap-3 border-b border-tm-os-row-line px-4 py-3 text-left text-[14px] leading-5 wrap-anywhere last:border-b-0 hover:bg-tm-os-row-hover focus-visible:-outline-offset-2!", picked === job.id && "bg-tm-os-row-on", focusRing)}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-medium">{[job.work, job.suburb].filter(Boolean).join(", ")}</span>
                    {job.customerName && <span className="block break-words text-[13px] text-tm-os-muted">{job.customerName}</span>}
                    <span className="mt-px block text-[13px] text-tm-os-muted">{job.scheduledAt ? `${formatDay(job.scheduledAt, zone)} · ${job.time}` : "No time yet"}</span>
                  </span>
                </Button>
              ))}
            </Group>
          )}
          {picked != null && people.length > 0 && days.length > 0 ? (
            <Group aria-label="Assign job" className="space-y-3 p-4">
              <h3 className="text-[15px]! font-semibold">Assign job</h3>
              <FieldLabel unstyled className="flex flex-col gap-1 text-[13px]">
                <span className="font-medium">Day</span>
                <NativeSelect unstyled
                  ref={picker}
                  className={cn("min-h-11 scroll-mt-48 rounded-tm-os-control border border-tm-os-control-line bg-tm-surface px-2 text-[13px]", focusRing)}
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
                    <Button key={p.id} size="sm" variant="secondary" className="h-auto! min-h-12! max-w-full whitespace-normal! wrap-anywhere" disabled={blocked}
                      aria-label={blocked ? `${p.name} is blocked: ${p.licenceText}` : p.name}
                      onClick={() => { if (!blocked && picked) requestPlace(picked, p.id, days.includes(keyboardDay) ? keyboardDay : days[0]!); }}>
                      {p.name}{blocked ? ` · ${p.licenceText}` : ""}
                    </Button>
                  );
                })}
              </div>
            </Group>
          ) : picked && (
            <p role="status" className="text-tm-os-muted">There are no team members available for this assignment.</p>
          )}
        </div>}
      </div>

      <ConfirmDialog
        open={!!pending}
        title="Assign this job?"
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