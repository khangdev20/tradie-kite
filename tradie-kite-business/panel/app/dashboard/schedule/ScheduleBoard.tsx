"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, CarFront, TriangleAlert } from "lucide-react";
import {
  ChronoCalendar,
  getTimezoneShortLabel,
  type CalendarView,
  type EventDropPayload,
  type EventRenderContext,
  type SlotSelectPayload,
} from "@tradiemate/chronokit";
import { cn } from "../../../lib/utils";
import { useSchedule, useAssignJob } from "../../../lib/queries/facade";
import { schedulePeople, scheduleJobsFor, scheduleUnassigned } from "../../../lib/adapters/wave23";
import { WaitingJobs } from "./WaitingJobs";
import { AssignmentDialog, type Move } from "./AssignmentDialog";
import { Input } from "../../../components/ui/input";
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
import {
  PERSON_ROLE_LABEL,
  SCHEDULE_CATEGORIES,
  SCHEDULE_CHRONO_THEME,
  buildChronoAssignees,
  buildChronoEvents,
  businessNowWallDate,
  resolveDropAssignment,
  wallDateToYmd,
  ymdToWallDate,
  type ScheduleEventMeta,
} from "./chronokit-adapter";

type ScheduleView = "day" | "week" | "crew" | "agenda";

const VIEWS: ReadonlyArray<{ value: ScheduleView; label: string }> = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "crew", label: "Crew" },
  { value: "agenda", label: "Agenda" },
];

const LICENCE_TONE = {
  ok: { text: "text-muted-foreground", dot: "bg-success" },
  expiring: { text: "text-warning", dot: "bg-warning" },
  blocked: { text: "text-destructive", dot: "bg-destructive" },
  none: { text: "text-muted-foreground", dot: "bg-muted-foreground/50" },
} as const;

function toChronoView(view: ScheduleView, compact: boolean): CalendarView {
  if (view === "crew") return "resource";
  if (view === "day") return "day";
  if (view === "agenda") return "agenda";
  return compact ? "agenda" : "week";
}

function fromChronoView(view: CalendarView): ScheduleView {
  if (view === "resource") return "crew";
  if (view === "day") return "day";
  if (view === "agenda") return "agenda";
  return "week";
}

function wallTime(date: Date) {
  return [date.getHours(), date.getMinutes()].map(part => String(part).padStart(2, "0")).join(":");
}

function TravelChip({ travel, compact = false }: { travel: ScheduleEventMeta["travel"]; compact?: boolean }) {
  if (!travel) return null;
  const short = travel.gapMinutes < travel.minutes;
  const Icon = short ? TriangleAlert : CarFront;
  if (compact) return <span className={cn("mt-0.5 inline-flex w-fit max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-sm px-1 text-[11px] leading-4",
    short ? "bg-warning-container text-warning-container-foreground" : "bg-surface-container text-foreground")}
    title={`~${travel.minutes} min drive${travel.source === "distance" ? " (straight-line estimate)" : ""}`}>
    <Icon aria-hidden className="size-3 shrink-0" />~{travel.minutes} min
  </span>;
  return <span className={cn("inline-flex w-fit max-w-full items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium",
    short ? "bg-warning-container text-warning-container-foreground" : "bg-surface-container text-foreground")}>
    <Icon aria-hidden className="size-3.5 shrink-0" />
    <span>~{travel.minutes} min drive{travel.source === "distance" && " · approx."}{short && " · tight"}</span>
  </span>;
}

