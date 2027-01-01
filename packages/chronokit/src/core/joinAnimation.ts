import type { CalendarEvent } from '../types';

/**
 * Compares the next events array against a previously seen ID set and returns
 * only the newly added event IDs (skipping edits to existing events).
 */
export function detectNewlyJoinedEventIds<
  TMeta extends Record<string, unknown> = Record<string, unknown>,
>(
  previousIds: ReadonlySet<string>,
  nextEvents: ReadonlyArray<Pick<CalendarEvent<TMeta>, 'id'>>
): string[] {
  const added: string[] = [];
  for (const ev of nextEvents) {
    if (!previousIds.has(ev.id)) {
      added.push(ev.id);
    }
  }
  return added;
}

/**
 * Checks whether a rendered calendar item (including expanded recurring instances)
 * should play the join entrance animation.
 */
export function isEventJoining<
  TMeta extends Record<string, unknown> = Record<string, unknown>,
>(
  event: Pick<CalendarEvent<TMeta>, 'id' | 'recurrenceParentId'>,
  joiningIds?: ReadonlySet<string>
): boolean {
  if (!joiningIds || joiningIds.size === 0) return false;
  if (joiningIds.has(event.id)) return true;
  if (event.recurrenceParentId && joiningIds.has(event.recurrenceParentId)) return true;
  return false;
}

/**
 * Finds the first newly joined timed event inside a visible date range so
 * scrollable views (Week, Day, Resource) can smoothly bring it into view.
 */
export function findFirstJoiningTimedEvent<
  TMeta extends Record<string, unknown> = Record<string, unknown>,
>(
  events: ReadonlyArray<CalendarEvent<TMeta>>,
  joiningIds?: ReadonlySet<string>,
  rangeStart?: Date,
  rangeEnd?: Date
): CalendarEvent<TMeta> | null {
  if (!joiningIds || joiningIds.size === 0) return null;
  for (const ev of events) {
    if (ev.allDay) continue;
    if (!isEventJoining(ev, joiningIds)) continue;
    if (rangeStart && ev.end < rangeStart) continue;
    if (rangeEnd && ev.start > rangeEnd) continue;
    return ev;
  }
  return null;
}
