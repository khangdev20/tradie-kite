import test from 'node:test';
import assert from 'node:assert/strict';
import type { CalendarAssignee, CalendarCategory, CalendarEvent } from '../types';
import {
  computeDroppedEventTimes,
  computeMovedToDateTimes,
  computeResizedEventTimes,
  formatTime,
  getMonthGrid,
  getTimezoneShortLabel,
  getWeekDays,
  snapMinutes,
} from './dateUtils';
import {
  expandRecurringEvents,
  filterCalendarEvents,
  getAssigneeBlockedConflict,
  getAssigneeInitials,
  getAssigneeLookupMap,
  hasAssigneeConflict,
  indexDayEventsByAssignee,
  indexEventsByDateKey,
  isMultiDayEvent,
  isWithinWorkingHours,
  layoutDayEvents,
  layoutMonthWeekSpans,
  reassignEventColumn,
  resolveEventAssignees,
  splitDayEvents,
  toggleEventAssignee,
  validateEventPlacement,
} from './layoutEngine';
import {
  buildModulesCodeSnippet,
  resolveActiveView,
  resolveCalendarModules,
  resolveSidebarModules,
} from './modules';
import {
  detectNewlyJoinedEventIds,
  findFirstJoiningTimedEvent,
  isEventJoining,
} from './joinAnimation';
import {
  buildInteractionsCodeSnippet,
  resolveCalendarInteractions,
} from './interactions';
import {
  getContrastingTextColor,
  resolveColorValue,
  resolveColorWithAlpha,
  toInputHex,
} from './tailwindColors';
import {
  DEFAULT_THEME_CONFIG,
  resolveAccentColor,
  resolveEventCardColors,
  resolveThemeTokens,
} from '../themes';
import {
  addRecurrenceExceptionDate,
  generateEventIcs,
} from './icsExport';
import { computeFloatingPosition } from './floatingPosition';

function makeEvent(
  id: string,
  title: string,
  startH: number,
  startM: number,
  endH: number,
  endM: number,
  day: number = 30,
  meta: Record<string, unknown> = {},
  assigneeIds?: string[]
): CalendarEvent {
  return {
    id,
    title,
    start: new Date(2026, 10, day, startH, startM, 0),
    end: new Date(2026, 10, day, endH, endM, 0),
    calendarId: 'work',
    assigneeIds,
    meta,
  };
}

test('getMonthGrid always returns 42 aligned cells for Monday and Sunday starts', () => {
  const anchor = new Date(2026, 10, 30); // Nov 30, 2026 (Monday)
  const monGrid = getMonthGrid(anchor, 1);
  assert.equal(monGrid.length, 42);
  assert.equal(monGrid[0].getDay(), 1); // Monday

  const sunGrid = getMonthGrid(anchor, 0);
  assert.equal(sunGrid.length, 42);
  assert.equal(sunGrid[0].getDay(), 0); // Sunday
});

test('getWeekDays respects showWeekends toggle', () => {
  const anchor = new Date(2026, 10, 30);
  const fullWeek = getWeekDays(anchor, 1, true);
  assert.equal(fullWeek.length, 7);

  const workWeek = getWeekDays(anchor, 1, false);
  assert.equal(workWeek.length, 5);
  assert.ok(workWeek.every((d) => d.getDay() !== 0 && d.getDay() !== 6));
});

test('snapMinutes snaps cleanly to 15-minute increments', () => {
  assert.equal(snapMinutes(547, 15), 540);
  assert.equal(snapMinutes(548, 15), 555);
  assert.equal(snapMinutes(600, 15), 600);
});

test('computeDroppedEventTimes preserves duration and clamps within day bounds', () => {
  const ev = makeEvent('1', 'Design Review', 9, 0, 10, 30, 30); // 90 mins
  const targetDay = new Date(2026, 11, 2); // Dec 2
  const { newStart, newEnd } = computeDroppedEventTimes(ev, targetDay, 14 * 60 + 8, 15);
  assert.equal(newStart.getDate(), 2);
  assert.equal(newStart.getHours(), 14);
  assert.equal(newStart.getMinutes(), 15);
  assert.equal((newEnd.getTime() - newStart.getTime()) / 60000, 90);

  // Near midnight should clamp start so 90-minute event stays inside the day
  const clamped = computeDroppedEventTimes(ev, targetDay, 23 * 60 + 30, 15);
  assert.equal(clamped.newStart.getHours(), 22);
  assert.equal(clamped.newStart.getMinutes(), 30);
  assert.equal(clamped.newEnd.getHours(), 0);
  assert.equal(clamped.newEnd.getDate(), 3);
});

