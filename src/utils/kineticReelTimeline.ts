export interface KineticReelSceneSpec {
  id: string;
  index: number;
  code: string;
  label: string;
  startSec: number;
  endSec: number;
  bgHex: string;
  fgHex: string;
  accentHex: string;
  secondaryHex: string;
  isLightBg: boolean;
}

export interface KineticReelState {
  loopTimeSec: number;
  loopProgress: number;
  scene: KineticReelSceneSpec;
  sceneIndex: number;
  sceneTimeSec: number;
  sceneProgress: number;
  /** 0..1 fast punchy entrance over first 22% of scene */
  enterT: number;
  /** 0..1 subtle hold drift across middle of scene */
  holdT: number;
  /** 0..1 crisp exit wipe over last 14% of scene */
  exitT: number;
  /** 120 BPM beat index inside current 2-second scene (0, 1, 2, 3) */
  beatInScene: number;
  /** 0..1 decay pulse peaking sharply on each 0.5s beat */
  beatPulse: number;
  /** formatted mm:ss.t timecode string */
  timecode: string;
}

export const REEL_BPM = 120;
export const REEL_BEAT_SEC = 60 / REEL_BPM; // 0.5s
export const REEL_SCENE_DURATION_SEC = 2.0; // 4 beats per scene

export const KINETIC_REEL_SCENES: readonly KineticReelSceneSpec[] = [
  {
    id: 'intro',
    index: 0,
    code: '01',
    label: 'HI, MYUNAME',
    startSec: 0,
    endSec: 2,
    bgHex: '#341F1A',
    fgHex: '#FFF8F3',
    accentHex: '#FF9AA2',
    secondaryHex: '#FFE8A3',
    isLightBg: false,
  },
  {
    id: 'honesty',
    index: 1,
    code: '02',
    label: 'REAL CRAFT',
    startSec: 2,
    endSec: 4,
    bgHex: '#FFF8F3',
    fgHex: '#3B2520',
    accentHex: '#E46B78',
    secondaryHex: '#876960',
    isLightBg: true,
  },
  {
    id: 'traits',
    index: 2,
    code: '03',
    label: 'CURIOUS & PLAYFUL',
    startSec: 4,
    endSec: 6,
    bgHex: '#D95D6B',
    fgHex: '#FFF8F3',
    accentHex: '#FFE8A3',
    secondaryHex: '#FFD5B8',
    isLightBg: false,
  },
  {
    id: 'triad',
    index: 3,
    code: '04',
    label: 'DESIGN × CODE × PLAY',
    startSec: 6,
    endSec: 8,
    bgHex: '#FFE8A3',
    fgHex: '#3B2520',
    accentHex: '#C94F5D',
    secondaryHex: '#7A5B52',
    isLightBg: true,
  },
  {
    id: 'making',
    index: 4,
    code: '05',
    label: 'ALWAYS MAKING',
    startSec: 8,
    endSec: 10,
    bgHex: '#2A1814',
    fgHex: '#FFE8D6',
    accentHex: '#FFB7B2',
    secondaryHex: '#FFE8A3',
    isLightBg: false,
  },
  {
    id: 'signoff',
    index: 5,
    code: '06',
    label: 'ATTITUDE',
    startSec: 10,
    endSec: 12,
    bgHex: '#F7B7B2',
    fgHex: '#341F1A',
    accentHex: '#FFF8F3',
    secondaryHex: '#7A4640',
    isLightBg: true,
  },
] as const;

export const REEL_DURATION_SEC = KINETIC_REEL_SCENES.length * REEL_SCENE_DURATION_SEC; // 12.0s

export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.min(1, Math.max(0, v));
}

export function easeOutExpo(t: number): number {
  const x = clamp01(t);
  return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

export function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function normalizeReelTime(timeSec: number): number {
  if (!Number.isFinite(timeSec)) return 0;
  const mod = timeSec % REEL_DURATION_SEC;
  return mod < 0 ? mod + REEL_DURATION_SEC : mod;
}

export function formatReelTimecode(loopTimeSec: number): string {
  const safe = normalizeReelTime(loopTimeSec);
  const wholeSec = Math.floor(safe);
  const tenths = Math.floor((safe - wholeSec) * 10);
  const secStr = String(wholeSec).padStart(2, '0');
  return `00:${secStr}.${tenths}`;
}

export function getSceneStartTime(sceneIndex: number): number {
  const count = KINETIC_REEL_SCENES.length;
  const normalizedIdx = ((Math.floor(sceneIndex) % count) + count) % count;
  return KINETIC_REEL_SCENES[normalizedIdx].startSec;
}

export function getKineticReelState(timeSec: number): KineticReelState {
  const loopTimeSec = normalizeReelTime(timeSec);
  const loopProgress = loopTimeSec / REEL_DURATION_SEC;

  const rawIdx = Math.floor(loopTimeSec / REEL_SCENE_DURATION_SEC);
  const sceneIndex = Math.min(KINETIC_REEL_SCENES.length - 1, Math.max(0, rawIdx));
  const scene = KINETIC_REEL_SCENES[sceneIndex];

  const sceneTimeSec = loopTimeSec - scene.startSec;
  const sceneDuration = Math.max(0.001, scene.endSec - scene.startSec);
  const sceneProgress = clamp01(sceneTimeSec / sceneDuration);

  const enterT = easeOutExpo(clamp01(sceneProgress / 0.24));
  const holdT = clamp01((sceneProgress - 0.2) / 0.66);
  const exitT = easeInOutCubic(clamp01((sceneProgress - 0.86) / 0.14));

  const beatFloat = sceneTimeSec / REEL_BEAT_SEC;
  const beatInScene = Math.min(3, Math.max(0, Math.floor(beatFloat)));
  const beatFrac = beatFloat - Math.floor(beatFloat);
  const beatPulse = Math.exp(-beatFrac * 6.5);

  return {
    loopTimeSec,
    loopProgress,
    scene,
    sceneIndex,
    sceneTimeSec,
    sceneProgress,
    enterT,
    holdT,
    exitT,
    beatInScene,
    beatPulse,
    timecode: formatReelTimecode(loopTimeSec),
  };
}
