import type {
  CalendarEvent,
  CalendarLocale,
  CalendarView,
  TimeFormat,
  WeekStartDay,
} from '../types';

export const MINUTES_IN_DAY = 24 * 60;

export const COMMON_TIMEZONES: Array<{ id: string; label: string }> = [
  { id: 'local', label: 'Local Browser Time' },
  { id: 'Australia/Brisbane', label: 'Brisbane (AEST)' },
  { id: 'Australia/Sydney', label: 'Sydney (AEST/AEDT)' },
  { id: 'America/New_York', label: 'New York (ET)' },
  { id: 'America/Los_Angeles', label: 'Los Angeles (PT)' },
  { id: 'Europe/London', label: 'London (GMT/BST)' },
  { id: 'Asia/Ho_Chi_Minh', label: 'Ho Chi Minh (ICT)' },
  { id: 'Asia/Tokyo', label: 'Tokyo (JST)' },
];

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

export function endOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function isToday(date: Date, now: Date = new Date()): boolean {
  return isSameDay(date, now);
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function addWeeks(date: Date, weeks: number): Date {
  return addDays(date, weeks * 7);
}

export function addMonths(date: Date, months: number): Date {
  const next = new Date(date);
  const targetMonth = next.getMonth() + months;
  const originalDate = next.getDate();
  next.setDate(1);
  next.setMonth(targetMonth);
  const lastDayOfTarget = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(originalDate, lastDayOfTarget));
  return next;
}

export function getStartOfWeek(date: Date, weekStartsOn: WeekStartDay): Date {
  const d = startOfDay(date);
  const day = d.getDay(); // 0 (Sun) - 6 (Sat)
  const diff = (day - weekStartsOn + 7) % 7;
  return addDays(d, -diff);
}

export function getWeekDays(
  anchorDate: Date,
  weekStartsOn: WeekStartDay,
  showWeekends: boolean
): Date[] {
  const start = getStartOfWeek(anchorDate, weekStartsOn);
  const days: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const day = addDays(start, i);
    const dow = day.getDay();
    if (!showWeekends && (dow === 0 || dow === 6)) continue;
    days.push(day);
  }
  return days;
}

export function getMonthGrid(anchorDate: Date, weekStartsOn: WeekStartDay): Date[] {
  const firstOfMonth = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
  const gridStart = getStartOfWeek(firstOfMonth, weekStartsOn);
  const cells: Date[] = [];
  for (let i = 0; i < 42; i++) {
    cells.push(addDays(gridStart, i));
  }
  return cells;
}

export function getMinutesFromMidnight(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

export function setMinutesOnDay(day: Date, totalMinutes: number): Date {
  const clamped = Math.max(0, Math.min(MINUTES_IN_DAY, Math.round(totalMinutes)));
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, mins, 0, 0);
}

export function snapMinutes(minutes: number, step: number = 15): number {
  const safeStep = Math.max(1, step);
  return Math.round(minutes / safeStep) * safeStep;
}

export function computeDroppedEventTimes<TMeta extends Record<string, unknown>>(
  event: CalendarEvent<TMeta>,
  targetDay: Date,
  targetStartMinutes: number,
  snapStep: number = 15
): { newStart: Date; newEnd: Date } {
  const durationMinutes = Math.max(
    snapStep,
    Math.round((event.end.getTime() - event.start.getTime()) / 60000)
  );
  const snappedStart = snapMinutes(targetStartMinutes, snapStep);
  const maxStart = Math.max(0, MINUTES_IN_DAY - durationMinutes);
  const clampedStart = Math.max(0, Math.min(maxStart, snappedStart));
  const newStart = setMinutesOnDay(targetDay, clampedStart);
  const newEnd = setMinutesOnDay(targetDay, Math.min(MINUTES_IN_DAY, clampedStart + durationMinutes));
  return { newStart, newEnd };
}

export function computeMovedToDateTimes<TMeta extends Record<string, unknown>>(
  event: CalendarEvent<TMeta>,
  targetDay: Date
): { newStart: Date; newEnd: Date } {
  const deltaDays = Math.round(
    (startOfDay(targetDay).getTime() - startOfDay(event.start).getTime()) / 86400000
  );
  return {
    newStart: addDays(event.start, deltaDays),
    newEnd: addDays(event.end, deltaDays),
  };
}

