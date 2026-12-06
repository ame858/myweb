import {
  ATTITUDE_REEL_FILM_SRC,
  CLOUD_PATISSERIE_FILM_SRC,
  CREME_BRULEE_FILM_SRC,
  GOLD_LEAF_FILM_SRC,
  MILLE_FEUILLE_FILM_SRC,
} from '../data/portfolioData';
import {
  ASTRONAUT_REVERSE_VIDEO_SRC,
  ASTRONAUT_SILENT_VIDEO_SRC,
  ASTRONAUT_VIDEO_SRC,
} from './astronautOdyssey';

export interface PreloadAssetSpec {
  readonly id: string;
  readonly label: string;
  readonly url: string;
  readonly fallbackUrl?: string;
  readonly optional?: boolean;
  readonly estimatedBytes: number;
}

export interface PreloadProgressSnapshot {
  /** Normalized overall download progress [0..1] */
  progress01: number;
  /** Integer display percentage [0..100] */
  percent: number;
  /** Number of assets finished (or skipped if optional/unavailable) */
  completedCount: number;
  /** Total assets in queue */
  totalCount: number;
  /** Total downloaded bytes across all videos */
  loadedBytes: number;
  /** Total expected bytes across all videos */
  totalBytes: number;
  /** Human-readable active asset label */
  activeLabel: string;
  /** True once all required videos are cached in RAM (or completed with fallback) */
  done: boolean;
}

export const PORTFOLIO_VIDEO_PRELOAD_LIST: readonly PreloadAssetSpec[] = [
  {
    id: 'cloud-patisserie',
    label: 'CLOUD PATISSERIE',
    url: CLOUD_PATISSERIE_FILM_SRC,
    estimatedBytes: 620_000,
  },
  {
    id: 'mille-feuille',
    label: 'MILLE-FEUILLE',
    url: MILLE_FEUILLE_FILM_SRC,
    estimatedBytes: 5_900_000,
  },
  {
    id: 'creme-brulee',
    label: 'CRÈME BRÛLÉE',
    url: CREME_BRULEE_FILM_SRC,
    estimatedBytes: 5_700_000,
  },
  {
    id: 'gold-leaf',
    label: 'GOLD LEAF',
    url: GOLD_LEAF_FILM_SRC,
    estimatedBytes: 4_300_000,
  },
  {
    id: 'attitude-reel',
    label: 'ATTITUDE REEL',
    url: ATTITUDE_REEL_FILM_SRC,
    estimatedBytes: 1_240_000,
  },
  {
    id: 'odyssey-fwd',
    label: 'SWEET ODYSSEY 60FPS',
    url: ASTRONAUT_SILENT_VIDEO_SRC,
    fallbackUrl: ASTRONAUT_VIDEO_SRC,
    estimatedBytes: 4_900_000,
  },
  {
    id: 'odyssey-rev',
    label: 'ODYSSEY REWIND 60FPS',
    url: ASTRONAUT_REVERSE_VIDEO_SRC,
    optional: true,
    estimatedBytes: 5_840_000,
  },
] as const;

const blobUrlBySource = new Map<string, string>();
let preloadRunPromise: Promise<void> | null = null;
let preloadCompleted = false;

/** Register a Blob URL in the shared session cache */
export function registerPreloadedBlob(sourceUrl: string, blobUrl: string): void {
  if (sourceUrl && blobUrl) {
    blobUrlBySource.set(sourceUrl, blobUrl);
  }
}

/** Return the in-memory Blob URL if cached, else null */
export function getPreloadedBlobUrl(sourceUrl: string | undefined): string | null {
  if (!sourceUrl) return null;
  return blobUrlBySource.get(sourceUrl) ?? null;
}

/** Return the cached in-memory Blob URL when available, otherwise the original source URL */
export function resolveMediaSrc(sourceUrl: string | undefined): string | undefined {
  if (!sourceUrl) return undefined;
  return blobUrlBySource.get(sourceUrl) ?? sourceUrl;
}

export function isPortfolioMediaPreloaded(): boolean {
  return preloadCompleted;
}

/**
 * Pure helper to compute smooth overall preload progress from per-asset byte counters.
 */
export function computePreloadProgress(
  items: ReadonlyArray<{ loaded: number; total: number; done: boolean }>,
  activeLabel: string
): PreloadProgressSnapshot {
  let loadedBytes = 0;
  let totalBytes = 0;
  let completedCount = 0;

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const safeTotal = Math.max(0, Number.isFinite(it.total) ? it.total : 0);
    const safeLoaded = Math.max(0, Math.min(safeTotal, Number.isFinite(it.loaded) ? it.loaded : 0));
    totalBytes += safeTotal;
    loadedBytes += safeLoaded;
    if (it.done) completedCount += 1;
  }

  const allDone = items.length === 0 || completedCount >= items.length;
  const rawProgress = allDone
    ? 1
    : totalBytes > 0
      ? Math.max(0, Math.min(0.995, loadedBytes / totalBytes))
      : 0;
  const percent = allDone ? 100 : Math.min(99, Math.round(rawProgress * 100));

  return {
    progress01: Number(rawProgress.toFixed(4)),
    percent,
    completedCount,
    totalCount: items.length,
    loadedBytes,
    totalBytes,
    activeLabel,
    done: allDone,
  };
}

