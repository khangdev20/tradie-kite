import type {
  AssigneeBlockedSlot,
  CalendarAssignee,
  CalendarCategory,
  CalendarEvent,
} from '../types';
import {
  MINUTES_IN_DAY,
  addDays,
  addMonths,
  addWeeks,
  endOfDay,
  formatDateKey,
  getMinutesFromMidnight,
  isSameDay,
  startOfDay,
} from './dateUtils';

export interface MonthSpanSegment<TMeta extends Record<string, unknown> = Record<string, unknown>> {
  event: CalendarEvent<TMeta>;
  startCol: number;
  endCol: number;
  spanCols: number;
  laneIndex: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
}

export interface PositionedDayEvent<TMeta extends Record<string, unknown> = Record<string, unknown>> {
  event: CalendarEvent<TMeta>;
  startMinutes: number;
  endMinutes: number;
  topPct: number;
  heightPct: number;
  leftPct: number;
  widthPct: number;
  colIndex: number;
  totalCols: number;
}

export interface EventPlacementValidation {
  valid: boolean;
  reason?: 'overlap' | 'blocked';
  assigneeName?: string;
  conflictTitle?: string;
}

export interface DayEventBucket<TMeta extends Record<string, unknown> = Record<string, unknown>> {
  allDayEvents: CalendarEvent<TMeta>[];
  timedEvents: CalendarEvent<TMeta>[];
  singleDayEvents: CalendarEvent<TMeta>[];
  allEvents: CalendarEvent<TMeta>[];
}

export interface EventsByDateIndex<TMeta extends Record<string, unknown> = Record<string, unknown>> {
  byDateKey: Map<string, DayEventBucket<TMeta>>;
  multiDayEvents: CalendarEvent<TMeta>[];
  daysWithEvents: Set<string>;
}

const ASSIGNEE_MAP_CACHE = new WeakMap<readonly CalendarAssignee[], Map<string, CalendarAssignee>>();
const INITIALS_CACHE = new Map<string, string>();

export function getAssigneeLookupMap(
  assignees: readonly CalendarAssignee[] = []
): Map<string, CalendarAssignee> {
  if (assignees.length === 0) return new Map();
  let cached = ASSIGNEE_MAP_CACHE.get(assignees);
  if (!cached) {
    cached = new Map(assignees.map((a) => [a.id, a]));
    ASSIGNEE_MAP_CACHE.set(assignees, cached);
  }
  return cached;
}

export function eventIntersectsDay<TMeta extends Record<string, unknown>>(
  event: CalendarEvent<TMeta>,
  day: Date
): boolean {
  const dayStart = startOfDay(day).getTime();
  const dayEnd = endOfDay(day).getTime();
  const evStart = event.start.getTime();
  const evEnd = event.end.getTime();

  if (event.allDay) {
    return evStart <= dayEnd && evEnd >= dayStart;
  }

  // Timed event ending exactly at 00:00 of the next day does not belong to next day
  if (evEnd === dayStart && evStart < evEnd) {
    return false;
  }
  return evStart <= dayEnd && evEnd > dayStart;
}

export function splitDayEvents<TMeta extends Record<string, unknown>>(
  events: CalendarEvent<TMeta>[],
  day: Date
): {
  allDayEvents: CalendarEvent<TMeta>[];
  timedEvents: CalendarEvent<TMeta>[];
} {
  const allDayEvents: CalendarEvent<TMeta>[] = [];
  const timedEvents: CalendarEvent<TMeta>[] = [];

  for (const event of events) {
    if (!eventIntersectsDay(event, day)) continue;
    if (event.allDay) {
      allDayEvents.push(event);
    } else {
      timedEvents.push(event);
    }
  }

  allDayEvents.sort((a, b) => a.start.getTime() - b.start.getTime() || a.title.localeCompare(b.title));
  timedEvents.sort((a, b) => a.start.getTime() - b.start.getTime() || b.end.getTime() - a.end.getTime());

  return { allDayEvents, timedEvents };
}