export function computeResizedEventTimes<TMeta extends Record<string, unknown>>(
  event: CalendarEvent<TMeta>,
  edge: 'top' | 'bottom',
  targetMinutes: number,
  snapStep: number = 15,
  minDuration: number = 15
): { newStart: Date; newEnd: Date } {
  const startDay = startOfDay(event.start);
  const curStartMin = getMinutesFromMidnight(event.start);
  const curEndMin =
    isSameDay(event.start, event.end)
      ? getMinutesFromMidnight(event.end)
      : MINUTES_IN_DAY;

  const snapped = snapMinutes(targetMinutes, snapStep);

  if (edge === 'bottom') {
    const nextEnd = Math.max(curStartMin + minDuration, Math.min(MINUTES_IN_DAY, snapped));
    return {
      newStart: new Date(event.start),
      newEnd: setMinutesOnDay(startDay, nextEnd),
    };
  }

  // top edge
  const nextStart = Math.max(0, Math.min(curEndMin - minDuration, snapped));
  return {
    newStart: setMinutesOnDay(startDay, nextStart),
    newEnd: new Date(event.end),
  };
}

const INTL_FORMATTER_CACHE = new Map<string, Intl.DateTimeFormat>();

function getCachedDateTimeFormat(
  locale: string,
  cacheKey: string,
  options: Intl.DateTimeFormatOptions
): Intl.DateTimeFormat {
  const fullKey = `${locale}::${cacheKey}`;
  let formatter = INTL_FORMATTER_CACHE.get(fullKey);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, options);
    INTL_FORMATTER_CACHE.set(fullKey, formatter);
  }
  return formatter;
}

export function getTimezoneShortLabel(timeZone?: string, date: Date = new Date()): string {
  const isCustom = Boolean(timeZone && timeZone !== 'local');
  const tzKey = isCustom ? timeZone! : 'local';
  try {
    const formatter = getCachedDateTimeFormat('en-US', `tzShort::${tzKey}`, {
      timeZone: isCustom ? timeZone : undefined,
      timeZoneName: 'shortOffset',
    });
    const parts = formatter.formatToParts(date);
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value;
    if (tzPart) return tzPart;
  } catch {
    // Fallback below
  }
  const offsetMin = -date.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const hours = Math.floor(Math.abs(offsetMin) / 60);
  return `GMT${sign}${hours}`;
}

export function formatTime(
  date: Date,
  timeFormat: TimeFormat,
  locale: CalendarLocale,
  timeZone?: string
): string {
  if (timeZone && timeZone !== 'local') {
    try {
      const loc = locale === 'vi-VN' ? 'vi-VN' : locale === 'en-AU' ? 'en-AU' : 'en-US';
      const formatter = getCachedDateTimeFormat(loc, `time::${timeFormat}::${timeZone}`, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: timeFormat === '12h',
        timeZone,
      });
      return formatter.format(date);
    } catch {
      // Fall through to local formatting if an invalid timezone is supplied
    }
  }

  const hours = date.getHours();
  const minutes = date.getMinutes();
  const mm = minutes.toString().padStart(2, '0');

  if (timeFormat === '24h') {
    return `${hours.toString().padStart(2, '0')}:${mm}`;
  }

  const period = hours >= 12 ? (locale === 'vi-VN' ? 'CH' : 'PM') : (locale === 'vi-VN' ? 'SA' : 'AM');
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${h12}:${mm} ${period}`;
}

export function formatHourLabel(hour: number, timeFormat: TimeFormat, locale: CalendarLocale): string {
  if (timeFormat === '24h') {
    return `${hour.toString().padStart(2, '0')}:00`;
  }
  if (hour === 0) return locale === 'vi-VN' ? '12 SA' : '12 AM';
  if (hour === 12) return locale === 'vi-VN' ? '12 CH' : '12 PM';
  if (hour < 12) return `${hour} ${locale === 'vi-VN' ? 'SA' : 'AM'}`;
  return `${hour - 12} ${locale === 'vi-VN' ? 'CH' : 'PM'}`;
}

export function formatMinutesLabel(minutes: number, timeFormat: TimeFormat = '24h'): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (timeFormat === '24h') {
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
  }
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m.toString().padStart(2, '0')} ${period}`;
}