async function streamFetchVideoBlob(
  url: string,
  onProgress: (loaded: number, total: number | null) => void,
  inactivityTimeoutMs: number
): Promise<string | null> {
  if (
    typeof window === 'undefined' ||
    typeof fetch !== 'function' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return null;
  }

  const existing = blobUrlBySource.get(url);
  if (existing) {
    return existing;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timerId = 0;
  const resetWatchdog = () => {
    if (timerId) window.clearTimeout(timerId);
    timerId = window.setTimeout(() => controller?.abort(), inactivityTimeoutMs);
  };
  resetWatchdog();

  try {
    const res = await fetch(url, {
      mode: 'same-origin',
      signal: controller?.signal,
    });
    resetWatchdog();
    if (!res.ok) return null;

    const ct = (res.headers.get('content-type') || '').toLowerCase();
    // Reject SPA HTML fallback (e.g. Vite dev server returning index.html for absent rev60.mp4)
    if (ct && !ct.includes('video') && !ct.includes('octet-stream')) {
      return null;
    }

    const contentLenRaw = res.headers.get('content-length');
    const contentLen = contentLenRaw ? Number.parseInt(contentLenRaw, 10) : NaN;
    const knownTotal = Number.isFinite(contentLen) && contentLen > 0 ? contentLen : null;

    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const chunks: BlobPart[] = [];
      let received = 0;

      while (true) {
        const { done, value } = await reader.read();
        resetWatchdog();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          onProgress(received, knownTotal);
        }
      }

      if (received < 64_000) return null;
      const blob = new Blob(chunks, { type: ct || 'video/mp4' });
      const blobUrl = URL.createObjectURL(blob);
      blobUrlBySource.set(url, blobUrl);
      onProgress(received, received);
      return blobUrl;
    }

    const blob = await res.blob();
    if (!blob || blob.size < 64_000) return null;
    const blobUrl = URL.createObjectURL(blob);
    blobUrlBySource.set(url, blobUrl);
    onProgress(blob.size, blob.size);
    return blobUrl;
  } catch {
    return null;
  } finally {
    if (timerId) window.clearTimeout(timerId);
  }
}

/**
 * Preload all portfolio videos into local browser RAM (Blob URLs) with real byte-level progress.
 * Uses concurrency=3 to saturate HTTP/1.1 cleanly without starving sockets.
 */
export function preloadAllPortfolioMedia(
  onUpdate?: (snapshot: PreloadProgressSnapshot) => void
): Promise<void> {
  if (preloadCompleted) {
    onUpdate?.({
      progress01: 1,
      percent: 100,
      completedCount: PORTFOLIO_VIDEO_PRELOAD_LIST.length,
      totalCount: PORTFOLIO_VIDEO_PRELOAD_LIST.length,
      loadedBytes: 1,
      totalBytes: 1,
      activeLabel: 'READY',
      done: true,
    });
    return Promise.resolve();
  }

  if (preloadRunPromise) {
    return preloadRunPromise;
  }

  const states = PORTFOLIO_VIDEO_PRELOAD_LIST.map((spec) => ({
    spec,
    loaded: 0,
    total: spec.estimatedBytes,
    done: false,
  }));

  let activeLabel = states[0]?.spec.label ?? 'ATELIER';
  let lastEmitMs = 0;

  const emit = (force: boolean = false) => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!force && now - lastEmitMs < 40) return;
    lastEmitMs = now;
    onUpdate?.(computePreloadProgress(states, activeLabel));
  };

  emit(true);

  const CONCURRENCY = 2;
  let nextIdx = 0;

  const processOne = async (idx: number) => {
    const item = states[idx];
    const { spec } = item;
    activeLabel = spec.label;
    emit(true);

    const onChunk = (loaded: number, total: number | null) => {
      item.loaded = loaded;
      if (total !== null && total > 0) {
        item.total = total;
      } else if (loaded > item.total) {
        item.total = loaded;
      }
      activeLabel = spec.label;
      emit(false);
    };

    // Inactivity stall watchdog (25s per chunk silence, NOT total wall-clock!) + 1 clean retry on transient network drop
    let blobUrl = await streamFetchVideoBlob(spec.url, onChunk, 25_000);
    if (!blobUrl && !spec.optional) {
      item.loaded = 0;
      blobUrl = await streamFetchVideoBlob(spec.url, onChunk, 25_000);
    }

    // Fallback URL (e.g. local dev where silent60 isn't generated -> load main hd5 file instead)
    if (!blobUrl && spec.fallbackUrl) {
      item.loaded = 0;
      blobUrl = await streamFetchVideoBlob(spec.fallbackUrl, onChunk, 25_000);
      if (blobUrl) {
        blobUrlBySource.set(spec.url, blobUrl);
      }
    }

    if (!blobUrl && spec.optional) {
      // Optional asset absent (e.g. rev60 in local dev) — drop its byte weight so progress reaches 100% accurately
      item.loaded = 0;
      item.total = 0;
    } else {
      item.loaded = item.total;
    }

    item.done = true;
    emit(true);
  };

  preloadRunPromise = (async () => {
    const workers = Array.from({ length: Math.min(CONCURRENCY, states.length) }, async () => {
      while (true) {
        const idx = nextIdx++;
        if (idx >= states.length) break;
        await processOne(idx);
      }
    });
    await Promise.all(workers);
    preloadCompleted = true;
    activeLabel = 'ATELIER READY';
    emit(true);
  })();

  return preloadRunPromise;
}