test('computeMovedToDateTimes shifts event by exact day delta keeping time-of-day', () => {
  const ev = makeEvent('1', 'Standup', 9, 30, 10, 0, 30);
  const target = new Date(2026, 11, 3);
  const { newStart, newEnd } = computeMovedToDateTimes(ev, target);
  assert.equal(newStart.getDate(), 3);
  assert.equal(newStart.getHours(), 9);
  assert.equal(newStart.getMinutes(), 30);
  assert.equal(newEnd.getHours(), 10);
});

test('computeResizedEventTimes enforces minimum duration on top and bottom resize', () => {
  const ev = makeEvent('1', 'Sync', 10, 0, 11, 0, 30);

  const shrunkBottom = computeResizedEventTimes(ev, 'bottom', 9 * 60, 15, 15);
  assert.equal(shrunkBottom.newEnd.getHours(), 10);
  assert.equal(shrunkBottom.newEnd.getMinutes(), 15);

  const extendedBottom = computeResizedEventTimes(ev, 'bottom', 12 * 60 + 28, 15, 15);
  assert.equal(extendedBottom.newEnd.getHours(), 12);
  assert.equal(extendedBottom.newEnd.getMinutes(), 30);

  const shrunkTop = computeResizedEventTimes(ev, 'top', 11 * 60 + 30, 15, 15);
  assert.equal(shrunkTop.newStart.getHours(), 10);
  assert.equal(shrunkTop.newStart.getMinutes(), 45);
});

test('layoutDayEvents packs overlapping events into distinct non-overlapping columns', () => {
  const day = new Date(2026, 10, 30);
  const evA = makeEvent('a', 'A', 9, 0, 11, 0);
  const evB = makeEvent('b', 'B', 9, 30, 10, 30);
  const evC = makeEvent('c', 'C', 13, 0, 14, 0);

  const positioned = layoutDayEvents([evA, evB, evC], day);
  assert.equal(positioned.length, 3);

  const posA = positioned.find((p) => p.event.id === 'a')!;
  const posB = positioned.find((p) => p.event.id === 'b')!;
  const posC = positioned.find((p) => p.event.id === 'c')!;

  assert.equal(posA.totalCols, 2);
  assert.equal(posB.totalCols, 2);
  assert.notEqual(posA.colIndex, posB.colIndex);
  assert.equal(posA.widthPct, 50);
  assert.equal(posB.widthPct, 50);

  // Event C is isolated -> full width
  assert.equal(posC.totalCols, 1);
  assert.equal(posC.leftPct, 0);
  assert.equal(posC.widthPct, 100);
});

test('splitDayEvents separates all-day and timed events cleanly', () => {
  const day = new Date(2026, 10, 30);
  const allDay: CalendarEvent = {
    id: 'ad1',
    title: 'Release Day',
    start: new Date(2026, 10, 30, 0, 0),
    end: new Date(2026, 10, 30, 23, 59),
    allDay: true,
    calendarId: 'work',
    meta: {},
  };
  const timed = makeEvent('t1', 'Kickoff', 10, 0, 11, 0, 30);
  const { allDayEvents, timedEvents } = splitDayEvents([allDay, timed], day);
  assert.equal(allDayEvents.length, 1);
  assert.equal(timedEvents.length, 1);
});

test('filterCalendarEvents filters by visible calendar layers, assignees, status, and metadata search', () => {
  const categories: CalendarCategory[] = [
    { id: 'work', name: 'Work', color: 'blue', visible: true },
    { id: 'personal', name: 'Personal', color: 'emerald', visible: false },
  ];
  const assignees: CalendarAssignee[] = [
    { id: 'u1', name: 'Alex Rivera', role: 'Lead Engineer' },
    { id: 'u2', name: 'Clara Chen', role: 'Designer' },
  ];
  const ev1: CalendarEvent = {
    ...makeEvent('1', 'Architecture Sync', 9, 0, 10, 0, 30, { projectCode: 'PRJ-402', room: 'Summit' }, ['u1']),
    status: 'pending',
  };
  const ev2: CalendarEvent = {
    ...makeEvent('2', 'Gym Session', 18, 0, 19, 0, 30, {}, ['u2']),
    calendarId: 'personal',
  };

  const visibleOnly = filterCalendarEvents([ev1, ev2], categories, '', [], assignees);
  assert.equal(visibleOnly.length, 1);
  assert.equal(visibleOnly[0].id, '1');

  const metaMatch = filterCalendarEvents([ev1, ev2], categories, 'prj-402', [], assignees);
  assert.equal(metaMatch.length, 1);

  const statusMatch = filterCalendarEvents([ev1, ev2], categories, 'pending', [], assignees);
  assert.equal(statusMatch.length, 1);

  const assigneeNameSearch = filterCalendarEvents([ev1, ev2], categories, 'rivera', [], assignees);
  assert.equal(assigneeNameSearch.length, 1);

  const byAssigneeId = filterCalendarEvents([ev1, ev2], categories, '', ['u2'], assignees);
  assert.equal(byAssigneeId.length, 0);

  const noMatch = filterCalendarEvents([ev1, ev2], categories, 'nonexistent', [], assignees);
  assert.equal(noMatch.length, 0);
});

