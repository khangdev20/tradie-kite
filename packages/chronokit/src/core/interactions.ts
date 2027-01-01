import type {
  CalendarInteractionsConfig,
  ResolvedCalendarInteractions,
} from '../types';

export interface ResolveInteractionsInput {
  readOnly?: boolean;
  interactions?: CalendarInteractionsConfig;
  enableDragAndDrop?: boolean;
  enableResize?: boolean;
  enableSlotSelection?: boolean;
  enableEventClick?: boolean;
}

/**
 * Resolves effective interaction capabilities from `readOnly`, structured `interactions`,
 * and shorthand `enable*` props.
 *
 * Precedence:
 * 1. `readOnly: true` unconditionally locks mutation interactions (`dragAndDrop`, `resize`, `slotSelection`).
 * 2. `eventClick` remains configurable in view-only mode (defaults to `true` for detail inspection).
 * 3. `navigation` defaults to `true`; setting `false` locks user toolbar navigation while programmatic ref API remains active.
 */
export function resolveCalendarInteractions(
  input: ResolveInteractionsInput = {}
): ResolvedCalendarInteractions {
  const readOnly = Boolean(input.readOnly);
  const cfg = input.interactions;

  const rawDragAndDrop = cfg?.dragAndDrop ?? input.enableDragAndDrop ?? true;
  const rawResize = cfg?.resize ?? input.enableResize ?? true;
  const rawSlotSelection = cfg?.slotSelection ?? input.enableSlotSelection ?? true;
  const eventClick = cfg?.eventClick ?? input.enableEventClick ?? true;
  const navigation = cfg?.navigation ?? true;

  return {
    readOnly,
    dragAndDrop: readOnly ? false : rawDragAndDrop,
    resize: readOnly ? false : rawResize,
    slotSelection: readOnly ? false : rawSlotSelection,
    eventClick,
    navigation,
  };
}

/**
 * Generates clean, minimal TSX props snippet for interaction / view-only configuration.
 */
export function buildInteractionsCodeSnippet(
  resolved: ResolvedCalendarInteractions,
  indent = '      '
): string {
  const lines: string[] = [];

  if (resolved.readOnly) {
    lines.push(`${indent}readOnly`);
    if (!resolved.eventClick) {
      lines.push(`${indent}enableEventClick={false}`);
    }
    if (!resolved.navigation) {
      lines.push(`${indent}interactions={{ navigation: false }}`);
    }
    return lines.join('\n');
  }

  lines.push(`${indent}enableDragAndDrop={${resolved.dragAndDrop}}`);
  lines.push(`${indent}enableResize={${resolved.resize}}`);
  if (!resolved.slotSelection) {
    lines.push(`${indent}enableSlotSelection={false}`);
  }
  if (!resolved.eventClick) {
    lines.push(`${indent}enableEventClick={false}`);
  }
  if (!resolved.navigation) {
    lines.push(`${indent}interactions={{ navigation: false }}`);
  }

  return lines.join('\n');
}
