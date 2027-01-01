import type {
  CalendarModulesConfig,
  CalendarSidebarModulesConfig,
  CalendarView,
} from '../types';

export interface ResolvedSidebarModules {
  enabled: boolean;
  search: boolean;
  miniCalendar: boolean;
  calendars: boolean;
  assignees: boolean;
  width: number;
}

export interface ResolvedCalendarModules {
  toolbar: boolean;
  views: CalendarView[];
  sidebar: ResolvedSidebarModules;
}

export const DEFAULT_ENABLED_VIEWS: CalendarView[] = ['month', 'week', 'day'];
export const ALL_CALENDAR_VIEWS: CalendarView[] = ['month', 'week', 'day', 'resource', 'agenda'];

const VALID_VIEWS = new Set<CalendarView>(ALL_CALENDAR_VIEWS);

export function resolveSidebarModules(
  sidebar?: boolean | CalendarSidebarModulesConfig
): ResolvedSidebarModules {
  if (!sidebar) {
    return {
      enabled: false,
      search: false,
      miniCalendar: false,
      calendars: false,
      assignees: false,
      width: 240,
    };
  }

  if (sidebar === true) {
    return {
      enabled: true,
      search: true,
      miniCalendar: true,
      calendars: true,
      assignees: true,
      width: 240,
    };
  }

  const search = Boolean(sidebar.search);
  const miniCalendar = Boolean(sidebar.miniCalendar);
  const calendars = Boolean(sidebar.calendars);
  const assignees = Boolean(sidebar.assignees);
  const enabled = search || miniCalendar || calendars || assignees;

  return {
    enabled,
    search,
    miniCalendar,
    calendars,
    assignees,
    width: sidebar.width && sidebar.width >= 180 ? sidebar.width : 240,
  };
}

export function resolveCalendarModules(
  modules?: CalendarModulesConfig
): ResolvedCalendarModules {
  const sidebar = resolveSidebarModules(modules?.sidebar);

  const rawViews = modules?.views ?? DEFAULT_ENABLED_VIEWS;
  const deduped: CalendarView[] = [];
  for (const v of rawViews) {
    if (VALID_VIEWS.has(v) && !deduped.includes(v)) {
      deduped.push(v);
    }
  }
  const views = deduped.length > 0 ? deduped : [...DEFAULT_ENABLED_VIEWS];

  return {
    toolbar: modules?.toolbar ?? true,
    views,
    sidebar,
  };
}

export function resolveActiveView(
  requestedView: CalendarView,
  enabledViews: CalendarView[]
): CalendarView {
  if (enabledViews.includes(requestedView)) {
    return requestedView;
  }
  return enabledViews[0] ?? 'week';
}

export function buildModulesCodeSnippet(modules?: CalendarModulesConfig): string | null {
  const resolved = resolveCalendarModules(modules);
  const parts: string[] = [];

  if (!resolved.toolbar) {
    parts.push('        toolbar: false,');
  }

  const isDefaultViews =
    resolved.views.length === DEFAULT_ENABLED_VIEWS.length &&
    resolved.views.every((v, idx) => v === DEFAULT_ENABLED_VIEWS[idx]);

  if (!isDefaultViews) {
    parts.push(`        views: [${resolved.views.map((v) => `'${v}'`).join(', ')}],`);
  }

  if (resolved.sidebar.enabled) {
    const allSidebarOn =
      resolved.sidebar.search &&
      resolved.sidebar.miniCalendar &&
      resolved.sidebar.calendars &&
      resolved.sidebar.assignees;

    if (allSidebarOn) {
      parts.push('        sidebar: true,');
    } else {
      const enabledKeys: string[] = [];
      if (resolved.sidebar.search) enabledKeys.push('search: true');
      if (resolved.sidebar.miniCalendar) enabledKeys.push('miniCalendar: true');
      if (resolved.sidebar.calendars) enabledKeys.push('calendars: true');
      if (resolved.sidebar.assignees) enabledKeys.push('assignees: true');
      parts.push(`        sidebar: { ${enabledKeys.join(', ')} },`);
    }
  }

  if (parts.length === 0) {
    return null;
  }

  return `      modules={{\n${parts.join('\n')}\n      }}`;
}