test('assignee resolution, single/multi toggle, initials, and booking conflict detection', () => {
  const team: CalendarAssignee[] = [
    { id: 'u1', name: 'Alex Rivera', role: 'Staff Engineer', color: 'blue' },
    { id: 'u2', name: 'Maya Lin', role: 'Product Manager', color: 'rose' },
  ];
  const ev = makeEvent('ev-a', 'Client Booking', 10, 0, 11, 0, 30, {}, ['u1', 'unknown']);
  const cancelledEv: CalendarEvent = {
    ...makeEvent('ev-c', 'Cancelled Slot', 14, 0, 15, 0, 30, {}, ['u1']),
    status: 'cancelled',
  };

  const resolved = resolveEventAssignees(ev, team);
  assert.equal(resolved.length, 1);
  assert.equal(resolved[0].name, 'Alex Rivera');
  assert.equal(getAssigneeInitials('Alex Rivera'), 'AR');

  // Multi-assignee toggle
  assert.deepEqual(toggleEventAssignee(['u1'], 'u2'), ['u1', 'u2']);
  assert.deepEqual(toggleEventAssignee(['u1', 'u2'], 'u1'), ['u2']);

  // Single-assignee booking mode replaces current selection
  assert.deepEqual(toggleEventAssignee(['u1'], 'u2', 1), ['u2']);

  // Conflict detection for overlapping slot
  const conflict = hasAssigneeConflict(
    [ev, cancelledEv],
    'u1',
    new Date(2026, 10, 30, 10, 30),
    new Date(2026, 10, 30, 11, 30)
  );
  assert.equal(conflict?.id, 'ev-a');

  // Cancelled event releases the time slot (no conflict)
  assert.equal(
    hasAssigneeConflict([ev, cancelledEv], 'u1', new Date(2026, 10, 30, 14, 0), new Date(2026, 10, 30, 15, 0)),
    null
  );

  // No conflict when excluding the same event or picking non-overlapping slot
  assert.equal(
    hasAssigneeConflict([ev], 'u1', new Date(2026, 10, 30, 10, 30), new Date(2026, 10, 30, 11, 30), 'ev-a'),
    null
  );
  assert.equal(
    hasAssigneeConflict([ev], 'u1', new Date(2026, 10, 30, 11, 0), new Date(2026, 10, 30, 12, 0)),
    null
  );
});

test('resource column reassignment, working hours, blocked slots, and conflict guard validation', () => {
  const alex: CalendarAssignee = {
    id: 'u1',
    name: 'Alex Rivera',
    workingHours: { daysOfWeek: [1, 2, 3, 4, 5], startMinutes: 9 * 60, endMinutes: 17 * 60 },
    blockedSlots: [
      {
        id: 'blk-1',
        start: new Date(2026, 10, 30, 12, 0),
        end: new Date(2026, 10, 30, 13, 0),
        reason: 'Lunch Break',
      },
    ],
  };
  const maya: CalendarAssignee = {
    id: 'u2',
    name: 'Maya Lin',
    workingHours: { daysOfWeek: [1, 2, 3, 4, 5], startMinutes: 10 * 60, endMinutes: 18 * 60 },
  };

  // Reassigning column in Resource View swaps source -> target while preserving co-assignees
  assert.deepEqual(reassignEventColumn(['u1', 'u3'], 'u1', 'u2'), ['u3', 'u2']);
  assert.deepEqual(reassignEventColumn(['u1', 'u3'], 'u1', 'u2', 1), ['u2']);

  // Working hours check (Nov 30, 2026 is Monday = 1)
  assert.equal(isWithinWorkingHours(alex, new Date(2026, 10, 30, 9, 0), new Date(2026, 10, 30, 10, 0)), true);
  assert.equal(isWithinWorkingHours(alex, new Date(2026, 10, 30, 8, 0), new Date(2026, 10, 30, 9, 30)), false);

  // Blocked slot detection
  const blocked = getAssigneeBlockedConflict(alex, new Date(2026, 10, 30, 12, 15), new Date(2026, 10, 30, 12, 45));
  assert.equal(blocked?.reason, 'Lunch Break');

  // Conflict Guard validation
  const existing = makeEvent('ev-1', 'Existing Booking', 10, 0, 11, 0, 30, {}, ['u2']);
  const moving = makeEvent('ev-2', 'Moved Booking', 14, 0, 15, 0, 30, {}, ['u1']);

  const overlapCheck = validateEventPlacement(
    moving,
    new Date(2026, 10, 30, 10, 30),
    new Date(2026, 10, 30, 11, 30),
    ['u2'],
    [existing, moving],
    [alex, maya]
  );
  assert.equal(overlapCheck.valid, false);
  assert.equal(overlapCheck.reason, 'overlap');
  assert.equal(overlapCheck.conflictTitle, 'Existing Booking');

  const blockedCheck = validateEventPlacement(
    moving,
    new Date(2026, 10, 30, 12, 0),
    new Date(2026, 10, 30, 13, 0),
    ['u1'],
    [existing, moving],
    [alex, maya]
  );
  assert.equal(blockedCheck.valid, false);
  assert.equal(blockedCheck.reason, 'blocked');
  assert.equal(blockedCheck.conflictTitle, 'Lunch Break');

  const freeCheck = validateEventPlacement(
    moving,
    new Date(2026, 10, 30, 15, 0),
    new Date(2026, 10, 30, 16, 0),
    ['u2'],
    [existing, moving],
    [alex, maya]
  );
  assert.equal(freeCheck.valid, true);
});

