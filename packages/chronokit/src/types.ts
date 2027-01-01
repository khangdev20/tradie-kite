import type { ReactNode } from 'react';
import type { TailwindColorFamily } from './core/tailwindColors';

export type CalendarView = 'month' | 'week' | 'day' | 'resource' | 'agenda';
export type CalendarLocale = 'vi-VN' | 'en-US' | 'en-AU';
export type CalendarColorScheme = 'light' | 'dark';
export type EventVisualStyle = 'tinted' | 'solid' | 'outlined';
export type BorderRadiusScale = 'sharp' | 'soft' | 'rounded';
export type CalendarDensity = 'compact' | 'comfortable' | 'spacious';
export type TimeFormat = '24h' | '12h';
export type WeekStartDay = 0 | 1; // 0 = Sunday, 1 = Monday

export type BookingStatus = 'confirmed' | 'pending' | 'cancelled' | 'no-show';
export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly';

export interface CustomEventColor {
  /** Card background color (Tailwind token like 'violet-50', 'bg-sky-500/20', hex, or CSS var) */
  background?: string;
  /** Card border color */
  border?: string;
  /** Primary title text color */
  text?: string;
  /** Secondary time/metadata text color */
  muted?: string;
  /** Accent bar / dot marker color */
  marker?: string;
  /** Optional Tailwind utility classes applied directly to the event card */
  className?: string;
}

/**
 * Accepts any Tailwind CSS color family ('violet', 'sky', 'rose'), Tailwind shade token
 * ('violet-600', 'bg-emerald-500', 'sky-500/20'), raw CSS color ('#7C3AED', 'oklch(...)', 'var(--brand)'),
 * or a full CustomEventColor palette object.
 */
export type EventColorValue = TailwindColorFamily | (string & {}) | CustomEventColor;
export type EventColorKey = EventColorValue;

export interface CalendarColorTokens {
  /** Main calendar grid background (e.g. 'white', 'slate-950', '#FAF9F6', 'var(--bg)') */
  canvas?: string;
  /** Elevated panels like toolbar & sidebar (e.g. 'slate-50', 'zinc-900') */
  surface?: string;
  /** Subtle secondary surfaces like weekend cells or pills (e.g. 'slate-100') */
  surfaceSubtle?: string;
  /** Hover highlight background (e.g. 'slate-100', 'blue-50') */
  hover?: string;
  /** Primary grid & divider border color (e.g. 'slate-200', 'zinc-800') */
  border?: string;
  /** Subtle inner gridline color (e.g. 'slate-100') */
  borderSubtle?: string;
  /** Primary headings & event titles (e.g. 'slate-900', 'white') */
  textPrimary?: string;
  /** Secondary labels & day headers (e.g. 'slate-600') */
  textSecondary?: string;
  /** Muted timestamps & off-month dates (e.g. 'slate-500') */
  textMuted?: string;
  /** Primary brand accent override (e.g. 'violet-600', 'bg-sky-600', '#2563EB') */
  accent?: string;
  /** Soft translucent accent tint override (auto-derived from accent if omitted) */
  accentSoft?: string;
  /** Foreground text on accent surfaces (auto-contrasted if omitted) */
  accentText?: string;
  /** Current-time line & today indicator color (defaults to accent) */
  todayIndicator?: string;
}

export interface CalendarClassNames {
  /** Additional Tailwind classes on the calendar root container */
  root?: string;
  /** Additional Tailwind classes on the internal top toolbar */
  toolbar?: string;
  /** Additional Tailwind classes on the optional sidebar container */
  sidebar?: string;
  /** Additional Tailwind classes applied to every rendered EventCard */
  eventCard?: string;
}

export interface CalendarCategory {
  id: string;
  name: string;
  color: EventColorKey;
  visible: boolean;
}

export interface AssigneeWorkingHours {
  daysOfWeek: number[]; // 0 = Sun ... 6 = Sat
  startMinutes: number; // e.g. 540 = 09:00
  endMinutes: number; // e.g. 1020 = 17:00
}

export interface AssigneeBlockedSlot {
  id: string;
  start: Date;
  end: Date;
  reason?: string;
}

