'use client';

import React, { useMemo, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import type {
  CalendarAssignee,
  CalendarCategory,
  CalendarEvent,
  CalendarThemeConfig,
  ResolvedThemeTokens,
} from '../types';
import { resolveAccentColor } from '../themes';
import { getAssigneeInitials } from '../core/layoutEngine';
import type { ResolvedSidebarModules } from '../core/modules';
import { MiniCalendar } from './MiniCalendar';

export interface CalendarSidebarProps<
  TMeta extends Record<string, unknown> = Record<string, unknown>,
> {
  modules: ResolvedSidebarModules;
  selectedDate: Date;
  events: CalendarEvent<TMeta>[];
  filteredEvents: CalendarEvent<TMeta>[];
  categories: CalendarCategory[];
  assignees: CalendarAssignee[];
  searchQuery: string;
  selectedAssigneeIds: string[];
  theme: CalendarThemeConfig;
  tokens: ResolvedThemeTokens;
  onSelectDate: (date: Date) => void;
  onSearchQueryChange: (query: string) => void;
  onToggleCategory: (categoryId: string) => void;
  onToggleAssigneeFilter: (assigneeId: string) => void;
  onClearAssigneeFilters: () => void;
  footer?: ReactNode;
}

function CalendarSidebarInner<
  TMeta extends Record<string, unknown> = Record<string, unknown>,
>({
  modules,
  selectedDate,
  events,
  filteredEvents,
  categories,
  assignees,
  searchQuery,
  selectedAssigneeIds,
  theme,
  tokens,
  onSelectDate,
  onSearchQueryChange,
  onToggleCategory,
  onToggleAssigneeFilter,
  onClearAssigneeFilters,
  footer,
}: CalendarSidebarProps<TMeta>) {
  const isVi = theme.locale === 'vi-VN';

  const eventCountByCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of events) {
      counts.set(ev.calendarId, (counts.get(ev.calendarId) ?? 0) + 1);
    }
    return counts;
  }, [events]);

  const eventCountByAssignee = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of events) {
      for (const id of ev.assigneeIds ?? []) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    return counts;
  }, [events]);

  if (!modules.enabled) {
    return null;
  }

  let hasRenderedSection = false;

  const getSectionClass = () => {
    if (!hasRenderedSection) {
      hasRenderedSection = true;
      return 'space-y-2';
    }
    return 'pt-4 border-t space-y-2';
  };

  return (
    <div
      data-testid="calendar-sidebar-content"
      className="flex flex-col h-full p-4 space-y-5 overflow-y-auto ck-scroll"
    >
      {/* Module 1: Event Search */}
      {modules.search && (
        <div className={getSectionClass()} style={{ borderColor: tokens.border }}>
          <label htmlFor="calendar-search-input" className="sr-only">
            {isVi ? 'Tìm kiếm sự kiện' : 'Search events'}
          </label>
          <div className="relative flex items-center">
            <Search
              className="w-3.5 h-3.5 absolute left-3 pointer-events-none"
              style={{ color: tokens.textMuted }}
            />
            <input
              id="calendar-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder={isVi ? 'Tìm tiêu đề, phòng, trạng thái...' : 'Search title, room, status...'}
              className="w-full pl-8 pr-3 py-1.5 text-[12.5px] border focus:outline-none"
              style={{
                backgroundColor: tokens.bgCanvas,
                borderColor: tokens.border,
                color: tokens.textPrimary,
                borderRadius: `${tokens.radiusPx}px`,
              }}
            />
          </div>
        </div>
      )}

      {/* Module 2: Mini Month Navigator */}
      {modules.miniCalendar && (
        <div className={getSectionClass()} style={{ borderColor: tokens.border }}>
          <MiniCalendar
            selectedDate={selectedDate}
            events={filteredEvents}
            theme={theme}
            tokens={tokens}
            onSelectDate={onSelectDate}
          />
        </div>
      )}

      {/* Module 3: Calendar Layers */}
      {modules.calendars && (
        <div className={getSectionClass()} style={{ borderColor: tokens.border }}>
          <div className="flex items-center justify-between">
            <h3 className="text-[12px] font-semibold" style={{ color: tokens.textSecondary }}>
              {isVi ? 'Lịch của tôi' : 'My Calendars'}
            </h3>
            <span className="text-[11px] font-mono tabular-nums" style={{ color: tokens.textMuted }}>
              {filteredEvents.length}/{events.length}
            </span>
          </div>

          <ul className="space-y-1">
            {categories.map((cat) => {
              const dotColor = resolveAccentColor(cat.color, 'blue-600');
              const count = eventCountByCategory.get(cat.id) ?? 0;
              return (
                <li key={cat.id}>
                  <label className="flex items-center justify-between gap-2 py-1.5 px-1.5 rounded cursor-pointer select-none hover:opacity-85">
                    <span className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={cat.visible}
                        onChange={() => onToggleCategory(cat.id)}
                        className="w-4 h-4 rounded shrink-0"
                        style={{ accentColor: dotColor }}
                      />
                      <span
                        className="text-[12.5px] font-medium truncate"
                        style={{ color: cat.visible ? tokens.textPrimary : tokens.textMuted }}
                      >
                        {cat.name}
                      </span>
                    </span>
                    <span
                      className="text-[11px] font-mono tabular-nums shrink-0"
                      style={{ color: tokens.textMuted }}
                    >
                      {count}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Module 4: Team / Assignees Filter */}
      {modules.assignees && assignees.length > 0 && (
        <div className={getSectionClass()} style={{ borderColor: tokens.border }}>
          <div className="flex items-center justify-between">
            <h3 className="text-[12px] font-semibold" style={{ color: tokens.textSecondary }}>
              {isVi ? 'Nhân sự & Phân công' : 'Team Assignees'}
            </h3>
            {selectedAssigneeIds.length > 0 ? (
              <button
                type="button"
                onClick={onClearAssigneeFilters}
                className="text-[11px] font-medium hover:underline"
                style={{ color: tokens.accent }}
              >
                {isVi ? 'Hiện tất cả' : 'Clear'}
              </button>
            ) : (
              <span className="text-[11px] font-mono tabular-nums" style={{ color: tokens.textMuted }}>
                {assignees.length}
              </span>
            )}
          </div>

          <ul className="space-y-1">
            {assignees.map((person) => {
              const pColor = resolveAccentColor(person.color, 'slate-600');
              const active = selectedAssigneeIds.includes(person.id);
              const count = eventCountByAssignee.get(person.id) ?? 0;

              return (
                <li key={person.id}>
                  <button
                    type="button"
                    onClick={() => onToggleAssigneeFilter(person.id)}
                    aria-pressed={active}
                    className="w-full flex items-center justify-between gap-2 py-1.5 px-1.5 rounded text-left transition-colors"
                    style={{
                      backgroundColor: active ? tokens.accentSoft : 'transparent',
                    }}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold text-white shrink-0"
                        style={{ backgroundColor: pColor }}
                        aria-hidden="true"
                      >
                        {getAssigneeInitials(person.name)}
                      </span>
                      <span
                        className="text-[12.5px] font-medium truncate"
                        style={{ color: active ? tokens.accent : tokens.textPrimary }}
                      >
                        {person.name}
                      </span>
                    </span>
                    <span
                      className="text-[11px] font-mono tabular-nums shrink-0"
                      style={{ color: active ? tokens.accent : tokens.textMuted }}
                    >
                      {count}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Empty Search Helper */}
      {modules.search && searchQuery.trim() && filteredEvents.length === 0 && (
        <div
          className="p-3 border text-[12px] space-y-2"
          style={{
            borderColor: tokens.border,
            backgroundColor: tokens.bgCanvas,
            borderRadius: `${tokens.radiusPx}px`,
            color: tokens.textSecondary,
          }}
        >
          <p>
            {isVi
              ? `Không tìm thấy sự kiện khớp "${searchQuery}".`
              : `No events matching "${searchQuery}".`}
          </p>
          <button
            type="button"
            onClick={() => onSearchQueryChange('')}
            className="text-[12px] font-semibold hover:underline"
            style={{ color: tokens.accent }}
          >
            {isVi ? 'Xóa bộ lọc tìm kiếm' : 'Clear search'}
          </button>
        </div>
      )}

      {/* Optional Footer Slot */}
      {footer}
    </div>
  );
}

export const CalendarSidebar = React.memo(CalendarSidebarInner) as typeof CalendarSidebarInner;