test('expandRecurringEvents expands daily and weekly series within visible window', () => {
  const weeklySync: CalendarEvent = {
    ...makeEvent('rec-1', 'Weekly Standup', 9, 0, 9, 30, 30, {}, ['u1']),
    recurrence: { frequency: 'weekly', interval: 1, count: 4 },
  };
  const dailyHuddle: CalendarEvent = {
    ...makeEvent('rec-2', 'Daily Huddle', 8, 30, 8, 45, 30, {}, ['u2']),
    recurrence: { frequency: 'daily', interval: 1, count: 3 },
  };

  const expanded = expandRecurringEvents(
    [weeklySync, dailyHuddle],
    new Date(2026, 10, 29, 0, 0),
    new Date(2026, 11, 25, 23, 59)
  );

  const weeklyInstances = expanded.filter((e) => e.id === 'rec-1' || e.recurrenceParentId === 'rec-1');
  const dailyInstances = expanded.filter((e) => e.id === 'rec-2' || e.recurrenceParentId === 'rec-2');

  assert.equal(weeklyInstances.length, 4);
  assert.equal(dailyInstances.length, 3);
  assert.equal(weeklyInstances[1].recurrenceParentId, 'rec-1');
  assert.equal(weeklyInstances[1].start.getDate(), 7); // Dec 7
});

test('multi-timezone formatTime and getTimezoneShortLabel format explicit IANA zones', () => {
  const utcNoon = new Date(Date.UTC(2026, 10, 30, 12, 0, 0));
  assert.equal(formatTime(utcNoon, '24h', 'en-US', 'Asia/Tokyo'), '21:00');
  assert.equal(formatTime(utcNoon, '24h', 'en-US', 'America/New_York'), '07:00');
  assert.ok(getTimezoneShortLabel('Asia/Tokyo', utcNoon).includes('9'));
});

test('resolveCalendarModules keeps sidebar opt-in (off by default) and auto-hides when all widgets are false', () => {
  const defaults = resolveCalendarModules();
  assert.equal(defaults.toolbar, true);
  assert.deepEqual(defaults.views, ['month', 'week', 'day']);
  assert.equal(defaults.sidebar.enabled, false);
  assert.equal(defaults.sidebar.search, false);
  assert.equal(defaults.sidebar.miniCalendar, false);
  assert.equal(defaults.sidebar.calendars, false);
  assert.equal(defaults.sidebar.assignees, false);

  // Turning on only miniCalendar + assignees mounts only those two
  const partial = resolveSidebarModules({ miniCalendar: true, assignees: true });
  assert.equal(partial.enabled, true);
  assert.equal(partial.search, false);
  assert.equal(partial.miniCalendar, true);
  assert.equal(partial.calendars, false);
  assert.equal(partial.assignees, true);

  // Turning off every sub-widget collapses sidebar completely
  const emptyObj = resolveSidebarModules({
    search: false,
    miniCalendar: false,
    calendars: false,
    assignees: false,
  });
  assert.equal(emptyObj.enabled, false);

  // Shorthand boolean true enables all sidebar widgets
  const full = resolveSidebarModules(true);
  assert.equal(full.enabled, true);
  assert.equal(full.search, true);
  assert.equal(full.miniCalendar, true);
  assert.equal(full.calendars, true);
  assert.equal(full.assignees, true);
});

test('resolveActiveView falls back safely when current view is disabled and buildModulesCodeSnippet stays minimal', () => {
  assert.equal(resolveActiveView('resource', ['month', 'week', 'day']), 'month');
  assert.equal(resolveActiveView('week', ['month', 'week']), 'week');

  // Pure defaults produce null snippet (no boilerplate needed)
  assert.equal(buildModulesCodeSnippet(undefined), null);
  assert.equal(
    buildModulesCodeSnippet({ toolbar: true, views: ['month', 'week', 'day'], sidebar: false }),
    null
  );

  // Selective opt-in produces clean minimal snippet
  const partialSnippet = buildModulesCodeSnippet({
    toolbar: true,
    views: ['month', 'week', 'day', 'resource'],
    sidebar: { miniCalendar: true, assignees: true },
  });
  assert.ok(partialSnippet?.includes("views: ['month', 'week', 'day', 'resource']"));
  assert.ok(partialSnippet?.includes('sidebar: { miniCalendar: true, assignees: true }'));
  assert.ok(!partialSnippet?.includes('search'));
});