export interface CalendarAssignee {
  id: string;
  name: string;
  role?: string;
  email?: string;
  avatarUrl?: string;
  color?: EventColorKey;
  available?: boolean;
  workingHours?: AssigneeWorkingHours;
  blockedSlots?: AssigneeBlockedSlot[];
}

export interface EventRecurrenceRule {
  frequency: RecurrenceFrequency;
  interval?: number;
  count?: number;
  until?: Date;
  /** Excluded occurrence date keys in 'YYYY-MM-DD' format (RFC 5545 EXDATE support) */
  exdates?: string[];
}

export interface CalendarEvent<TMeta extends Record<string, unknown> = Record<string, unknown>> {
  id: string;
  title: string;
  start: Date;
  end: Date;
  allDay?: boolean;
  calendarId: string;
  color?: EventColorKey;
  /** Optional Tailwind utility classes applied directly to this event's card */
  className?: string;
  description?: string;
  assigneeIds?: string[];
  status?: BookingStatus;
  recurrence?: EventRecurrenceRule;
  recurrenceParentId?: string;
  /** Optional DOM id applied to the rendered event button (e.g. for focus management). */
  elementId?: string;
  /** Optional pressed/selected state reflected as aria-pressed on the event button. */
  selected?: boolean;
  /** Optional accessible label override for the event button. */
  ariaLabel?: string;
  meta: TMeta;
}

export type MetadataFieldType = 'text' | 'select' | 'url' | 'boolean' | 'number' | 'people';

export interface MetadataAddonOption {
  value: string;
  label: string;
  tone?: 'neutral' | 'positive' | 'warning' | 'danger';
}

export interface MetadataAddon<TMeta extends Record<string, unknown> = Record<string, unknown>> {
  key: keyof TMeta & string;
  label: string;
  type: MetadataFieldType;
  enabled: boolean;
  showOnCard: boolean;
  placeholder?: string;
  options?: MetadataAddonOption[];
  formatCardValue?: (value: unknown, event: CalendarEvent<TMeta>) => string | null;
  renderCardAddon?: (value: unknown, event: CalendarEvent<TMeta>) => ReactNode;
}

export interface CalendarThemeConfig {
  /** Base light or dark scheme for the single clean default style */
  colorScheme: CalendarColorScheme;
  /** Primary accent color — supports Tailwind tokens ('rose-600', 'bg-violet-500'), hex, or CSS vars */
  accentColor: string;
  /** Full per-token color overrides (accepts Tailwind tokens, hex, rgb/oklch, or CSS variables) */
  colors?: CalendarColorTokens;
  eventStyle: EventVisualStyle;
  borderRadius: BorderRadiusScale;
  density: CalendarDensity;
  showWeekends: boolean;
  weekStartsOn: WeekStartDay;
  timeFormat: TimeFormat;
  locale: CalendarLocale;
  snapMinutes: 15 | 30;
  timeZone?: string;
}

export interface ResolvedThemeTokens {
  isDark: boolean;
  bgCanvas: string;
  bgSurface: string;
  bgSurfaceSubtle: string;
  bgHover: string;
  border: string;
  borderSubtle: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  todayIndicator: string;
  radiusPx: number;
  cardRadiusPx: number;
  hourHeightPx: number;
  monthCellMinHeightPx: number;
}

export interface EventRenderContext<TMeta extends Record<string, unknown> = Record<string, unknown>> {
  event: CalendarEvent<TMeta>;
  view: CalendarView;
  isDragging: boolean;
  isCompact: boolean;
  colorKey: EventColorKey;
  theme: CalendarThemeConfig;
  tokens: ResolvedThemeTokens;
  activeAddons: MetadataAddon<TMeta>[];
  assignees: CalendarAssignee[];
}

export interface ToolbarRenderContext {
  view: CalendarView;
  anchorDate: Date;
  title: string;
  onViewChange: (view: CalendarView) => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
}

export interface CalendarSidebarModulesConfig {
  /** Show event search bar (opt-in, default: false) */
  search?: boolean;
  /** Show mini month navigator (opt-in, default: false) */
  miniCalendar?: boolean;
  /** Show calendar category filter list (opt-in, default: false) */
  calendars?: boolean;
  /** Show team / assignee filter list (opt-in, default: false) */
  assignees?: boolean;
  /** Optional desktop sidebar width in px (default: 240) */
  width?: number;
}

