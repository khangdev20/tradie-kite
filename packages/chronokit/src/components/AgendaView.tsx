'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar as CalendarIcon, Clock, MoreHorizontal, Plus, Repeat } from 'lucide-react';
import type {
  CalendarAssignee,
  CalendarCategory,
  CalendarEvent,
  CalendarSlots,
  CalendarThemeConfig,
  EventColorKey,
  EventContextMenuPayload,
  MetadataAddon,
  ResolvedThemeTokens,
  SlotSelectPayload,
} from '../types';
import { resolveAccentColor, resolveEventCardColors } from '../themes';
import {
  addDays,
  formatDateKey,
  formatTime,
  formatWeekdayShort,
  isToday,
  setMinutesOnDay,
  startOfDay,
} from '../core/dateUtils';
import {
  getAssigneeInitials,
  getAssigneeLookupMap,
  indexEventsByDateKey,
  isMultiDayEvent,
} from '../core/layoutEngine';
import { isEventJoining } from '../core/joinAnimation';
import { EventCard, formatAddonValue } from './EventCard';

interface AgendaViewProps<TMeta extends Record<string, unknown>> {
  anchorDate: Date;
  todayDate?: Date;
  windowDays?: number;
  events: CalendarEvent<TMeta>[];
  categories: CalendarCategory[];
  assignees?: CalendarAssignee[];
  showAssigneesOnCard?: boolean;
  joiningEventIds?: ReadonlySet<string>;
  theme: CalendarThemeConfig;
  tokens: ResolvedThemeTokens;
  metadataAddons: MetadataAddon<TMeta>[];
  slots?: CalendarSlots<TMeta>;
  eventCardClassName?: string;
  enableSlotSelection: boolean;
  enableEventClick?: boolean;
  onEventClick?: (event: CalendarEvent<TMeta>, anchorRect?: DOMRect) => void;
  onEventContextMenu?: (payload: EventContextMenuPayload<TMeta>) => void;
  onSlotSelect?: (payload: SlotSelectPayload) => void;
}