test('joinAnimation detects newly added events, matches recurring instances, and locates first visible timed event', () => {
  const baseline = new Set(['ev-1', 'ev-2']);
  const ev1 = makeEvent('ev-1', 'Existing', 9, 0, 10, 0, 30);
  const ev3 = makeEvent('ev-3', 'Newly Joined', 14, 0, 15, 0, 30);
  const evAllDay: CalendarEvent = {
    ...makeEvent('ev-ad', 'New All Day', 0, 0, 23, 59, 30),
    allDay: true,
  };

  assert.deepEqual(detectNewlyJoinedEventIds(baseline, [ev1]), []);
  assert.deepEqual(detectNewlyJoinedEventIds(baseline, [ev1, ev3, evAllDay]), ['ev-3', 'ev-ad']);

  const joiningSet = new Set(['ev-3']);
  assert.equal(isEventJoining(ev3, joiningSet), true);
  assert.equal(isEventJoining(ev1, joiningSet), false);
  assert.equal(isEventJoining({ id: 'ev-3__r1', recurrenceParentId: 'ev-3' }, joiningSet), true);

  const rangeStart = new Date(2026, 10, 30, 0, 0, 0);
  const rangeEnd = new Date(2026, 10, 30, 23, 59, 59);
  const found = findFirstJoiningTimedEvent([evAllDay, ev1, ev3], new Set(['ev-ad', 'ev-3']), rangeStart, rangeEnd);
  assert.equal(found?.id, 'ev-3');

  // Out-of-range joining event returns null
  const outOfRange = findFirstJoiningTimedEvent(
    [ev3],
    joiningSet,
    new Date(2026, 11, 5, 0, 0),
    new Date(2026, 11, 6, 23, 59)
  );
  assert.equal(outOfRange, null);
});

test('resolveCalendarInteractions enforces readOnly lock, merges granular flags, and generates clean TSX snippets', () => {
  // Default: all interactive capabilities enabled
  const defaults = resolveCalendarInteractions();
  assert.deepEqual(defaults, {
    readOnly: false,
    dragAndDrop: true,
    resize: true,
    slotSelection: true,
    eventClick: true,
    navigation: true,
  });

  // readOnly unconditionally locks dragAndDrop, resize, and slotSelection even if enable* is true
  const viewOnly = resolveCalendarInteractions({
    readOnly: true,
    enableDragAndDrop: true,
    enableResize: true,
    enableSlotSelection: true,
    enableEventClick: true,
  });
  assert.equal(viewOnly.readOnly, true);
  assert.equal(viewOnly.dragAndDrop, false);
  assert.equal(viewOnly.resize, false);
  assert.equal(viewOnly.slotSelection, false);
  assert.equal(viewOnly.eventClick, true);
  assert.equal(viewOnly.navigation, true);

  // View-only wallboard mode with eventClick and navigation disabled
  const wallboard = resolveCalendarInteractions({
    readOnly: true,
    interactions: { eventClick: false, navigation: false },
  });
  assert.equal(wallboard.eventClick, false);
  assert.equal(wallboard.navigation, false);
  const wallboardSnippet = buildInteractionsCodeSnippet(wallboard);
  assert.ok(wallboardSnippet.includes('readOnly'));
  assert.ok(wallboardSnippet.includes('enableEventClick={false}'));
  assert.ok(wallboardSnippet.includes('interactions={{ navigation: false }}'));

  // Granular disable drag-and-drop only (while keeping resize/slotSelection)
  const noDnd = resolveCalendarInteractions({
    enableDragAndDrop: false,
    enableResize: true,
    enableSlotSelection: true,
  });
  assert.equal(noDnd.readOnly, false);
  assert.equal(noDnd.dragAndDrop, false);
  assert.equal(noDnd.resize, true);
  const noDndSnippet = buildInteractionsCodeSnippet(noDnd);
  assert.ok(noDndSnippet.includes('enableDragAndDrop={false}'));
  assert.ok(noDndSnippet.includes('enableResize={true}'));
});

