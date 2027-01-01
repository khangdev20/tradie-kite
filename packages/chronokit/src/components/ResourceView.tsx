'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Ban } from 'lucide-react';
import type {
  CalendarAssignee,
  CalendarCategory,
  CalendarEvent,
  CalendarSlots,
  CalendarThemeConfig,
  ConflictBlockedPayload,
  EventAssigneesChangePayload,
  EventColorKey,
  EventContextMenuPayload,
  EventDropPayload,
  EventResizePayload,
  MetadataAddon,
  ResolvedThemeTokens,
  SlotSelectPayload,
} from '../types';
import { resolveAccentColor } from '../themes';
import {
  MINUTES_IN_DAY,
  computeDroppedEventTimes,
  computeResizedEventTimes,
  formatHourLabel,
  formatMinutesLabel,
  formatTime,
  getMinutesFromMidnight,
  getTimezoneShortLabel,
  isSameDay,
  isToday,
  setMinutesOnDay,
  snapMinutes,
} from '../core/dateUtils';
import {
  getAssigneeInitials,
  indexDayEventsByAssignee,
  layoutDayEvents,
  reassignEventColumn,
  validateEventPlacement,
} from '../core/layoutEngine';
import { findFirstJoiningTimedEvent, isEventJoining } from '../core/joinAnimation';
import { EventCard } from './EventCard';

interface ResourceViewProps<TMeta extends Record<string, unknown>> {
  day: Date;
  todayDate?: Date;
  timeZoneLabel?: string;
  events: CalendarEvent<TMeta>[];
  allEvents: CalendarEvent<TMeta>[];
  categories: CalendarCategory[];
  assignees: CalendarAssignee[];
  maxAssigneesPerEvent?: number;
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
  onEventAssigneesChange?: (payload: EventAssigneesChangePayload<TMeta>) => void;
  onConflictBlocked?: (payload: ConflictBlockedPayload<TMeta>) => void;
  onSlotSelect?: (payload: SlotSelectPayload) => void;
}

interface ResourceDragState<TMeta extends Record<string, unknown>> {
  mode: 'move' | 'resize-top' | 'resize-bottom';
  event: CalendarEvent<TMeta>;
  sourceAssigneeId: string;
  anchorRect?: DOMRect;
  originX: number;
  originY: number;
  pointerOffsetMinutes: number;
  hasMoved: boolean;
  previewColIndex: number;
  previewStart: Date;
  previewEnd: Date;
  previewAssigneeIds: string[];
  conflictReason?: 'overlap' | 'blocked';
  conflictAssigneeName?: string;
  conflictTitle?: string;
}

interface ResourceSlotSelectState {
  colIndex: number;
  assigneeId: string;
  startMinutes: number;
  endMinutes: number;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);

