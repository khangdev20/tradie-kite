'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type {
  CalendarEvent,
  CalendarThemeConfig,
  ResolvedThemeTokens,
} from '../types';
import {
  addMonths,
  formatDateKey,
  formatWeekdayShort,
  getMonthGrid,
  isSameDay,
  isToday,
} from '../core/dateUtils';
import { indexEventsByDateKey } from '../core/layoutEngine';

interface MiniCalendarProps<TMeta extends Record<string, unknown>> {
  selectedDate: Date;
  events: CalendarEvent<TMeta>[];
  theme: CalendarThemeConfig;
  tokens: ResolvedThemeTokens;
  onSelectDate: (date: Date) => void;
}

function MiniCalendarInner<TMeta extends Record<string, unknown>>({
  selectedDate,
  events,
  theme,
  tokens,
  onSelectDate,
}: MiniCalendarProps<TMeta>) {
  const selectedYear = selectedDate.getFullYear();
  const selectedMonth = selectedDate.getMonth();

  const [displayMonth, setDisplayMonth] = useState<Date>(
    () => new Date(selectedYear, selectedMonth, 1)
  );

  // Keep mini-calendar synchronized when main calendar toolbar jumps to another month
  useEffect(() => {
    setDisplayMonth((prev) =>
      prev.getFullYear() === selectedYear && prev.getMonth() === selectedMonth
        ? prev
        : new Date(selectedYear, selectedMonth, 1)
    );
  }, [selectedYear, selectedMonth]);

  const gridDays = useMemo(
    () => getMonthGrid(displayMonth, theme.weekStartsOn),
    [displayMonth, theme.weekStartsOn]
  );

  const headerDays = gridDays.slice(0, 7);

  // Single-pass O(N) date-key indexing instead of 42 × N array scans
  const daysWithEvents = useMemo(() => {
    if (gridDays.length === 0 || events.length === 0) return new Set<string>();
    return indexEventsByDateKey(events, gridDays[0], gridDays[gridDays.length - 1]).daysWithEvents;
  }, [gridDays, events]);

  const monthLabel =
    theme.locale === 'vi-VN'
      ? `Tháng ${displayMonth.getMonth() + 1}, ${displayMonth.getFullYear()}`
      : new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(displayMonth);

  const isVi = theme.locale === 'vi-VN';

  return (
    <div className="select-none" aria-label={isVi ? 'Lịch thu nhỏ' : 'Mini calendar'}>
      <div className="flex items-center justify-between mb-2.5">
        <span className="text-[13px] font-semibold" style={{ color: tokens.textPrimary }}>
          {monthLabel}
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setDisplayMonth((m) => addMonths(m, -1))}
            aria-label={isVi ? 'Tháng trước' : 'Previous month'}
            className="w-7 h-7 flex items-center justify-center rounded transition-colors"
            style={{ color: tokens.textSecondary }}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setDisplayMonth((m) => addMonths(m, 1))}
            aria-label={isVi ? 'Tháng sau' : 'Next month'}
            className="w-7 h-7 flex items-center justify-center rounded transition-colors"
            style={{ color: tokens.textSecondary }}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-y-1 text-center mb-1">
        {headerDays.map((d) => (
          <div
            key={formatDateKey(d)}
            className="text-[10.5px] font-medium"
            style={{ color: tokens.textMuted }}
          >
            {formatWeekdayShort(d, theme.locale)}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-0.5 text-center">
        {gridDays.map((d) => {
          const key = formatDateKey(d);
          const inMonth = d.getMonth() === displayMonth.getMonth();
          const today = isToday(d);
          const selected = isSameDay(d, selectedDate);
          const hasEvent = daysWithEvents.has(key);

          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                onSelectDate(d);
                if (!inMonth) {
                  setDisplayMonth(new Date(d.getFullYear(), d.getMonth(), 1));
                }
              }}
              aria-label={isVi ? `Chọn ngày ${key}` : `Select ${key}`}
              className="relative w-7 h-7 mx-auto flex flex-col items-center justify-center rounded-full text-[11.5px] font-mono tabular-nums transition-colors"
              style={{
                backgroundColor: today
                  ? tokens.todayIndicator
                  : selected
                  ? tokens.accentSoft
                  : 'transparent',
                color: today
                  ? tokens.accentText
                  : selected
                  ? tokens.accent
                  : inMonth
                  ? tokens.textPrimary
                  : tokens.textMuted,
                fontWeight: today || selected ? 600 : 400,
              }}
            >
              <span>{d.getDate()}</span>
              {hasEvent && !today && (
                <span
                  className="w-1 h-1 rounded-full absolute bottom-0.5"
                  style={{ backgroundColor: tokens.accent }}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const MiniCalendar = React.memo(MiniCalendarInner) as typeof MiniCalendarInner;