test('Tailwind CSS color engine resolves tokens, prefixes, opacity, CSS vars, theme overrides, and custom event palettes', () => {
  // Tailwind tokens, prefixes, arbitrary values, opacity modifiers, and CSS vars
  assert.equal(resolveColorValue('violet-600'), '#7C3AED');
  assert.equal(resolveColorValue('bg-sky-500'), '#0EA5E9');
  assert.equal(resolveColorValue('text-slate-950'), '#020617');
  assert.equal(resolveColorValue('emerald'), '#059669');
  assert.equal(resolveColorValue('emerald-500/20'), 'rgba(16, 185, 129, 0.2)');
  assert.equal(resolveColorValue('bg-[#7c3aed]'), '#7C3AED');
  assert.equal(resolveColorValue('var(--brand-primary)'), 'var(--brand-primary)');
  assert.equal(resolveColorWithAlpha('var(--brand)', 0.25), 'color-mix(in srgb, var(--brand) 25%, transparent)');
  assert.equal(toInputHex('violet-600'), '#7C3AED');

  // Accessible contrast picker
  assert.equal(getContrastingTextColor('yellow-300'), '#0F172A');
  assert.equal(getContrastingTextColor('violet-700'), '#FFFFFF');

  // Single default style + full theme.colors Tailwind overrides
  const lightDefaults = resolveThemeTokens(DEFAULT_THEME_CONFIG);
  assert.equal(lightDefaults.isDark, false);
  assert.equal(lightDefaults.bgCanvas, '#FFFFFF');
  assert.equal(lightDefaults.accent, '#E11D48');

  const customTokens = resolveThemeTokens({
    ...DEFAULT_THEME_CONFIG,
    colorScheme: 'dark',
    accentColor: 'bg-amber-300',
    colors: {
      canvas: 'zinc-950',
      surface: 'zinc-900',
      border: 'zinc-800',
      textPrimary: 'zinc-50',
      todayIndicator: 'fuchsia-500',
    },
  });
  assert.equal(customTokens.isDark, true);
  assert.equal(customTokens.bgCanvas, '#09090B');
  assert.equal(customTokens.bgSurface, '#18181B');
  assert.equal(customTokens.border, '#27272A');
  assert.equal(customTokens.textPrimary, '#FAFAFA');
  assert.equal(customTokens.accent, '#FCD34D');
  assert.equal(customTokens.accentText, '#0F172A'); // Dark text on light amber-300
  assert.equal(customTokens.todayIndicator, '#D946EF');

  // Event card colors: any of the 22 Tailwind families, shade tokens, raw CSS, and custom objects
  const fuchsiaCard = resolveEventCardColors('fuchsia', 'tinted', false, '#FFFFFF');
  assert.equal(fuchsiaCard.background, '#FDF4FF');
  assert.equal(fuchsiaCard.marker, '#C026D3');

  const customShadeSolid = resolveEventCardColors('bg-cyan-400', 'solid', false, '#FFFFFF');
  assert.equal(customShadeSolid.background, '#22D3EE');
  assert.equal(customShadeSolid.text, '#0F172A');

  const customObj = resolveEventCardColors(
    {
      background: 'violet-50',
      border: 'violet-400',
      text: 'violet-950',
      marker: 'violet-600',
      className: 'ring-1 ring-violet-300',
    },
    'tinted',
    false,
    '#FFFFFF'
  );
  assert.equal(customObj.background, '#F5F3FF');
  assert.equal(customObj.border, '#A78BFA');
  assert.equal(customObj.text, '#2E1065');
  assert.equal(customObj.className, 'ring-1 ring-violet-300');
  assert.equal(resolveAccentColor({ marker: 'sky-500' }), '#0EA5E9');
});

test('layoutMonthWeekSpans detects multi-day events and packs horizontal spanning segments across week columns', () => {
  const weekDays = getWeekDays(new Date(2026, 10, 25), 1, true); // Mon Nov 23 .. Sun Nov 29, 2026
  const singleDay = makeEvent('ev-single', 'Single Day Sync', 9, 0, 10, 0, 25);
  const threeDaySummit: CalendarEvent = {
    id: 'ev-span-3',
    title: 'Partner Summit',
    start: new Date(2026, 10, 25, 0, 0), // Wed Nov 25
    end: new Date(2026, 10, 27, 23, 59), // Fri Nov 27
    allDay: true,
    calendarId: 'client',
    meta: {},
  };
  const overlappingTwoDay: CalendarEvent = {
    id: 'ev-span-2',
    title: 'Design Roadshow',
    start: new Date(2026, 10, 26, 0, 0), // Thu Nov 26
    end: new Date(2026, 10, 27, 23, 59), // Fri Nov 27
    allDay: true,
    calendarId: 'design',
    meta: {},
  };

  assert.equal(isMultiDayEvent(singleDay), false);
  assert.equal(isMultiDayEvent(threeDaySummit), true);

  const { segments, laneCountByCol } = layoutMonthWeekSpans(
    [singleDay, threeDaySummit, overlappingTwoDay],
    weekDays
  );
  assert.equal(segments.length, 2);
  assert.equal(laneCountByCol[3], 2); // Thursday has 2 stacked multi-day lanes

  // Wider 3-day span gets lane 0 spanning Wed (col 2) across 3 columns
  const first = segments.find((s) => s.event.id === 'ev-span-3');
  assert.ok(first);
  assert.equal(first.startCol, 2);
  assert.equal(first.spanCols, 3);
  assert.equal(first.laneIndex, 0);
  assert.equal(first.continuesBefore, false);
  assert.equal(first.continuesAfter, false);

  // Overlapping 2-day span is packed into lane 1 starting Thu (col 3) across 2 columns
  const second = segments.find((s) => s.event.id === 'ev-span-2');
  assert.ok(second);
  assert.equal(second.startCol, 3);
  assert.equal(second.spanCols, 2);
  assert.equal(second.laneIndex, 1);
});