function ResourceViewInner<TMeta extends Record<string, unknown>>({
  day,
  todayDate,
  timeZoneLabel,
  events,
  allEvents,
  categories,
  assignees,
  maxAssigneesPerEvent,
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
  onEventAssigneesChange,
  onConflictBlocked,
  onSlotSelect,
}: ResourceViewProps<TMeta>) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const columnsContainerRef = useRef<HTMLDivElement>(null);
  const cachedColumnsRectRef = useRef<DOMRect | null>(null);
  const pointerClickHandledRef = useRef(false);
  const [dragState, setDragState] = useState<ResourceDragState<TMeta> | null>(null);
  const dragStateRef = useRef<ResourceDragState<TMeta> | null>(null);
  dragStateRef.current = dragState;
  const [slotSelect, setSlotSelect] = useState<ResourceSlotSelectState | null>(null);
  const slotSelectRef = useRef<ResourceSlotSelectState | null>(null);
  slotSelectRef.current = slotSelect;
  const [nowMinutes, setNowMinutes] = useState<number>(() => getMinutesFromMidnight(new Date()));

  const isVi = theme.locale === 'vi-VN';
  const totalGridHeight = tokens.hourHeightPx * 24;
  const today = isToday(day, todayDate);
  const tzLabel = useMemo(
    () => timeZoneLabel ?? getTimezoneShortLabel(theme.timeZone, day),
    [timeZoneLabel, theme.timeZone, day]
  );

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, EventColorKey>();
    for (const cat of categories) map.set(cat.id, cat.color);
    return map;
  }, [categories]);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = tokens.hourHeightPx * 7.5;
    }
  }, []);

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

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMinutes(getMinutesFromMidnight(new Date()));
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  // Single-pass O(N) staff column bucketing
  const staffColumns = useMemo(() => {
    const { timedByAssignee, allDayByAssignee } = indexDayEventsByAssignee(events, day);
    return assignees.map((person) => {
      const personTimed = timedByAssignee.get(person.id) ?? [];
      const personAllDay = allDayByAssignee.get(person.id) ?? [];
      const positioned = layoutDayEvents(personTimed, day);
      const dayBlocked = (person.blockedSlots ?? []).filter((slot) => isSameDay(slot.start, day));
      const wh = person.workingHours;
      const isWorkingDay = !wh || wh.daysOfWeek.includes(day.getDay());
      const activeBookingCount = personTimed.filter(
        (ev) => ev.status !== 'cancelled' && ev.status !== 'no-show'
      ).length;

      return {
        person,
        positioned,
        allDayEvents: personAllDay,
        dayBlocked,
        workingHours: wh,
        isWorkingDay,
        activeBookingCount,
      };
    });
  }, [assignees, events, day]);

  // Smoothly scroll newly joined booking into view in Resource View
  useEffect(() => {
    if (!joiningEventIds || joiningEventIds.size === 0 || !scrollContainerRef.current) return;
    const rangeStart = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0);
    const rangeEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59, 999);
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
  }, [joiningEventIds, events, day, totalGridHeight]);

  const isDraggingActive = Boolean(dragState);
  const isSlotSelecting = Boolean(slotSelect);

  // Ref-backed pointer listeners for drag/reassign/resize (deduplicated on snapped intervals)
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
      if (!rect || assignees.length === 0) return;

      const rawCol = Math.floor(((e.clientX - rect.left) / Math.max(1, rect.width)) * assignees.length);
      const targetColIndex =
        current.mode === 'move'
          ? Math.max(0, Math.min(assignees.length - 1, rawCol))
          : current.previewColIndex;
      const targetAssignee = assignees[targetColIndex];

      const relY = e.clientY - rect.top;
      const pointerMinutes = (relY / totalGridHeight) * MINUTES_IN_DAY;

      let nextStart = current.previewStart;
      let nextEnd = current.previewEnd;
      let nextAssigneeIds = current.previewAssigneeIds;

      if (current.mode === 'move') {
        const targetStartMin = pointerMinutes - current.pointerOffsetMinutes;
        const times = computeDroppedEventTimes(current.event, day, targetStartMin, theme.snapMinutes);
        nextStart = times.newStart;
        nextEnd = times.newEnd;
        nextAssigneeIds = reassignEventColumn(
          current.event.assigneeIds ?? [current.sourceAssigneeId],
          current.sourceAssigneeId,
          targetAssignee.id,
          maxAssigneesPerEvent
        );
      } else {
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
        nextAssigneeIds = current.event.assigneeIds ?? [current.sourceAssigneeId];
      }

      // Skip conflict scan and React state update when snapped 15-min slot & staff column are unchanged
      if (
        current.hasMoved &&
        targetColIndex === current.previewColIndex &&
        nextStart.getTime() === current.previewStart.getTime() &&
        nextEnd.getTime() === current.previewEnd.getTime()
      ) {
        return;
      }

      let conflictReason: 'overlap' | 'blocked' | undefined;
      let conflictAssigneeName: string | undefined;
      let conflictTitle: string | undefined;

      if (preventAssigneeOverlap) {
        const validation = validateEventPlacement(
          current.event,
          nextStart,
          nextEnd,
          nextAssigneeIds,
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
              previewColIndex: targetColIndex,
              previewStart: nextStart,
              previewEnd: nextEnd,
              previewAssigneeIds: nextAssigneeIds,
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
          } else if (current.mode === 'move') {
            const prevIds = current.event.assigneeIds ?? [];
            const assigneesChanged =
              prevIds.length !== current.previewAssigneeIds.length ||
              prevIds.some((id, i) => id !== current.previewAssigneeIds[i]);

            onEventDrop?.({
              event: current.event,
              newStart: current.previewStart,
              newEnd: current.previewEnd,
              allDay: false,
              newAssigneeIds: assigneesChanged ? current.previewAssigneeIds : undefined,
            });
            if (assigneesChanged) {
              onEventAssigneesChange?.({
                event: current.event,
                assigneeIds: current.previewAssigneeIds,
              });
            }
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
    assignees,
    allEvents,
    day,
    totalGridHeight,
    theme.snapMinutes,
    maxAssigneesPerEvent,
    preventAssigneeOverlap,
    enableEventClick,
    onEventDrop,
    onEventResize,
    onEventAssigneesChange,
    onConflictBlocked,
    onEventClick,
  ]);

  // Ref-backed pointer listeners for drag-to-create slot inside a staff column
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
        const minStart = Math.min(current.startMinutes, current.endMinutes);
        const maxEnd = Math.max(current.startMinutes, current.endMinutes);
        const finalEnd = maxEnd - minStart < 30 ? Math.min(MINUTES_IN_DAY, minStart + 60) : maxEnd;

        onSlotSelect?.({
          start: setMinutesOnDay(day, minStart),
          end: setMinutesOnDay(day, finalEnd),
          allDay: false,
          assigneeId: current.assigneeId,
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
  }, [isSlotSelecting, day, totalGridHeight, theme.snapMinutes, onSlotSelect]);

  const startEventInteraction = (
    e: React.PointerEvent<HTMLElement>,
    event: CalendarEvent<TMeta>,
    colIndex: number,
    sourceAssigneeId: string,
    mode: ResourceDragState<TMeta>['mode']
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();

    const anchorRect = e.currentTarget.getBoundingClientRect();

    if (mode === 'move' && !enableDragAndDrop) {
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
      sourceAssigneeId,
      anchorRect,
      originX: e.clientX,
      originY: e.clientY,
      pointerOffsetMinutes,
      hasMoved: false,
      previewColIndex: colIndex,
      previewStart: event.start,
      previewEnd: event.end,
      previewAssigneeIds: event.assigneeIds ?? [sourceAssigneeId],
    });
  };

  const handleEmptySlotPointerDown = (
    e: React.PointerEvent,
    colIndex: number,
    assigneeId: string
  ) => {
    if (e.button !== 0 || !enableSlotSelection) return;
    const colsEl = columnsContainerRef.current;
    if (!colsEl) return;
    const rect = colsEl.getBoundingClientRect();
    cachedColumnsRectRef.current = rect;
    const relY = Math.max(0, Math.min(totalGridHeight, e.clientY - rect.top));
    const rawMins = (relY / totalGridHeight) * MINUTES_IN_DAY;
    const snapped = Math.max(0, Math.min(MINUTES_IN_DAY - 30, snapMinutes(rawMins, theme.snapMinutes)));

    setSlotSelect({
      colIndex,
      assigneeId,
      startMinutes: snapped,
      endMinutes: snapped + 60,
    });
  };

  if (assignees.length === 0) {
    return (
      <div
        className="flex-1 flex flex-col items-center justify-center p-8 text-center"
        style={{ backgroundColor: tokens.bgCanvas, color: tokens.textSecondary }}
      >
        <p className="text-[14px] font-medium">
          {isVi
            ? 'Chưa có nhân sự nào trong prop assignees để hiển thị chế độ Nhân sự.'
            : 'No staff members passed to the assignees prop yet.'}
        </p>
        <p className="text-[12.5px] mt-1" style={{ color: tokens.textMuted }}>
          {isVi
            ? 'Thêm thành viên trong bảng Library Studio → Metadata Add-ons.'
            : 'Add assignable people in Library Studio → Metadata Add-ons.'}
        </p>
      </div>
    );
  }

  const colCount = assignees.length;
  const colTemplate = `64px repeat(${colCount}, minmax(158px, 1fr))`;

  const offHoursPattern = tokens.isDark
    ? 'repeating-linear-gradient(-45deg, rgba(148,163,184,0.06), rgba(148,163,184,0.06) 6px, transparent 6px, transparent 12px)'
    : 'repeating-linear-gradient(-45deg, rgba(15,23,42,0.035), rgba(15,23,42,0.035) 6px, transparent 6px, transparent 12px)';

  const blockedPattern = tokens.isDark
    ? 'repeating-linear-gradient(-45deg, rgba(244,63,94,0.12), rgba(244,63,94,0.12) 5px, rgba(30,41,59,0.5) 5px, rgba(30,41,59,0.5) 10px)'
    : 'repeating-linear-gradient(-45deg, rgba(100,116,139,0.10), rgba(100,116,139,0.10) 5px, rgba(241,245,249,0.85) 5px, rgba(241,245,249,0.85) 10px)';

  return (
    <div
      role="region"
      aria-label="Crew schedule"
      className="flex flex-col flex-1 min-h-0 overflow-hidden"
      style={{ backgroundColor: tokens.bgCanvas }}
      data-testid="calendar-resource-view"
    >
      {/* Unified Horizontal + Vertical Scroll Wrapper so Headers & Columns Stay Perfectly Aligned */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-auto ck-scroll relative"
      >
        <div className="min-w-max">
          {/* Sticky Staff Header */}
          <div
            className="grid sticky top-0 z-30 border-b"
            style={{
              gridTemplateColumns: colTemplate,
              borderColor: tokens.border,
              backgroundColor: tokens.bgSurface,
            }}
          >
            <div
              className="px-2 py-2.5 flex items-end justify-end text-[10.5px] font-mono tabular-nums border-r sticky left-0 z-40"
              style={{
                color: tokens.textMuted,
                borderColor: tokens.borderSubtle,
                backgroundColor: tokens.bgSurface,
              }}
            >
              {tzLabel}
            </div>

            {staffColumns.map(({ person, workingHours, isWorkingDay, activeBookingCount }, idx) => {
              const pColor = resolveAccentColor(person.color, 'slate-600');
              const isDropTarget = dragState?.hasMoved && dragState.previewColIndex === idx;
              const hoursLabel =
                workingHours && isWorkingDay
                  ? `${formatMinutesLabel(workingHours.startMinutes, theme.timeFormat)}–${formatMinutesLabel(
                      workingHours.endMinutes,
                      theme.timeFormat
                    )}`
                  : workingHours
                  ? isVi
                    ? 'Ngày nghỉ'
                    : 'Off day'
                  : isVi
                  ? 'Linh hoạt'
                  : 'Flexible';

              return (
                <div
                  key={person.id}
                  data-testid={`resource-header-${person.id}`}
                  className="px-2.5 py-2 border-r last:border-r-0 flex items-center gap-2 transition-colors"
                  style={{
                    borderColor: tokens.borderSubtle,
                    backgroundColor: isDropTarget ? tokens.accentSoft : undefined,
                  }}
                >
                  <span
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[10.5px] font-bold text-white shrink-0"
                    style={{ backgroundColor: pColor }}
                    aria-hidden="true"
                  >
                    {getAssigneeInitials(person.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="text-[12.5px] font-semibold truncate"
                        style={{ color: tokens.textPrimary }}
                      >
                        {person.name}
                      </span>
                      <span
                        className="text-[10.5px] font-mono tabular-nums shrink-0"
                        style={{ color: tokens.textMuted }}
                        title={isVi ? 'Số lịch trong ngày' : 'Bookings today'}
                      >
                        {activeBookingCount}
                      </span>
                    </div>
                    <div
                      className="text-[10.5px] truncate flex items-center gap-1"
                      style={{ color: tokens.textMuted }}
                    >
                      <span className="truncate">{person.role}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums shrink-0">{hoursLabel}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 24h Resource Time Grid */}
          <div
            className="grid relative"
            style={{
              gridTemplateColumns: colTemplate,
              height: `${totalGridHeight}px`,
            }}
          >
            {/* Left Hour Axis */}
            <div
              className="relative border-r select-none sticky left-0 z-[25]"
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
              {today && (
                <span
                  className="pointer-events-none absolute -right-[5px] z-30 w-2.5 h-2.5 rounded-full -translate-y-1/2"
                  style={{
                    top: `${(nowMinutes / MINUTES_IN_DAY) * 100}%`,
                    backgroundColor: tokens.todayIndicator,
                  }}
                  aria-hidden="true"
                />
              )}
            </div>

            {/* Staff Columns Container */}
            <div
              ref={columnsContainerRef}
              className="grid relative"
              style={{
                gridColumn: `2 / span ${colCount}`,
                gridTemplateColumns: `repeat(${colCount}, minmax(158px, 1fr))`,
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

              {/* Continuous Live Current-Time Line Across All Staff Columns */}
              {today && (
                <div
                  data-testid="resource-now-indicator"
                  className="pointer-events-none absolute left-0 right-0 z-20 h-[2px] -translate-y-1/2"
                  style={{
                    top: `${(nowMinutes / MINUTES_IN_DAY) * 100}%`,
                    backgroundColor: tokens.todayIndicator,
                  }}
                  aria-hidden="true"
                />
              )}

              {staffColumns.map(
                ({ person, positioned, dayBlocked, workingHours, isWorkingDay }, colIndex) => {
                  const showDragPreviewInCol =
                    dragState?.hasMoved && dragState.previewColIndex === colIndex;
                  const showSlotSelectInCol = slotSelect && slotSelect.colIndex === colIndex;

                  return (
                    <div
                      key={person.id}
                      data-testid={`resource-col-${person.id}`}
                      onPointerDown={(e) => handleEmptySlotPointerDown(e, colIndex, person.id)}
                      className="relative border-r last:border-r-0 select-none"
                      style={{ borderColor: tokens.borderSubtle }}
                    >
                      {/* Off-hours Availability Shading */}
                      {workingHours && !isWorkingDay && (
                        <div
                          className="pointer-events-none absolute inset-0 z-0"
                          style={{ backgroundImage: offHoursPattern }}
                          aria-hidden="true"
                        />
                      )}
                      {workingHours && isWorkingDay && (
                        <>
                          {workingHours.startMinutes > 0 && (
                            <div
                              className="pointer-events-none absolute left-0 right-0 top-0 z-0"
                              style={{
                                height: `${(workingHours.startMinutes / MINUTES_IN_DAY) * 100}%`,
                                backgroundImage: offHoursPattern,
                              }}
                              aria-hidden="true"
                            />
                          )}
                          {workingHours.endMinutes < MINUTES_IN_DAY && (
                            <div
                              className="pointer-events-none absolute left-0 right-0 bottom-0 z-0"
                              style={{
                                top: `${(workingHours.endMinutes / MINUTES_IN_DAY) * 100}%`,
                                backgroundImage: offHoursPattern,
                              }}
                              aria-hidden="true"
                            />
                          )}
                        </>
                      )}

                      {/* Staff Blocked / Unavailable Slots */}
                      {dayBlocked.map((blk) => {
                        const startMin = getMinutesFromMidnight(blk.start);
                        const endMin = Math.max(startMin + 15, getMinutesFromMidnight(blk.end));
                        return (
                          <div
                            key={blk.id}
                            className="pointer-events-none absolute left-1 right-1 z-[5] px-2 py-1 border border-dashed flex items-start gap-1 overflow-hidden"
                            style={{
                              top: `${(startMin / MINUTES_IN_DAY) * 100}%`,
                              height: `${((endMin - startMin) / MINUTES_IN_DAY) * 100}%`,
                              backgroundImage: blockedPattern,
                              borderColor: tokens.border,
                              borderRadius: `${Math.max(4, tokens.cardRadiusPx - 1)}px`,
                              color: tokens.textMuted,
                            }}
                          >
                            <Ban className="w-3 h-3 shrink-0 mt-0.5 opacity-75" aria-hidden="true" />
                            <div className="min-w-0">
                              <div className="text-[11px] font-medium truncate leading-tight">
                                {blk.reason ?? (isVi ? 'Không khả dụng' : 'Blocked')}
                              </div>
                              <div className="text-[10px] font-mono tabular-nums opacity-80">
                                {formatTime(blk.start, theme.timeFormat, theme.locale, theme.timeZone)} –{' '}
                                {formatTime(blk.end, theme.timeFormat, theme.locale, theme.timeZone)}
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      {/* Drag-to-Create Slot Selection Preview */}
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
                          <div className="truncate font-sans text-[11px] font-semibold">
                            {isVi ? `Đặt cho ${person.name}` : `Book ${person.name}`}
                          </div>
                          <div>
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
                        </div>
                      )}

                      {/* Staff Events */}
                      {positioned.map((item) => {
                        const { event } = item;
                        const colorKey = event.color ?? categoryColorMap.get(event.calendarId) ?? 'blue';
                        const isBeingDragged = Boolean(
                          dragState?.hasMoved &&
                            dragState.event.id === event.id &&
                            dragState.sourceAssigneeId === person.id
                        );
                        const joining = isEventJoining(event, joiningEventIds);
                        const eventTimeLabel = `${formatTime(
                          event.start,
                          theme.timeFormat,
                          theme.locale,
                          theme.timeZone
                        )} - ${formatTime(event.end, theme.timeFormat, theme.locale, theme.timeZone)}`;

                        return (
                          <div
                            key={`${person.id}-${event.id}`}
                            data-testid={`resource-event-${person.id}-${event.id}`}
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
                            {enableResize && (
                              <div
                                role="separator"
                                aria-label={
                                  isVi
                                    ? `Đổi giờ bắt đầu ${event.title}`
                                    : `Adjust start time of ${event.title}`
                                }
                                onPointerDown={(e) =>
                                  startEventInteraction(e, event, colIndex, person.id, 'resize-top')
                                }
                                className="absolute top-0 left-1 right-1 h-2 cursor-ns-resize z-20"
                              />
                            )}

                            <button
                              id={event.elementId}
                              type="button"
                              aria-pressed={event.selected}
                              onPointerDown={(e) =>
                                startEventInteraction(e, event, colIndex, person.id, 'move')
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
                              aria-label={event.ariaLabel ?? `${event.title}, ${person.name}, ${eventTimeLabel}`}
                              className={`w-full h-full block focus-visible:outline-none focus-visible:ring-2 rounded ${
                                enableDragAndDrop
                                  ? 'cursor-grab active:cursor-grabbing'
                                  : enableEventClick
                                  ? 'cursor-pointer'
                                  : 'cursor-default'
                              }`}
                              style={{ borderRadius: `${tokens.cardRadiusPx}px` }}
                            >
                              <EventCard
                                event={event}
                                view="resource"
                                colorKey={colorKey}
                                theme={theme}
                                tokens={tokens}
                                metadataAddons={metadataAddons}
                                assignees={assignees}
                                showAssigneesOnCard={showAssigneesOnCard}
                                isDragging={isBeingDragged}
                                isJoining={joining}
                                isCompact={item.totalCols >= 2}
                                cardClassName={eventCardClassName}
                                customRenderer={slots?.renderEvent}
                              />
                            </button>

                            {enableResize && (
                              <div
                                role="separator"
                                aria-label={
                                  isVi
                                    ? `Kéo dài thời lượng ${event.title}`
                                    : `Resize duration of ${event.title}`
                                }
                                onPointerDown={(e) =>
                                  startEventInteraction(e, event, colIndex, person.id, 'resize-bottom')
                                }
                                className="absolute bottom-0 left-1 right-1 h-2.5 cursor-ns-resize z-20 flex items-end justify-center pb-0.5"
                              >
                                <span className="w-6 h-0.5 rounded-full bg-current opacity-0 group-hover:opacity-45 transition-opacity" />
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {/* Live Drag / Reassign / Conflict-Guard Ghost */}
                      {showDragPreviewInCol && dragState && (
                        <div
                          className="pointer-events-none absolute left-1 right-1 z-30 px-2.5 py-1.5 shadow-lg"
                          style={{
                            top: `${(getMinutesFromMidnight(dragState.previewStart) / MINUTES_IN_DAY) * 100}%`,
                            height: `${Math.max(
                              (22 / MINUTES_IN_DAY) * 100,
                              (((dragState.previewEnd.getTime() - dragState.previewStart.getTime()) / 60000) /
                                MINUTES_IN_DAY) *
                                100
                            )}%`,
                            backgroundColor: dragState.conflictReason ? '#BE123C' : tokens.accent,
                            border: dragState.conflictReason ? '1.5px dashed #FECDD3' : undefined,
                            color: '#FFFFFF',
                            borderRadius: `${tokens.cardRadiusPx}px`,
                          }}
                        >
                          <div className="text-[12px] font-semibold truncate">
                            {dragState.event.title}
                          </div>
                          <div className="text-[10.5px] font-mono tabular-nums opacity-95">
                            {formatTime(dragState.previewStart, theme.timeFormat, theme.locale, theme.timeZone)} –{' '}
                            {formatTime(dragState.previewEnd, theme.timeFormat, theme.locale, theme.timeZone)}
                          </div>
                          {dragState.conflictReason && (
                            <div className="mt-0.5 flex items-center gap-1 text-[10.5px] font-medium truncate">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span className="truncate">
                                {dragState.conflictReason === 'blocked'
                                  ? `${isVi ? 'Chặn' : 'Blocked'}: ${dragState.conflictTitle}`
                                  : `${isVi ? 'Trùng' : 'Conflict'}: ${dragState.conflictTitle}`}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                }
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export const ResourceView = React.memo(ResourceViewInner) as typeof ResourceViewInner;