export function ScheduleBoard({ initialDay }: { initialDay?: string }) {
  const { timezone } = usePanelSession();
  const zone = timezone ?? BUSINESS_TZ;
  const [view, setView] = useState<ScheduleView>("week");
  const [dayIndex, setDayIndex] = useState(0);
  const [from, setFrom] = useState(() => initialDay ?? businessDay(0, new Date(), zone));
  const [calendarOpen, setCalendarOpen] = useState(false);
  const to = shiftDay(from, 6);
  const schedule = useSchedule(from, to);
  const assign = useAssignJob();
  const [picked, setPicked] = useState<string | null>(null);
  const [dropError, setDropError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [pending, setPending] = useState<Move | null>(null);
  const [keyboardDay, setKeyboardDay] = useState<string>("");
  const [keyboardTime, setKeyboardTime] = useState("");
  const picker = useRef<HTMLSelectElement>(null);
  const focusJob = useRef<string | undefined>(undefined);

  const data = schedule.data;
  const compact = useMediaQuery("(width < 72rem)");
  const isRangeView = view === "week" || view === "agenda";

  useEffect(() => {
    if (!data || focusJob.current === "") return;
    const id = focusJob.current ?? window.location.hash.slice(1);
    const target = id.startsWith("job-") ? document.getElementById(id) : null;
    if (!target && schedule.isFetching) return;
    target?.focus();
    focusJob.current = "";
  }, [data, announcement, schedule.isFetching]);

  useEffect(() => {
    if (picked) picker.current?.focus();
  }, [picked]);

  const people = useMemo(() => (data ? schedulePeople(data) : []), [data]);
  const days = useMemo(() => data?.days.map((d) => d.day) ?? [], [data]);
  const activeDay = days[dayIndex] ?? shiftDay(from, dayIndex);
  const dayLabels = useMemo(() => days.map((d) => formatDay(d, "UTC")), [days]);

  const unassigned = useMemo(
    () =>
      data
        ? scheduleUnassigned(data, zone).filter(
            (job) =>
              isRangeView ||
              !job.scheduledAt ||
              businessDay(0, new Date(job.scheduledAt), zone) === activeDay,
          )
        : [],
    [data, zone, isRangeView, activeDay],
  );

  const visibleDays = useMemo(() => (isRangeView ? days : [activeDay]), [isRangeView, days, activeDay]);

  const scheduledEntries = useMemo(() => {
    if (!data) return [];
    return visibleDays.flatMap((day) =>
      people.flatMap((person) =>
        scheduleJobsFor(data, person.id, day, zone).map((job) => ({ job, person, day })),
      ),
    );
  }, [data, visibleDays, people, zone]);

  const tightTrips = scheduledEntries.filter(({ job }) => job.travel && job.travel.gapMinutes < job.travel.minutes);

  const chronoEvents = useMemo(
    () => (data ? buildChronoEvents(data, people, days, zone, picked) : []),
    [data, people, days, zone, picked],
  );

  const chronoAssignees = useMemo(
    () => buildChronoAssignees(people, activeDay),
    [people, activeDay],
  );

  const chronoWeekDays = useMemo(() => {
    if (days.length > 0) return days.map((d) => ymdToWallDate(d));
    return Array.from({ length: 7 }, (_, i) => ymdToWallDate(shiftDay(from, i)));
  }, [days, from]);

  const chronoView = toChronoView(view, compact);
  const anchorWallDate = useMemo(
    () => ymdToWallDate(isRangeView ? (days[0] ?? from) : activeDay),
    [isRangeView, days, from, activeDay],
  );
  const todayWallDate = useMemo(() => businessNowWallDate(zone), [zone]);
  const businessTzLabel = useMemo(() => getTimezoneShortLabel(zone), [zone]);

  const hasScheduledJobs = scheduledEntries.length > 0 || unassigned.some((job) => job.scheduledAt);
  const showCalendar =
    Boolean(data && !schedule.error) &&
    (scheduledEntries.length > 0 || (view === "crew" && people.length > 0) || (picked != null && people.length > 0));
  const waiting = data?.unscheduledJobs ?? [];
  const showAside = Boolean(waiting.length || unassigned.length || picked);
  const emptyTitle = isRangeView ? "No jobs scheduled this week" : "No jobs scheduled for this day";

  function navigate(start: string, index = 0) {
    setFrom(start);
    setDayIndex(index);
    setPicked(null);
    setDropError(null);
    setAnnouncement("");
    assign.reset();
  }

  function shift(direction: number) {
    if (isRangeView) navigate(shiftDay(from, 7 * direction));
    else if (dayIndex + direction < 0) navigate(shiftDay(from, -7), 6);
    else if (dayIndex + direction > 6) navigate(shiftDay(from, 7));
    else navigate(from, dayIndex + direction);
  }

  function pickJob(id: string, day: string) {
    setPicked((current) => (current === id ? null : id));
    setKeyboardDay(day);
    setKeyboardTime((unassigned.find(j => j.id === id) ?? chronoEvents.find(e => e.meta.jobId === id)?.meta)?.time ?? "");
    setDropError(null);
    setAnnouncement("");
    assign.reset();
  }

  const conflict =
    dropError ??
    (assign.error instanceof PanelApiError
      ? ((assign.error.details as { reason?: string } | undefined)?.reason ?? assign.error.message)
      : assign.error?.message);

  function requestPlace(jobId: string, personId: string, day: string, chosenTime?: string) {
    const person = people.find((p) => p.id === personId);
    if (!person) return;
    if (person.licenceStatus === "blocked") {
      setDropError(`${person.name} cannot be assigned: ${person.licenceText ?? "Licence expired"}.`);
      return;
    }
    const job =
      unassigned.find((j) => j.id === jobId) ??
      scheduledEntries.find((entry) => entry.job.id === jobId)?.job ??
      chronoEvents.find((ev) => ev.meta.jobId === jobId)?.meta;
    if (!job || !days.includes(day)) return;
    setDropError(null);
    const time = chosenTime ?? job.time;
    if (job.version !== undefined && (!time || !timezone)) {
      setDropError("Choose a time and check the business time zone.");
      return;
    }
    setPending({
      opener: document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null,
      jobId,
      body: { profileId: personId, day, ...(job.version !== undefined && { time, timezone: zone, expectedVersion: job.version }) },
      personName: person.name,
      jobTitle: job.work,
      customer: job.customerName,
      day,
      time,
    });
  }

  function handleChronoDrop(payload: EventDropPayload<ScheduleEventMeta>) {
    const result = resolveDropAssignment(payload, people, days);
    if (!result.ok) {
      setDropError(result.message);
      return;
    }
    requestPlace(result.jobId, result.personId, result.day, wallTime(payload.newStart));
  }

  function handleSlotSelect(payload: SlotSelectPayload) {
    if (!picked) return;
    const targetDay = wallDateToYmd(payload.start);
    if (days.includes(targetDay)) {
      setKeyboardDay(targetDay);
    }
    if (payload.assigneeId) {
      requestPlace(picked, payload.assigneeId, targetDay, wallTime(payload.start));
      return;
    }
    const pickedEvent = chronoEvents.find((ev) => ev.meta.jobId === picked);
    if (pickedEvent) {
      requestPlace(picked, pickedEvent.meta.personId, targetDay, wallTime(payload.start));
    }
  }

  function renderScheduleEvent(ctx: EventRenderContext<ScheduleEventMeta>) {
    const { meta } = ctx.event;
    const isSelected = picked === meta.jobId;
    const isConfirmed = meta.status === "ok";
    const title = [meta.work, meta.suburb].filter(Boolean).join(", ");
    const customerLine = meta.customerName
      ? [meta.customerName, meta.customerPhone].filter(Boolean).join(" · ")
      : null;

    if (ctx.view === "agenda") {
      return (
        <div
          className={cn(
            "grid min-h-14 w-full gap-1 rounded-md border border-l-[3px] px-3.5 py-2.5 text-left text-sm break-words transition-colors",
            isConfirmed
              ? "border-border border-l-primary bg-card hover:bg-surface-container"
              : "border-warning/25 border-l-warning bg-warning-container/70 hover:bg-warning-container",
            isSelected && "ring-2 ring-primary",
          )}
        >
          <span className="text-xs font-medium tabular-nums text-muted-foreground">
            {meta.time} · {meta.personName}
          </span>
          <span className="font-semibold text-foreground">{title}</span>
          <TravelChip travel={meta.travel} />
          {customerLine && <span className="text-xs text-muted-foreground">{customerLine}</span>}
          {meta.notes && <span className="whitespace-pre-line text-xs text-muted-foreground">{meta.notes}</span>}
          {meta.licenceText && meta.licenceTone !== "ok" && (
            <span className={cn("text-xs", LICENCE_TONE[meta.licenceTone].text)}>{meta.licenceText}</span>
          )}
        </div>
      );
    }

    return (
      <div
        className={cn(
          "flex h-full w-full flex-col justify-start overflow-hidden rounded-md border border-l-[3px] px-2 py-1 text-left text-xs leading-[1.3] transition-colors",
          isConfirmed
            ? "border-border border-l-primary bg-card hover:bg-surface-container"
            : "border-warning/25 border-l-warning bg-warning-container/80 hover:bg-warning-container",
          isSelected && "ring-2 ring-primary",
          ctx.isDragging && "opacity-60",
        )}
      >
        <div className="flex shrink-0 items-center gap-1 truncate">
          <span className="font-semibold tabular-nums text-foreground">{meta.time}</span>
          {ctx.view !== "resource" && (
            <span className="truncate text-[11px] text-muted-foreground">· {meta.personName}</span>
          )}
        </div>
        <div className="shrink-0 truncate font-medium text-foreground">{title}</div>
        <TravelChip travel={meta.travel} compact />
        {customerLine && (
          <div className="shrink-0 truncate text-[11px] text-muted-foreground">{customerLine}</div>
        )}
        {meta.notes && (
          <div className="truncate text-[11px] text-muted-foreground">{meta.notes}</div>
        )}
      </div>
    );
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
      <p role="status" className="text-sm font-medium text-success empty:hidden">
        {announcement}
      </p>

      {conflict && (
        <Alert variant="destructive">
          <AlertDescription>{conflict} Check the schedule before trying again.</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto min-w-0 flex-1 basis-56">
          <h2 aria-live="polite" className="text-base font-semibold tracking-tight text-foreground">
            {isRangeView
              ? `${formatDay(from, "UTC")} to ${formatDay(to, "UTC")}`
              : formatDay(activeDay, "UTC")}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="min-h-11 min-w-11"
            aria-label={isRangeView ? "Previous week" : "Previous day"}
            onClick={() => shift(-1)}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="min-h-11 min-w-11"
            aria-label={isRangeView ? "Next week" : "Next day"}
            onClick={() => shift(1)}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => navigate(businessDay(0, new Date(), zone))}
          >
            Today
          </Button>
          <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" className="min-h-11" aria-label="Choose date">
                <CalendarIcon className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">Pick date</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <Calendar
                mode="single"
                selected={ymdToWallDate(activeDay)}
                onSelect={(selectedDate) => {
                  if (!selectedDate) return;
                  navigate(wallDateToYmd(selectedDate));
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
          onChange={(next) => {
            setView(next);
            setPicked(null);
            setDropError(null);
            setAnnouncement("");
          }}
        />
      </div>

      {data && !schedule.error && people.length > 0 && showCalendar && view !== "crew" && (
        <section aria-label="Team roster" className="flex flex-wrap gap-2">
          {people.map((person) => (
            <div
              key={person.id}
              className="flex items-center gap-2.5 rounded-lg border bg-card px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <span className="font-medium text-foreground">{person.name}</span>
                {person.role && (
                  <span className="ml-1.5 text-muted-foreground">{PERSON_ROLE_LABEL[person.role]}</span>
                )}
              </div>
              {person.licenceText && (
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 border-l pl-2.5",
                    LICENCE_TONE[person.licenceTone].text,
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn("inline-block size-2 rounded-full", LICENCE_TONE[person.licenceTone].dot)}
                  />
                  {person.licenceText}
                </span>
              )}
            </div>
          ))}
        </section>
      )}

      {tightTrips.length > 0 && <section aria-label="Travel time warnings"
        className="grid max-h-48 gap-2 overflow-y-auto" tabIndex={tightTrips.length > 1 ? 0 : undefined}>
        {tightTrips.map(({ job, person, day }) => {
          const trip = job.travel!;
          return <div key={job.id} className="flex items-start gap-2 rounded-lg border border-warning/25 bg-warning-container px-4 py-3 text-sm text-warning-container-foreground">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            <p className="break-words"><strong className="font-medium">Travel time warning · {person.name}</strong>
              {" · "}{formatDay(day, "UTC")} at {job.time} · {job.work}<br />
              {trip.gapMinutes < 0 ? `Appointments overlap by ${-trip.gapMinutes} min` : `${trip.gapMinutes} min available`}
              {" · "}~{trip.minutes} min drive{trip.fromSuburb && ` from ${trip.fromSuburb}`}
              {job.suburb && ` to ${job.suburb}`}{trip.source === "distance" && " (straight-line estimate)"}
            </p>
          </div>;
        })}
      </section>}

      {schedule.isLoading && <LoadingState label="Loading schedule" />}
      {schedule.error && (
        <ErrorState message={schedule.error.message} onRetry={() => schedule.refetch()} />
      )}
      {data && !schedule.error && !hasScheduledJobs && !picked && !waiting.length && (
        <EmptyState
          title={emptyTitle}
          message={
            unassigned.length
              ? "Select an unassigned job to choose a day and a team member."
              : "Select New job to book work for a customer."
          }
        />
      )}

      {picked && people.length > 0 && days.length > 0 && (
        <Alert role="status">
          <AlertDescription>Job selected. Choose a day and a team member.</AlertDescription>
        </Alert>
      )}

      <div
        className={cn(
          "grid items-start gap-6",
          showAside && showCalendar && "xl:grid-cols-[minmax(0,1fr)_320px]",
        )}
      >
        {showCalendar && data ? (
          <Card className="order-last min-w-0 overflow-hidden py-0 xl:order-first">
            <div
              className={cn(
                "w-full",
                chronoView === "agenda" ? "min-h-[320px] max-h-[680px] flex flex-col" : "h-[680px]",
              )}
            >
              <ChronoCalendar<ScheduleEventMeta>
                events={chronoEvents}
                categories={SCHEDULE_CATEGORIES}
                assignees={chronoAssignees}
                view={chronoView}
                anchorDate={anchorWallDate}
                weekDays={chronoWeekDays}
                timeZoneLabel={businessTzLabel}
                todayDate={todayWallDate}
                agendaWindowDays={Math.max(1, days.length || 7)}
                theme={SCHEDULE_CHRONO_THEME}
                modules={{
                  toolbar: false,
                  sidebar: false,
                  views: ["week", "resource", "day", "agenda"],
                }}
                enableDragAndDrop
                enableResize={false}
                enableSlotSelection={picked != null}
                enableEventClick
                animateEventJoin={false}
                slots={{ renderEvent: renderScheduleEvent }}
                onViewChange={(next) => setView(fromChronoView(next))}
                onAnchorDateChange={(nextDate) => navigate(wallDateToYmd(nextDate))}
                onEventClick={(event) => pickJob(event.meta.jobId, event.meta.day)}
                onEventDrop={handleChronoDrop}
                onSlotSelect={handleSlotSelect}
              />
            </div>
          </Card>
        ) : null}

        {data && !schedule.error && (
          <div className={cn("min-w-0 space-y-4", !showAside && "contents")}>
            <WaitingJobs
              jobs={waiting}
              people={people}
              timezone={timezone ?? null}
              onScheduled={(id, day, message) => {
                const index = days.indexOf(day);
                if (index < 0) navigate(day);
                else navigate(from, index);
                focusJob.current = `job-${id}`;
                setAnnouncement(message);
              }}
            />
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
                        onClick={() =>
                          pickJob(
                            job.id,
                            job.scheduledAt ? businessDay(0, new Date(job.scheduledAt), zone) : activeDay,
                          )
                        }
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
                            <span className="block break-words text-xs text-muted-foreground">
                              {job.customerName}
                            </span>
                          )}
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {job.scheduledAt
                              ? `${formatDay(job.scheduledAt, zone)} · ${job.time}`
                              : "No time yet"}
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
                        className="h-11 w-full"
                        value={days.includes(keyboardDay) ? keyboardDay : days[0]}
                        onChange={(event) => setKeyboardDay(event.target.value)}
                      >
                        {days.map((d, i) => (
                          <NativeSelectOption key={d} value={d}>
                            {dayLabels[i]}
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="schedule-assign-time">Time</Label>
                      <Input id="schedule-assign-time" className="min-h-11" type="time" value={keyboardTime}
                        onChange={event => setKeyboardTime(event.target.value)} />
                      <p className="text-xs text-muted-foreground">Business time · {zone}</p>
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
                            className="h-auto min-h-11 max-w-full whitespace-normal break-words py-2"
                            disabled={blocked}
                            aria-label={blocked ? `${p.name} is blocked: ${p.licenceText}` : p.name}
                            onClick={() => {
                              if (!blocked && picked) {
                                requestPlace(
                                  picked,
                                  p.id,
                                  days.includes(keyboardDay) ? keyboardDay : days[0]!,
                                keyboardTime,
                                );
                              }
                            }}
                          >
                            {p.name}
                            {blocked ? ` · ${p.licenceText}` : ""}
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

      {pending && <AssignmentDialog
        move={pending} pending={assign.isPending} zone={zone}
        onCancel={() => setPending(null)}
        onSave={(body, idempotencyKey) => {
          assign.mutate({ jobId: pending.jobId, body, idempotencyKey }, {
            onSuccess: ({ notification }) => {
              focusJob.current = `job-${pending.jobId}`;
              const nextIdx = days.indexOf(pending.day);
              if (nextIdx >= 0) setDayIndex(nextIdx);
              const delivery = notification === "submitted" ? " SMS submitted."
                : notification === "unknown" ? " SMS delivery unconfirmed. Check before contacting the customer."
                : notification === "not_sent" ? " SMS was not sent. Contact the customer separately." : "";
              setAnnouncement(`${pending.jobTitle} assigned to ${pending.personName} on ${formatDay(pending.day, "UTC")} at ${pending.time}.${delivery}`);
              setPending(null);
              setPicked(null);
            },
            onError: () => setPending(null),
          });
        }}
      />}
    </PanelPage>
  );
}
