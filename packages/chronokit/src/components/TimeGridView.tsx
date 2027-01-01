'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type {
  CalendarAssignee,
  CalendarCategory,
  CalendarEvent,
  CalendarSlots,
  CalendarThemeConfig,
  CalendarView,
  ConflictBlockedPayload,
  EventColorKey,
  EventContextMenuPayload,
  EventDropPayload,
  EventResizePayload,
  MetadataAddon,
  ResolvedThemeTokens,
  SlotSelectPayload,
} from '../types';
import {
  MINUTES_IN_DAY,
  computeDroppedEventTimes,
  computeMovedToDateTimes,
  computeResizedEventTimes,
  formatDateKey,
  formatHourLabel,
  formatTime,
  formatWeekdayShort,
  getMinutesFromMidnight,
  getTimezoneShortLabel,
  isToday,
  setMinutesOnDay,
  snapMinutes,
} from '../core/dateUtils';
import {
  indexEventsByDateKey,
  layoutDayEvents,
  validateEventPlacement,
} from '../core/layoutEngine';
import { findFirstJoiningTimedEvent, isEventJoining } from '../core/joinAnimation';
import { EventCard } from './EventCard';

interface TimeGridViewProps<TMeta extends Record<string, unknown>> {
  view: Extract<CalendarView, 'week' | 'day'>;
  days: Date[];
  todayDate?: Date;
  timeZoneLabel?: string;
  events: CalendarEvent<TMeta>[];
  allEvents: CalendarEvent<TMeta>[];
  categories: CalendarCategory[];
  assignees?: CalendarAssignee[];
  showAssigneesOnCard?: boolean;
  preventAssigneeOverlap?: boolean;
  joiningEventIds?: ReadonlySet<string>;
  theme: CalendarThemeConfig;
  tokens: ResolvedThemeTokens;
  metadataAddons: MetadataAddon<TMeta>[];
  slots?: CalendarSlots<TMeta>;
  eventCardClassName?: string;
  enableDragAndDrop: boolean;
  enableResize: boolean;
  enableSlotSelection: boolean;
  enableEventClick?: boolean;
  registerScrollToTime?: (fn: ((minutes: number, behavior?: ScrollBehavior) => void) | null) => void;
  onEventClick?: (event: CalendarEvent<TMeta>, anchorRect?: DOMRect) => void;
  onEventContextMenu?: (payload: EventContextMenuPayload<TMeta>) => void;
  onEventDrop?: (payload: EventDropPayload<TMeta>) => void;
  onEventResize?: (payload: EventResizePayload<TMeta>) => void;
  onConflictBlocked?: (payload: ConflictBlockedPayload<TMeta>) => void;
  onSlotSelect?: (payload: SlotSelectPayload) => void;
}

interface ActiveDragState<TMeta extends Record<string, unknown>> {
  mode: 'move' | 'resize-top' | 'resize-bottom' | 'move-allday';
  event: CalendarEvent<TMeta>;
  anchorRect?: DOMRect;
  originX: number;
  originY: number;
  pointerOffsetMinutes: number;
  hasMoved: boolean;
  previewDayIndex: number;
  previewStart: Date;
  previewEnd: Date;
  conflictReason?: 'overlap' | 'blocked';
  conflictAssigneeName?: string;
  conflictTitle?: string;
}

interface SlotCreateState {
  dayIndex: number;
  startMinutes: number;
  endMinutes: number;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);