export interface CalendarModulesConfig {
  /**
   * Opt-in sidebar container and its widgets.
   * Omit or set to `false` to hide the sidebar completely.
   * Pass `true` for all sidebar widgets, or an object to cherry-pick individual modules.
   */
  sidebar?: boolean | CalendarSidebarModulesConfig;
  /**
   * Views enabled in the toolbar switcher.
   * Default when omitted: `['month', 'week', 'day']`.
   */
  views?: CalendarView[];
  /** Show internal top navigation toolbar (default: true). Set to `false` for headless/embedded mode. */
  toolbar?: boolean;
}

export interface CalendarSlots<TMeta extends Record<string, unknown> = Record<string, unknown>> {
  renderEvent?: (ctx: EventRenderContext<TMeta>) => ReactNode;
  renderToolbar?: (ctx: ToolbarRenderContext) => ReactNode;
  renderDayCellHeader?: (date: Date, isToday: boolean, isCurrentMonth: boolean) => ReactNode;
  renderSidebarFooter?: () => ReactNode;
}

export interface EventDropPayload<TMeta extends Record<string, unknown> = Record<string, unknown>> {
  event: CalendarEvent<TMeta>;
  newStart: Date;
  newEnd: Date;
  allDay?: boolean;
  newAssigneeIds?: string[];
}

export interface EventResizePayload<TMeta extends Record<string, unknown> = Record<string, unknown>> {
  event: CalendarEvent<TMeta>;
  newStart: Date;
  newEnd: Date;
}

export interface EventAssigneesChangePayload<TMeta extends Record<string, unknown> = Record<string, unknown>> {
  event: CalendarEvent<TMeta>;
  assigneeIds: string[];
}

export interface ConflictBlockedPayload<TMeta extends Record<string, unknown> = Record<string, unknown>> {
  event: CalendarEvent<TMeta>;
  reason: 'overlap' | 'blocked';
  assigneeName?: string;
  conflictTitle?: string;
}

export interface CalendarInteractionsConfig {
  /** Allow dragging events across dates/times/staff columns (default: true, forced false when readOnly) */
  dragAndDrop?: boolean;
  /** Allow resizing event duration via top/bottom handles (default: true, forced false when readOnly) */
  resize?: boolean;
  /** Allow clicking/dragging empty time slots or day cells to create events (default: true, forced false when readOnly) */
  slotSelection?: boolean;
  /** Allow clicking events to trigger onEventClick (default: true; stays configurable in readOnly mode) */
  eventClick?: boolean;
  /** Allow user clicks on internal toolbar navigation & view switcher (default: true; programmatic ref API always works) */
  navigation?: boolean;
}

export interface ResolvedCalendarInteractions {
  readOnly: boolean;
  dragAndDrop: boolean;
  resize: boolean;
  slotSelection: boolean;
  eventClick: boolean;
  navigation: boolean;
}

export interface ChronoCalendarSnapshot {
  view: CalendarView;
  anchorDate: Date;
  visibleRange: { start: Date; end: Date };
  readOnly: boolean;
  interactions: ResolvedCalendarInteractions;
  visibleEventCount: number;
}

/**
 * Imperative API exposed via `ref` on `<ChronoCalendar />` for programmatic control
 * (works in both interactive and `readOnly` view-only modes).
 */
export interface ChronoCalendarHandle {
  /** Navigate the calendar to a specific date */
  goToDate: (date: Date) => void;
  /** Navigate to today's date */
  today: () => void;
  /** Navigate forward by one active view unit (day / week / month) */
  next: () => void;
  /** Navigate backward by one active view unit (day / week / month) */
  prev: () => void;
  /** Switch active calendar view programmatically */
  setView: (view: CalendarView) => void;
  /** Smoothly scroll the time grid or staff view to minutes from midnight (e.g. 14 * 60 = 14:00) */
  scrollToTime: (minutesFromMidnight: number, behavior?: ScrollBehavior) => void;
  /** Programmatically highlight & scroll to an event using the join halo animation */
  highlightEvent: (eventId: string, durationMs?: number) => void;
  /** Generate an RFC 5545 iCalendar (.ics) string for a single event (by ID) or all currently visible events */
  exportIcs: (eventId?: string) => string;
  /** Read current calendar state snapshot */
  getState: () => ChronoCalendarSnapshot;
}