export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = (date.getMonth() + 1).toString().padStart(2, '0');
  const d = date.getDate().toString().padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const EN_WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const VI_WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export function formatWeekdayShort(date: Date, locale: CalendarLocale): string {
  if (locale === 'vi-VN') {
    return VI_WEEKDAY_SHORT[date.getDay()];
  }
  return EN_WEEKDAY_SHORT[date.getDay()];
}

export function formatHeaderTitle(
  anchorDate: Date,
  view: CalendarView,
  locale: CalendarLocale,
  weekStartsOn: WeekStartDay
): string {
  if (view === 'month') {
    if (locale === 'vi-VN') {
      return `Tháng ${anchorDate.getMonth() + 1}, ${anchorDate.getFullYear()}`;
    }
    return getCachedDateTimeFormat('en-US', 'monthLongYear', {
      month: 'long',
      year: 'numeric',
    }).format(anchorDate);
  }

  if (view === 'week') {
    const start = getStartOfWeek(anchorDate, weekStartsOn);
    const end = addDays(start, 6);
    if (locale === 'vi-VN') {
      if (start.getMonth() === end.getMonth()) {
        return `${start.getDate()} – ${end.getDate()} Thg ${start.getMonth() + 1}, ${start.getFullYear()}`;
      }
      return `${start.getDate()} Thg ${start.getMonth() + 1} – ${end.getDate()} Thg ${end.getMonth() + 1}, ${start.getFullYear()}`;
    }
    if (locale === 'en-AU') {
      const fmtMonth = getCachedDateTimeFormat('en-AU', 'monthShort', { month: 'short' });
      if (start.getMonth() === end.getMonth()) {
        return `${start.getDate()} – ${end.getDate()} ${fmtMonth.format(start)} ${start.getFullYear()}`;
      }
      return `${start.getDate()} ${fmtMonth.format(start)} – ${end.getDate()} ${fmtMonth.format(end)} ${end.getFullYear()}`;
    }
    const fmtMonth = getCachedDateTimeFormat('en-US', 'monthShort', { month: 'short' });
    if (start.getMonth() === end.getMonth()) {
      return `${fmtMonth.format(start)} ${start.getDate()} – ${end.getDate()}, ${start.getFullYear()}`;
    }
    return `${fmtMonth.format(start)} ${start.getDate()} – ${fmtMonth.format(end)} ${end.getDate()}, ${end.getFullYear()}`;
  }

  if (view === 'agenda') {
    const start = startOfDay(anchorDate);
    const end = addDays(start, 13);
    if (locale === 'vi-VN') {
      if (start.getMonth() === end.getMonth()) {
        return `Lịch trình · ${start.getDate()} – ${end.getDate()} Thg ${start.getMonth() + 1}, ${end.getFullYear()}`;
      }
      return `Lịch trình · ${start.getDate()} Thg ${start.getMonth() + 1} – ${end.getDate()} Thg ${end.getMonth() + 1}, ${end.getFullYear()}`;
    }
    const fmtMonth = getCachedDateTimeFormat('en-US', 'monthShort', { month: 'short' });
    if (start.getMonth() === end.getMonth()) {
      return `Agenda · ${fmtMonth.format(start)} ${start.getDate()} – ${end.getDate()}, ${end.getFullYear()}`;
    }
    return `Agenda · ${fmtMonth.format(start)} ${start.getDate()} – ${fmtMonth.format(end)} ${end.getDate()}, ${end.getFullYear()}`;
  }

  // Day view & Resource (Staff) view
  if (locale === 'vi-VN') {
    const weekday = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'][anchorDate.getDay()];
    return `${weekday}, ${anchorDate.getDate()} Tháng ${anchorDate.getMonth() + 1}, ${anchorDate.getFullYear()}`;
  }
  if (locale === 'en-AU') {
    return getCachedDateTimeFormat('en-AU', 'fullDayTitleAu', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(anchorDate);
  }
  return getCachedDateTimeFormat('en-US', 'fullDayTitle', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(anchorDate);
}

export function formatDateInputValue(date: Date): string {
  return formatDateKey(date);
}

export function formatTimeInputValue(date: Date): string {
  const hh = date.getHours().toString().padStart(2, '0');
  const mm = date.getMinutes().toString().padStart(2, '0');
  return `${hh}:${mm}`;
}

export function parseDateTimeInputs(dateStr: string, timeStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = (timeStr || '09:00').split(':').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
}
