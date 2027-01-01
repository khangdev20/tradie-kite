'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import type {
  CalendarAssignee,
  CalendarCategory,
  CalendarEvent,
  CalendarSlots,
  CalendarThemeConfig,
  ConflictBlockedPayload,
  EventColorKey,
  EventContextMenuPayload,
  EventDropPayload,
  MetadataAddon,
  ResolvedThemeTokens,
  SlotSelectPayload,
} from '../types';
import { resolveAccentColor, resolveEventCardColors } from '../themes';
import {
  computeMovedToDateTimes,
  formatDateKey,
  formatWeekdayShort,
  getMonthGrid,
  isToday,
  setMinutesOnDay,
} from '../core/dateUtils';
import {
  type DayEventBucket,
  getAssigneeInitials,
  getAssigneeLookupMap,
  indexEventsByDateKey,
  layoutMonthWeekSpans,
  validateEventPlacement,
} from '../core/layoutEngine';
import { computeFloatingPosition } from '../core/floatingPosition';
import { isEventJoining } from '../core/joinAnimation';
import { EventCard } from './EventCard';

interface MonthViewProps<TMeta extends Record<string, unknown>> {
  anchorDate: Date;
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
  enableSlotSelection: boolean;
  enableEventClick?: boolean;
  onEventClick?: (event: CalendarEvent<TMeta>, anchorRect?: DOMRect) => void;
  onEventContextMenu?: (payload: EventContextMenuPayload<TMeta>) => void;
  onEventDrop?: (payload: EventDropPayload<TMeta>) => void;
  onConflictBlocked?: (payload: ConflictBlockedPayload<TMeta>) => void;
  onSlotSelect?: (payload: SlotSelectPayload) => void;
}

interface MonthDragState<TMeta extends Record<string, unknown>> {
  event: CalendarEvent<TMeta>;
  anchorRect?: DOMRect;
  originX: number;
  originY: number;
  clientX: number;
  clientY: number;
  hasMoved: boolean;
  hoverDateKey: string | null;
}