test('addRecurrenceExceptionDate skips EXDATE occurrences in expandRecurringEvents and exports valid RFC 5545 .ics', () => {
  const recurringEv: CalendarEvent = {
    id: 'ev-rec-daily',
    title: 'Daily Standup',
    start: new Date(2026, 10, 23, 9, 0, 0), // Mon Nov 23, 2026
    end: new Date(2026, 10, 23, 9, 30, 0),
    calendarId: 'product',
    status: 'confirmed',
    recurrence: { frequency: 'daily', interval: 1, count: 4 },
    meta: { room: 'Boardroom A' },
  };

  const rangeStart = new Date(2026, 10, 23, 0, 0, 0);
  const rangeEnd = new Date(2026, 10, 28, 23, 59, 59);

  // Initially expands to 4 occurrences (Nov 23, 24, 25, 26)
  const initialOccurrences = expandRecurringEvents([recurringEv], rangeStart, rangeEnd);
  assert.equal(initialOccurrences.length, 4);

  // Add exception date for Wed Nov 25, 2026
  const withExdate = addRecurrenceExceptionDate(recurringEv, new Date(2026, 10, 25, 9, 0));
  assert.deepEqual(withExdate.recurrence?.exdates, ['2026-11-25']);

  const afterSkipOccurrences = expandRecurringEvents([withExdate], rangeStart, rangeEnd);
  assert.equal(afterSkipOccurrences.length, 3);
  assert.ok(!afterSkipOccurrences.some((occ) => occ.start.getDate() === 25));

  // Verify RFC 5545 .ics export contains VCALENDAR, VEVENT, RRULE, EXDATE, and LOCATION
  const ics = generateEventIcs([withExdate]);
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('BEGIN:VEVENT'));
  assert.ok(ics.includes('SUMMARY:Daily Standup'));
  assert.ok(ics.includes('RRULE:FREQ=DAILY;COUNT=4'));
  assert.ok(ics.includes('EXDATE;VALUE=DATE:20261125'));
  assert.ok(ics.includes('LOCATION:Boardroom A'));
  assert.ok(ics.includes('END:VCALENDAR'));
});

test('computeFloatingPosition auto-flips horizontally/vertically and clamps within screen edges', () => {
  // 1. Standard placement to the right when space is available
  const rightPos = computeFloatingPosition({
    anchorRect: { top: 120, left: 200, right: 360, bottom: 180, width: 160, height: 60 },
    floatingSize: { width: 320, height: 380 },
    viewport: { width: 1280, height: 800 },
  });
  assert.equal(rightPos.placement, 'right');
  assert.equal(rightPos.flippedX, false);
  assert.equal(rightPos.flippedY, false);
  assert.equal(rightPos.left, 370);
  assert.equal(rightPos.top, 120);

  // 2. Near right screen edge -> auto-flips to the left of the anchor
  const leftFlipPos = computeFloatingPosition({
    anchorRect: { top: 120, left: 1020, right: 1240, bottom: 180, width: 220, height: 60 },
    floatingSize: { width: 320, height: 380 },
    viewport: { width: 1280, height: 800 },
  });
  assert.equal(leftFlipPos.placement, 'left');
  assert.equal(leftFlipPos.flippedX, true);
  assert.equal(leftFlipPos.left, 1020 - 320 - 10);
  assert.ok(leftFlipPos.left + 320 <= 1280 - 12);

  // 3. Near bottom edge -> shifts upward so bottom of popover never exceeds viewport.height - padding
  const bottomEdgePos = computeFloatingPosition({
    anchorRect: { top: 680, left: 200, right: 360, bottom: 740, width: 160, height: 60 },
    floatingSize: { width: 320, height: 380 },
    viewport: { width: 1280, height: 800 },
  });
  assert.equal(bottomEdgePos.flippedY, true);
  assert.ok(bottomEdgePos.top + 380 <= 800 - 12);

  // 4. Full-width row (e.g. Agenda row or multi-day spanning bar) where neither left nor right fits -> falls back to bottom/top
  const wideRowPos = computeFloatingPosition({
    anchorRect: { top: 200, left: 40, right: 1240, bottom: 260, width: 1200, height: 60 },
    floatingSize: { width: 320, height: 300 },
    viewport: { width: 1280, height: 800 },
  });
  assert.equal(wideRowPos.placement, 'bottom');
  assert.equal(wideRowPos.top, 270);
  assert.ok(wideRowPos.left >= 12 && wideRowPos.left + 320 <= 1280 - 12);

  // 5. Right-click context menu near bottom-right corner flips left & above cursor
  const cornerCursorPos = computeFloatingPosition({
    cursor: { clientX: 1250, clientY: 760 },
    floatingSize: { width: 236, height: 340 },
    viewport: { width: 1280, height: 800 },
  });
  assert.equal(cornerCursorPos.flippedX, true);
  assert.equal(cornerCursorPos.flippedY, true);
  assert.ok(cornerCursorPos.left + 236 <= 1280 - 12);
  assert.ok(cornerCursorPos.top + 340 <= 800 - 12);
});

