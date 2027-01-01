"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "../../../lib/utils";
import { useSchedule, useAssignJob } from "../../../lib/queries/facade";
import { schedulePeople, scheduleJobsFor, scheduleUnassigned } from "../../../lib/adapters/wave23";
import { ConfirmDialog } from "../../../components/confirm";
import { NewJobButton } from "../../../components/new-job";
import { PanelPage } from "../../../components/panel-page";
import { SegmentedControl } from "../../../components/segmented-control";
import { EmptyState, ErrorState, LoadingState } from "../../../components/states";
import { Alert, AlertDescription } from "../../../components/ui/alert";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Calendar } from "../../../components/ui/calendar";
import { Card, CardContent, CardHeader } from "../../../components/ui/card";
import { Label } from "../../../components/ui/label";
import { NativeSelect, NativeSelectOption } from "../../../components/ui/native-select";
import { Popover, PopoverContent, PopoverTrigger } from "../../../components/ui/popover";
import { businessDay, formatDay, shiftDay, BUSINESS_TZ } from "../../../lib/format";
import { usePanelSession } from "../../panel-session";
import { useMediaQuery } from "../../../lib/use-media-query";
import { PanelApiError } from "../../../lib/api";

const VIEWS = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
] as const;

const PERSON_ROLE = { owner: "Owner", manager: "Manager", tradie: "Tradie" } as const;

const LICENCE_TONE = {
  ok: { text: "text-muted-foreground", dot: "bg-emerald-600" },
  expiring: { text: "text-amber-800", dot: "bg-amber-600" },
  blocked: { text: "text-destructive", dot: "bg-destructive" },
  none: { text: "text-muted-foreground", dot: "bg-muted-foreground/50" },
} as const;