/**
 * Returns true if an event spans across more than one calendar day
 * (excluding timed events that end exactly at 00:00 of the next day).
 */
export function isMultiDayEvent<TMeta extends Record<string, unknown>>(
  event: CalendarEvent<TMeta>
): boolean {
  if (isSameDay(event.start, event.end)) return false;
  if (!event.allDay) {
    const nextDayMidnight = startOfDay(addDays(event.start, 1)).getTime();
    if (event.end.getTime() <= nextDayMidnight) return false;
  }
  return startOfDay(event.end).getTime() > startOfDay(event.start).getTime();
}

/**
 * Single-pass O(N) spatial date-key indexer.
 * Visits each event once and buckets it only into the calendar days it intersects
 * within [rangeStart, rangeEnd], eliminating O(Days × Events) repeated array scans.
 */
export function indexEventsByDateKey<TMeta extends Record<string, unknown>>(
  events: CalendarEvent<TMeta>[],
  rangeStart?: Date,
  rangeEnd?: Date
): EventsByDateIndex<TMeta> {
  const byDateKey = new Map<string, DayEventBucket<TMeta>>();
  const multiDayEvents: CalendarEvent<TMeta>[] = [];
  const daysWithEvents = new Set<string>();

  if (events.length === 0) {
    return { byDateKey, multiDayEvents, daysWithEvents };
  }

  const minDayMs = rangeStart ? startOfDay(rangeStart).getTime() : Number.NEGATIVE_INFINITY;
  const maxDayMs = rangeEnd ? startOfDay(rangeEnd).getTime() : Number.POSITIVE_INFINITY;

  for (const ev of events) {
    const multi = isMultiDayEvent(ev);
    if (multi) {
      multiDayEvents.push(ev);
    }

    const firstDay = startOfDay(ev.start);
    let lastDay = startOfDay(ev.end);

    // Timed event ending exactly at 00:00:00 of next day does not spill into next day
    if (
      !ev.allDay &&
      ev.end.getTime() > ev.start.getTime() &&
      ev.end.getTime() === lastDay.getTime()
    ) {
      lastDay = addDays(lastDay, -1);
    }

    const clampedStartMs = Math.max(firstDay.getTime(), minDayMs);
    const clampedEndMs = Math.min(lastDay.getTime(), maxDayMs);
    if (clampedStartMs > clampedEndMs) continue;

    let cursor = new Date(clampedStartMs);
    // Guard against malformed multi-year spans while indexing visible windows
    let safety = 0;
    while (cursor.getTime() <= clampedEndMs && safety < 400) {
      safety++;
      const key = formatDateKey(cursor);
      daysWithEvents.add(key);

      let bucket = byDateKey.get(key);
      if (!bucket) {
        bucket = {
          allDayEvents: [],
          timedEvents: [],
          singleDayEvents: [],
          allEvents: [],
        };
        byDateKey.set(key, bucket);
      }

      if (ev.allDay) {
        bucket.allDayEvents.push(ev);
      } else {
        bucket.timedEvents.push(ev);
      }

      cursor = addDays(cursor, 1);
    }
  }

  // Sort each touched day bucket once
  for (const bucket of byDateKey.values()) {
    if (bucket.allDayEvents.length > 1) {
      bucket.allDayEvents.sort(
        (a, b) => a.start.getTime() - b.start.getTime() || a.title.localeCompare(b.title)
      );
    }
    if (bucket.timedEvents.length > 1) {
      bucket.timedEvents.sort(
        (a, b) => a.start.getTime() - b.start.getTime() || b.end.getTime() - a.end.getTime()
      );
    }
    bucket.allEvents = [...bucket.allDayEvents, ...bucket.timedEvents];
    bucket.singleDayEvents = bucket.allEvents.filter((ev) => !isMultiDayEvent(ev));
  }

  return { byDateKey, multiDayEvents, daysWithEvents };
}

