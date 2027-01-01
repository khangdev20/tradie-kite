export type FloatingPlacement = 'right' | 'left' | 'bottom' | 'top' | 'cursor';

export interface AnchorBox {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface ComputeFloatingPositionInput {
  /** Bounding box of the trigger element (for anchored popovers/dropdowns) */
  anchorRect?: AnchorBox | null;
  /** Pointer coordinates (for right-click context menus or fallback when no anchorRect) */
  cursor?: { clientX: number; clientY: number } | null;
  /** Measured width and height of the floating popup element */
  floatingSize: { width: number; height: number };
  /** Current viewport dimensions */
  viewport: { width: number; height: number };
  /** Gap in pixels between anchor and floating popup (default: 10) */
  offset?: number;
  /** Safe margin from viewport edges in pixels (default: 12) */
  viewportPadding?: number;
}

export interface ComputedFloatingPosition {
  top: number;
  left: number;
  maxHeight: number;
  placement: FloatingPlacement;
  flippedX: boolean;
  flippedY: boolean;
}

/**
 * Collision-aware positioning engine for popovers, dropdowns, and right-click context menus.
 * Automatically flips (right -> left, bottom -> top) and shifts/clamps within viewport bounds
 * so floating elements are never clipped by screen edges.
 */
export function computeFloatingPosition({
  anchorRect,
  cursor,
  floatingSize,
  viewport,
  offset = 10,
  viewportPadding = 12,
}: ComputeFloatingPositionInput): ComputedFloatingPosition {
  const pad = Math.max(4, viewportPadding);
  const maxHeight = Math.max(160, viewport.height - pad * 2);
  const effWidth = Math.min(floatingSize.width, Math.max(180, viewport.width - pad * 2));
  const effHeight = Math.min(floatingSize.height, maxHeight);

  const clampX = (x: number) =>
    Math.max(pad, Math.min(Math.max(pad, viewport.width - effWidth - pad), x));
  const clampY = (y: number) =>
    Math.max(pad, Math.min(Math.max(pad, viewport.height - effHeight - pad), y));

  // 1. Cursor-based positioning (Right-click Context Menu)
  if (!anchorRect && cursor) {
    let left = cursor.clientX;
    let top = cursor.clientY;
    let flippedX = false;
    let flippedY = false;

    // Flip horizontally to the left of the cursor if overflowing right edge
    if (left + effWidth + pad > viewport.width) {
      left = cursor.clientX - effWidth;
      flippedX = true;
    }

    // Flip vertically above the cursor if overflowing bottom edge
    if (top + effHeight + pad > viewport.height) {
      top = cursor.clientY - effHeight;
      flippedY = true;
    }

    return {
      top: Math.round(clampY(top)),
      left: Math.round(clampX(left)),
      maxHeight: Math.round(maxHeight),
      placement: 'cursor',
      flippedX,
      flippedY,
    };
  }

  // 2. Anchor-rect positioning (EventQuickPopover / Dropdown)
  if (anchorRect) {
    const spaceRight = viewport.width - anchorRect.right - offset - pad;
    const spaceLeft = anchorRect.left - offset - pad;
    const spaceBottom = viewport.height - anchorRect.bottom - offset - pad;
    const spaceTop = anchorRect.top - offset - pad;

    let placement: FloatingPlacement = 'right';
    let left = anchorRect.right + offset;
    let top = anchorRect.top;
    let flippedX = false;
    let flippedY = false;

    if (spaceRight >= effWidth) {
      // Fits cleanly on the right
      placement = 'right';
      left = anchorRect.right + offset;
    } else if (spaceLeft >= effWidth) {
      // Flip to the left of the event card
      placement = 'left';
      left = anchorRect.left - effWidth - offset;
      flippedX = true;
    } else {
      // Wide element (e.g. Agenda row or multi-day spanning bar) or narrow screen:
      // Place below or above the anchor and horizontally center/clamp near anchor
      const preferTop = spaceBottom < effHeight && spaceTop > spaceBottom;
      if (preferTop) {
        placement = 'top';
        top = anchorRect.top - effHeight - offset;
        flippedY = true;
      } else {
        placement = 'bottom';
        top = anchorRect.bottom + offset;
      }
      const anchorCenterX = anchorRect.left + anchorRect.width / 2;
      left = clampX(anchorCenterX - effWidth / 2);
    }

    // Vertical collision detection for side placements ('right' | 'left')
    if (placement === 'right' || placement === 'left') {
      if (top + effHeight + pad > viewport.height) {
        // First try aligning bottom of popover with bottom of anchor
        const bottomAlignedTop = anchorRect.bottom - effHeight;
        if (bottomAlignedTop >= pad && bottomAlignedTop + effHeight + pad <= viewport.height) {
          top = bottomAlignedTop;
        } else {
          top = viewport.height - effHeight - pad;
        }
        flippedY = true;
      }
    }

    return {
      top: Math.round(clampY(top)),
      left: Math.round(clampX(left)),
      maxHeight: Math.round(maxHeight),
      placement,
      flippedX,
      flippedY,
    };
  }

  // 3. Fallback: centered in viewport
  return {
    top: Math.round(clampY((viewport.height - effHeight) / 2)),
    left: Math.round(clampX((viewport.width - effWidth) / 2)),
    maxHeight: Math.round(maxHeight),
    placement: 'bottom',
    flippedX: false,
    flippedY: false,
  };
}