function parseYmd(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y || 2027, (m || 1) - 1, d || 1);
}

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function ScheduleBoard({ initialDay }: { initialDay?: string }) {
  const { timezone } = usePanelSession();
  const zone = timezone ?? BUSINESS_TZ;
  const [view, setView] = useState<"day" | "week">("week");
  const [dayIndex, setDayIndex] = useState(0);
  const [from, setFrom] = useState(() => initialDay ?? businessDay(0, new Date(), zone));
  const [calendarOpen, setCalendarOpen] = useState(false);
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
      scheduleJobsFor(data, person.id, day, zone).map(job => ({ job, person })),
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
    <PanelPage
      title="Schedule"
      description={zone}
      actions={
        <NewJobButton
          day={activeDay}
          onCreated={(id, day) => {
            navigate(day);
            focusJob.current = `job-${id}`;
            setAnnouncement(`Job created for ${formatDay(day, "UTC")}. Select it to assign a person.`);
          }}
        />
      }
    >
      <p role="status" className="text-sm font-medium text-emerald-800 empty:hidden">{announcement}</p>

      {conflict && (
        <Alert variant="destructive">
          <AlertDescription>{conflict} Check the schedule before trying again.</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto min-w-0 flex-1 basis-56">
          <h2 aria-live="polite" className="text-base font-semibold tracking-tight text-foreground">
            {view === "week"
              ? `${formatDay(from, "UTC")} to ${formatDay(to, "UTC")}`
              : formatDay(activeDay, "UTC")}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={view === "week" ? "Previous week" : "Previous day"}
            onClick={() => shift(-1)}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={view === "week" ? "Next week" : "Next day"}
            onClick={() => shift(1)}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
          <Button type="button" variant="outline" onClick={() => navigate(businessDay(0, new Date(), zone))}>
            Today
          </Button>
          <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" aria-label="Choose date">
                <CalendarIcon className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">Pick date</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <Calendar
                mode="single"
                selected={parseYmd(activeDay)}
                onSelect={(selectedDate) => {
                  if (!selectedDate) return;
                  navigate(toYmd(selectedDate));
                  setCalendarOpen(false);
                }}
              />
            </PopoverContent>
          </Popover>
        </div>

        <SegmentedControl
          label="Schedule view"
          options={[...VIEWS]}
          value={view}
          onChange={(next) => { setView(next); setPicked(null); setAnnouncement(""); }}
        />
      </div>

      {schedule.isLoading && <LoadingState label="Loading schedule" />}
      {schedule.error && <ErrorState message={schedule.error.message} onRetry={() => schedule.refetch()} />}
      {data && !schedule.error && !hasScheduledJobs && !picked && (
        <EmptyState
          title={emptyTitle}
          message={unassigned.length
            ? "Select an unassigned job to choose a day and a team member."
            : "Select New job to book work for a customer."}
        />
      )}

      {picked && people.length > 0 && days.length > 0 && (
        <Alert role="status">
          <AlertDescription>Job selected. Choose a day and a team member.</AlertDescription>
        </Alert>
      )}

      <div className={cn("grid items-start gap-6", showAside && (showGrid || agenda.length > 0) && "2xl:grid-cols-[minmax(0,1fr)_300px]")}>
        {showGrid && data ? (
          <Card aria-label="Week schedule" tabIndex={0} className="overflow-x-auto py-0 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
            <div role="grid" aria-label="Week schedule" className="min-w-[896px]">
              <div role="row" className="flex min-h-11 items-center border-b bg-muted/50 text-xs font-medium text-muted-foreground">
                <span role="columnheader" className="w-36 shrink-0 px-3.5">Team member</span>
                {dayLabels.map((label) => (
                  <span key={label} role="columnheader" className="min-w-0 flex-1 px-2.5">{label}</span>
                ))}
              </div>
              {people.map((person) => (
                <div key={person.id} role="row" className="flex min-h-28 border-b last:border-b-0">
                  <div role="rowheader" className="w-36 shrink-0 break-words px-3.5 py-3">
                    <p className="text-sm font-medium text-foreground">{person.name}</p>
                    {person.role && <p className="text-xs text-muted-foreground">{PERSON_ROLE[person.role]}</p>}
                    {person.licenceText && (
                      <p className={cn("mt-1.5 inline-flex items-center gap-1.5 text-xs", LICENCE_TONE[person.licenceTone].text)}>
                        <span aria-hidden="true" className={cn("inline-block size-2 rounded-full", LICENCE_TONE[person.licenceTone].dot)} />
                        {person.licenceText}
                      </p>
                    )}
                  </div>
                  {days.map((day, di) => {
                    const cell = `${person.id}:${day}`;
                    const cellJobs = scheduleJobsFor(data, person.id, day, zone);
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
                        className={cn(
                          "min-w-0 flex-1 border-l p-1.5 transition-colors",
                          canPlace && "cursor-pointer bg-muted/40 hover:bg-accent",
                          picked != null && blocked && "cursor-not-allowed opacity-55",
                          dropCell === cell && "bg-accent ring-2 ring-inset ring-ring",
                        )}
                      >
                        {cellJobs.map((job) => (
                          <button
                            type="button"
                            key={job.id}
                            id={`job-${job.id}`}
                            aria-pressed={picked === job.id}
                            onClick={(event) => { event.stopPropagation(); pickJob(job.id, day); }}
                            draggable
                            onDragStart={(e) => { e.dataTransfer.setData("text/plain", job.id); onDragStart(job.id); }}
                            onDragEnd={onDragEnd}
                            className={cn(
                              "mb-1.5 block min-h-12 w-full cursor-grab rounded-md border border-l-[3px] px-2.5 py-2 text-left text-xs leading-5 break-words transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                              job.status === "ok"
                                ? "border-border border-l-primary bg-background hover:bg-muted/50"
                                : "border-amber-200 border-l-amber-600 bg-amber-50/70 hover:bg-amber-50",
                              picked === job.id && "ring-2 ring-primary",
                            )}
                          >
                            <b className="font-semibold text-foreground">{job.time}</b>
                            <br />
                            <span className="text-foreground">{[job.work, job.suburb].filter(Boolean).join(", ")}</span>
                            {job.customerName && (
                              <span className="mt-0.5 block text-muted-foreground">
                                {job.customerName}{job.customerPhone ? ` · ${job.customerPhone}` : ""}
                              </span>
                            )}
                            {job.notes && <span className="mt-0.5 block text-muted-foreground">{job.notes}</span>}
                          </button>
                        ))}
                        {canPlace && !cellJobs.length && (
                          <p className="px-1 py-1.5 text-xs font-medium text-muted-foreground">Put here</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </Card>
        ) : agenda.length > 0 ? (
          <div className="min-w-0 space-y-4">
            {agenda.map(({ day, jobs }) => (
              <Card key={day} aria-label={`Schedule for ${formatDay(day, "UTC")}`} className="gap-0 overflow-hidden py-0">
                {view === "week" && (
                  <CardHeader className="border-b bg-muted/40 px-4 py-2.5">
                    <h3 className="text-sm font-semibold text-foreground">{formatDay(day, "UTC")}</h3>
                  </CardHeader>
                )}
                <CardContent className="divide-y p-0">
                  {jobs.map(({ job, person }) => (
                    <button
                      key={job.id}
                      type="button"
                      id={`job-${job.id}`}
                      aria-pressed={picked === job.id}
                      className={cn(
                        "grid min-h-14 w-full gap-1 px-4 py-3 text-left text-sm break-words transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                        picked === job.id && "bg-accent",
                      )}
                      onClick={() => pickJob(job.id, day)}
                    >
                      <span className="text-xs font-medium tabular-nums text-muted-foreground">{job.time} · {person.name}</span>
                      <span className="font-semibold text-foreground">{[job.work, job.suburb].filter(Boolean).join(", ")}</span>
                      {job.customerName && (
                        <span className="text-xs text-muted-foreground">
                          {[job.customerName, job.customerPhone].filter(Boolean).join(" · ")}
                        </span>
                      )}
                      {job.notes && <span className="whitespace-pre-line text-xs text-muted-foreground">{job.notes}</span>}
                      {person.licenceText && person.licenceTone !== "ok" && (
                        <span className={cn("text-xs", LICENCE_TONE[person.licenceTone].text)}>{person.licenceText}</span>
                      )}
                    </button>
                  ))}
                </CardContent>
              </Card>
            ))}
          </div>
        ) : null}

        {data && showAside && (
          <div className="min-w-0 space-y-4">
            {!!unassigned.length && (
              <section aria-label="Unassigned jobs">
                <Card className="gap-0 overflow-hidden py-0">
                  <CardHeader className="flex flex-row items-center justify-between border-b bg-muted/40 px-4 py-3">
                    <h3 className="text-sm font-semibold text-foreground">Unassigned jobs</h3>
                    <Badge variant="secondary">{unassigned.length}</Badge>
                  </CardHeader>
                  <CardContent className="divide-y p-0">
                    {unassigned.map((job) => (
                      <button
                        key={job.id}
                        id={`job-${job.id}`}
                        type="button"
                        aria-pressed={picked === job.id}
                        draggable
                        onDragStart={(e) => { e.dataTransfer.setData("text/plain", job.id); onDragStart(job.id); }}
                        onDragEnd={onDragEnd}
                        onClick={() => pickJob(job.id, job.scheduledAt ? businessDay(0, new Date(job.scheduledAt), zone) : activeDay)}
                        className={cn(
                          "flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left text-sm break-words transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                          picked === job.id && "bg-accent",
                        )}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block break-words font-medium text-foreground">
                            {[job.work, job.suburb].filter(Boolean).join(", ")}
                          </span>
                          {job.customerName && (
                            <span className="block break-words text-xs text-muted-foreground">{job.customerName}</span>
                          )}
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {job.scheduledAt ? `${formatDay(job.scheduledAt, zone)} · ${job.time}` : "No time yet"}
                          </span>
                        </span>
                      </button>
                    ))}
                  </CardContent>
                </Card>
              </section>
            )}

            {picked != null && people.length > 0 && days.length > 0 ? (
              <section aria-label="Assign job">
                <Card>
                  <CardHeader className="pb-3">
                    <h3 className="text-sm font-semibold text-foreground">Assign job</h3>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="schedule-assign-day">Day</Label>
                      <NativeSelect
                        id="schedule-assign-day"
                        ref={picker}
                        className="w-full"
                        value={days.includes(keyboardDay) ? keyboardDay : days[0]}
                        onChange={(event) => setKeyboardDay(event.target.value)}
                      >
                        {days.map((d, i) => (
                          <NativeSelectOption key={d} value={d}>{dayLabels[i]}</NativeSelectOption>
                        ))}
                      </NativeSelect>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {people.map((p) => {
                        const blocked = p.licenceStatus === "blocked";
                        return (
                          <Button
                            key={p.id}
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-auto max-w-full whitespace-normal break-words py-2"
                            disabled={blocked}
                            aria-label={blocked ? `${p.name} is blocked: ${p.licenceText}` : p.name}
                            onClick={() => {
                              if (!blocked && picked) {
                                requestPlace(picked, p.id, days.includes(keyboardDay) ? keyboardDay : days[0]!);
                              }
                            }}
                          >
                            {p.name}{blocked ? ` · ${p.licenceText}` : ""}
                          </Button>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              </section>
            ) : picked ? (
              <p role="status" className="text-sm text-muted-foreground">
                There are no team members available for this assignment.
              </p>
            ) : null}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!pending}
        title="Assign this job?"
        confirmLabel="Assign"
        pending={assign.isPending}
        onCancel={() => setPending(null)}
        onConfirm={() => {
          if (!pending || !intent.current) return;
          assign.mutate(
            { jobId: pending.jobId, profileId: pending.personId, day: pending.day, idempotencyKey: intent.current.key },
            {
              onSuccess: () => {
                intent.current = null;
                focusJob.current = `job-${pending.jobId}`;
                setDayIndex(days.indexOf(pending.day));
                setAnnouncement(`${pending.jobTitle} assigned to ${pending.personName} on ${formatDay(pending.day, "UTC")}.`);
                setPending(null);
                setPicked(null);
              },
              onError: () => setPending(null),
            },
          );
        }}
      >
        <p>
          <strong className="text-foreground">{pending?.jobTitle}</strong>
          {pending?.customer && ` for ${pending.customer}`} will be assigned to{" "}
          <strong className="text-foreground">{pending?.personName}</strong> on{" "}
          <strong className="text-foreground">{pending ? formatDay(pending.day, "UTC") : ""}</strong>
          {pending?.time && ` at ${pending.time} (${zone})`} and appear on their schedule in the app.
        </p>
      </ConfirmDialog>
    </PanelPage>
  );
}
