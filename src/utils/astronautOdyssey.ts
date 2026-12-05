export const ASTRONAUT_VIDEO_SRC =
  '/assets/aistudio/Pudding_kitten_leaping_and_waving_d2e0f5e0_1080p_1b692499.mp4?v=hd4';

/** Scrub-optimized twin MP4 (RIFE 60fps, GOP=10, 0 B-frames, +faststart) for ultra-smooth forward/backward scroll seeking */
export const ASTRONAUT_SCRUB_VIDEO_SRC =
  '/assets/aistudio/pudding_kitten_odyssey_scrub.mp4?v=hd4';

/** Instant first-paint poster frame from t=0.35s (pudding kitten poised on giant strawberry macaron) */
export const ASTRONAUT_POSTER_SRC =
  '/assets/aistudio/pudding_kitten_odyssey_poster.jpg';

export const ASTRONAUT_DURATION_SEC = 14.92;

export interface AstronautAct {
  readonly id: 'approach' | 'pov' | 'greeting';
  readonly index: number;
  readonly code: string;
  readonly povTag: string;
  readonly label: string;
  readonly shortTab: string;
  readonly startSec: number;
  readonly endSec: number;
  readonly auraPrimary: string;
  readonly auraSecondary: string;
  readonly povDepthBoost: number;
}

export const ASTRONAUT_ACTS: readonly AstronautAct[] = [
  {
    id: 'approach',
    index: 0,
    code: '01',
    povTag: '3RD PERSON',
    label: 'CREAM RING LEAP',
    shortTab: '01 · LEAP',
    startSec: 0,
    endSec: 2.85,
    auraPrimary: 'rgba(255, 198, 178, 0.34)',
    auraSecondary: 'rgba(246, 224, 192, 0.28)',
    povDepthBoost: 1.0,
  },
  {
    id: 'pov',
    index: 1,
    code: '02',
    povTag: '3RD PERSON MULTIVERSE',
    label: 'CARAMEL & MILK REALM',
    shortTab: '02 · TUMBLE',
    startSec: 2.85,
    endSec: 11.45,
    auraPrimary: 'rgba(242, 138, 152, 0.32)',
    auraSecondary: 'rgba(182, 214, 172, 0.28)',
    povDepthBoost: 1.38,
  },
  {
    id: 'greeting',
    index: 2,
    code: '03',
    povTag: 'NOCTURNAL SPOTLIGHT',
    label: 'GOLD LEAF WAVE',
    shortTab: '03 · WAVE',
    startSec: 11.45,
    endSec: ASTRONAUT_DURATION_SEC,
    auraPrimary: 'rgba(244, 212, 160, 0.36)',
    auraSecondary: 'rgba(255, 184, 192, 0.28)',
    povDepthBoost: 1.05,
  },
] as const;

export interface AstronautPlaybackState {
  timeSec: number;
  progress01: number;
  act: AstronautAct;
  actProgress01: number;
  isFirstPerson: boolean;
}

export interface LusionTiltTarget {
  rotateXDeg: number;
  rotateYDeg: number;
  mediaShiftXPx: number;
  mediaShiftYPx: number;
  mediaScale: number;
}

export function normalizeOdysseyTime(
  timeSec: number,
  durationSec: number = ASTRONAUT_DURATION_SEC
): number {
  const safeDur = Number.isFinite(durationSec) && durationSec > 0.1 ? durationSec : ASTRONAUT_DURATION_SEC;
  if (!Number.isFinite(timeSec)) return 0;
  const mod = timeSec % safeDur;
  return mod < 0 ? mod + safeDur : mod;
}

export function getAstronautActAtTime(
  timeSec: number,
  durationSec: number = ASTRONAUT_DURATION_SEC
): AstronautPlaybackState {
  const safeDur = Number.isFinite(durationSec) && durationSec > 0.1 ? durationSec : ASTRONAUT_DURATION_SEC;
  const t = normalizeOdysseyTime(timeSec, safeDur);
  const scale = safeDur / ASTRONAUT_DURATION_SEC;

  let act = ASTRONAUT_ACTS[ASTRONAUT_ACTS.length - 1];
  for (const candidate of ASTRONAUT_ACTS) {
    if (t >= candidate.startSec * scale && t < candidate.endSec * scale) {
      act = candidate;
      break;
    }
  }

  const start = act.startSec * scale;
  const span = Math.max(0.05, (act.endSec - act.startSec) * scale);
  const actProgress01 = Math.max(0, Math.min(1, (t - start) / span));

  return {
    timeSec: t,
    progress01: Math.max(0, Math.min(1, t / safeDur)),
    act,
    actProgress01,
    isFirstPerson: act.id === 'pov',
  };
}

/**
 * Compute subtle Lusion spatial mouse parallax tilt for the docked 16:9 astronaut window.
 * Amplifies gently during Act 02 (1st-Person POV flight) so pointer drift feels like steering inside the visor.
 */
export function computeLusionCinemaTilt(
  pointerX01: number,
  pointerY01: number,
  hoverMix01: number,
  povDepthBoost: number = 1.0
): LusionTiltTarget {
  const px = Number.isFinite(pointerX01) ? Math.max(0, Math.min(1, pointerX01)) : 0.5;
  const py = Number.isFinite(pointerY01) ? Math.max(0, Math.min(1, pointerY01)) : 0.5;
  const hover = Number.isFinite(hoverMix01) ? Math.max(0, Math.min(1, hoverMix01)) : 0;
  const boost = Number.isFinite(povDepthBoost) ? Math.max(0.5, Math.min(2, povDepthBoost)) : 1;

  const nx = (px - 0.5) * 2;
  const ny = (py - 0.5) * 2;

  return {
    rotateYDeg: Number((nx * 2.1 * boost * hover).toFixed(3)),
    rotateXDeg: Number((-ny * 1.45 * boost * hover).toFixed(3)),
    mediaShiftXPx: Number((-nx * 10 * boost * hover).toFixed(2)),
    mediaShiftYPx: Number((-ny * 7 * boost * hover).toFixed(2)),
    mediaScale: Number((1 + (0.022 + 0.014 * (boost - 1)) * hover).toFixed(4)),
  };
}

export function formatOdysseyTimecode(timeSec: number): string {
  const safe = Number.isFinite(timeSec) ? Math.max(0, timeSec) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe - mins * 60;
  return `${String(mins).padStart(2, '0')}:${secs.toFixed(1).padStart(4, '0')}`;
}