export interface VisibleRangeChangePayload {
  start: Date;
  end: Date;
  view: CalendarView;
  anchorDate: Date;
}

export interface EventContextMenuPayload<TMeta extends Record<string, unknown> = Record<string, unknown>> {
  event: CalendarEvent<TMeta>;
  clientX: number;
  clientY: number;
  anchorRect?: DOMRect;
}

export interface SlotSelectPayload {
  start: Date;
  end: Date;
  allDay?: boolean;
  assigneeId?: string;
}

export interface ChronoCalendarProps<TMeta extends Record<string, unknown> = Record<string, unknown>> {
  /** Imperative handle ref for programmatic calendar control (`goToDate`, `next`, `scrollToTime`, `highlightEvent`, etc.) */
  ref?: import('react').Ref<ChronoCalendarHandle>;
  events: CalendarEvent<TMeta>[];
  categories: CalendarCategory[];
  assignees?: CalendarAssignee[];
  maxAssigneesPerEvent?: number;
  showAssigneesOnCard?: boolean;
  preventAssigneeOverlap?: boolean;
  view: CalendarView;
  anchorDate: Date;
  /** Optional explicit ordered days for Week view (e.g. a rolling 7-day business window). */
  weekDays?: Date[];
  /** Optional display label for the time-axis timezone badge (e.g. 'GMT+10'). */
  timeZoneLabel?: string;
  /** Optional wall-clock "today" date (e.g. projected into a business timezone). Defaults to local Date. */
  todayDate?: Date;
  /** Number of days shown in Agenda view (default: 14). */
  agendaWindowDays?: number;
  theme: CalendarThemeConfig;
  /** Opt-in modular UI controls (sidebar widgets, enabled views, internal toolbar). */
  modules?: CalendarModulesConfig;
  /**
   * View-only master switch (default: false).
   * Disables drag-and-drop, resize, and slot creation while preserving programmatic ref API control
   * and optional event inspection via `enableEventClick`.
   */
  readOnly?: boolean;
  /** Fine-grained interaction capability controls (composes with `readOnly` and shorthand `enable*` props). */
  interactions?: CalendarInteractionsConfig;
  /** Controlled search query when `modules.sidebar.search` is enabled. */
  searchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
  /** Controlled category visibility toggle when `modules.sidebar.calendars` is enabled. */
  onCategoryToggle?: (categoryId: string) => void;
  /** Controlled assignee filter IDs when `modules.sidebar.assignees` is enabled. */
  selectedAssigneeIds?: string[];
  onSelectedAssigneeIdsChange?: (assigneeIds: string[]) => void;
  metadataAddons?: MetadataAddon<TMeta>[];
  slots?: CalendarSlots<TMeta>;
  enableDragAndDrop?: boolean;
  enableResize?: boolean;
  enableSlotSelection?: boolean;
  enableEventClick?: boolean;
  /** Animate newly added events smoothly joining into the current view (default: true). */
  animateEventJoin?: boolean;
  /** Duration in ms to highlight newly joined events (default: 1200). */
  eventJoinDurationMs?: number;
  className?: string;
  /** Optional Tailwind utility classes targeting internal calendar slots (root, toolbar, sidebar, eventCard). */
  classNames?: CalendarClassNames;
  onViewChange: (view: CalendarView) => void;
  onAnchorDateChange: (date: Date) => void;
  /** Fired whenever the active date window or view changes (ideal for lazy-loading events from a backend API). */
  onVisibleRangeChange?: (payload: VisibleRangeChangePayload) => void;
  onEventClick?: (event: CalendarEvent<TMeta>, anchorRect?: DOMRect) => void;
  /** Fired on right-click (contextmenu) over any event card across Month, Week, Day, Staff, or Agenda views. */
  onEventContextMenu?: (payload: EventContextMenuPayload<TMeta>) => void;
  onEventDrop?: (payload: EventDropPayload<TMeta>) => void;
  onEventResize?: (payload: EventResizePayload<TMeta>) => void;
  onEventAssigneesChange?: (payload: EventAssigneesChangePayload<TMeta>) => void;
  onConflictBlocked?: (payload: ConflictBlockedPayload<TMeta>) => void;
  onSlotSelect?: (payload: SlotSelectPayload) => void;
  extraToolbarRight?: ReactNode;
}


