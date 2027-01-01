import type { CalendarEvent } from '../types';
import { addDays, formatDateKey, startOfDay } from './dateUtils';

/**
 * Formats a Date into UTC iCalendar timestamp: YYYYMMDDTHHMMSSZ
 */
export function formatIcsUtcDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

/**
 * Formats a Date into local all-day iCalendar date value: YYYYMMDD
 */
export function formatIcsLocalDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/**
 * Generates an RFC 5545 compliant .ics (iCalendar) payload for one or more CalendarEvents,
 * including recurrence rules (RRULE), recurrence exceptions (EXDATE), booking status, and metadata.
 */
export function generateEventIcs<TMeta extends Record<string, unknown>>(
  eventOrEvents: CalendarEvent<TMeta> | CalendarEvent<TMeta>[],
  options?: { prodId?: string; calendarName?: string }
): string {
  const list = Array.isArray(eventOrEvents) ? eventOrEvents : [eventOrEvents];
  const prodId = options?.prodId ?? '-//ChronoKit//React Calendar Library//EN';
  const calName = options?.calendarName ?? 'ChronoKit Schedule';
  const dtStamp = formatIcsUtcDateTime(new Date());

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:${prodId}`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calName)}`,
  ];

  for (const ev of list) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${escapeIcsText(ev.id)}@chronokit.dev`);
    lines.push(`DTSTAMP:${dtStamp}`);

    if (ev.allDay) {
      const startDay = startOfDay(ev.start);
      // RFC 5545 DTEND for VALUE=DATE is exclusive (next day)
      const endExclusive = addDays(startOfDay(ev.end), 1);
      lines.push(`DTSTART;VALUE=DATE:${formatIcsLocalDate(startDay)}`);
      lines.push(`DTEND;VALUE=DATE:${formatIcsLocalDate(endExclusive)}`);
    } else {
      lines.push(`DTSTART:${formatIcsUtcDateTime(ev.start)}`);
      lines.push(`DTEND:${formatIcsUtcDateTime(ev.end)}`);
    }

    lines.push(`SUMMARY:${escapeIcsText(ev.title)}`);

    if (ev.description) {
      lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
    }

    const location =
      typeof ev.meta?.room === 'string'
        ? ev.meta.room
        : typeof ev.meta?.location === 'string'
        ? ev.meta.location
        : undefined;
    if (location) {
      lines.push(`LOCATION:${escapeIcsText(location)}`);
    }

    if (ev.status) {
      const icsStatus =
        ev.status === 'cancelled'
          ? 'CANCELLED'
          : ev.status === 'pending'
          ? 'TENTATIVE'
          : 'CONFIRMED';
      lines.push(`STATUS:${icsStatus}`);
    }

    if (ev.recurrence) {
      const freq = ev.recurrence.frequency.toUpperCase();
      const parts = [`FREQ=${freq}`];
      if (ev.recurrence.interval && ev.recurrence.interval > 1) {
        parts.push(`INTERVAL=${ev.recurrence.interval}`);
      }
      if (ev.recurrence.count) {
        parts.push(`COUNT=${ev.recurrence.count}`);
      }
      if (ev.recurrence.until) {
        parts.push(`UNTIL=${formatIcsUtcDateTime(ev.recurrence.until)}`);
      }
      lines.push(`RRULE:${parts.join(';')}`);

      if (ev.recurrence.exdates && ev.recurrence.exdates.length > 0) {
        const cleaned = ev.recurrence.exdates
          .map((d) => d.replace(/[^0-9]/g, ''))
          .filter((d) => d.length === 8);
        if (cleaned.length > 0) {
          lines.push(`EXDATE;VALUE=DATE:${cleaned.join(',')}`);
        }
      }
    }

    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

/**
 * Triggers a browser download of an `.ics` file for an event or schedule.
 */
export function downloadIcsFile(icsContent: string, filename = 'event.ics'): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const safeName = filename.endsWith('.ics') ? filename : `${filename}.ics`;
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', safeName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Adds a specific occurrence date key (`YYYY-MM-DD`) to a recurring event's `exdates` list
 * so that single occurrence is skipped while preserving the rest of the series.
 */
export function addRecurrenceExceptionDate<TMeta extends Record<string, unknown>>(
  masterEvent: CalendarEvent<TMeta>,
  occurrenceDate: Date | string
): CalendarEvent<TMeta> {
  if (!masterEvent.recurrence) return masterEvent;
  const dateKey =
    typeof occurrenceDate === 'string' ? occurrenceDate : formatDateKey(occurrenceDate);
  const existing = masterEvent.recurrence.exdates ?? [];
  if (existing.includes(dateKey)) return masterEvent;

  return {
    ...masterEvent,
    recurrence: {
      ...masterEvent.recurrence,
      exdates: [...existing, dateKey],
    },
  };
}
