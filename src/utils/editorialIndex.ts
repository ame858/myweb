export interface CardTilt {
  rotateX: number;
  rotateY: number;
}

/**
 * Compute subtle vertical tracking offset (in px) so the right-side preview frame
 * gently glides alongside the currently hovered editorial index row without overflowing.
 */
export function computePreviewShiftY(
  activeIndex: number,
  totalItems: number,
  maxShiftPx: number = 44
): number {
  if (totalItems <= 1) return 0;
  const clampedIdx = Math.max(0, Math.min(totalItems - 1, activeIndex));
  const norm = clampedIdx / (totalItems - 1); // 0..1
  return (norm - 0.5) * 2 * maxShiftPx;
}

/**
 * Compute gentle bounded 3D hover tilt from normalized pointer coordinates (-1..1).
 */
export function computeCardTilt(
  normX: number,
  normY: number,
  maxDeg: number = 3.5
): CardTilt {
  const cx = Math.max(-1, Math.min(1, Number.isFinite(normX) ? normX : 0));
  const cy = Math.max(-1, Math.min(1, Number.isFinite(normY) ? normY : 0));
  return {
    rotateX: Number((-cy * maxDeg).toFixed(2)),
    rotateY: Number((cx * maxDeg).toFixed(2)),
  };
}

/**
 * Safe modulo index wrap for keyboard navigation across editorial studies.
 */
export function wrapIndex(current: number, delta: number, total: number): number {
  if (total <= 0) return 0;
  return (((current + delta) % total) + total) % total;
}
