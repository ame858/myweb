export interface CardTilt {
  rotateX: number;
  rotateY: number;
}

export interface StudyMoodPalette {
  id: string;
  isDark: boolean;
  sectionBg: string;
  auraColor: string;
  inkPrimary: string;
  inkSecondary: string;
  inkMuted: string;
  accent: string;
  hairline: string;
  previewShadow: string;
  previewBorder: string;
}

export const STUDY_MOOD_PALETTES: Record<string, StudyMoodPalette> = {
  '01': {
    id: '01',
    isDark: false,
    sectionBg: '#F4EAE2',
    auraColor: 'rgba(255, 198, 172, 0.52)',
    inkPrimary: '#3D2822',
    inkSecondary: '#664B43',
    inkMuted: '#7C6057',
    accent: '#D45263',
    hairline: 'rgba(74, 52, 46, 0.14)',
    previewShadow: '0 36px 84px -20px rgba(74, 46, 36, 0.30)',
    previewBorder: 'rgba(255, 250, 246, 0.72)',
  },
  '02': {
    id: '02',
    isDark: true,
    sectionBg: '#1B100D',
    auraColor: 'rgba(228, 107, 120, 0.22)',
    inkPrimary: '#FFF6F0',
    inkSecondary: '#D8C2B8',
    inkMuted: '#B2978D',
    accent: '#FF92A0',
    hairline: 'rgba(255, 242, 234, 0.14)',
    previewShadow: '0 40px 96px -18px rgba(0, 0, 0, 0.65)',
    previewBorder: 'rgba(255, 218, 206, 0.20)',
  },
  '03': {
    id: '03',
    isDark: false,
    sectionBg: '#FBECEB',
    auraColor: 'rgba(255, 168, 180, 0.48)',
    inkPrimary: '#442327',
    inkSecondary: '#6E454A',
    inkMuted: '#865A60',
    accent: '#D44258',
    hairline: 'rgba(110, 46, 56, 0.14)',
    previewShadow: '0 36px 84px -20px rgba(132, 48, 62, 0.24)',
    previewBorder: 'rgba(255, 250, 250, 0.78)',
  },
  '04': {
    id: '04',
    isDark: false,
    sectionBg: '#EDF4EA',
    auraColor: 'rgba(196, 228, 194, 0.56)',
    inkPrimary: '#2B3A2E',
    inkSecondary: '#4E6252',
    inkMuted: '#637867',
    accent: '#C95465',
    hairline: 'rgba(54, 78, 58, 0.14)',
    previewShadow: '0 34px 80px -22px rgba(46, 72, 50, 0.22)',
    previewBorder: 'rgba(255, 255, 252, 0.76)',
  },
};

export function getStudyMoodPalette(studyIndex: string): StudyMoodPalette {
  return STUDY_MOOD_PALETTES[studyIndex] ?? STUDY_MOOD_PALETTES['01'];
}

export interface InertialPreviewState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tiltZ: number;
  tiltY: number;
  tiltX: number;
}

export interface InertialPreviewBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

/**
 * Critically-damped inertial cursor-tracking solver for the floating cinema preview.
 * Smoothly glides toward the clamped target coordinate and produces subtle velocity-coupled tilt.
 */
export function stepInertialPreview(
  current: InertialPreviewState,
  targetX: number,
  targetY: number,
  bounds: InertialPreviewBounds,
  dtSec: number
): InertialPreviewState {
  const dt = clamp(dtSec, 0.001, 0.05);
  const clampedTx = clamp(targetX, bounds.minX, bounds.maxX);
  const clampedTy = clamp(targetY, bounds.minY, bounds.maxY);

  const followRate = 1 - Math.exp(-8.5 * dt);
  const nextX = current.x + (clampedTx - current.x) * followRate;
  const nextY = current.y + (clampedTy - current.y) * followRate;

  const instVx = (nextX - current.x) / dt;
  const instVy = (nextY - current.y) / dt;
  const velBlend = 1 - Math.exp(-12 * dt);
  const vx = current.vx + (instVx - current.vx) * velBlend;
  const vy = current.vy + (instVy - current.vy) * velBlend;

  // Subtle editorial tilt proportional to glide velocity
  const targetTiltZ = clamp(vx * 0.0042, -3.2, 3.2);
  const targetTiltY = clamp(vx * 0.0085, -6.0, 6.0);
  const targetTiltX = clamp(-vy * 0.0065, -4.5, 4.5);

  const tiltBlend = 1 - Math.exp(-10 * dt);
  return {
    x: nextX,
    y: nextY,
    vx,
    vy,
    tiltZ: Number((current.tiltZ + (targetTiltZ - current.tiltZ) * tiltBlend).toFixed(2)),
    tiltY: Number((current.tiltY + (targetTiltY - current.tiltY) * tiltBlend).toFixed(2)),
    tiltX: Number((current.tiltX + (targetTiltX - current.tiltX) * tiltBlend).toFixed(2)),
  };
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
