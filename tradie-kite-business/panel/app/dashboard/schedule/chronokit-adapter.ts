import type {
  CalendarAssignee,
  CalendarCategory,
  CalendarEvent,
  CalendarThemeConfig,
  EventDropPayload,
} from "@tradiemate/chronokit";
import type { ScheduleResponse } from "@tradiemate/contracts/panel";
import { scheduleJobsFor, type SchedulePerson } from "../../../lib/adapters/wave23";

export const DEFAULT_JOB_DURATION_MINUTES = 60;

export const PERSON_ROLE_LABEL: Record<NonNullable<SchedulePerson["role"]>, string> = {
  owner: "Owner",
  manager: "Manager",
  tradie: "Tradie",
};

export const SCHEDULE_CATEGORIES: CalendarCategory[] = [
  { id: "confirmed", name: "Confirmed", color: "#2E6B45", visible: true },
  { id: "waiting", name: "Awaiting confirmation", color: "#8A5203", visible: true },
];

export const SCHEDULE_CHRONO_THEME: CalendarThemeConfig = {
  colorScheme: "light",
  accentColor: "var(--primary)",
  colors: {
    canvas: "var(--background)",
    surface: "var(--card)",
    surfaceSubtle: "var(--surface-container)",
    hover: "var(--surface-container)",
    border: "var(--border)",
    borderSubtle: "var(--border)",
    textPrimary: "var(--foreground)",
    textSecondary: "var(--foreground)",
    textMuted: "var(--muted-foreground)",
    accent: "var(--primary)",
    accentSoft: "var(--primary-container)",
    accentText: "var(--primary-foreground)",
    todayIndicator: "var(--primary)",
  },
  eventStyle: "tinted",
  borderRadius: "soft",
  density: "spacious",
  showWeekends: true,
  weekStartsOn: 1,
  timeFormat: "12h",
  locale: "en-AU",
  snapMinutes: 15,
};

export interface ScheduleEventMeta extends Record<string, unknown> {
  version?: number;
  travel?: ScheduleResponse["unassigned"][number]["travel"];
  jobId: string;
  personId: string;
  personName: string;
  personRole: SchedulePerson["role"];
  licenceStatus: SchedulePerson["licenceStatus"];
  licenceTone: SchedulePerson["licenceTone"];
  licenceText: string | null;
  day: string;
  time: string;
  work: string;
  suburb: string;
  status: "ok" | "waiting";
  customerName: string | null;
  customerPhone: string | null;
  notes: string | null;
}

export function ymdToWallDate(ymd: string, hours = 0, minutes = 0): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y || 2027, (m || 1) - 1, d || 1, hours, minutes, 0, 0);
}

export function wallDateToYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function utcIsoToBusinessWallDate(
  iso: string,
  timeZone: string,
): { date: Date; ymd: string; hours: number; minutes: number } {
  const parsed = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(parsed);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);

  const year = get("year");
  const month = get("month");
  const day = get("day");
  const hours = get("hour") === 24 ? 0 : get("hour");
  const minutes = get("minute");
  const ymd = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  return {
    date: new Date(year, month - 1, day, hours, minutes, 0, 0),
    ymd,
    hours,
    minutes,
  };
}

export function businessNowWallDate(timeZone: string, now: Date = new Date()): Date {
  return utcIsoToBusinessWallDate(now.toISOString(), timeZone).date;
}

const ASSIGNEE_COLOR: Record<SchedulePerson["licenceTone"], string> = {
  ok: "#2E6B45",
  expiring: "#8A5203",
  blocked: "#C53030",
  none: "#5A5955",
};

export function buildChronoAssignees(
  people: SchedulePerson[],
  activeDay: string,
): CalendarAssignee[] {
  const dayStart = ymdToWallDate(activeDay, 0, 0);
  const dayEnd = ymdToWallDate(activeDay, 23, 59);

  return people.map((person) => {
    const blocked = person.licenceStatus === "blocked";
    const roleParts = [
      person.role ? PERSON_ROLE_LABEL[person.role] : null,
      person.licenceText,
    ].filter(Boolean);

    return {
      id: person.id,
      name: person.name,
      role: roleParts.join(" · ") || undefined,
      color: ASSIGNEE_COLOR[person.licenceTone],
      available: !blocked,
      workingHours: {
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        startMinutes: 7 * 60,
        endMinutes: 18 * 60,
      },
      blockedSlots: blocked
        ? [
            {
              id: `licence-blocked-${person.id}-${activeDay}`,
              start: dayStart,
              end: dayEnd,
              reason: person.licenceText ?? "Licence expired",
            },
          ]
        : [],
    };
  });
}