function AgendaViewInner<TMeta extends Record<string, unknown>>({
  anchorDate,
  todayDate,
  windowDays = 14,
  events,
  categories,
  assignees = [],
  showAssigneesOnCard = true,
  joiningEventIds,
  theme,
  tokens,
  metadataAddons,
  slots,
  eventCardClassName = '',
  enableSlotSelection,
  enableEventClick = true,
  onEventClick,
  onEventContextMenu,
  onSlotSelect,
}: AgendaViewProps<TMeta>) {
  const [showEmptyDays, setShowEmptyDays] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const isVi = theme.locale === 'vi-VN';

  const categoryMap = useMemo(() => {
    const map = new Map<string, CalendarCategory>();
    for (const cat of categories) map.set(cat.id, cat);
    return map;
  }, [categories]);

  const assigneeMap = useMemo(() => getAssigneeLookupMap(assignees), [assignees]);

  const visibleAddons = useMemo(
    () => metadataAddons.filter((a) => a.enabled && a.showOnCard),
    [metadataAddons]
  );

  // Single-pass O(N) spatial date-key indexing across the Agenda window
  const dayGroups = useMemo(() => {
    const baseStart = startOfDay(anchorDate);
    const rangeEnd = addDays(baseStart, Math.max(0, windowDays - 1));
    const { byDateKey } = indexEventsByDateKey(events, baseStart, rangeEnd);

    const groups: Array<{
      date: Date;
      dateKey: string;
      today: boolean;
      dayEvents: CalendarEvent<TMeta>[];
    }> = [];

    for (let i = 0; i < windowDays; i++) {
      const date = addDays(baseStart, i);
      if (!theme.showWeekends && (date.getDay() === 0 || date.getDay() === 6)) {
        continue;
      }
      const dateKey = formatDateKey(date);
      const dayEvents = byDateKey.get(dateKey)?.allEvents ?? [];
      const today = isToday(date, todayDate);
      groups.push({
        date,
        dateKey,
        today,
        dayEvents,
      });
    }
    return groups;
  }, [anchorDate, todayDate, windowDays, theme.showWeekends, events]);

  const displayedGroups = useMemo(() => {
    if (showEmptyDays) return dayGroups;
    const withEvents = dayGroups.filter((g) => g.dayEvents.length > 0 || g.today);
    return withEvents.length > 0 ? withEvents : dayGroups.slice(0, 5);
  }, [dayGroups, showEmptyDays]);

  const totalScheduledEvents = useMemo(
    () => dayGroups.reduce((sum, g) => sum + g.dayEvents.length, 0),
    [dayGroups]
  );

  // Auto-scroll to newly joined event in Agenda view
  useEffect(() => {
    if (!joiningEventIds || joiningEventIds.size === 0 || !scrollContainerRef.current) return;
    const el = scrollContainerRef.current.querySelector('[data-joining="true"]') as HTMLElement | null;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [joiningEventIds, events]);

  const formatDayHeaderDate = (date: Date) => {
    if (isVi) {
      return `${date.getDate()} Tháng ${date.getMonth() + 1}, ${date.getFullYear()}`;
    }
    return new Intl.DateTimeFormat(theme.locale === 'en-AU' ? 'en-AU' : 'en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(date);
  };

  const getStatusLabel = (status?: CalendarEvent['status']) => {
    if (!status) return null;
    if (status === 'pending') {
      return {
        label: isVi ? 'Chờ duyệt' : 'Pending',
        bg: '#FEF3C7',
        text: '#B45309',
        dot: '#F59E0B',
      };
    }
    if (status === 'cancelled' || status === 'no-show') {
      return {
        label: status === 'no-show' ? (isVi ? 'Vắng mặt' : 'No-show') : isVi ? 'Đã hủy' : 'Cancelled',
        bg: '#FFE4E6',
        text: '#BE123C',
        dot: '#F43F5E',
      };
    }
    return {
      label: isVi ? 'Đã xác nhận' : 'Confirmed',
      bg: '#DCFCE7',
      text: '#15803D',
      dot: '#10B981',
    };
  };

  return (
    <div
      className="flex flex-col flex-1 min-h-0 overflow-hidden"
      style={{ backgroundColor: tokens.bgCanvas }}
      data-testid="calendar-agenda-view"
    >
      {/* Agenda Summary Bar */}
      <div
        className="px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{
          backgroundColor: tokens.bgSurface,
          borderColor: tokens.border,
        }}
      >
        <div className="flex items-center gap-2 text-[12px]" style={{ color: tokens.textSecondary }}>
          <CalendarIcon className="w-3.5 h-3.5" style={{ color: tokens.accent }} />
          <span>
            {isVi
              ? `${totalScheduledEvents} lịch hẹn trong ${windowDays} ngày tới`
              : `${totalScheduledEvents} scheduled items across the next ${windowDays} days`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowEmptyDays((v) => !v)}
            data-testid="agenda-toggle-empty-days"
            className="px-2.5 py-1 text-[11.5px] font-medium border transition-colors"
            style={{
              borderColor: tokens.border,
              backgroundColor: showEmptyDays ? tokens.accentSoft : tokens.bgCanvas,
              color: showEmptyDays ? tokens.accent : tokens.textSecondary,
              borderRadius: `${Math.max(4, tokens.radiusPx - 2)}px`,
            }}
          >
            {showEmptyDays
              ? isVi
                ? 'Ẩn ngày trống'
                : 'Hide empty days'
              : isVi
              ? 'Hiện cả ngày trống'
              : 'Show empty days'}
          </button>
        </div>
      </div>

      {/* Chronological Day-Grouped List */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto ck-scroll divide-y"
        style={{ borderColor: tokens.borderSubtle }}
      >
        {displayedGroups.map(({ date, dateKey, today, dayEvents }) => (
          <div
            key={dateKey}
            data-testid={`agenda-day-${dateKey}`}
            className="flex flex-col md:flex-row md:items-start gap-3 md:gap-6 px-5 py-4 transition-colors"
            style={{
              borderColor: tokens.borderSubtle,
              backgroundColor: today ? `${tokens.accentSoft}26` : tokens.bgCanvas,
            }}
          >
            {/* Left Day Column */}
            <div className="md:w-48 shrink-0 flex items-center justify-between md:flex-col md:items-start gap-1.5">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[14px] font-bold font-mono tabular-nums shrink-0"
                  style={{
                    backgroundColor: today ? tokens.todayIndicator : tokens.bgSurfaceSubtle,
                    color: today ? tokens.accentText : tokens.textPrimary,
                  }}
                >
                  {date.getDate()}
                </span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className="text-[13px] font-semibold"
                      style={{ color: today ? tokens.accent : tokens.textPrimary }}
                    >
                      {formatWeekdayShort(date, theme.locale)}
                    </span>
                    {today && (
                      <span
                        className="px-1.5 py-0.2 text-[10px] font-semibold uppercase tracking-wider rounded"
                        style={{
                          backgroundColor: tokens.accentSoft,
                          color: tokens.accent,
                        }}
                      >
                        {isVi ? 'Hôm nay' : 'Today'}
                      </span>
                    )}
                  </div>
                  <div
                    className="text-[11.5px] font-mono tabular-nums"
                    style={{ color: tokens.textMuted }}
                  >
                    {formatDayHeaderDate(date)}
                  </div>
                </div>
              </div>

              {enableSlotSelection && (
                <button
                  type="button"
                  onClick={() =>
                    onSlotSelect?.({
                      start: setMinutesOnDay(date, 9 * 60),
                      end: setMinutesOnDay(date, 10 * 60),
                      allDay: false,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border transition-colors hover:opacity-85 md:mt-1"
                  style={{
                    borderColor: tokens.borderSubtle,
                    color: tokens.textSecondary,
                    backgroundColor: tokens.bgSurface,
                    borderRadius: `${Math.max(4, tokens.radiusPx - 2)}px`,
                  }}
                >
                  <Plus className="w-3 h-3" />
                  <span>{isVi ? 'Thêm lịch' : 'Add slot'}</span>
                </button>
              )}
            </div>

            {/* Right Events Stack */}
            <div className="flex-1 min-w-0 flex flex-col gap-2">
              {dayEvents.length === 0 ? (
                <div
                  className="py-2.5 px-3.5 border border-dashed text-[12px] flex items-center justify-between"
                  style={{
                    borderColor: tokens.borderSubtle,
                    color: tokens.textMuted,
                    borderRadius: `${tokens.cardRadiusPx}px`,
                  }}
                >
                  <span>{isVi ? 'Không có lịch hẹn nào trong ngày này' : 'No events scheduled for this day'}</span>
                </div>
              ) : (
                dayEvents.map((ev) => {
                  const category = categoryMap.get(ev.calendarId);
                  const colorKey: EventColorKey = ev.color ?? category?.color ?? 'blue';
                  const palette = resolveEventCardColors(
                    colorKey,
                    theme.eventStyle,
                    tokens.isDark,
                    tokens.bgCanvas
                  );
                  const joining = isEventJoining(ev, joiningEventIds);
                  const multiDay = isMultiDayEvent(ev);
                  const isRecurring = Boolean(ev.recurrence || ev.recurrenceParentId);
                  const isCancelled = ev.status === 'cancelled' || ev.status === 'no-show';
                  const statusBadge = getStatusLabel(ev.status);

                  const resolvedPeople: CalendarAssignee[] = [];
                  if (showAssigneesOnCard && ev.assigneeIds?.length) {
                    for (const id of ev.assigneeIds) {
                      const p = assigneeMap.get(id);
                      if (p) resolvedPeople.push(p);
                    }
                  }

                  const durationMins = Math.max(
                    15,
                    Math.round((ev.end.getTime() - ev.start.getTime()) / 60000)
                  );
                  const durationLabel = ev.allDay
                    ? isVi
                      ? 'Cả ngày'
                      : 'All day'
                    : multiDay
                    ? `${formatDateKey(ev.start)} → ${formatDateKey(ev.end)}`
                    : durationMins >= 60
                    ? `${Math.floor(durationMins / 60)}h${durationMins % 60 ? ` ${durationMins % 60}m` : ''}`
                    : `${durationMins}m`;

                  if (slots?.renderEvent) {
                    return (
                      <button
                        key={`${dateKey}-${ev.id}`}
                        id={ev.elementId}
                        type="button"
                        aria-pressed={ev.selected}
                        aria-label={ev.ariaLabel}
                        data-testid={`agenda-event-${ev.id}`}
                        data-joining={joining ? 'true' : undefined}
                        onClick={(e) => {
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
                        className={`w-full text-left focus-visible:outline-none focus-visible:ring-2 rounded ${
                          enableEventClick ? 'cursor-pointer' : 'cursor-default'
                        } ${joining ? 'ck-event-join' : ''}`}
                      >
                        <EventCard
                          event={ev}
                          view="agenda"
                          colorKey={colorKey}
                          theme={theme}
                          tokens={tokens}
                          metadataAddons={metadataAddons}
                          assignees={assignees}
                          showAssigneesOnCard={showAssigneesOnCard}
                          isJoining={joining}
                          cardClassName={eventCardClassName}
                          customRenderer={slots.renderEvent}
                        />
                      </button>
                    );
                  }

                  return (
                    <div
                      key={`${dateKey}-${ev.id}`}
                      id={ev.elementId}
                      data-testid={`agenda-event-${ev.id}`}
                      data-joining={joining ? 'true' : undefined}
                      onClick={(e) => {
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
                      role={enableEventClick ? 'button' : undefined}
                      tabIndex={enableEventClick ? 0 : undefined}
                      onKeyDown={(e) => {
                        if (enableEventClick && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          onEventClick?.(ev, e.currentTarget.getBoundingClientRect());
                        }
                      }}
                      className={`group relative flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-2.5 border transition-all ${
                        enableEventClick ? 'cursor-pointer hover:shadow-sm' : 'cursor-default'
                      } ${joining ? 'ck-event-join' : ''} ${palette.className ?? ''} ${ev.className ?? ''} ${eventCardClassName}`}
                      style={{
                        backgroundColor: tokens.bgSurface,
                        borderColor: tokens.borderSubtle,
                        borderLeftWidth: '4px',
                        borderLeftColor: palette.marker,
                        borderRadius: `${tokens.cardRadiusPx}px`,
                      }}
                    >
                      {joining && <span className="ck-event-join-halo" aria-hidden="true" />}

                      {/* Left: Time Column + Title + Metadata */}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 min-w-0 flex-1">
                        {/* Time & Duration */}
                        <div className="sm:w-36 shrink-0 flex sm:flex-col items-center sm:items-start gap-2 sm:gap-0.5">
                          <div
                            className="text-[12.5px] font-mono tabular-nums font-semibold flex items-center gap-1.5"
                            style={{ color: tokens.textPrimary }}
                          >
                            <Clock className="w-3.5 h-3.5 shrink-0" style={{ color: palette.marker }} />
                            <span>
                              {ev.allDay
                                ? isVi
                                  ? 'Cả ngày'
                                  : 'All day'
                                : `${formatTime(ev.start, theme.timeFormat, theme.locale, theme.timeZone)} – ${formatTime(
                                    ev.end,
                                    theme.timeFormat,
                                    theme.locale,
                                    theme.timeZone
                                  )}`}
                            </span>
                          </div>
                          <span
                            className="text-[11px] font-mono tabular-nums sm:pl-5"
                            style={{ color: tokens.textMuted }}
                          >
                            {durationLabel}
                          </span>
                        </div>

                        {/* Title, Category & Custom Metadata Chips */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`text-[13.5px] font-semibold truncate ${
                                isCancelled ? 'line-through opacity-75' : ''
                              }`}
                              style={{ color: tokens.textPrimary }}
                            >
                              {ev.title}
                            </span>

                            {isRecurring && (
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium rounded"
                                style={{
                                  backgroundColor: tokens.bgSurfaceSubtle,
                                  color: tokens.textSecondary,
                                }}
                                title={isVi ? 'Lịch lặp lại' : 'Recurring series'}
                              >
                                <Repeat className="w-2.5 h-2.5" />
                                <span>{isVi ? 'Lặp lại' : 'Recurring'}</span>
                              </span>
                            )}

                            {multiDay && (
                              <span
                                className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold rounded"
                                style={{
                                  backgroundColor: palette.background,
                                  color: palette.text,
                                }}
                              >
                                {isVi ? 'Nhiều ngày' : 'Multi-day'}
                              </span>
                            )}

                            {category && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-medium rounded"
                                style={{
                                  backgroundColor: tokens.bgSurfaceSubtle,
                                  color: tokens.textSecondary,
                                }}
                              >
                                <span
                                  className="w-1.5 h-1.5 rounded-full"
                                  style={{ backgroundColor: palette.marker }}
                                />
                                {category.name}
                              </span>
                            )}
                          </div>

                          {/* Custom Metadata Add-on Chips */}
                          {visibleAddons.length > 0 && ev.meta && (
                            <div className="flex flex-wrap items-center gap-2 mt-1">
                              {visibleAddons.map((addon) => {
                                const rawVal = ev.meta?.[addon.key];
                                const formatted = formatAddonValue(addon, ev);
                                if (!formatted && !addon.renderCardAddon) return null;
                                return (
                                  <span
                                    key={String(addon.key)}
                                    className="inline-flex items-center gap-1 text-[11px]"
                                    style={{ color: tokens.textSecondary }}
                                  >
                                    {addon.renderCardAddon ? (
                                      addon.renderCardAddon(rawVal, ev)
                                    ) : (
                                      <span>
                                        <strong className="font-medium">{addon.label}:</strong>{' '}
                                        {formatted}
                                      </span>
                                    )}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Right: Assignees + Status + Quick Context Menu Trigger */}
                      <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                        {resolvedPeople.length > 0 && (
                          <div className="flex items-center gap-1.5">
                            <div className="flex items-center -space-x-1.5">
                              {resolvedPeople.slice(0, 3).map((person) => (
                                <span
                                  key={person.id}
                                  title={`${person.name}${person.role ? ` · ${person.role}` : ''}`}
                                  className="w-6 h-6 rounded-full flex items-center justify-center text-[9.5px] font-bold text-white ring-2"
                                  style={{
                                    backgroundColor: resolveAccentColor(person.color, 'slate-600'),
                                    boxShadow: `0 0 0 1.5px ${tokens.bgSurface}`,
                                  }}
                                >
                                  {getAssigneeInitials(person.name)}
                                </span>
                              ))}
                            </div>
                            <span
                              className="text-[11.5px] font-medium hidden lg:inline truncate max-w-[130px]"
                              style={{ color: tokens.textSecondary }}
                            >
                              {resolvedPeople.map((p) => p.name.split(' ')[0]).join(', ')}
                            </span>
                          </div>
                        )}

                        {statusBadge && (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-semibold rounded"
                            style={{
                              backgroundColor: statusBadge.bg,
                              color: statusBadge.text,
                            }}
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: statusBadge.dot }}
                            />
                            {statusBadge.label}
                          </span>
                        )}

                        {onEventContextMenu && (
                          <button
                            type="button"
                            data-testid={`agenda-context-btn-${ev.id}`}
                            aria-label={isVi ? 'Tác vụ nhanh' : 'Quick actions'}
                            onClick={(e) => {
                              e.stopPropagation();
                              onEventContextMenu({
                                event: ev,
                                clientX: e.clientX,
                                clientY: e.clientY,
                                anchorRect: e.currentTarget.getBoundingClientRect(),
                              });
                            }}
                            className="p-1 rounded opacity-70 hover:opacity-100 transition-opacity"
                            style={{ color: tokens.textMuted }}
                            title={isVi ? 'Menu tác vụ (Chuột phải)' : 'Quick actions (Right-click)'}
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export const AgendaView = React.memo(AgendaViewInner) as typeof AgendaViewInner;

