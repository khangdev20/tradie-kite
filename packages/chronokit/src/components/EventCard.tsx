'use client';

import React, { useMemo } from 'react';
import { Repeat } from 'lucide-react';
import type {
  CalendarAssignee,
  CalendarEvent,
  CalendarThemeConfig,
  CalendarView,
  EventColorKey,
  EventRenderContext,
  MetadataAddon,
  ResolvedThemeTokens,
} from '../types';
import { resolveAccentColor, resolveEventCardColors } from '../themes';
import { resolveColorWithAlpha } from '../core/tailwindColors';
import { formatTime } from '../core/dateUtils';
import { getAssigneeInitials, resolveEventAssignees } from '../core/layoutEngine';

interface EventCardProps<TMeta extends Record<string, unknown>> {
  event: CalendarEvent<TMeta>;
  view: CalendarView;
  colorKey: EventColorKey;
  theme: CalendarThemeConfig;
  tokens: ResolvedThemeTokens;
  metadataAddons: MetadataAddon<TMeta>[];
  assignees?: CalendarAssignee[];
  showAssigneesOnCard?: boolean;
  isDragging?: boolean;
  isJoining?: boolean;
  isCompact?: boolean;
  cardClassName?: string;
  customRenderer?: (ctx: EventRenderContext<TMeta>) => React.ReactNode;
}

export function formatAddonValue<TMeta extends Record<string, unknown>>(
  addon: MetadataAddon<TMeta>,
  event: CalendarEvent<TMeta>
): string | null {
  const raw = event.meta?.[addon.key];
  if (raw === undefined || raw === null || raw === '') return null;
  if (addon.formatCardValue) {
    return addon.formatCardValue(raw, event);
  }
  if (addon.type === 'boolean') {
    return raw ? addon.label : null;
  }
  if (addon.type === 'select' && addon.options) {
    const found = addon.options.find((o) => o.value === String(raw));
    return found ? found.label : String(raw);
  }
  if (addon.type === 'people' && Array.isArray(raw)) {
    if (raw.length === 0) return null;
    return raw.length === 1 ? String(raw[0]) : `${raw[0]} +${raw.length - 1}`;
  }
  if (addon.type === 'url') {
    const str = String(raw);
    if (str.includes('meet.google')) return 'Google Meet';
    if (str.includes('zoom.us')) return 'Zoom';
    if (str.includes('teams.microsoft')) return 'Teams';
    return addon.label;
  }
  return String(raw);
}

const STATUS_LABELS: Record<string, { en: string; vi: string; dot: string }> = {
  confirmed: { en: 'Confirmed', vi: 'Đã xác nhận', dot: '#059669' },
  pending: { en: 'Pending', vi: 'Chờ duyệt', dot: '#D97706' },
  cancelled: { en: 'Cancelled', vi: 'Đã hủy', dot: '#64748B' },
  'no-show': { en: 'No-show', vi: 'Vắng mặt', dot: '#E11D48' },
};