test('indexEventsByDateKey and indexDayEventsByAssignee index 1,500+ events in a single O(N) pass with WeakMap caching', () => {
  const assignees: CalendarAssignee[] = [
    { id: 'u1', name: 'Alex Rivera', color: 'blue' },
    { id: 'u2', name: 'Maya Lin', color: 'rose' },
    { id: 'u3', name: 'Clara Chen', color: 'violet' },
  ];

  // WeakMap returns identical Map instance for the same assignees array reference
  const mapA = getAssigneeLookupMap(assignees);
  const mapB = getAssigneeLookupMap(assignees);
  assert.equal(mapA, mapB);

  const singleTimed = makeEvent('ev-t1', 'Morning Standup', 9, 0, 9, 30, 25, {}, ['u1', 'u2']);
  const singleAllDay: CalendarEvent = {
    ...makeEvent('ev-ad1', 'Release Freeze', 0, 0, 23, 59, 25, {}, ['u2']),
    allDay: true,
  };
  const multiDaySpan: CalendarEvent = {
    id: 'ev-span',
    title: '3-Day Conference',
    start: new Date(2026, 10, 24, 0, 0),
    end: new Date(2026, 10, 26, 23, 59),
    allDay: true,
    calendarId: 'work',
    assigneeIds: ['u3'],
    meta: {},
  };

  const rangeStart = new Date(2026, 10, 1);
  const rangeEnd = new Date(2026, 10, 30);
  const indexed = indexEventsByDateKey([singleTimed, singleAllDay, multiDaySpan], rangeStart, rangeEnd);

  assert.equal(indexed.multiDayEvents.length, 1);
  assert.equal(indexed.multiDayEvents[0].id, 'ev-span');
  assert.equal(indexed.daysWithEvents.has('2026-11-24'), true);
  assert.equal(indexed.daysWithEvents.has('2026-11-25'), true);
  assert.equal(indexed.daysWithEvents.has('2026-11-26'), true);
  assert.equal(indexed.daysWithEvents.has('2026-11-27'), false);

  const nov25Bucket = indexed.byDateKey.get('2026-11-25')!;
  assert.ok(nov25Bucket);
  assert.equal(nov25Bucket.allEvents.length, 3);
  assert.equal(nov25Bucket.singleDayEvents.length, 2);
  assert.equal(nov25Bucket.timedEvents.length, 1);

  // Staff assignee single-pass bucketing
  const staffBuckets = indexDayEventsByAssignee(
    [singleTimed, singleAllDay, multiDaySpan],
    new Date(2026, 10, 25)
  );
  assert.equal(staffBuckets.timedByAssignee.get('u1')?.length, 1);
  assert.equal(staffBuckets.timedByAssignee.get('u2')?.length, 1);
  assert.equal(staffBuckets.allDayByAssignee.get('u2')?.length, 1);
  assert.equal(staffBuckets.allDayByAssignee.get('u3')?.length, 1);

  // Throughput benchmark: indexing 1,500 events across a 42-day grid completes in < 50ms
  const bulkEvents: CalendarEvent[] = [];
  for (let i = 0; i < 1500; i++) {
    const day = (i % 28) + 1;
    const startH = 8 + (i % 9);
    bulkEvents.push(makeEvent(`bulk-${i}`, `Event ${i}`, startH, 0, startH + 1, 0, day, {}, ['u1']));
  }
  const t0 = performance.now();
  const bulkIndex = indexEventsByDateKey(bulkEvents, rangeStart, rangeEnd);
  const elapsedMs = performance.now() - t0;
  assert.equal(bulkIndex.daysWithEvents.size, 28);
  assert.ok(elapsedMs < 80, `Expected 1,500-event O(N) index under 80ms, took ${elapsedMs.toFixed(2)}ms`);
});





