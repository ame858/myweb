export type VitrineToyKind = 'jelly' | 'silk-loom' | 'macaron-synth' | 'type-elastic';

export interface OvenPreheatState {
  nudges: number;
  userNudged: boolean;
}

export interface JellyNode {
  angle: number;
  radiusOffset: number;
  velocity: number;
}

export const OVEN_MAX_TEMP_C = 220;

export function createJellyRing(nodeCount: number = 28): JellyNode[] {
  return Array.from({ length: nodeCount }, (_, idx) => ({
    angle: (idx / nodeCount) * Math.PI * 2,
    radiusOffset: 0,
    velocity: 0,
  }));
}

/**
 * Apply a smooth localized poke impulse to the jelly soft-body ring around a given polar angle.
 */
export function pokeJellyRing(
  nodes: JellyNode[],
  impactAngle: number,
  strength: number = -28
): void {
  for (let i = 0; i < nodes.length; i++) {
    let diff = nodes[i].angle - impactAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const falloff = Math.exp(-(diff * diff) / 0.42);
    nodes[i].velocity += strength * falloff;
  }
}

/**
 * Advance the coupled spring-damper ring by dt seconds.
 * Neighbors share tension so ripples propagate around the patisserie jelly dome and settle smoothly.
 */
export function stepJellyRing(nodes: JellyNode[], dt: number): void {
  const safeDt = Math.min(0.033, Math.max(0.001, dt));
  const n = nodes.length;
  if (n === 0) return;

  const stiffness = 148;
  const neighborCoupling = 74;
  const damping = 7.4;

  const forces = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const prev = nodes[(i - 1 + n) % n].radiusOffset;
    const curr = nodes[i].radiusOffset;
    const next = nodes[(i + 1) % n].radiusOffset;

    const springForce = -stiffness * curr;
    const coupleForce = neighborCoupling * (prev + next - 2 * curr);
    const dampForce = -damping * nodes[i].velocity;
    forces[i] = springForce + coupleForce + dampForce;
  }

  for (let i = 0; i < n; i++) {
    nodes[i].velocity += forces[i] * safeDt;
    nodes[i].radiusOffset += nodes[i].velocity * safeDt;
    // Clamp extremes so rapid pokes remain cute and bounded
    if (nodes[i].radiusOffset > 36) nodes[i].radiusOffset = 36;
    if (nodes[i].radiusOffset < -36) nodes[i].radiusOffset = -36;
  }
}

/**
 * Compute oven temperature from base temp + accumulated visitor pre-heat nudges.
 */
export function computeOvenTempC(baseTempC: number, nudges: number): number {
  const safeNudges = Math.max(0, Math.floor(nudges));
  return Math.min(OVEN_MAX_TEMP_C, baseTempC + safeNudges * 3);
}

/**
 * Increment a visitor's pre-heat nudge for an "In the Oven" vitrine item.
 */
export function applyOvenPreheatNudge(state: OvenPreheatState): OvenPreheatState {
  return {
    nudges: state.nudges + 1,
    userNudged: true,
  };
}

/**
 * Safe storage parser for persisted oven nudge counts.
 */
export function parseStoredPreheatMap(raw: string | null): Record<string, OvenPreheatState> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, OvenPreheatState> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        const rec = v as Record<string, unknown>;
        const nudges =
          typeof rec.nudges === 'number' && Number.isFinite(rec.nudges) && rec.nudges >= 0
            ? Math.floor(rec.nudges)
            : 0;
        out[k] = {
          nudges,
          userNudged: Boolean(rec.userNudged),
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}