function EventCardInner<TMeta extends Record<string, unknown>>({
  event,
  view,
  colorKey,
  theme,
  tokens,
  metadataAddons,
  assignees = [],
  showAssigneesOnCard = true,
  isDragging = false,
  isJoining = false,
  isCompact = false,
  cardClassName,
  customRenderer,
}: EventCardProps<TMeta>) {
  const activeCardAddons = useMemo(
    () => metadataAddons.filter((a) => a.enabled && a.showOnCard),
    [metadataAddons]
  );
  const resolvedAssignees = useMemo(
    () => resolveEventAssignees(event, assignees),
    [event, assignees]
  );

  if (customRenderer) {
    return (
      <>
        {customRenderer({
          event,
          view,
          isDragging,
          isCompact,
          colorKey,
          theme,
          tokens,
          activeAddons: activeCardAddons,
          assignees: resolvedAssignees,
        })}
      </>
    );
  }

  const colors = resolveEventCardColors(colorKey, theme.eventStyle, tokens.isDark, tokens.bgCanvas);
  const extraCardClasses = [cardClassName, colors.className, event.className]
    .filter(Boolean)
    .join(' ');
  const joinHaloColor = resolveColorWithAlpha(colors.marker, 0.4);
  const status = event.status ?? 'confirmed';
  const isPending = status === 'pending';
  const isCancelled = status === 'cancelled';
  const isNoShow = status === 'no-show';
  const isRecurring = Boolean(event.recurrence || event.recurrenceParentId);
  const statusInfo = STATUS_LABELS[status];

  const cardOpacity = isDragging
    ? 0.45
    : isCancelled
    ? 0.56
    : isNoShow
    ? 0.68
    : 1;

  const borderStyle = isPending || isCancelled ? 'dashed' : 'solid';

  // Collect concise metadata text snippets (zero-pill inline typography)
  const metaSnippets: Array<{ key: string; node: React.ReactNode }> = [];
  for (const addon of activeCardAddons) {
    const raw = event.meta?.[addon.key];
    if (raw === undefined || raw === null || raw === '' || raw === false) continue;
    if (addon.renderCardAddon) {
      metaSnippets.push({ key: addon.key, node: addon.renderCardAddon(raw, event) });
    } else {
      const text = formatAddonValue(addon, event);
      if (text) {
        metaSnippets.push({ key: addon.key, node: text });
      }
    }
  }

  const assigneeNamesSummary = resolvedAssignees.map((a) => a.name).join(', ');
  const statusTooltip = status !== 'confirmed' ? (theme.locale === 'vi-VN' ? statusInfo.vi : statusInfo.en) : '';

  // Month view or all-day compact row
  if (view === 'month' || event.allDay) {
    const tooltipParts = [
      statusTooltip,
      ...metaSnippets.map((s) => (typeof s.node === 'string' ? s.node : '')).filter(Boolean),
      assigneeNamesSummary,
    ].filter(Boolean);

    return (
      <div
        title={tooltipParts.length > 0 ? `${event.title} (${tooltipParts.join(' · ')})` : event.title}
        className={`w-full h-full flex items-center gap-1.5 px-1.5 py-0.5 text-left transition-opacity select-none overflow-hidden ${
          isJoining ? 'ck-event-join-halo' : ''
        } ${extraCardClasses}`}
        style={
          {
            backgroundColor: colors.background,
            border: `1px ${borderStyle} ${colors.border}`,
            color: colors.text,
            borderRadius: `${Math.max(4, tokens.cardRadiusPx - 1)}px`,
            opacity: cardOpacity,
            '--ck-join-accent': joinHaloColor,
          } as React.CSSProperties
        }
      >
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{ backgroundColor: status !== 'confirmed' ? statusInfo.dot : colors.marker }}
          aria-hidden="true"
        />
        {!event.allDay && (
          <span
            className="text-[10.5px] font-mono tabular-nums shrink-0"
            style={{ color: colors.muted }}
          >
            {formatTime(event.start, theme.timeFormat, theme.locale, theme.timeZone)}
          </span>
        )}
        <span
          className={`text-[11.5px] font-semibold truncate leading-tight flex-1 min-w-0 ${
            isCancelled ? 'line-through' : ''
          }`}
        >
          {event.title}
        </span>
        {isRecurring && (
          <Repeat
            className="w-2.5 h-2.5 shrink-0 opacity-75"
            aria-hidden="true"
          />
        )}
      </div>
    );
  }

  // Week / Day / Resource timed event card
  const durationMins = Math.round((event.end.getTime() - event.start.getTime()) / 60000);
  const veryShort = durationMins <= 35;
  const timeRange = `${formatTime(event.start, theme.timeFormat, theme.locale, theme.timeZone)} – ${formatTime(
    event.end,
    theme.timeFormat,
    theme.locale,
    theme.timeZone
  )}`;

  // In Resource View, each column IS an assignee, so we only show assignee row if multiple people share the booking
  const showAssigneesRow =
    showAssigneesOnCard &&
    resolvedAssignees.length > 0 &&
    (view === 'resource'
      ? resolvedAssignees.length > 1 && !isCompact && durationMins >= 75
      : (view === 'day' && durationMins >= 45) || (!isCompact && durationMins >= 75));

  const showMetadataRow =
    metaSnippets.length > 0 &&
    ((view === 'day' && durationMins >= 60) ||
      (view === 'resource' && !isCompact && durationMins >= 75 && !showAssigneesRow) ||
      (!isCompact && durationMins >= 90 && !showAssigneesRow));

  const maxAvatars = view === 'day' ? 4 : 3;
  const visibleAvatars = resolvedAssignees.slice(0, maxAvatars);
  const extraAssigneeCount = resolvedAssignees.length - visibleAvatars.length;

  return (
    <div
      className={`w-full h-full flex flex-col justify-start px-2 py-1 text-left overflow-hidden select-none transition-shadow ${
        isJoining ? 'ck-event-join-halo' : ''
      } ${extraCardClasses}`}
      style={
        {
          backgroundColor: colors.background,
          border: `1px ${borderStyle} ${colors.border}`,
          color: colors.text,
          borderRadius: `${tokens.cardRadiusPx}px`,
          opacity: cardOpacity,
          boxShadow: isDragging ? '0 10px 24px -6px rgba(15, 23, 42, 0.25)' : undefined,
          '--ck-join-accent': joinHaloColor,
        } as React.CSSProperties
      }
    >
      {veryShort ? (
        <div className="flex items-center gap-1 min-w-0">
          {status !== 'confirmed' && (
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: statusInfo.dot }}
              aria-hidden="true"
            />
          )}
          <span
            className={`text-[11.5px] font-semibold truncate leading-tight flex-1 ${
              isCancelled ? 'line-through' : ''
            }`}
          >
            {event.title}
          </span>
          <span
            className="text-[10px] font-mono tabular-nums shrink-0"
            style={{ color: colors.muted }}
          >
            {formatTime(event.start, theme.timeFormat, theme.locale, theme.timeZone)}
          </span>
        </div>
      ) : (
        <>
          <div className="min-w-0 shrink-0 flex items-start gap-1">
            {status !== 'confirmed' && (
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0 mt-[4.5px]"
                style={{ backgroundColor: statusInfo.dot }}
                title={statusTooltip}
                aria-hidden="true"
              />
            )}
            <span
              className={`text-[12px] font-semibold leading-[1.25] flex-1 min-w-0 ${
                isCompact || durationMins <= 75 ? 'block truncate' : 'line-clamp-2'
              } ${isCancelled ? 'line-through' : ''}`}
            >
              {event.title}
            </span>
          </div>
          <div
            className="text-[10.5px] font-mono tabular-nums mt-0.5 flex items-center gap-1 truncate leading-tight shrink-0"
            style={{ color: colors.muted }}
          >
            <span className="truncate">
              {isCompact
                ? formatTime(event.start, theme.timeFormat, theme.locale, theme.timeZone)
                : timeRange}
            </span>
            {isRecurring && (
              <Repeat className="w-2.5 h-2.5 shrink-0 opacity-85" aria-hidden="true" />
            )}
            {status !== 'confirmed' && !isCompact && (
              <span className="font-sans text-[10px] font-medium shrink-0">
                · {statusTooltip}
              </span>
            )}
          </div>

          {showAssigneesRow && (
            <div
              className="mt-1 flex items-center gap-1.5 min-w-0 shrink-0"
              title={assigneeNamesSummary}
            >
              <div className="flex items-center -space-x-1 shrink-0">
                {visibleAvatars.map((person) => {
                  const pColor = resolveAccentColor(person.color, 'slate-600');
                  return (
                    <span
                      key={person.id}
                      className="w-[17px] h-[17px] rounded-full flex items-center justify-center text-[8.5px] font-bold text-white leading-none"
                      style={{
                        backgroundColor: pColor,
                        boxShadow: `0 0 0 1.5px ${colors.background}`,
                      }}
                      aria-hidden="true"
                    >
                      {getAssigneeInitials(person.name)}
                    </span>
                  );
                })}
                {extraAssigneeCount > 0 && (
                  <span
                    className="w-[17px] h-[17px] rounded-full flex items-center justify-center text-[8px] font-mono font-semibold leading-none"
                    style={{
                      backgroundColor: tokens.bgSurfaceSubtle,
                      color: tokens.textPrimary,
                      boxShadow: `0 0 0 1.5px ${colors.background}`,
                    }}
                    aria-hidden="true"
                  >
                    +{extraAssigneeCount}
                  </span>
                )}
              </div>
              <span
                className="text-[10.5px] truncate leading-tight"
                style={{ color: colors.muted }}
              >
                {resolvedAssignees.length === 1
                  ? resolvedAssignees[0].name
                  : `${resolvedAssignees[0].name.split(' ')[0]} +${resolvedAssignees.length - 1}`}
              </span>
            </div>
          )}

          {showMetadataRow && (
            <div
              className="mt-1 flex items-center gap-1 text-[10.5px] leading-tight overflow-hidden whitespace-nowrap shrink-0"
              style={{ color: colors.muted }}
            >
              {metaSnippets.slice(0, view === 'day' ? 4 : 2).map((item, idx) => (
                <React.Fragment key={item.key}>
                  {idx > 0 && (
                    <span aria-hidden="true" className="shrink-0">
                      ·
                    </span>
                  )}
                  <span className="truncate">{item.node}</span>
                </React.Fragment>
              ))}
            </div>
          )}
          {view === 'day' && event.description && durationMins >= 85 && (
            <p
              className="mt-1 text-[11.5px] line-clamp-2 leading-relaxed"
              style={{ color: colors.muted }}
            >
              {event.description}
            </p>
          )}
        </>
      )}
    </div>
  );
}

export const EventCard = React.memo(EventCardInner) as typeof EventCardInner;