function TimeGridViewInner<TMeta extends Record<string, unknown>>({
  view,
  days,
  todayDate,
  timeZoneLabel,
  events,
  allEvents,
  categories,
  assignees = [],
  showAssigneesOnCard = true,
  preventAssigneeOverlap = false,
  joiningEventIds,
  theme,
  tokens,
  metadataAddons,
  slots,
  eventCardClassName,
  enableDragAndDrop,
  enableResize,
  enableSlotSelection,
  enableEventClick = true,
  registerScrollToTime,
  onEventClick,
  onEventContextMenu,
  onEventDrop,
  onEventResize,
  onConflictBlocked,
  onSlotSelect,
}: TimeGridViewProps<TMeta>) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const columnsContainerRef = useRef<HTMLDivElement>(null);
  const cachedColumnsRectRef = useRef<DOMRect | null>(null);
  const pointerClickHandledRef = useRef(false);
  const [dragState, setDragState] = useState<ActiveDragState<TMeta> | null>(null);
  const dragStateRef = useRef<ActiveDragState<TMeta> | null>(null);
  dragStateRef.current = dragState;
  const [slotSelect, setSlotSelect] = useState<SlotCreateState | null>(null);
  const slotSelectRef = useRef<SlotCreateState | null>(null);
  slotSelectRef.current = slotSelect;
  const [nowMinutes, setNowMinutes] = useState<number>(() => getMinutesFromMidnight(new Date()));

  const isVi = theme.locale === 'vi-VN';
  const tzLabel = useMemo(
    () => timeZoneLabel ?? getTimezoneShortLabel(theme.timeZone, days[0] ?? new Date()),
    [timeZoneLabel, theme.timeZone, days]
  );

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, EventColorKey>();
    for (const cat of categories) map.set(cat.id, cat.color);
    return map;
  }, [categories]);

  const totalGridHeight = tokens.hourHeightPx * 24;

  // Scroll to 07:30 on initial mount so working hours are framed immediately
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = tokens.hourHeightPx * 7.5;
    }
  }, [view]);

  // Register programmatic scrollToTime handler for ChronoCalendarHandle.scrollToTime()
  useEffect(() => {
    if (!registerScrollToTime) return;
    registerScrollToTime((minutesFromMidnight: number, behavior: ScrollBehavior = 'smooth') => {
      const container = scrollContainerRef.current;
      if (!container) return;
      const clamped = Math.max(0, Math.min(MINUTES_IN_DAY, minutesFromMidnight));
      const targetY = (clamped / MINUTES_IN_DAY) * totalGridHeight;
      container.scrollTo({
        top: Math.max(0, targetY - 24),
        behavior,
      });
    });
    return () => registerScrollToTime(null);
  }, [registerScrollToTime, totalGridHeight]);

  // Keep live current-time line accurate every minute
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMinutes(getMinutesFromMidnight(new Date()));
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  // Single-pass O(N) spatial date-key indexing across visible days
  const dayColumns = useMemo(() => {
    if (days.length === 0) return [];
    const { byDateKey } = indexEventsByDateKey(events, days[0], days[days.length - 1]);
    return days.map((day) => {
      const bucket = byDateKey.get(formatDateKey(day));
      const allDayEvents = bucket?.allDayEvents ?? [];
      const timedEvents = bucket?.timedEvents ?? [];
      const positioned = layoutDayEvents(timedEvents, day);
      return { day, allDayEvents, positioned };
    });
  }, [days, events]);

  const hasAnyAllDay = useMemo(
    () => dayColumns.some((col) => col.allDayEvents.length > 0),
    [dayColumns]
  );

  // Smoothly scroll newly joined timed event into viewport if outside visible scroll range
  useEffect(() => {
    if (!joiningEventIds || joiningEventIds.size === 0 || !scrollContainerRef.current) return;
    if (days.length === 0) return;
    const rangeStart = new Date(days[0].getFullYear(), days[0].getMonth(), days[0].getDate(), 0, 0, 0);
    const lastDay = days[days.length - 1];
    const rangeEnd = new Date(lastDay.getFullYear(), lastDay.getMonth(), lastDay.getDate(), 23, 59, 59, 999);
    const joiningEv = findFirstJoiningTimedEvent(events, joiningEventIds, rangeStart, rangeEnd);
    if (!joiningEv) return;

    const container = scrollContainerRef.current;
    const startMins = getMinutesFromMidnight(joiningEv.start);
    const targetY = (startMins / MINUTES_IN_DAY) * totalGridHeight;
    const viewTop = container.scrollTop;
    const viewBottom = viewTop + container.clientHeight;
    if (targetY < viewTop + 40 || targetY > viewBottom - 80) {
      container.scrollTo({
        top: Math.max(0, targetY - container.clientHeight * 0.35),
        behavior: 'smooth',
      });
    }
  }, [joiningEventIds, events, days, totalGridHeight]);

  const isDraggingActive = Boolean(dragState);
  const isSlotSelecting = Boolean(slotSelect);

  // Ref-backed pointer listeners for active event drag / resize (deduplicated on snapped intervals)
  useEffect(() => {
    if (!isDraggingActive) return;

    const handlePointerMove = (e: PointerEvent) => {
      const current = dragStateRef.current;
      if (!current) return;
      const dx = Math.abs(e.clientX - current.originX);
      const dy = Math.abs(e.clientY - current.originY);
      const moved = current.hasMoved || dx > 4 || dy > 4;
      if (!moved) return;

      const rect = cachedColumnsRectRef.current ?? columnsContainerRef.current?.getBoundingClientRect();
      if (!rect) return;

      const rawCol = Math.floor(((e.clientX - rect.left) / Math.max(1, rect.width)) * days.length);
      const targetDayIndex = Math.max(0, Math.min(days.length - 1, rawCol));
      const targetDay = days[targetDayIndex];

      if (current.mode === 'move-allday') {
        if (current.hasMoved && current.previewDayIndex === targetDayIndex) return;
        const { newStart, newEnd } = computeMovedToDateTimes(current.event, targetDay);
        setDragState((prev) =>
          prev
            ? {
                ...prev,
                hasMoved: true,
                previewDayIndex: targetDayIndex,
                previewStart: newStart,
                previewEnd: newEnd,
                conflictReason: undefined,
              }
            : null
        );
        return;
      }

      const relY = e.clientY - rect.top;
      const pointerMinutes = (relY / totalGridHeight) * MINUTES_IN_DAY;

      let nextStart = current.previewStart;
      let nextEnd = current.previewEnd;
      let nextDayIndex = current.previewDayIndex;

      if (current.mode === 'move') {
        const targetStartMin = pointerMinutes - current.pointerOffsetMinutes;
        const times = computeDroppedEventTimes(
          current.event,
          targetDay,
          targetStartMin,
          theme.snapMinutes
        );
        nextStart = times.newStart;
        nextEnd = times.newEnd;
        nextDayIndex = targetDayIndex;
      } else if (current.mode === 'resize-bottom' || current.mode === 'resize-top') {
        const edge = current.mode === 'resize-bottom' ? 'bottom' : 'top';
        const times = computeResizedEventTimes(
          current.event,
          edge,
          pointerMinutes,
          theme.snapMinutes,
          theme.snapMinutes
        );
        nextStart = times.newStart;
        nextEnd = times.newEnd;
      }

      // Skip conflict scan and React state update when snapped 15-min slot & day column are unchanged
      if (
        current.hasMoved &&
        nextDayIndex === current.previewDayIndex &&
        nextStart.getTime() === current.previewStart.getTime() &&
        nextEnd.getTime() === current.previewEnd.getTime()
      ) {
        return;
      }

      let conflictReason: 'overlap' | 'blocked' | undefined;
      let conflictAssigneeName: string | undefined;
      let conflictTitle: string | undefined;

      if (preventAssigneeOverlap && current.event.assigneeIds?.length) {
        const validation = validateEventPlacement(
          current.event,
          nextStart,
          nextEnd,
          current.event.assigneeIds,
          allEvents,
          assignees
        );
        if (!validation.valid) {
          conflictReason = validation.reason;
          conflictAssigneeName = validation.assigneeName;
          conflictTitle = validation.conflictTitle;
        }
      }

      setDragState((prev) =>
        prev
          ? {
              ...prev,
              hasMoved: true,
              previewDayIndex: nextDayIndex,
              previewStart: nextStart,
              previewEnd: nextEnd,
              conflictReason,
              conflictAssigneeName,
              conflictTitle,
            }
          : null
      );
    };

    const handlePointerUp = () => {
      const current = dragStateRef.current;
      cachedColumnsRectRef.current = null;
      if (current) {
        if (current.hasMoved) {
          if (preventAssigneeOverlap && current.conflictReason) {
            onConflictBlocked?.({
              event: current.event,
              reason: current.conflictReason,
              assigneeName: current.conflictAssigneeName,
              conflictTitle: current.conflictTitle,
            });
          } else if (current.mode === 'move' || current.mode === 'move-allday') {
            onEventDrop?.({
              event: current.event,
              newStart: current.previewStart,
              newEnd: current.previewEnd,
              allDay: current.event.allDay,
            });
          } else {
            onEventResize?.({
              event: current.event,
              newStart: current.previewStart,
              newEnd: current.previewEnd,
            });
          }
        } else if (enableEventClick) {
          pointerClickHandledRef.current = true;
          onEventClick?.(current.event, current.anchorRect);
        }
      }
      setDragState(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [
    isDraggingActive,
    days,
    allEvents,
    assignees,
    preventAssigneeOverlap,
    enableEventClick,
    totalGridHeight,
    theme.snapMinutes,
    onEventDrop,
    onEventResize,
    onConflictBlocked,
    onEventClick,
  ]);

  // Ref-backed pointer listeners for drag-to-create empty time slot selection
  useEffect(() => {
    if (!isSlotSelecting) return;

    const handlePointerMove = (e: PointerEvent) => {
      const rect = cachedColumnsRectRef.current ?? columnsContainerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const relY = Math.max(0, Math.min(totalGridHeight, e.clientY - rect.top));
      const rawMins = (relY / totalGridHeight) * MINUTES_IN_DAY;
      const snapped = snapMinutes(rawMins, theme.snapMinutes);
      if (slotSelectRef.current?.endMinutes === snapped) return;
      setSlotSelect((prev) => (prev ? { ...prev, endMinutes: snapped } : null));
    };

    const handlePointerUp = () => {
      const current = slotSelectRef.current;
      cachedColumnsRectRef.current = null;
      if (current) {
        const day = days[current.dayIndex];
        const minStart = Math.min(current.startMinutes, current.endMinutes);
        const maxEnd = Math.max(current.startMinutes, current.endMinutes);
        const finalEnd = maxEnd - minStart < 30 ? Math.min(MINUTES_IN_DAY, minStart + 60) : maxEnd;

        onSlotSelect?.({
          start: setMinutesOnDay(day, minStart),
          end: setMinutesOnDay(day, finalEnd),
          allDay: false,
        });
      }
      setSlotSelect(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [isSlotSelecting, days, totalGridHeight, theme.snapMinutes, onSlotSelect]);

  const startEventInteraction = (
    e: React.PointerEvent<HTMLElement>,
    event: CalendarEvent<TMeta>,
    dayIndex: number,
    mode: ActiveDragState<TMeta>['mode']
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();

    const anchorRect = e.currentTarget.getBoundingClientRect();

    if ((mode === 'move' || mode === 'move-allday') && !enableDragAndDrop) {
      if (enableEventClick) {
        pointerClickHandledRef.current = true;
        onEventClick?.(event, anchorRect);
      }
      return;
    }
    if ((mode === 'resize-top' || mode === 'resize-bottom') && !enableResize) {
      return;
    }

    let pointerOffsetMinutes = 0;
    if (columnsContainerRef.current) {
      const rect = columnsContainerRef.current.getBoundingClientRect();
      cachedColumnsRectRef.current = rect;
      if (mode === 'move') {
        const pointerMins = ((e.clientY - rect.top) / totalGridHeight) * MINUTES_IN_DAY;
        pointerOffsetMinutes = Math.max(0, pointerMins - getMinutesFromMidnight(event.start));
      }
    }

    setDragState({
      mode,
      event,
      anchorRect,
      originX: e.clientX,
      originY: e.clientY,
      pointerOffsetMinutes,
      hasMoved: false,
      previewDayIndex: dayIndex,
      previewStart: event.start,
      previewEnd: event.end,
    });
  };

  const handleEmptySlotPointerDown = (e: React.PointerEvent, dayIndex: number) => {
    if (e.button !== 0 || !enableSlotSelection) return;
    const colsEl = columnsContainerRef.current;
    if (!colsEl) return;
    const rect = colsEl.getBoundingClientRect();
    cachedColumnsRectRef.current = rect;
    const relY = Math.max(0, Math.min(totalGridHeight, e.clientY - rect.top));
    const rawMins = (relY / totalGridHeight) * MINUTES_IN_DAY;
    const snapped = Math.max(0, Math.min(MINUTES_IN_DAY - 30, snapMinutes(rawMins, theme.snapMinutes)));

    setSlotSelect({
      dayIndex,
      startMinutes: snapped,
      endMinutes: snapped + 60,
    });
  };

  const allDayLabel = isVi ? 'Cả ngày' : 'All day';
  const colTemplate = `64px repeat(${days.length}, minmax(0, 1fr))`;

  return (
    <div
      role="region"
      aria-label={view === 'week' ? 'Week schedule' : 'Day schedule'}
      className="flex flex-col flex-1 min-h-0 overflow-hidden"
      style={{ backgroundColor: tokens.bgCanvas }}
      data-testid={`calendar-${view}-view`}
    >
      {/* Sticky Day Column Header */}
      <div
        className="grid shrink-0 border-b"
        style={{
          gridTemplateColumns: colTemplate,
          borderColor: tokens.border,
          backgroundColor: tokens.bgSurface,
        }}
      >
        <div
          className="px-2 py-2.5 flex items-end justify-end text-[10.5px] font-mono tabular-nums border-r truncate"
          style={{ color: tokens.textMuted, borderColor: tokens.borderSubtle }}
          title={theme.timeZone && theme.timeZone !== 'local' ? theme.timeZone : 'Local browser timezone'}
        >
          {tzLabel}
        </div>
        {days.map((day, idx) => {
          const today = isToday(day, todayDate);
          return (
            <div
              key={formatDateKey(day)}
              className="px-2 py-2.5 flex flex-col items-center justify-center border-r last:border-r-0"
              style={{
                borderColor: tokens.borderSubtle,
                backgroundColor:
                  dragState?.hasMoved && dragState.previewDayIndex === idx
                    ? tokens.accentSoft
                    : undefined,
              }}
            >
              {slots?.renderDayCellHeader ? (
                slots.renderDayCellHeader(day, today, true)
              ) : (
                <>
                  <span
                    className="text-[11px] font-medium"
                    style={{ color: today ? tokens.accent : tokens.textMuted }}
                  >
                    {formatWeekdayShort(day, theme.locale)}
                  </span>
                  <span
                    className="mt-1 w-8 h-8 flex items-center justify-center text-[15px] font-semibold font-mono tabular-nums rounded-full transition-colors"
                    style={{
                      backgroundColor: today ? tokens.todayIndicator : 'transparent',
                      color: today ? tokens.accentText : tokens.textPrimary,
                    }}
                  >
                    {day.getDate()}
                  </span>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* All-day Strip */}
      {hasAnyAllDay && (
        <div
          className="grid shrink-0 border-b"
          style={{
            gridTemplateColumns: colTemplate,
            borderColor: tokens.border,
            backgroundColor: tokens.bgCanvas,
          }}
        >
          <div
            className="px-2 py-1.5 text-[11px] text-right flex items-center justify-end border-r"
            style={{ color: tokens.textMuted, borderColor: tokens.borderSubtle }}
          >
            {allDayLabel}
          </div>
          {dayColumns.map(({ day, allDayEvents }, dayIndex) => (
            <div
              key={formatDateKey(day)}
              className="p-1 flex flex-col gap-1 border-r last:border-r-0 min-h-[32px]"
              style={{ borderColor: tokens.borderSubtle }}
            >
              {allDayEvents.map((ev) => {
                const colorKey = ev.color ?? categoryColorMap.get(ev.calendarId) ?? 'blue';
                const joining = isEventJoining(ev, joiningEventIds);
                return (
                  <button
                    key={ev.id}
                    id={ev.elementId}
                    type="button"
                    aria-pressed={ev.selected}
                    data-joining={joining ? 'true' : undefined}
                    onPointerDown={(e) => startEventInteraction(e, ev, dayIndex, 'move-allday')}
                    onClick={(e) => {
                      if (pointerClickHandledRef.current) {
                        pointerClickHandledRef.current = false;
                        return;
                      }
                      if (enableEventClick) {
                        onEventClick?.(ev, e.currentTarget.getBoundingClientRect());
                      }
                    }}
                    onContextMenu={(e) => {
                      if (!onEventContextMenu) return;
                      e.preventDefault();
                      e.stopPropagation();
                      onEventContextMenu({
                        event: ev,
                        clientX: e.clientX,
                        clientY: e.clientY,
                        anchorRect: e.currentTarget.getBoundingClientRect(),
                      });
                    }}
                    className={`w-full h-6 focus-visible:outline-none focus-visible:ring-2 rounded ${
                      enableDragAndDrop
                        ? 'cursor-grab active:cursor-grabbing'
                        : enableEventClick
                        ? 'cursor-pointer'
                        : 'cursor-default'
                    } ${joining ? 'ck-event-join-compact' : ''}`}
                    aria-label={ev.ariaLabel ?? `${ev.title} (${allDayLabel})`}
                  >
                    <EventCard
                      event={ev}
                      view={view}
                      colorKey={colorKey}
                      theme={theme}
                      tokens={tokens}
                      metadataAddons={metadataAddons}
                      assignees={assignees}
                      showAssigneesOnCard={showAssigneesOnCard}
                      isDragging={Boolean(dragState?.hasMoved && dragState.event.id === ev.id)}
                      isJoining={joining}
                      cardClassName={eventCardClassName}
                      customRenderer={slots?.renderEvent}
                    />
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}

      {/* Scrollable 24h Time Grid */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto ck-scroll relative"
      >
        <div
          className="grid relative"
          style={{
            gridTemplateColumns: colTemplate,
            height: `${totalGridHeight}px`,
          }}
        >
          {/* Left Hour Axis */}
          <div
            className="relative border-r select-none"
            style={{ borderColor: tokens.borderSubtle, backgroundColor: tokens.bgCanvas }}
          >
            {HOURS.map((hour) => (
              <div
                key={hour}
                className="absolute right-2.5 text-[11px] font-mono tabular-nums -translate-y-1/2"
                style={{
                  top: `${hour * tokens.hourHeightPx}px`,
                  color: tokens.textMuted,
                  visibility: hour === 0 ? 'hidden' : 'visible',
                }}
              >
                {formatHourLabel(hour, theme.timeFormat, theme.locale)}
              </div>
            ))}
          </div>

          {/* Day Columns Wrapper */}
          <div
            ref={columnsContainerRef}
            className="grid relative"
            style={{
              gridColumn: `2 / span ${days.length}`,
              gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`,
            }}
          >
            {/* Horizontal Hour & Half-hour Gridlines */}
            <div className="pointer-events-none absolute inset-0">
              {HOURS.map((hour) => (
                <React.Fragment key={hour}>
                  <div
                    className="absolute left-0 right-0 border-t"
                    style={{
                      top: `${hour * tokens.hourHeightPx}px`,
                      borderColor: tokens.borderSubtle,
                    }}
                  />
                  <div
                    className="absolute left-0 right-0 border-t border-dashed opacity-55"
                    style={{
                      top: `${hour * tokens.hourHeightPx + tokens.hourHeightPx / 2}px`,
                      borderColor: tokens.borderSubtle,
                    }}
                  />
                </React.Fragment>
              ))}
            </div>

            {dayColumns.map(({ day, positioned }, dayIndex) => {
              const today = isToday(day);
              const showDragPreviewInCol =
                dragState?.hasMoved &&
                dragState.mode !== 'move-allday' &&
                dragState.previewDayIndex === dayIndex;

              const showSlotSelectInCol = slotSelect && slotSelect.dayIndex === dayIndex;

              return (
                <div
                  key={formatDateKey(day)}
                  data-testid={`day-col-${formatDateKey(day)}`}
                  onPointerDown={(e) => handleEmptySlotPointerDown(e, dayIndex)}
                  className="relative border-r last:border-r-0 select-none"
                  style={{ borderColor: tokens.borderSubtle }}
                >
                  {/* Live Current-Time Indicator */}
                  {today && (
                    <div
                      data-testid="timegrid-now-indicator"
                      className="pointer-events-none absolute left-0 right-0 z-20 -translate-y-1/2 flex items-center"
                      style={{ top: `${(nowMinutes / MINUTES_IN_DAY) * 100}%` }}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full -ml-[5px] shrink-0"
                        style={{ backgroundColor: tokens.todayIndicator }}
                      />
                      <div
                        className="h-[2px] flex-1"
                        style={{ backgroundColor: tokens.todayIndicator }}
                      />
                    </div>
                  )}

                  {/* Drag-to-create Slot Selection Overlay */}
                  {showSlotSelectInCol && slotSelect && (
                    <div
                      className="pointer-events-none absolute left-1 right-1 z-20 px-2 py-1 text-[11px] font-mono tabular-nums font-medium"
                      style={{
                        top: `${(Math.min(slotSelect.startMinutes, slotSelect.endMinutes) / MINUTES_IN_DAY) * 100}%`,
                        height: `${(Math.max(30, Math.abs(slotSelect.endMinutes - slotSelect.startMinutes)) / MINUTES_IN_DAY) * 100}%`,
                        backgroundColor: tokens.accentSoft,
                        border: `1px solid ${tokens.accent}`,
                        borderRadius: `${tokens.cardRadiusPx}px`,
                        color: tokens.accent,
                      }}
                    >
                      {formatTime(
                        setMinutesOnDay(day, Math.min(slotSelect.startMinutes, slotSelect.endMinutes)),
                        theme.timeFormat,
                        theme.locale,
                        theme.timeZone
                      )}{' '}
                      –{' '}
                      {formatTime(
                        setMinutesOnDay(
                          day,
                          Math.max(
                            Math.min(slotSelect.startMinutes, slotSelect.endMinutes) + 30,
                            Math.max(slotSelect.startMinutes, slotSelect.endMinutes)
                          )
                        ),
                        theme.timeFormat,
                        theme.locale,
                        theme.timeZone
                      )}
                    </div>
                  )}

                  {/* Positioned Overlap-Packed Events */}
                  {positioned.map((item) => {
                    const { event } = item;
                    const colorKey = event.color ?? categoryColorMap.get(event.calendarId) ?? 'blue';
                    const isBeingDragged = Boolean(dragState?.hasMoved && dragState.event.id === event.id);
                    const joining = isEventJoining(event, joiningEventIds);
                    const eventTimeLabel = `${formatTime(
                      event.start,
                      theme.timeFormat,
                      theme.locale,
                      theme.timeZone
                    )} - ${formatTime(event.end, theme.timeFormat, theme.locale, theme.timeZone)}`;

                    return (
                      <div
                        key={event.id}
                        data-testid={`calendar-event-${event.id}`}
                        data-joining={joining ? 'true' : undefined}
                        className={`absolute px-[2px] py-[1px] group ${
                          joining ? 'ck-event-join z-20' : 'z-10'
                        }`}
                        style={{
                          top: `${item.topPct}%`,
                          height: `${item.heightPct}%`,
                          left: `${item.leftPct}%`,
                          width: `${item.widthPct}%`,
                        }}
                      >
                        {/* Top Resize Handle */}
                        {enableResize && (
                          <div
                            role="separator"
                            aria-label={
                              isVi
                                ? `Đổi giờ bắt đầu ${event.title}`
                                : `Adjust start time of ${event.title}`
                            }
                            onPointerDown={(e) =>
                              startEventInteraction(e, event, dayIndex, 'resize-top')
                            }
                            className="absolute top-0 left-1 right-1 h-2 cursor-ns-resize z-20"
                          />
                        )}

                        <button
                          id={event.elementId}
                          type="button"
                          aria-pressed={event.selected}
                          onPointerDown={(e) =>
                            startEventInteraction(e, event, dayIndex, 'move')
                          }
                          onClick={(e) => {
                            if (pointerClickHandledRef.current) {
                              pointerClickHandledRef.current = false;
                              return;
                            }
                            if (enableEventClick) {
                              onEventClick?.(event, e.currentTarget.getBoundingClientRect());
                            }
                          }}
                          onContextMenu={(e) => {
                            if (!onEventContextMenu) return;
                            e.preventDefault();
                            e.stopPropagation();
                            onEventContextMenu({
                              event,
                              clientX: e.clientX,
                              clientY: e.clientY,
                              anchorRect: e.currentTarget.getBoundingClientRect(),
                            });
                          }}
                          onKeyDown={(e) => {
                            if (enableEventClick && (e.key === 'Enter' || e.key === ' ')) {
                              e.preventDefault();
                              onEventClick?.(event, e.currentTarget.getBoundingClientRect());
                            }
                          }}
                          aria-label={event.ariaLabel ?? `${event.title}, ${eventTimeLabel}`}
                          className={`w-full h-full block focus-visible:outline-none focus-visible:ring-2 rounded ${
                            enableDragAndDrop
                              ? 'cursor-grab active:cursor-grabbing'
                              : enableEventClick
                              ? 'cursor-pointer'
                              : 'cursor-default'
                          }`}
                          style={{
                            borderRadius: `${tokens.cardRadiusPx}px`,
                          }}
                        >
                          <EventCard
                            event={event}
                            view={view}
                            colorKey={colorKey}
                            theme={theme}
                            tokens={tokens}
                            metadataAddons={metadataAddons}
                            assignees={assignees}
                            showAssigneesOnCard={showAssigneesOnCard}
                            isDragging={isBeingDragged}
                            isJoining={joining}
                            isCompact={view === 'week' ? item.totalCols >= 2 : item.totalCols >= 3}
                            cardClassName={eventCardClassName}
                            customRenderer={slots?.renderEvent}
                          />
                        </button>

                        {/* Bottom Resize Handle */}
                        {enableResize && (
                          <div
                            role="separator"
                            aria-label={
                              isVi
                                ? `Kéo dài thời lượng ${event.title}`
                                : `Resize duration of ${event.title}`
                            }
                            onPointerDown={(e) =>
                              startEventInteraction(e, event, dayIndex, 'resize-bottom')
                            }
                            className="absolute bottom-0 left-1 right-1 h-2.5 cursor-ns-resize z-20 flex items-end justify-center pb-0.5"
                          >
                            <span className="w-6 h-0.5 rounded-full bg-current opacity-0 group-hover:opacity-45 transition-opacity" />
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Live Drag / Resize / Conflict-Guard Ghost Preview */}
                  {showDragPreviewInCol && dragState && (
                    <div
                      className="pointer-events-none absolute left-1 right-1 z-30 px-2.5 py-1.5 shadow-lg"
                      style={{
                        top: `${(getMinutesFromMidnight(dragState.previewStart) / MINUTES_IN_DAY) * 100}%`,
                        height: `${Math.max(
                          (20 / MINUTES_IN_DAY) * 100,
                          (((dragState.previewEnd.getTime() - dragState.previewStart.getTime()) / 60000) /
                            MINUTES_IN_DAY) *
                            100
                        )}%`,
                        backgroundColor: dragState.conflictReason ? '#BE123C' : tokens.accent,
                        border: dragState.conflictReason ? '1.5px dashed #FECDD3' : undefined,
                        color: tokens.accentText,
                        borderRadius: `${tokens.cardRadiusPx}px`,
                      }}
                    >
                      <div className="text-[12px] font-semibold truncate">
                        {dragState.event.title}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums opacity-90">
                        {formatTime(dragState.previewStart, theme.timeFormat, theme.locale, theme.timeZone)} –{' '}
                        {formatTime(dragState.previewEnd, theme.timeFormat, theme.locale, theme.timeZone)}
                      </div>
                      {dragState.conflictReason && (
                        <div className="mt-0.5 flex items-center gap-1 text-[10.5px] font-medium truncate">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            {dragState.conflictAssigneeName}: {dragState.conflictTitle}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export const TimeGridView = React.memo(TimeGridViewInner) as typeof TimeGridViewInner;

