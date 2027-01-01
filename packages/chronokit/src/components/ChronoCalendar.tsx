'use client';

import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CalendarView, ChronoCalendarProps } from '../types';
import { resolveThemeTokens } from '../themes';
import {
  addDays,
  addMonths,
  addWeeks,
  endOfDay,
  formatHeaderTitle,
  getMonthGrid,
  getWeekDays,
  startOfDay,
} from '../core/dateUtils';
import { expandRecurringEvents, filterCalendarEvents } from '../core/layoutEngine';
import { detectNewlyJoinedEventIds } from '../core/joinAnimation';
import { resolveCalendarInteractions } from '../core/interactions';
import { resolveActiveView, resolveCalendarModules } from '../core/modules';
import { generateEventIcs } from '../core/icsExport';
import { CalendarSidebar } from './CalendarSidebar';
import { MonthView } from './MonthView';
import { TimeGridView } from './TimeGridView';
import { ResourceView } from './ResourceView';
import { AgendaView } from './AgendaView';

export function ChronoCalendar<TMeta extends Record<string, unknown> = Record<string, unknown>>({
  ref,
  events,
  categories,
  assignees = [],
  maxAssigneesPerEvent,
  showAssigneesOnCard = true,
  preventAssigneeOverlap = false,
  view,
  anchorDate,
  weekDays,
  timeZoneLabel,
  todayDate,
  agendaWindowDays = 14,
  theme,
  modules,
  readOnly = false,
  interactions,
  searchQuery: controlledSearchQuery,
  onSearchQueryChange,
  onCategoryToggle,
  selectedAssigneeIds: controlledSelectedAssigneeIds,
  onSelectedAssigneeIdsChange,
  metadataAddons = [],
  slots,
  enableDragAndDrop = true,
  enableResize = true,
  enableSlotSelection = true,
  enableEventClick = true,
  animateEventJoin = true,
  eventJoinDurationMs = 1200,
  className = '',
  classNames,
  onViewChange,
  onAnchorDateChange,
  onVisibleRangeChange,
  onEventClick,
  onEventContextMenu,
  onEventDrop,
  onEventResize,
  onEventAssigneesChange,
  onConflictBlocked,
  onSlotSelect,
  extraToolbarRight,
}: ChronoCalendarProps<TMeta>) {
  const [internalSearchQuery, setInternalSearchQuery] = useState('');
  const [internalSelectedAssigneeIds, setInternalSelectedAssigneeIds] = useState<string[]>([]);
  const [internalHiddenCategoryIds, setInternalHiddenCategoryIds] = useState<string[]>([]);

  // Track newly added or programmatically highlighted event IDs for join animation across all views
  const seenEventIdsRef = useRef<Set<string> | null>(null);
  const joinTimersRef = useRef<Set<number>>(new Set());
  const scrollToTimeHandlerRef = useRef<((minutes: number, behavior?: ScrollBehavior) => void) | null>(null);
  const [joiningEventIds, setJoiningEventIds] = useState<Set<string>>(() => new Set());

  const registerScrollToTime = useCallback(
    (fn: ((minutes: number, behavior?: ScrollBehavior) => void) | null) => {
      scrollToTimeHandlerRef.current = fn;
    },
    []
  );

  const triggerEventHighlight = useCallback(
    (eventIds: string[], durationMs = eventJoinDurationMs) => {
      if (eventIds.length === 0) return;
      setJoiningEventIds((prev) => {
        const next = new Set(prev);
        for (const id of eventIds) next.add(id);
        return next;
      });

      const timer = window.setTimeout(() => {
        joinTimersRef.current.delete(timer);
        setJoiningEventIds((prev) => {
          let changed = false;
          const next = new Set(prev);
          for (const id of eventIds) {
            if (next.delete(id)) changed = true;
          }
          return changed ? next : prev;
        });
      }, durationMs);

      joinTimersRef.current.add(timer);
    },
    [eventJoinDurationMs]
  );

  useEffect(() => {
    if (seenEventIdsRef.current === null) {
      // Seed baseline on initial mount so pre-existing events never pop-in unexpectedly
      seenEventIdsRef.current = new Set(events.map((e) => e.id));
      return;
    }

    const addedIds = detectNewlyJoinedEventIds(seenEventIdsRef.current, events);
    seenEventIdsRef.current = new Set(events.map((e) => e.id));

    if (!animateEventJoin || addedIds.length === 0) return;
    triggerEventHighlight(addedIds, eventJoinDurationMs);
  }, [events, animateEventJoin, eventJoinDurationMs, triggerEventHighlight]);

  useEffect(() => {
    const timers = joinTimersRef.current;
    return () => {
      for (const t of timers) window.clearTimeout(t);
      timers.clear();
    };
  }, []);

  const tokens = useMemo(() => resolveThemeTokens(theme), [theme]);
  const resolvedModules = useMemo(() => resolveCalendarModules(modules), [modules]);
  const resolvedInteractions = useMemo(
    () =>
      resolveCalendarInteractions({
        readOnly,
        interactions,
        enableDragAndDrop,
        enableResize,
        enableSlotSelection,
        enableEventClick,
      }),
    [readOnly, interactions, enableDragAndDrop, enableResize, enableSlotSelection, enableEventClick]
  );
  const activeView = useMemo(
    () => resolveActiveView(view, resolvedModules.views),
    [view, resolvedModules.views]
  );

  const searchQuery =
    controlledSearchQuery !== undefined ? controlledSearchQuery : internalSearchQuery;
  const selectedAssigneeIds =
    controlledSelectedAssigneeIds !== undefined
      ? controlledSelectedAssigneeIds
      : internalSelectedAssigneeIds;

  const effectiveCategories = useMemo(() => {
    if (onCategoryToggle) return categories;
    if (internalHiddenCategoryIds.length === 0) return categories;
    const hiddenSet = new Set(internalHiddenCategoryIds);
    return categories.map((c) => (hiddenSet.has(c.id) ? { ...c, visible: !c.visible } : c));
  }, [categories, onCategoryToggle, internalHiddenCategoryIds]);

  const handleSearchChange = useCallback(
    (next: string) => {
      if (onSearchQueryChange) {
        onSearchQueryChange(next);
      } else {
        setInternalSearchQuery(next);
      }
    },
    [onSearchQueryChange]
  );

  const handleToggleCategory = useCallback(
    (catId: string) => {
      if (onCategoryToggle) {
        onCategoryToggle(catId);
      } else {
        setInternalHiddenCategoryIds((prev) =>
          prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
        );
      }
    },
    [onCategoryToggle]
  );

  const handleToggleAssigneeFilter = useCallback(
    (assigneeId: string) => {
      const next = selectedAssigneeIds.includes(assigneeId)
        ? selectedAssigneeIds.filter((id) => id !== assigneeId)
        : [...selectedAssigneeIds, assigneeId];
      if (onSelectedAssigneeIdsChange) {
        onSelectedAssigneeIdsChange(next);
      } else {
        setInternalSelectedAssigneeIds(next);
      }
    },
    [selectedAssigneeIds, onSelectedAssigneeIdsChange]
  );

  const handleClearAssigneeFilters = useCallback(() => {
    if (onSelectedAssigneeIdsChange) {
      onSelectedAssigneeIdsChange([]);
    } else {
      setInternalSelectedAssigneeIds([]);
    }
  }, [onSelectedAssigneeIdsChange]);

  const activeSearch = resolvedModules.sidebar.search ? searchQuery : '';
  const activeAssigneeFilters = resolvedModules.sidebar.assignees ? selectedAssigneeIds : [];

  const filteredEvents = useMemo(
    () =>
      filterCalendarEvents(
        events,
        effectiveCategories,
        activeSearch,
        activeAssigneeFilters,
        assignees
      ),
    [events, effectiveCategories, activeSearch, activeAssigneeFilters, assignees]
  );

  const visibleAssigneesForResource = useMemo(() => {
    if (activeAssigneeFilters.length === 0) return assignees;
    const selectedSet = new Set(activeAssigneeFilters);
    return assignees.filter((a) => selectedSet.has(a.id));
  }, [assignees, activeAssigneeFilters]);

  const headerTitle = useMemo(
    () => formatHeaderTitle(anchorDate, activeView, theme.locale, theme.weekStartsOn),
    [anchorDate, activeView, theme.locale, theme.weekStartsOn]
  );

  const visibleWeekDays = useMemo(
    () => (weekDays && weekDays.length > 0 ? weekDays : getWeekDays(anchorDate, theme.weekStartsOn, theme.showWeekends)),
    [weekDays, anchorDate, theme.weekStartsOn, theme.showWeekends]
  );

  const visibleTimeGridDays = useMemo(
    () => (activeView === 'week' ? visibleWeekDays : [anchorDate]),
    [activeView, visibleWeekDays, anchorDate]
  );

  const visibleRange = useMemo(() => {
    if (activeView === 'month') {
      const grid = getMonthGrid(anchorDate, theme.weekStartsOn);
      return {
        start: startOfDay(grid[0]),
        end: endOfDay(grid[grid.length - 1]),
      };
    }
    if (activeView === 'week') {
      return {
        start: startOfDay(visibleWeekDays[0] ?? anchorDate),
        end: endOfDay(visibleWeekDays[visibleWeekDays.length - 1] ?? anchorDate),
      };
    }
    if (activeView === 'agenda') {
      return {
        start: startOfDay(anchorDate),
        end: endOfDay(addDays(anchorDate, Math.max(0, agendaWindowDays - 1))),
      };
    }
    return {
      start: startOfDay(anchorDate),
      end: endOfDay(anchorDate),
    };
  }, [activeView, anchorDate, agendaWindowDays, theme.weekStartsOn, visibleWeekDays]);

  // Keep the latest callback in a ref so a new function identity on every parent
  // render (inline arrow) does not re-fire the notification. Declared before the
  // effect below so the ref is current when that effect runs.
  const onVisibleRangeChangeRef = useRef(onVisibleRangeChange);
  useEffect(() => {
    onVisibleRangeChangeRef.current = onVisibleRangeChange;
  }, [onVisibleRangeChange]);

  // Depend on timestamps, not Date identities: a parent that rebuilds `anchorDate`
  // each render must not trigger a notification (and a possible render loop).
  const visibleStartMs = visibleRange.start.getTime();
  const visibleEndMs = visibleRange.end.getTime();
  const anchorDateMs = anchorDate.getTime();
  useEffect(() => {
    onVisibleRangeChangeRef.current?.({
      start: new Date(visibleStartMs),
      end: new Date(visibleEndMs),
      view: activeView,
      anchorDate: new Date(anchorDateMs),
    });
  }, [visibleStartMs, visibleEndMs, activeView, anchorDateMs]);

  // Expand recurring events across the active visible window (+ buffer for smooth dragging)
  const expandedEvents = useMemo(() => {
    const rangeStart = startOfDay(
      addDays(visibleRange.start, activeView === 'month' || activeView === 'agenda' ? 0 : -1)
    );
    const rangeEnd = endOfDay(
      addDays(visibleRange.end, activeView === 'month' || activeView === 'agenda' ? 0 : 1)
    );
    return expandRecurringEvents(filteredEvents, rangeStart, rangeEnd);
  }, [filteredEvents, activeView, visibleRange]);

  const handlePrev = useCallback(() => {
    if (activeView === 'month') onAnchorDateChange(addMonths(anchorDate, -1));
    else if (activeView === 'week') onAnchorDateChange(addWeeks(anchorDate, -1));
    else if (activeView === 'agenda') onAnchorDateChange(addDays(anchorDate, -agendaWindowDays));
    else onAnchorDateChange(addDays(anchorDate, -1));
  }, [activeView, anchorDate, agendaWindowDays, onAnchorDateChange]);

  const handleNext = useCallback(() => {
    if (activeView === 'month') onAnchorDateChange(addMonths(anchorDate, 1));
    else if (activeView === 'week') onAnchorDateChange(addWeeks(anchorDate, 1));
    else if (activeView === 'agenda') onAnchorDateChange(addDays(anchorDate, agendaWindowDays));
    else onAnchorDateChange(addDays(anchorDate, 1));
  }, [activeView, anchorDate, agendaWindowDays, onAnchorDateChange]);

  const handleToday = useCallback(() => {
    onAnchorDateChange(todayDate ? new Date(todayDate.getTime()) : new Date());
  }, [onAnchorDateChange, todayDate]);

  // Imperative Ref API — always available programmatically, even in `readOnly` or locked-navigation mode
  useImperativeHandle(
    ref,
    () => ({
      goToDate: (date: Date) => {
        onAnchorDateChange(new Date(date.getTime()));
      },
      today: () => {
        handleToday();
      },
      next: () => {
        handleNext();
      },
      prev: () => {
        handlePrev();
      },
      setView: (nextView: CalendarView) => {
        onViewChange(resolveActiveView(nextView, resolvedModules.views));
      },
      scrollToTime: (minutesFromMidnight: number, behavior: ScrollBehavior = 'smooth') => {
        scrollToTimeHandlerRef.current?.(minutesFromMidnight, behavior);
      },
      highlightEvent: (eventId: string, durationMs?: number) => {
        triggerEventHighlight([eventId], durationMs ?? eventJoinDurationMs);
      },
      exportIcs: (eventId?: string) => {
        if (eventId) {
          const target =
            events.find((e) => e.id === eventId) ??
            expandedEvents.find((e) => e.id === eventId || e.recurrenceParentId === eventId);
          return generateEventIcs(target ? [target] : []);
        }
        return generateEventIcs(filteredEvents);
      },
      getState: () => ({
        view: activeView,
        anchorDate,
        visibleRange,
        readOnly: resolvedInteractions.readOnly,
        interactions: resolvedInteractions,
        visibleEventCount: expandedEvents.length,
      }),
    }),
    [
      activeView,
      anchorDate,
      visibleRange,
      resolvedInteractions,
      resolvedModules.views,
      events,
      filteredEvents,
      expandedEvents,
      eventJoinDurationMs,
      handleNext,
      handlePrev,
      handleToday,
      onAnchorDateChange,
      onViewChange,
      triggerEventHighlight,
    ]
  );

  const allViewOptions: Array<{ id: CalendarView; label: string }> =
    theme.locale === 'vi-VN'
      ? [
          { id: 'month', label: 'Tháng' },
          { id: 'week', label: 'Tuần' },
          { id: 'day', label: 'Ngày' },
          { id: 'resource', label: 'Nhân sự' },
          { id: 'agenda', label: 'Lịch trình' },
        ]
      : [
          { id: 'month', label: 'Month' },
          { id: 'week', label: 'Week' },
          { id: 'day', label: 'Day' },
          { id: 'resource', label: 'Staff' },
          { id: 'agenda', label: 'Agenda' },
        ];

  const viewOptions = allViewOptions.filter((opt) => resolvedModules.views.includes(opt.id));

  return (
    <section
      aria-label="ChronoKit Calendar"
      data-testid="chrono-calendar"
      data-readonly={resolvedInteractions.readOnly ? 'true' : undefined}
      className={`ck-root flex h-full min-h-0 overflow-hidden ${className} ${classNames?.root ?? ''}`}
      style={{
        backgroundColor: tokens.bgCanvas,
        color: tokens.textPrimary,
      }}
    >
      {/* Opt-in Modular Desktop Sidebar (only mounted when at least 1 sidebar module is requested) */}
      {resolvedModules.sidebar.enabled && (
        <aside
          data-testid="chrono-sidebar"
          aria-label={theme.locale === 'vi-VN' ? 'Thanh bên lịch' : 'Calendar sidebar'}
          className={`hidden lg:block shrink-0 border-r h-full ${classNames?.sidebar ?? ''}`}
          style={{
            width: `${resolvedModules.sidebar.width}px`,
            backgroundColor: tokens.bgSurface,
            borderColor: tokens.border,
          }}
        >
          <CalendarSidebar
            modules={resolvedModules.sidebar}
            selectedDate={anchorDate}
            events={events}
            filteredEvents={filteredEvents}
            categories={effectiveCategories}
            assignees={assignees}
            searchQuery={searchQuery}
            selectedAssigneeIds={selectedAssigneeIds}
            theme={theme}
            tokens={tokens}
            onSelectDate={onAnchorDateChange}
            onSearchQueryChange={handleSearchChange}
            onToggleCategory={handleToggleCategory}
            onToggleAssigneeFilter={handleToggleAssigneeFilter}
            onClearAssigneeFilters={handleClearAssigneeFilters}
            footer={slots?.renderSidebarFooter ? slots.renderSidebarFooter() : undefined}
          />
        </aside>
      )}

      {/* Main Calendar Canvas Column */}
      <div className="flex-1 min-w-0 flex flex-col h-full min-h-0 overflow-hidden">
        {/* Calendar Internal Toolbar (Opt-out via modules.toolbar: false, or override via slots.renderToolbar) */}
        {resolvedModules.toolbar &&
          (slots?.renderToolbar ? (
            slots.renderToolbar({
              view: activeView,
              anchorDate,
              title: headerTitle,
              onViewChange,
              onPrev: handlePrev,
              onNext: handleNext,
              onToday: handleToday,
            })
          ) : (
            <div
              data-testid="calendar-internal-toolbar"
              className={`flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b shrink-0 ${classNames?.toolbar ?? ''}`}
              style={{
                borderColor: tokens.border,
                backgroundColor: tokens.bgCanvas,
              }}
            >
              {/* Left: Today + Arrows + Active Date Title */}
              <div className="flex items-center gap-2 min-w-0">
                {resolvedInteractions.navigation && (
                  <>
                    <button
                      type="button"
                      onClick={handleToday}
                      className="px-3 py-1.5 text-[12.5px] font-medium border transition-colors whitespace-nowrap shrink-0"
                      style={{
                        borderColor: tokens.border,
                        color: tokens.textPrimary,
                        backgroundColor: tokens.bgCanvas,
                        borderRadius: `${tokens.radiusPx}px`,
                      }}
                    >
                      {theme.locale === 'vi-VN' ? 'Hôm nay' : 'Today'}
                    </button>

                    <div className="flex items-center">
                      <button
                        type="button"
                        onClick={handlePrev}
                        aria-label={theme.locale === 'vi-VN' ? 'Khoảng trước' : 'Previous'}
                        className="w-8 h-8 flex items-center justify-center rounded transition-colors hover:opacity-75"
                        style={{ color: tokens.textSecondary }}
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNext}
                        aria-label={theme.locale === 'vi-VN' ? 'Khoảng tiếp theo' : 'Next'}
                        className="w-8 h-8 flex items-center justify-center rounded transition-colors hover:opacity-75"
                        style={{ color: tokens.textSecondary }}
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}

                <h2
                  data-testid="calendar-header-title"
                  className="text-[16px] sm:text-[18px] font-semibold tracking-tight truncate ml-1"
                  style={{ color: tokens.textPrimary }}
                >
                  {headerTitle}
                </h2>
              </div>

              {/* Right: Segmented View Switcher + Optional Extra Controls */}
              <div className="flex items-center gap-2.5 shrink-0">
                {resolvedInteractions.navigation && viewOptions.length > 1 && (
                  <div
                    role="tablist"
                    aria-label={theme.locale === 'vi-VN' ? 'Chế độ hiển thị lịch' : 'Calendar view'}
                    className="inline-flex items-center p-0.5 border"
                    style={{
                      backgroundColor: tokens.bgSurfaceSubtle,
                      borderColor: tokens.borderSubtle,
                      borderRadius: `${tokens.radiusPx}px`,
                    }}
                  >
                    {viewOptions.map((opt) => {
                      const active = activeView === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => onViewChange(opt.id)}
                          className="px-3 py-1 text-[12.5px] font-medium transition-all whitespace-nowrap shrink-0"
                          style={{
                            backgroundColor: active ? tokens.bgCanvas : 'transparent',
                            color: active ? tokens.textPrimary : tokens.textSecondary,
                            borderRadius: `${Math.max(3, tokens.radiusPx - 2)}px`,
                            boxShadow: active ? '0 1px 2px rgba(15, 23, 42, 0.08)' : undefined,
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                )}
                {extraToolbarRight}
              </div>
            </div>
          ))}

        {/* Active View Surface */}
        {activeView === 'month' ? (
          <MonthView
            anchorDate={anchorDate}
            events={expandedEvents}
            allEvents={expandedEvents}
            categories={effectiveCategories}
            assignees={assignees}
            showAssigneesOnCard={showAssigneesOnCard}
            preventAssigneeOverlap={preventAssigneeOverlap}
            joiningEventIds={joiningEventIds}
            theme={theme}
            tokens={tokens}
            metadataAddons={metadataAddons}
            slots={slots}
            eventCardClassName={classNames?.eventCard}
            enableDragAndDrop={resolvedInteractions.dragAndDrop}
            enableSlotSelection={resolvedInteractions.slotSelection}
            enableEventClick={resolvedInteractions.eventClick}
            onEventClick={onEventClick}
            onEventContextMenu={onEventContextMenu}
            onEventDrop={onEventDrop}
            onConflictBlocked={onConflictBlocked}
            onSlotSelect={onSlotSelect}
          />
        ) : activeView === 'agenda' ? (
          <AgendaView
            anchorDate={anchorDate}
            todayDate={todayDate}
            windowDays={agendaWindowDays}
            events={expandedEvents}
            categories={effectiveCategories}
            assignees={assignees}
            showAssigneesOnCard={showAssigneesOnCard}
            joiningEventIds={joiningEventIds}
            theme={theme}
            tokens={tokens}
            metadataAddons={metadataAddons}
            slots={slots}
            eventCardClassName={classNames?.eventCard}
            enableSlotSelection={resolvedInteractions.slotSelection}
            enableEventClick={resolvedInteractions.eventClick}
            onEventClick={onEventClick}
            onEventContextMenu={onEventContextMenu}
            onSlotSelect={onSlotSelect}
          />
        ) : activeView === 'resource' ? (
          <ResourceView
            day={anchorDate}
            todayDate={todayDate}
            timeZoneLabel={timeZoneLabel}
            events={expandedEvents}
            allEvents={expandedEvents}
            categories={effectiveCategories}
            assignees={visibleAssigneesForResource}
            maxAssigneesPerEvent={maxAssigneesPerEvent}
            showAssigneesOnCard={showAssigneesOnCard}
            preventAssigneeOverlap={preventAssigneeOverlap}
            joiningEventIds={joiningEventIds}
            theme={theme}
            tokens={tokens}
            metadataAddons={metadataAddons}
            slots={slots}
            eventCardClassName={classNames?.eventCard}
            enableDragAndDrop={resolvedInteractions.dragAndDrop}
            enableResize={resolvedInteractions.resize}
            enableSlotSelection={resolvedInteractions.slotSelection}
            enableEventClick={resolvedInteractions.eventClick}
            registerScrollToTime={registerScrollToTime}
            onEventClick={onEventClick}
            onEventContextMenu={onEventContextMenu}
            onEventDrop={onEventDrop}
            onEventResize={onEventResize}
            onEventAssigneesChange={onEventAssigneesChange}
            onConflictBlocked={onConflictBlocked}
            onSlotSelect={onSlotSelect}
          />
        ) : (
          <TimeGridView
            view={activeView}
            days={visibleTimeGridDays}
            todayDate={todayDate}
            timeZoneLabel={timeZoneLabel}
            events={expandedEvents}
            allEvents={expandedEvents}
            categories={effectiveCategories}
            assignees={assignees}
            showAssigneesOnCard={showAssigneesOnCard}
            preventAssigneeOverlap={preventAssigneeOverlap}
            joiningEventIds={joiningEventIds}
            theme={theme}
            tokens={tokens}
            metadataAddons={metadataAddons}
            slots={slots}
            eventCardClassName={classNames?.eventCard}
            enableDragAndDrop={resolvedInteractions.dragAndDrop}
            enableResize={resolvedInteractions.resize}
            enableSlotSelection={resolvedInteractions.slotSelection}
            enableEventClick={resolvedInteractions.eventClick}
            registerScrollToTime={registerScrollToTime}
            onEventClick={onEventClick}
            onEventContextMenu={onEventContextMenu}
            onEventDrop={onEventDrop}
            onEventResize={onEventResize}
            onConflictBlocked={onConflictBlocked}
            onSlotSelect={onSlotSelect}
          />
        )}
      </div>
    </section>
  );
}