export function buildChronoEvents(
  data: ScheduleResponse,
  people: SchedulePerson[],
  days: string[],
  timeZone: string,
  pickedJobId: string | null,
): CalendarEvent<ScheduleEventMeta>[] {
  const events: CalendarEvent<ScheduleEventMeta>[] = [];

  for (const day of days) {
    for (const person of people) {
      const jobs = scheduleJobsFor(data, person.id, day, timeZone);
      for (const job of jobs) {
        let start: Date;
        let end: Date;
        let allDay = false;

        if (job.scheduledAt) {
          const projected = utcIsoToBusinessWallDate(job.scheduledAt, timeZone);
          start = projected.date;
          const endMinutes = Math.min(
            23 * 60 + 59,
            projected.hours * 60 + projected.minutes + (job.durationMinutes ?? DEFAULT_JOB_DURATION_MINUTES),
          );
          end = new Date(
            start.getFullYear(),
            start.getMonth(),
            start.getDate(),
            Math.floor(endMinutes / 60),
            endMinutes % 60,
            0,
            0,
          );
        } else {
          start = ymdToWallDate(day, 8, 0);
          end = ymdToWallDate(day, 9, 0);
          allDay = true;
        }

        const title = [job.work, job.suburb].filter(Boolean).join(", ");
        const ariaParts = [job.time, person.name, title, job.customerName].filter(Boolean);
        if (job.travel) {
          ariaParts.push(`Estimated drive ${job.travel.minutes} minutes`);
          if (job.travel.minutes > job.travel.gapMinutes) ariaParts.push("Not enough travel time");
        }

        events.push({
          id: job.id,
          elementId: `job-${job.id}`,
          selected: pickedJobId === job.id,
          ariaLabel: ariaParts.join(" · "),
          title,
          start,
          end,
          allDay,
          calendarId: job.status === "ok" ? "confirmed" : "waiting",
          color: job.status === "ok" ? "#2E6B45" : "#8A5203",
          assigneeIds: [person.id],
          status: job.status === "ok" ? "confirmed" : "pending",
          meta: {
            jobId: job.id, version: job.version, travel: job.travel,
            personId: person.id,
            personName: person.name,
            personRole: person.role,
            licenceStatus: person.licenceStatus,
            licenceTone: person.licenceTone,
            licenceText: person.licenceText,
            day,
            time: job.time,
            work: job.work,
            suburb: job.suburb,
            status: job.status,
            customerName: job.customerName,
            customerPhone: job.customerPhone,
            notes: job.notes,
          },
        });
      }
    }
  }

  return events;
}

export type DropAssignmentResult =
  | { ok: true; jobId: string; personId: string; day: string }
  | { ok: false; reason: "blocked" | "out-of-range" | "missing-person"; message: string };

export function resolveDropAssignment(
  payload: EventDropPayload<ScheduleEventMeta>,
  people: SchedulePerson[],
  allowedDays: string[],
): DropAssignmentResult {
  const targetDay = wallDateToYmd(payload.newStart);
  const targetPersonId = payload.newAssigneeIds?.[0] ?? payload.event.meta.personId;
  const person = people.find((p) => p.id === targetPersonId);

  if (!person) {
    return {
      ok: false,
      reason: "missing-person",
      message: "Team member is no longer available on this schedule.",
    };
  }

  if (person.licenceStatus === "blocked") {
    return {
      ok: false,
      reason: "blocked",
      message: `${person.name} cannot be assigned: ${person.licenceText ?? "Licence expired"}.`,
    };
  }

  if (!allowedDays.includes(targetDay)) {
    return {
      ok: false,
      reason: "out-of-range",
      message: "Drop target is outside the loaded schedule window.",
    };
  }

  return {
    ok: true,
    jobId: payload.event.meta.jobId,
    personId: person.id,
    day: targetDay,
  };
}