function MonthViewInner<TMeta extends Record<string, unknown>>({
  anchorDate,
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
  enableSlotSelection,
  enableEventClick = true,
  onEventClick,
  onEventContextMenu,
  onEventDrop,
  onConflictBlocked,
  onSlotSelect,
}: MonthViewProps<TMeta>) {
  const [dragState, setDragState] = useState<MonthDragState<TMeta> | null>(null);
  const dragStateRef = useRef<MonthDragState<TMeta> | null>(null);
  dragStateRef.current = dragState;
  const ghostChipRef = useRef<HTMLDivElement>(null);
  const [overflowDay, setOverflowDay] = useState<{
    date: Date;
    events: CalendarEvent<TMeta>[];
    anchorRect?: DOMRect;
  } | null>(null);

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, EventColorKey>();
    for (const cat of categories) map.set(cat.id, cat.color);
    return map;
  }, [categories]);

  const assigneeMap = useMemo(() => getAssigneeLookupMap(assignees), [assignees]);

  const allGridDays = useMemo(
    () => getMonthGrid(anchorDate, theme.weekStartsOn),
    [anchorDate, theme.weekStartsOn]
  );

  const visibleDays = useMemo(() => {
    if (theme.showWeekends) return allGridDays;
    return allGridDays.filter((d) => d.getDay() !== 0 && d.getDay() !== 6);
  }, [allGridDays, theme.showWeekends]);

  const colCount = theme.showWeekends ? 7 : 5;
  const headerDays = visibleDays.slice(0, colCount);

  const weekRows = useMemo(() => {
    const rows: Date[][] = [];
    for (let i = 0; i < visibleDays.length; i += colCount) {
      rows.push(visibleDays.slice(i, i + colCount));
    }
    return rows;
  }, [visibleDays, colCount]);

  const dayLookup = useMemo(() => {
    const map = new Map<string, Date>();
    for (const d of visibleDays) map.set(formatDateKey(d), d);
    return map;
  }, [visibleDays]);

  // Single-pass O(N) spatial date-key index for all 42 cells + multi-day spanning events
  const { byDateKey, multiDayEvents } = useMemo(() => {
    if (visibleDays.length === 0) {
      return {
        byDateKey: new Map<string, DayEventBucket<TMeta>>(),
        multiDayEvents: [] as CalendarEvent<TMeta>[],
      };
    }
    return indexEventsByDateKey(
      events,
      visibleDays[0],
      visibleDays[visibleDays.length - 1]
    );
  }, [visibleDays, events]);

  // Memoize multi-day horizontal span layouts per week row (never recomputed during pointermove!)
  const weekRowSpans = useMemo(() => {
    const maxSpanLanes = 2;
    return weekRows.map((weekDays) => {
      const { segments: allSpans } = layoutMonthWeekSpans(multiDayEvents, weekDays);
      const visibleSpans = allSpans.filter((s) => s.laneIndex < maxSpanLanes);
      const usedSpanLanes = visibleSpans.reduce((max, s) => Math.max(max, s.laneIndex + 1), 0);
      return { visibleSpans, usedSpanLanes };
    });
  }, [weekRows, multiDayEvents]);

  const maxVisibleEvents = theme.density === 'compact' ? 2 : theme.density === 'spacious' ? 4 : 3;
  const isDraggingActive = Boolean(dragState);

  useEffect(() => {
    if (!isDraggingActive) return;

    const handlePointerMove = (e: PointerEvent) => {
      const current = dragStateRef.current;
      if (!current) return;
      const dx = Math.abs(e.clientX - current.originX);
      const dy = Math.abs(e.clientY - current.originY);
      const moved = current.hasMoved || dx > 5 || dy > 5;
      if (!moved) return;

      // Update floating ghost chip directly via GPU transform without triggering React re-renders
      if (ghostChipRef.current) {
        ghostChipRef.current.style.transform = `translate3d(${e.clientX + 12}px, ${e.clientY - 12}px, 0)`;
      }

      const el = document.elementFromPoint(e.clientX, e.clientY);
      const cell = el?.closest('[data-month-cell]') as HTMLElement | null;
      const hoverKey = cell?.getAttribute('data-month-cell') ?? null;

      // Only trigger a React state update when drag first activates or crosses into a different day cell
      if (current.hasMoved && current.hoverDateKey === hoverKey) {
        current.clientX = e.clientX;
        current.clientY = e.clientY;
        return;
      }

      setDragState((prev) =>
        prev
          ? {
              ...prev,
              hasMoved: true,
              clientX: e.clientX,
              clientY: e.clientY,
              hoverDateKey: hoverKey,
            }
          : null
      );
    };

    const handlePointerUp = () => {
      const current = dragStateRef.current;
      if (current) {
        if (current.hasMoved && current.hoverDateKey) {
          const targetDay = dayLookup.get(current.hoverDateKey);
          if (targetDay) {
            const { newStart, newEnd } = computeMovedToDateTimes(current.event, targetDay);
            if (preventAssigneeOverlap && current.event.assigneeIds?.length) {
              const validation = validateEventPlacement(
                current.event,
                newStart,
                newEnd,
                current.event.assigneeIds,
                allEvents,
                assignees
              );
              if (!validation.valid && validation.reason) {
                onConflictBlocked?.({
                  event: current.event,
                  reason: validation.reason,
                  assigneeName: validation.assigneeName,
                  conflictTitle: validation.conflictTitle,
                });
                setDragState(null);
                return;
              }
            }
            onEventDrop?.({
              event: current.event,
              newStart,
              newEnd,
              allDay: current.event.allDay,
            });
          }
        } else if (!current.hasMoved) {
          if (enableEventClick) {
            onEventClick?.(current.event, current.anchorRect);
          }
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
    dayLookup,
    allEvents,
    assignees,
    preventAssigneeOverlap,
    enableEventClick,
    onEventDrop,
    onConflictBlocked,
    onEventClick,
  ]);

  const handleEventPointerDown = (
    e: React.PointerEvent<HTMLElement>,
    event: CalendarEvent<TMeta>
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const anchorRect = e.currentTarget.getBoundingClientRect();
    if (!enableDragAndDrop) {
      if (enableEventClick) {
        onEventClick?.(event, anchorRect);
      }
      return;
    }
    setDragState({
      event,
      anchorRect,
      originX: e.clientX,
      originY: e.clientY,
      clientX: e.clientX,
      clientY: e.clientY,
      hasMoved: false,
      hoverDateKey: null,
    });
  };

  const handleEventContextMenu = (
    e: React.MouseEvent<HTMLElement>,
    event: CalendarEvent<TMeta>
  ) => {
    if (!onEventContextMenu) return;
    e.preventDefault();
    e.stopPropagation();
    onEventContextMenu({
      event,
      clientX: e.clientX,
      clientY: e.clientY,
      anchorRect: e.currentTarget.getBoundingClientRect(),
    });
  };

  const handleDayCellClick = (date: Date) => {
    if (!enableSlotSelection) return;
    onSlotSelect?.({
      start: setMinutesOnDay(date, 9 * 60),
      end: setMinutesOnDay(date, 10 * 60),
      allDay: false,
    });
  };

  return (
    <div
      className="flex flex-col flex-1 min-h-0 overflow-hidden relative"
      style={{ backgroundColor: tokens.bgCanvas }}
      data-testid="calendar-month-view"
    >
      {/* Weekday Header Row */}
      <div
        className="grid shrink-0 border-b"
        style={{
          gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))`,
          borderColor: tokens.border,
          backgroundColor: tokens.bgSurface,
        }}
      >
        {headerDays.map((d) => (
          <div
            key={formatDateKey(d)}
            className="px-3 py-2 text-[12px] font-medium text-center border-r last:border-r-0"
            style={{ color: tokens.textMuted, borderColor: tokens.borderSubtle }}
          >
            {formatWeekdayShort(d, theme.locale)}
          </div>
        ))}
      </div>

      {/* 6-Week Calendar Grid with Multi-Day Spanning Bars */}
      <div className="flex flex-col flex-1 min-h-0 overflow-y-auto ck-scroll">
        {weekRows.map((weekDays, weekIdx) => {
          const { visibleSpans, usedSpanLanes } = weekRowSpans[weekIdx] ?? {
            visibleSpans: [],
            usedSpanLanes: 0,
          };

          return (
            <div
              key={formatDateKey(weekDays[0] ?? anchorDate) + '-' + weekIdx}
              data-testid={`month-week-row-${weekIdx}`}
              className="relative grid flex-1"
              style={{
                gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))`,
                minHeight: `${tokens.monthCellMinHeightPx + usedSpanLanes * 22}px`,
              }}
            >
              {/* Multi-Day Continuous Horizontal Spanning Bars Overlay */}
              {visibleSpans.length > 0 && (
                <div
                  className="pointer-events-none absolute left-0 right-0 z-10 grid px-1 gap-y-1"
                  style={{
                    top: '34px',
                    gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))`,
                  }}
                >
                  {visibleSpans.map((seg) => {
                    const ev = seg.event;
                    const colorKey = ev.color ?? categoryColorMap.get(ev.calendarId) ?? 'blue';
                    const palette = resolveEventCardColors(
                      colorKey,
                      theme.eventStyle,
                      tokens.isDark,
                      tokens.bgCanvas
                    );
                    const joining = isEventJoining(ev, joiningEventIds);
                    const isBeingDragged = dragState?.hasMoved && dragState.event.id === ev.id;
                    const cursorClass = enableDragAndDrop
                      ? 'cursor-grab active:cursor-grabbing'
                      : enableEventClick
                      ? 'cursor-pointer'
                      : 'cursor-default';

                    const resolvedPeople: CalendarAssignee[] = [];
                    if (showAssigneesOnCard && ev.assigneeIds?.length) {
                      for (const id of ev.assigneeIds) {
                        const p = assigneeMap.get(id);
                        if (p) resolvedPeople.push(p);
                      }
                    }

                    return (
                      <div
                        key={`${ev.id}-w${weekIdx}-c${seg.startCol}`}
                        style={{
                          gridColumn: `${seg.startCol + 1} / span ${seg.spanCols}`,
                          gridRow: seg.laneIndex + 1,
                        }}
                        className="px-0.5 pointer-events-auto"
                      >
                        <button
                          type="button"
                          data-testid={`month-span-${ev.id}`}
                          data-span-cols={seg.spanCols}
                          data-joining={joining ? 'true' : undefined}
                          onPointerDown={(e) => handleEventPointerDown(e, ev)}
                          onContextMenu={(e) => handleEventContextMenu(e, ev)}
                          onKeyDown={(e) => {
                            if (enableEventClick && (e.key === 'Enter' || e.key === ' ')) {
                              e.preventDefault();
                              onEventClick?.(ev);
                            }
                          }}
                          aria-label={ev.title}
                          className={`relative w-full h-[22px] px-2 flex items-center justify-between gap-1.5 text-left text-[11.5px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 ${cursorClass} ${
                            isBeingDragged ? 'opacity-50 scale-[0.99]' : 'hover:brightness-95'
                          } ${joining ? 'ck-event-join-compact' : ''} ${palette.className ?? ''} ${ev.className ?? ''} ${eventCardClassName ?? ''}`}
                          style={{
                            backgroundColor: palette.background,
                            color: palette.text,
                            border: `1px solid ${palette.border}`,
                            borderLeftWidth: seg.continuesBefore ? '1px' : '3.5px',
                            borderLeftColor: seg.continuesBefore ? palette.border : palette.marker,
                            borderTopLeftRadius: seg.continuesBefore ? '2px' : `${tokens.cardRadiusPx}px`,
                            borderBottomLeftRadius: seg.continuesBefore ? '2px' : `${tokens.cardRadiusPx}px`,
                            borderTopRightRadius: seg.continuesAfter ? '2px' : `${tokens.cardRadiusPx}px`,
                            borderBottomRightRadius: seg.continuesAfter ? '2px' : `${tokens.cardRadiusPx}px`,
                          }}
                        >
                          {joining && <span className="ck-event-join-halo" aria-hidden="true" />}
                          <div className="flex items-center gap-1 min-w-0 flex-1">
                            {seg.continuesBefore && (
                              <ArrowLeft className="w-3 h-3 shrink-0 opacity-75" />
                            )}
                            <span className="truncate">{ev.title}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {resolvedPeople.length > 0 && (
                              <div className="flex items-center -space-x-1">
                                {resolvedPeople.slice(0, 2).map((p) => (
                                  <span
                                    key={p.id}
                                    title={p.name}
                                    className="w-3.5 h-3.5 rounded-full flex items-center justify-center text-[8px] font-bold text-white"
                                    style={{
                                      backgroundColor: resolveAccentColor(p.color, 'slate-600'),
                                    }}
                                  >
                                    {getAssigneeInitials(p.name)}
                                  </span>
                                ))}
                              </div>
                            )}
                            {seg.continuesAfter && (
                              <ArrowRight className="w-3 h-3 shrink-0 opacity-75" />
                            )}
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Day Cells for this Week Row */}
              {weekDays.map((date, colIdx) => {
                const dateKey = formatDateKey(date);
                const isCurrentMonth = date.getMonth() === anchorDate.getMonth();
                const today = isToday(date);
                const dayBucket = byDateKey.get(dateKey);
                const singleDayEvents = dayBucket?.singleDayEvents ?? [];
                const allDayCombined = dayBucket?.allEvents ?? [];
                const colSpanLanes = visibleSpans.reduce(
                  (max, s) =>
                    colIdx >= s.startCol && colIdx <= s.endCol
                      ? Math.max(max, s.laneIndex + 1)
                      : max,
                  0
                );
                const cellCapacity = Math.max(1, maxVisibleEvents - colSpanLanes);

                let shown = singleDayEvents.slice(0, cellCapacity);
                if (
                  singleDayEvents.length > cellCapacity &&
                  joiningEventIds &&
                  joiningEventIds.size > 0
                ) {
                  const hiddenJoining = singleDayEvents
                    .slice(cellCapacity)
                    .filter((ev) => isEventJoining(ev, joiningEventIds));
                  if (hiddenJoining.length > 0) {
                    const keepCount = Math.max(0, cellCapacity - hiddenJoining.length);
                    shown = [
                      ...singleDayEvents.slice(0, keepCount),
                      ...hiddenJoining.slice(0, cellCapacity),
                    ];
                  }
                }
                const hiddenCount = singleDayEvents.length - shown.length;
                const isDropTarget = dragState?.hasMoved && dragState.hoverDateKey === dateKey;

                return (
                  <div
                    key={dateKey}
                    data-month-cell={dateKey}
                    data-testid={`month-cell-${dateKey}`}
                    className="border-r border-b p-1.5 flex flex-col gap-1 transition-colors min-w-0"
                    style={{
                      borderColor: tokens.borderSubtle,
                      backgroundColor: isDropTarget
                        ? tokens.accentSoft
                        : isCurrentMonth
                        ? tokens.bgCanvas
                        : tokens.bgSurfaceSubtle,
                      boxShadow: isDropTarget ? `inset 0 0 0 2px ${tokens.accent}` : undefined,
                    }}
                  >
                    <div className="flex items-center justify-between gap-1 h-7 shrink-0">
                      {slots?.renderDayCellHeader ? (
                        slots.renderDayCellHeader(date, today, isCurrentMonth)
                      ) : enableSlotSelection ? (
                        <button
                          type="button"
                          onClick={() => handleDayCellClick(date)}
                          aria-label={
                            theme.locale === 'vi-VN'
                              ? `Tạo sự kiện ngày ${date.getDate()}/${date.getMonth() + 1}`
                              : `Create event on ${dateKey}`
                          }
                          className="w-7 h-7 flex items-center justify-center rounded-full text-[12.5px] font-semibold font-mono tabular-nums transition-colors hover:opacity-80"
                          style={{
                            backgroundColor: today ? tokens.todayIndicator : 'transparent',
                            color: today
                              ? tokens.accentText
                              : isCurrentMonth
                              ? tokens.textPrimary
                              : tokens.textMuted,
                          }}
                        >
                          {date.getDate()}
                        </button>
                      ) : (
                        <span
                          className="w-7 h-7 flex items-center justify-center rounded-full text-[12.5px] font-semibold font-mono tabular-nums"
                          style={{
                            backgroundColor: today ? tokens.todayIndicator : 'transparent',
                            color: today
                              ? tokens.accentText
                              : isCurrentMonth
                              ? tokens.textPrimary
                              : tokens.textMuted,
                          }}
                        >
                          {date.getDate()}
                        </span>
                      )}
                      {enableSlotSelection && (
                        <button
                          type="button"
                          onClick={() => handleDayCellClick(date)}
                          aria-label={
                            theme.locale === 'vi-VN'
                              ? `Thêm vào ngày ${date.getDate()}`
                              : `Add on ${dateKey}`
                          }
                          className="opacity-0 hover:opacity-100 focus:opacity-100 text-[11px] px-1.5 py-0.5 rounded transition-opacity"
                          style={{ color: tokens.textMuted }}
                        >
                          +
                        </button>
                      )}
                    </div>

                    <div
                      className="flex flex-col gap-1 flex-1 min-h-0"
                      style={{
                        paddingTop: colSpanLanes > 0 ? `${colSpanLanes * 26}px` : undefined,
                      }}
                    >
                      {shown.map((ev) => {
                        const colorKey = ev.color ?? categoryColorMap.get(ev.calendarId) ?? 'blue';
                        const joining = isEventJoining(ev, joiningEventIds);
                        const cursorClass = enableDragAndDrop
                          ? 'cursor-grab active:cursor-grabbing'
                          : enableEventClick
                          ? 'cursor-pointer'
                          : 'cursor-default';
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            data-testid={`month-event-${ev.id}`}
                            data-joining={joining ? 'true' : undefined}
                            onPointerDown={(e) => handleEventPointerDown(e, ev)}
                            onContextMenu={(e) => handleEventContextMenu(e, ev)}
                            onKeyDown={(e) => {
                              if (enableEventClick && (e.key === 'Enter' || e.key === ' ')) {
                                e.preventDefault();
                                onEventClick?.(ev);
                              }
                            }}
                            aria-label={ev.title}
                            className={`w-full h-[22px] block focus-visible:outline-none focus-visible:ring-2 rounded ${cursorClass} ${
                              joining ? 'ck-event-join-compact' : ''
                            }`}
                          >
                            <EventCard
                              event={ev}
                              view="month"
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

                      {hiddenCount > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            const cellEl = e.currentTarget.closest('[data-month-cell]');
                            const anchorRect = (cellEl ?? e.currentTarget).getBoundingClientRect();
                            setOverflowDay({ date, events: allDayCombined, anchorRect });
                          }}
                          className="text-left text-[11px] font-medium px-1.5 py-0.5 rounded hover:underline truncate"
                          style={{ color: tokens.accent }}
                        >
                          {theme.locale === 'vi-VN'
                            ? `+${hiddenCount} sự kiện khác`
                            : `+${hiddenCount} more`}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Floating Ghost Chip During Month Drag (Moved via GPU transform ref with 0 React re-renders) */}
      {dragState?.hasMoved && (
        <div
          ref={ghostChipRef}
          className="fixed top-0 left-0 z-50 pointer-events-none px-2.5 py-1 text-[12px] font-semibold shadow-lg whitespace-nowrap will-change-transform"
          style={{
            transform: `translate3d(${dragState.clientX + 12}px, ${dragState.clientY - 12}px, 0)`,
            backgroundColor: tokens.accent,
            color: tokens.accentText,
            borderRadius: `${tokens.cardRadiusPx}px`,
          }}
        >
          {dragState.event.title}
        </div>
      )}

      {/* Overflow Day Events Popover Dialog (Collision-Aware Anchored to Day Cell) */}
      {overflowDay &&
        (() => {
          const estHeight = Math.min(340, 72 + overflowDay.events.length * 34);
          const pos = computeFloatingPosition({
            anchorRect: overflowDay.anchorRect
              ? {
                  top: overflowDay.anchorRect.top,
                  left: overflowDay.anchorRect.left,
                  right: overflowDay.anchorRect.right,
                  bottom: overflowDay.anchorRect.bottom,
                  width: overflowDay.anchorRect.width,
                  height: overflowDay.anchorRect.height,
                }
              : null,
            floatingSize: { width: 320, height: estHeight },
            viewport: {
              width: typeof window !== 'undefined' ? window.innerWidth : 1440,
              height: typeof window !== 'undefined' ? window.innerHeight : 900,
            },
            offset: 8,
            viewportPadding: 12,
          });

          return (
            <div
              className="fixed inset-0 z-50 bg-black/15"
              onClick={() => setOverflowDay(null)}
            >
              <div
                role="dialog"
                aria-modal="true"
                data-testid="month-overflow-popover"
                data-placement={pos.placement}
                aria-label={formatDateKey(overflowDay.date)}
                onClick={(e) => e.stopPropagation()}
                className="fixed w-[320px] max-w-[calc(100vw-24px)] p-3.5 shadow-2xl border"
                style={{
                  top: `${pos.top}px`,
                  left: `${pos.left}px`,
                  maxHeight: `${pos.maxHeight}px`,
                  backgroundColor: tokens.bgCanvas,
                  borderColor: tokens.border,
                  borderRadius: `${tokens.radiusPx + 2}px`,
                  color: tokens.textPrimary,
                }}
              >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">
                {theme.locale === 'vi-VN'
                  ? `Ngày ${overflowDay.date.getDate()} Tháng ${overflowDay.date.getMonth() + 1}, ${overflowDay.date.getFullYear()}`
                  : overflowDay.date.toDateString()}
              </h3>
              <button
                type="button"
                onClick={() => setOverflowDay(null)}
                aria-label={theme.locale === 'vi-VN' ? 'Đóng danh sách ngày' : 'Close day events'}
                className="p-1 rounded hover:opacity-75"
                style={{ color: tokens.textMuted }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-col gap-1.5 max-h-72 overflow-y-auto ck-scroll">
              {overflowDay.events.map((ev) => {
                const colorKey = ev.color ?? categoryColorMap.get(ev.calendarId) ?? 'blue';
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      setOverflowDay(null);
                      if (enableEventClick) {
                        onEventClick?.(ev);
                      }
                    }}
                    onContextMenu={(e) => {
                      setOverflowDay(null);
                      handleEventContextMenu(e, ev);
                    }}
                    className={`w-full h-7 block ${enableEventClick ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    <EventCard
                      event={ev}
                      view="month"
                      colorKey={colorKey}
                      theme={theme}
                      tokens={tokens}
                      metadataAddons={metadataAddons}
                      assignees={assignees}
                      showAssigneesOnCard={showAssigneesOnCard}
                      cardClassName={eventCardClassName}
                      customRenderer={slots?.renderEvent}
                    />
                  </button>
                );
              })}
            </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
}

export const MonthView = React.memo(MonthViewInner) as typeof MonthViewInner;