/**
 * Single-pass O(N) staff column bucketing for ResourceView.
 * Avoids scanning all events once per staff column (O(Assignees × Events)).
 */
export function indexDayEventsByAssignee<TMeta extends Record<string, unknown>>(
  events: CalendarEvent<TMeta>[],
  day: Date
): {
  timedByAssignee: Map<string, CalendarEvent<TMeta>[]>;
  allDayByAssignee: Map<string, CalendarEvent<TMeta>[]>;
} {
  const { allDayEvents, timedEvents } = splitDayEvents(events, day);
  const timedByAssignee = new Map<string, CalendarEvent<TMeta>[]>();
  const allDayByAssignee = new Map<string, CalendarEvent<TMeta>[]>();

  for (const ev of timedEvents) {
    if (!ev.assigneeIds) continue;
    for (const id of ev.assigneeIds) {
      let list = timedByAssignee.get(id);
      if (!list) {
        list = [];
        timedByAssignee.set(id, list);
      }
      list.push(ev);
    }
  }

  for (const ev of allDayEvents) {
    if (!ev.assigneeIds) continue;
    for (const id of ev.assigneeIds) {
      let list = allDayByAssignee.get(id);
      if (!list) {
        list = [];
        allDayByAssignee.set(id, list);
      }
      list.push(ev);
    }
  }

  return { timedByAssignee, allDayByAssignee };
}

/**
 * Packs multi-day (or all-day multi-day) events intersecting a week row of dates
 * into non-overlapping horizontal spanning lanes for MonthView.
 */
export function layoutMonthWeekSpans<TMeta extends Record<string, unknown>>(
  events: CalendarEvent<TMeta>[],
  weekDays: Date[]
): {
  segments: MonthSpanSegment<TMeta>[];
  laneCountByCol: number[];
} {
  const colCount = weekDays.length;
  const laneCountByCol = new Array<number>(colCount).fill(0);
  if (colCount === 0 || events.length === 0) {
    return { segments: [], laneCountByCol };
  }

  const rawSegments: Array<Omit<MonthSpanSegment<TMeta>, 'laneIndex'>> = [];

  for (const ev of events) {
    if (!isMultiDayEvent(ev)) continue;

    let firstCol = -1;
    let lastCol = -1;
    for (let c = 0; c < colCount; c++) {
      if (eventIntersectsDay(ev, weekDays[c])) {
        if (firstCol === -1) firstCol = c;
        lastCol = c;
      }
    }

    if (firstCol === -1 || lastCol === -1) continue;

    const firstDayStart = startOfDay(weekDays[firstCol]).getTime();
    const lastDayEnd = endOfDay(weekDays[lastCol]).getTime();

    rawSegments.push({
      event: ev,
      startCol: firstCol,
      endCol: lastCol,
      spanCols: lastCol - firstCol + 1,
      continuesBefore: ev.start.getTime() < firstDayStart,
      continuesAfter: ev.end.getTime() > lastDayEnd,
    });
  }

  // Sort earlier start column first, then wider span first, then start timestamp
  rawSegments.sort(
    (a, b) =>
      a.startCol - b.startCol ||
      b.spanCols - a.spanCols ||
      a.event.start.getTime() - b.event.start.getTime() ||
      a.event.id.localeCompare(b.event.id)
  );

  const laneEndCols: number[] = [];
  const segments: MonthSpanSegment<TMeta>[] = [];

  for (const seg of rawSegments) {
    let assignedLane = -1;
    for (let l = 0; l < laneEndCols.length; l++) {
      if (laneEndCols[l] < seg.startCol) {
        assignedLane = l;
        laneEndCols[l] = seg.endCol;
        break;
      }
    }
    if (assignedLane === -1) {
      assignedLane = laneEndCols.length;
      laneEndCols.push(seg.endCol);
    }

    segments.push({
      ...seg,
      laneIndex: assignedLane,
    });

    for (let c = seg.startCol; c <= seg.endCol; c++) {
      laneCountByCol[c] = Math.max(laneCountByCol[c], assignedLane + 1);
    }
  }

  return { segments, laneCountByCol };
}

