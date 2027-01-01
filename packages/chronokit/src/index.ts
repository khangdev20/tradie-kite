'use client';

export { ChronoCalendar } from './components/ChronoCalendar';
export { CalendarSidebar } from './components/CalendarSidebar';
export { MiniCalendar } from './components/MiniCalendar';
export { EventCard, formatAddonValue } from './components/EventCard';
export { MonthView } from './components/MonthView';
export { TimeGridView } from './components/TimeGridView';
export { ResourceView } from './components/ResourceView';
export { AgendaView } from './components/AgendaView';

export {
  DEFAULT_LIGHT_COLORS,
  DEFAULT_DARK_COLORS,
  ACCENT_SWATCHES,
  DEFAULT_THEME_CONFIG,
  EVENT_COLOR_PALETTES,
  resolveThemeTokens,
  resolveAccentColor,
  resolveEventCardColors,
  isCustomEventColor,
} from './themes';

export {
  TAILWIND_COLORS,
  resolveColorValue,
  resolveColorWithAlpha,
  getContrastingTextColor,
  extractTailwindFamily,
  isTailwindColorFamily,
  toInputHex,
  normalizeHex,
  hexToRgba,
} from './core/tailwindColors';

export {
  COMMON_TIMEZONES,
  startOfDay,
  endOfDay,
  isSameDay,
  isToday,
  addDays,
  addWeeks,
  addMonths,
  getStartOfWeek,
  getWeekDays,
  getMonthGrid,
  getMinutesFromMidnight,
  setMinutesOnDay,
  snapMinutes,
  computeDroppedEventTimes,
  computeMovedToDateTimes,
  computeResizedEventTimes,
  getTimezoneShortLabel,
  formatTime,
  formatHourLabel,
  formatMinutesLabel,
  formatDateKey,
  formatWeekdayShort,
  formatHeaderTitle,
  formatDateInputValue,
  formatTimeInputValue,
  parseDateTimeInputs,
} from './core/dateUtils';

export {
  eventIntersectsDay,
  isMultiDayEvent,
  indexEventsByDateKey,
  indexDayEventsByAssignee,
  getAssigneeLookupMap,
  layoutMonthWeekSpans,
  splitDayEvents,
  layoutDayEvents,
  expandRecurringEvents,
  rescheduleEvent,
  resolveEventAssignees,
  getAssigneeInitials,
  toggleEventAssignee,
  reassignEventColumn,
  isWithinWorkingHours,
  getAssigneeBlockedConflict,
  hasAssigneeConflict,
  validateEventPlacement,
  filterCalendarEvents,
} from './core/layoutEngine';

export {
  DEFAULT_ENABLED_VIEWS,
  ALL_CALENDAR_VIEWS,
  resolveSidebarModules,
  resolveCalendarModules,
  resolveActiveView,
  buildModulesCodeSnippet,
} from './core/modules';

export {
  detectNewlyJoinedEventIds,
  isEventJoining,
  findFirstJoiningTimedEvent,
} from './core/joinAnimation';

export {
  resolveCalendarInteractions,
  buildInteractionsCodeSnippet,
} from './core/interactions';

export {
  formatIcsUtcDateTime,
  formatIcsLocalDate,
  generateEventIcs,
  downloadIcsFile,
  addRecurrenceExceptionDate,
} from './core/icsExport';

export { computeFloatingPosition } from './core/floatingPosition';

export type {
  CalendarView,
  CalendarLocale,
  CalendarColorScheme,
  CalendarColorTokens,
  CalendarClassNames,
  CustomEventColor,
  EventColorValue,
  EventColorKey,
  EventVisualStyle,
  BorderRadiusScale,
  CalendarDensity,
  TimeFormat,
  WeekStartDay,
  BookingStatus,
  RecurrenceFrequency,
  CalendarCategory,
  AssigneeWorkingHours,
  AssigneeBlockedSlot,
  CalendarAssignee,
  EventRecurrenceRule,
  CalendarEvent,
  MetadataFieldType,
  MetadataAddonOption,
  MetadataAddon,
  CalendarThemeConfig,
  ResolvedThemeTokens,
  EventRenderContext,
  ToolbarRenderContext,
  CalendarSidebarModulesConfig,
  CalendarModulesConfig,
  CalendarInteractionsConfig,
  ResolvedCalendarInteractions,
  ChronoCalendarSnapshot,
  ChronoCalendarHandle,
  CalendarSlots,
  VisibleRangeChangePayload,
  EventContextMenuPayload,
  EventDropPayload,
  EventResizePayload,
  EventAssigneesChangePayload,
  ConflictBlockedPayload,
  SlotSelectPayload,
  ChronoCalendarProps,
} from './types';
export type { TailwindColorFamily, TailwindShade } from './core/tailwindColors';
export type { EventColorPalette, ResolvedEventCardColors } from './themes';
export type { CalendarSidebarProps } from './components/CalendarSidebar';
export type {
  DayEventBucket,
  EventsByDateIndex,
  EventPlacementValidation,
  PositionedDayEvent,
  MonthSpanSegment,
} from './core/layoutEngine';
export type { ResolvedCalendarModules, ResolvedSidebarModules } from './core/modules';
export type { ResolveInteractionsInput } from './core/interactions';
export type {
  AnchorBox,
  ComputeFloatingPositionInput,
  ComputedFloatingPosition,
  FloatingPlacement,
} from './core/floatingPosition';