/**
 * Overlap column-packing algorithm modeled after Google Calendar & Apple Calendar.
 * Groups colliding events into connected clusters, assigns minimal column tracks,
 * and computes clean percentage coordinates.
 */
export function layoutDayEvents<TMeta extends Record<string, unknown>>(
  timedEvents: CalendarEvent<TMeta>[],
  day: Date
): PositionedDayEvent<TMeta>[] {
  if (timedEvents.length === 0) return [];

  const items = timedEvents.map((event) => {
    const startMin = isSameDay(event.start, day) ? getMinutesFromMidnight(event.start) : 0;
    const rawEndMin = isSameDay(event.end, day) ? getMinutesFromMidnight(event.end) : MINUTES_IN_DAY;
    const endMin = Math.max(startMin + 15, Math.min(MINUTES_IN_DAY, rawEndMin === 0 ? MINUTES_IN_DAY : rawEndMin));
    return {
      event,
      startMinutes: startMin,
      endMinutes: endMin,
    };
  });

  // Sort by start time ascending, then longer events first, then deterministic id
  items.sort(
    (a, b) =>
      a.startMinutes - b.startMinutes ||
      (b.endMinutes - b.startMinutes) - (a.endMinutes - a.startMinutes) ||
      a.event.id.localeCompare(b.event.id)
  );

  // Partition into connected overlap clusters
  const clusters: typeof items[] = [];
  let currentCluster: typeof items = [];
  let clusterMaxEnd = -1;

  for (const item of items) {
    if (currentCluster.length === 0 || item.startMinutes < clusterMaxEnd) {
      currentCluster.push(item);
      clusterMaxEnd = Math.max(clusterMaxEnd, item.endMinutes);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterMaxEnd = item.endMinutes;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const results: PositionedDayEvent<TMeta>[] = [];

  for (const cluster of clusters) {
    const colEndTimes: number[] = [];
    const assignments: Array<{ item: (typeof items)[number]; colIndex: number }> = [];

    for (const item of cluster) {
      let placedCol = -1;
      for (let c = 0; c < colEndTimes.length; c++) {
        if (colEndTimes[c] <= item.startMinutes) {
          placedCol = c;
          colEndTimes[c] = item.endMinutes;
          break;
        }
      }
      if (placedCol === -1) {
        placedCol = colEndTimes.length;
        colEndTimes.push(item.endMinutes);
      }
      assignments.push({ item, colIndex: placedCol });
    }

    const totalCols = Math.max(1, colEndTimes.length);

    for (const { item, colIndex } of assignments) {
      // Check if event can expand rightward across free columns
      let spanCols = 1;
      for (let nextCol = colIndex + 1; nextCol < totalCols; nextCol++) {
        const blocked = assignments.some(
          (other) =>
            other.colIndex === nextCol &&
            other.item.startMinutes < item.endMinutes &&
            other.item.endMinutes > item.startMinutes
        );
        if (blocked) break;
        spanCols += 1;
      }

      const colWidth = 100 / totalCols;
      results.push({
        event: item.event,
        startMinutes: item.startMinutes,
        endMinutes: item.endMinutes,
        topPct: (item.startMinutes / MINUTES_IN_DAY) * 100,
        heightPct: Math.max(((item.endMinutes - item.startMinutes) / MINUTES_IN_DAY) * 100, (18 / MINUTES_IN_DAY) * 100),
        leftPct: colIndex * colWidth,
        widthPct: spanCols * colWidth,
        colIndex,
        totalCols,
      });
    }
  }

  return results;
}

/**
 * Expands events with recurrence rules (daily, weekly, monthly) into concrete
 * occurrence instances falling within [rangeStart, rangeEnd].
 */
export function expandRecurringEvents<TMeta extends Record<string, unknown>>(
  events: CalendarEvent<TMeta>[],
  rangeStart: Date,
  rangeEnd: Date
): CalendarEvent<TMeta>[] {
  const expanded: CalendarEvent<TMeta>[] = [];
  const windowStartMs = rangeStart.getTime();
  const windowEndMs = rangeEnd.getTime();

  for (const ev of events) {
    if (!ev.recurrence) {
      expanded.push(ev);
      continue;
    }

    const rule = ev.recurrence;
    const interval = Math.max(1, rule.interval ?? 1);
    const maxCount = Math.min(120, Math.max(1, rule.count ?? 12));
    const untilMs = rule.until ? rule.until.getTime() : Number.POSITIVE_INFINITY;
    const exdateSet = new Set(rule.exdates ?? []);
    const durationMs = ev.end.getTime() - ev.start.getTime();

    for (let idx = 0; idx < maxCount; idx++) {
      let occStart: Date;
      if (idx === 0) {
        occStart = new Date(ev.start);
      } else if (rule.frequency === 'daily') {
        occStart = addDays(ev.start, idx * interval);
      } else if (rule.frequency === 'weekly') {
        occStart = addWeeks(ev.start, idx * interval);
      } else {
        occStart = addMonths(ev.start, idx * interval);
      }

      if (occStart.getTime() > untilMs) break;
      if (exdateSet.has(formatDateKey(occStart))) continue;
      const occEnd = new Date(occStart.getTime() + durationMs);

      if (occStart.getTime() > windowEndMs) break;
      if (occEnd.getTime() < windowStartMs) continue;

      if (idx === 0) {
        expanded.push(ev);
      } else {
        expanded.push({
          ...ev,
          id: `${ev.id}::occ::${idx}`,
          start: occStart,
          end: occEnd,
          recurrenceParentId: ev.id,
        });
      }
    }
  }

  return expanded;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function timeOfDayMs(date: Date): number {
  return (
    ((date.getHours() * 60 + date.getMinutes()) * 60 + date.getSeconds()) * 1000 +
    date.getMilliseconds()
  );
}

/**
 * Applies the wall-clock change between `from` and `to` (whole calendar days plus
 * time-of-day difference) to `base`. Unlike a raw millisecond delta, this keeps the
 * series at the intended local time when the move crosses a DST transition.
 */
function shiftByWallClock(base: Date, from: Date, to: Date): Date {
  const dayDelta = Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS);
  const day = addDays(startOfDay(base), dayDelta);
  const tod = timeOfDayMs(base) + timeOfDayMs(to) - timeOfDayMs(from);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0, tod);
}

/**
 * Returns the stored event updated for an `onEventDrop` / `onEventResize` payload.
 *
 * - Plain events (and the first occurrence of a series) get `newStart` / `newEnd`.
 * - Generated occurrences (`recurrenceParentId` set) move the whole series by the same
 *   amount, so dragging the 3rd occurrence one hour later shifts every occurrence one
 *   hour later instead of restarting the series at the dropped slot.
 *
 * `storedEvent` must be the event from your state (look it up with
 * `payload.event.recurrenceParentId ?? payload.event.id`). Other fields are untouched.
 */
export function rescheduleEvent<TMeta extends Record<string, unknown>>(
  storedEvent: CalendarEvent<TMeta>,
  payload: { event: CalendarEvent<TMeta>; newStart: Date; newEnd: Date }
): CalendarEvent<TMeta> {
  const { event, newStart, newEnd } = payload;
  if (!event.recurrenceParentId) {
    return { ...storedEvent, start: new Date(newStart), end: new Date(newEnd) };
  }
  return {
    ...storedEvent,
    start: shiftByWallClock(storedEvent.start, event.start, newStart),
    end: shiftByWallClock(storedEvent.end, event.end, newEnd),
  };
}

export function resolveEventAssignees<TMeta extends Record<string, unknown>>(
  event: CalendarEvent<TMeta>,
  assignees: CalendarAssignee[] = []
): CalendarAssignee[] {
  if (!event.assigneeIds || event.assigneeIds.length === 0 || assignees.length === 0) {
    return [];
  }
  const byId = getAssigneeLookupMap(assignees);
  const resolved: CalendarAssignee[] = [];
  for (const id of event.assigneeIds) {
    const found = byId.get(id);
    if (found) resolved.push(found);
  }
  return resolved;
}

export function getAssigneeInitials(name: string): string {
  const cached = INITIALS_CACHE.get(name);
  if (cached !== undefined) return cached;

  const parts = name.trim().split(/\s+/).filter(Boolean);
  let result = '?';
  if (parts.length === 1) {
    result = parts[0].slice(0, 2).toUpperCase();
  } else if (parts.length > 1) {
    result = `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  if (INITIALS_CACHE.size < 1024) {
    INITIALS_CACHE.set(name, result);
  }
  return result;
}

export function toggleEventAssignee(
  currentIds: string[],
  assigneeId: string,
  maxAssigneesPerEvent?: number
): string[] {
  const exists = currentIds.includes(assigneeId);
  if (exists) {
    return currentIds.filter((id) => id !== assigneeId);
  }
  if (maxAssigneesPerEvent === 1) {
    return [assigneeId];
  }
  if (typeof maxAssigneesPerEvent === 'number' && maxAssigneesPerEvent > 1 && currentIds.length >= maxAssigneesPerEvent) {
    return currentIds;
  }
  return [...currentIds, assigneeId];
}

/**
 * Reassigns an event when dragged horizontally from one staff column to another
 * in Resource / Staff View.
 */
export function reassignEventColumn(
  currentAssigneeIds: string[],
  fromAssigneeId: string,
  toAssigneeId: string,
  maxAssigneesPerEvent?: number
): string[] {
  if (fromAssigneeId === toAssigneeId) return currentAssigneeIds;
  if (maxAssigneesPerEvent === 1) {
    return [toAssigneeId];
  }
  const withoutSource = currentAssigneeIds.filter((id) => id !== fromAssigneeId);
  if (withoutSource.includes(toAssigneeId)) {
    return withoutSource;
  }
  return [...withoutSource, toAssigneeId];
}

export function isWithinWorkingHours(
  assignee: CalendarAssignee,
  start: Date,
  end: Date
): boolean {
  const wh = assignee.workingHours;
  if (!wh) return true;
  if (!wh.daysOfWeek.includes(start.getDay())) return false;
  const startMin = getMinutesFromMidnight(start);
  const endMin = isSameDay(start, end) ? getMinutesFromMidnight(end) : MINUTES_IN_DAY;
  return startMin >= wh.startMinutes && endMin <= wh.endMinutes;
}

export function getAssigneeBlockedConflict(
  assignee: CalendarAssignee,
  start: Date,
  end: Date
): AssigneeBlockedSlot | null {
  if (!assignee.blockedSlots || assignee.blockedSlots.length === 0) return null;
  const startMs = start.getTime();
  const endMs = end.getTime();
  for (const slot of assignee.blockedSlots) {
    if (slot.start.getTime() < endMs && slot.end.getTime() > startMs) {
      return slot;
    }
  }
  return null;
}

export function hasAssigneeConflict<TMeta extends Record<string, unknown>>(
  events: CalendarEvent<TMeta>[],
  assigneeId: string,
  start: Date,
  end: Date,
  excludeEventId?: string
): CalendarEvent<TMeta> | null {
  const startMs = start.getTime();
  const endMs = end.getTime();
  for (const ev of events) {
    if (excludeEventId && (ev.id === excludeEventId || ev.recurrenceParentId === excludeEventId)) {
      continue;
    }
    if (ev.allDay) continue;
    // Cancelled and no-show bookings release the time slot
    if (ev.status === 'cancelled' || ev.status === 'no-show') continue;
    if (!ev.assigneeIds || !ev.assigneeIds.includes(assigneeId)) continue;
    if (ev.start.getTime() < endMs && ev.end.getTime() > startMs) {
      return ev;
    }
  }
  return null;
}

export function validateEventPlacement<TMeta extends Record<string, unknown>>(
  event: CalendarEvent<TMeta>,
  candidateStart: Date,
  candidateEnd: Date,
  candidateAssigneeIds: string[],
  allEvents: CalendarEvent<TMeta>[],
  assignees: CalendarAssignee[]
): EventPlacementValidation {
  if (event.allDay || event.status === 'cancelled' || event.status === 'no-show') {
    return { valid: true };
  }
  const byId = getAssigneeLookupMap(assignees);
  const excludeId = event.recurrenceParentId ?? event.id;

  for (const assigneeId of candidateAssigneeIds) {
    const person = byId.get(assigneeId);
    if (person) {
      const blocked = getAssigneeBlockedConflict(person, candidateStart, candidateEnd);
      if (blocked) {
        return {
          valid: false,
          reason: 'blocked',
          assigneeName: person.name,
          conflictTitle: blocked.reason ?? 'Unavailable',
        };
      }
    }

    const overlap = hasAssigneeConflict(
      allEvents,
      assigneeId,
      candidateStart,
      candidateEnd,
      excludeId
    );
    if (overlap) {
      return {
        valid: false,
        reason: 'overlap',
        assigneeName: person?.name ?? assigneeId,
        conflictTitle: overlap.title,
      };
    }
  }

  return { valid: true };
}

export function filterCalendarEvents<TMeta extends Record<string, unknown>>(
  events: CalendarEvent<TMeta>[],
  categories: CalendarCategory[],
  searchQuery: string,
  selectedAssigneeIds: string[] = [],
  assignees: CalendarAssignee[] = []
): CalendarEvent<TMeta>[] {
  const visibleIds = new Set(categories.filter((c) => c.visible).map((c) => c.id));
  const assigneeFilterSet = new Set(selectedAssigneeIds);
  const q = searchQuery.trim().toLowerCase();

  // Fast path: if all categories are visible, no assignee filter, and no search query, return original array
  if (visibleIds.size === categories.length && assigneeFilterSet.size === 0 && !q) {
    return events;
  }

  const assigneeById = q ? getAssigneeLookupMap(assignees) : null;

  return events.filter((ev) => {
    if (!visibleIds.has(ev.calendarId)) return false;

    if (assigneeFilterSet.size > 0) {
      const evAssignees = ev.assigneeIds ?? [];
      if (!evAssignees.some((id) => assigneeFilterSet.has(id))) {
        return false;
      }
    }

    if (!q) return true;

    if (ev.title.toLowerCase().includes(q)) return true;
    if (ev.description && ev.description.toLowerCase().includes(q)) return true;
    if (ev.status && ev.status.toLowerCase().includes(q)) return true;

    // Search assigned people by name or role
    if (assigneeById && ev.assigneeIds) {
      for (const id of ev.assigneeIds) {
        const person = assigneeById.get(id);
        if (person) {
          if (person.name.toLowerCase().includes(q)) return true;
          if (person.role && person.role.toLowerCase().includes(q)) return true;
        }
      }
    }

    // Also search across metadata values
    for (const val of Object.values(ev.meta || {})) {
      if (typeof val === 'string' && val.toLowerCase().includes(q)) return true;
      if (Array.isArray(val) && val.some((entry) => String(entry).toLowerCase().includes(q))) {
        return true;
      }
      if (typeof val === 'number' && String(val).includes(q)) return true;
    }

    return false;
  });
}
