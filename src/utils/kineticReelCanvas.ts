import {
  KINETIC_REEL_SCENES,
  KineticReelState,
  clamp01,
  easeInOutCubic,
  easeOutBack,
  easeOutExpo,
  getKineticReelState,
} from './kineticReelTimeline';

const DISPLAY_FONT = 'Fraunces, Georgia, serif';
const BODY_FONT = '"Plus Jakarta Sans", "Noto Sans SC", system-ui, sans-serif';
const MONO_FONT = '"DM Mono", ui-monospace, monospace';

export const REEL_LANDSCAPE_SIZE = { width: 1280, height: 720 } as const;
export const REEL_PORTRAIT_SIZE = { width: 720, height: 1120 } as const;

export function getReelCanvasDimensions(isPortrait: boolean): { width: number; height: number } {
  return isPortrait ? { ...REEL_PORTRAIT_SIZE } : { ...REEL_LANDSCAPE_SIZE };
}

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  buildFont: (sizePx: number) => string,
  idealPx: number,
  maxWidthPx: number
): number {
  let size = Math.max(12, Math.round(idealPx));
  ctx.save();
  ctx.font = buildFont(size);
  const measured = ctx.measureText(text).width;
  ctx.restore();
  if (measured > maxWidthPx && measured > 1) {
    size = Math.max(12, Math.floor(size * (maxWidthPx / measured)));
  }
  return size;
}

let sharedEpochMs: number | null = null;
let sharedScrubSec: number | null = null;
let cachedGrainPattern: CanvasPattern | null = null;
let cachedGrainCtx: CanvasRenderingContext2D | null = null;

/**
 * Shared monotonic reel clock so Zone 2 mini-screen, Zone 3 WebGL liquid cinema,
 * and reduced-motion fallbacks stay locked to the exact same millisecond frame.
 */
export function getSharedReelTimeSec(nowMs: number = performance.now()): number {
  if (sharedScrubSec !== null) {
    return sharedScrubSec;
  }
  if (sharedEpochMs === null) {
    sharedEpochMs = nowMs;
  }
  return Math.max(0, (nowMs - sharedEpochMs) / 1000);
}

/**
 * Temporarily pin the shared kinetic reel to a scrubbed timestamp (e.g. while dragging Zone 3).
 */
export function setSharedReelScrubTime(timeSec: number): void {
  if (!Number.isFinite(timeSec)) return;
  const wrapped = ((timeSec % 12) + 12) % 12;
  sharedScrubSec = wrapped;
}

/**
 * Resume live playback seamlessly from the scrubbed timestamp.
 */
export function releaseSharedReelScrub(nowMs: number = performance.now()): void {
  if (sharedScrubSec === null) return;
  sharedEpochMs = nowMs - sharedScrubSec * 1000;
  sharedScrubSec = null;
}

function getGrainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (cachedGrainCtx === ctx && cachedGrainPattern) {
    return cachedGrainPattern;
  }
  if (typeof document === 'undefined') return null;

  const tile = document.createElement('canvas');
  tile.width = 96;
  tile.height = 96;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  const img = tctx.createImageData(tile.width, tile.height);
  const data = img.data;
  let seed = 1337;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const v = (seed & 255);
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }
  tctx.putImageData(img, 0, 0);
  cachedGrainCtx = ctx;
  cachedGrainPattern = ctx.createPattern(tile, 'repeat');
  return cachedGrainPattern;
}

function drawMaskedLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  color: string,
  revealT: number,
  fontSizePx: number,
  align: CanvasTextAlign = 'center',
  offsetShadowColor?: string
) {
  const t = clamp01(revealT);
  if (t <= 0.005) return;

  ctx.save();
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';

  const clipH = fontSizePx * 1.38;
  ctx.beginPath();
  ctx.rect(0, y - clipH * 0.56, ctx.canvas.width, clipH);
  ctx.clip();

  const slideY = (1 - easeOutExpo(t)) * fontSizePx * 0.92;
  ctx.globalAlpha = clamp01(t * 2.2);

  if (offsetShadowColor) {
    ctx.fillStyle = offsetShadowColor;
    ctx.fillText(text, x + fontSizePx * 0.032, y + slideY + fontSizePx * 0.042);
  }

  ctx.fillStyle = color;
  ctx.fillText(text, x, y + slideY);
  ctx.restore();
}

function drawScene01Intro(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  st: KineticReelState
) {
  const { scene, sceneProgress, beatPulse } = st;
  const isPortrait = h > w;
  const cx = w * 0.5;
  const cy = isPortrait ? h * 0.47 : h * 0.455;

  // Warm rose-apricot spotlight behind the focal wordmark
  const rad = ctx.createRadialGradient(
    cx + Math.sin(sceneProgress * Math.PI) * w * 0.04,
    cy,
    Math.min(w, h) * 0.05,
    cx,
    cy,
    isPortrait ? w * 0.72 : w * 0.52
  );
  rad.addColorStop(0, 'rgba(255, 154, 162, 0.24)');
  rad.addColorStop(0.55, 'rgba(255, 213, 184, 0.09)');
  rad.addColorStop(1, 'rgba(52, 31, 26, 0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  if (isPortrait) {
    // Delicate vertical magazine framing lines for mobile poster presence
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 232, 163, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(w * 0.075, h * 0.135, w * 0.85, h * 0.73);
    ctx.restore();
  }

  // Beat 0: "Hi, I'm" italic rose serif
  const line1T = clamp01(sceneProgress / 0.22);
  const f1 = isPortrait ? Math.round(w * 0.115) : Math.round(h * 0.095);
  drawMaskedLine(
    ctx,
    "Hi, I'm",
    cx,
    cy - (isPortrait ? h * 0.135 : h * 0.145),
    `italic 600 ${f1}px ${DISPLAY_FONT}`,
    scene.accentHex,
    line1T,
    f1
  );

  // Beat 0.4 -> 1.0: Giant "MYUNAME." with elastic punch
  const line2T = clamp01((sceneProgress - 0.1) / 0.26);
  const scalePop = 0.92 + 0.08 * easeOutBack(line2T) + beatPulse * 0.012;
  const f2 = isPortrait
    ? fitFontSize(ctx, 'MYUNAME.', (s) => `700 ${s}px ${DISPLAY_FONT}`, w * 0.185, w * 0.82)
    : Math.round(h * 0.215);
  ctx.save();
  ctx.translate(cx, cy + (isPortrait ? h * 0.01 : h * 0.025));
  ctx.scale(scalePop, scalePop);
  ctx.font = `700 ${f2}px ${DISPLAY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = clamp01(line2T * 2.4);
  ctx.fillStyle = 'rgba(228, 107, 120, 0.34)';
  ctx.fillText('MYUNAME.', f2 * 0.026, f2 * 0.032);
  ctx.fillStyle = scene.fgHex;
  ctx.fillText('MYUNAME.', 0, 0);
  ctx.restore();

  // Animated butter-gold editorial rule sweeping outward on beat 2
  const ruleT = easeOutExpo(clamp01((sceneProgress - 0.36) / 0.26));
  const ruleHalfW = (isPortrait ? w * 0.3 : w * 0.23) * ruleT;
  if (ruleHalfW > 1) {
    ctx.save();
    ctx.strokeStyle = scene.secondaryHex;
    ctx.lineWidth = Math.max(2, h * 0.0045);
    ctx.beginPath();
    ctx.moveTo(cx - ruleHalfW, cy + (isPortrait ? h * 0.115 : h * 0.16));
    ctx.lineTo(cx + ruleHalfW, cy + (isPortrait ? h * 0.115 : h * 0.16));
    ctx.stroke();
    ctx.restore();
  }

  if (isPortrait) {
    const tagT = clamp01((sceneProgress - 0.44) / 0.24);
    const fTag = Math.round(w * 0.033);
    drawMaskedLine(
      ctx,
      'CREATIVE DEVELOPER · 2026',
      cx,
      cy + h * 0.175,
      `600 ${fTag}px ${MONO_FONT}`,
      scene.secondaryHex,
      tagT,
      fTag
    );
  }
}

function drawScene02Honesty(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  st: KineticReelState
) {
  const { scene, sceneProgress } = st;
  const isPortrait = h > w;
  const cx = w * 0.5;
  const cy = isPortrait ? h * 0.48 : h * 0.455;

  // Subtle cream grid accent lines for Swiss editorial structure
  ctx.save();
  ctx.strokeStyle = 'rgba(74, 52, 46, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(w * 0.08, h * (isPortrait ? 0.16 : 0.2));
  ctx.lineTo(w * 0.92, h * (isPortrait ? 0.16 : 0.2));
  ctx.moveTo(w * 0.08, h * (isPortrait ? 0.84 : 0.78));
  ctx.lineTo(w * 0.92, h * (isPortrait ? 0.84 : 0.78));
  ctx.stroke();
  ctx.restore();

  const topT = clamp01(sceneProgress / 0.2);
  const strikeT = easeInOutCubic(clamp01((sceneProgress - 0.24) / 0.2));
  const craftT = clamp01((sceneProgress - 0.36) / 0.26);

  if (isPortrait) {
    // Stacked poster layout: NO BIG / PORTFOLIO + sweeping diagonal rose strikethrough + Just / Real Craft.
    const fTop = fitFontSize(ctx, 'PORTFOLIO', (s) => `700 ${s}px ${DISPLAY_FONT}`, w * 0.135, w * 0.8);
    const topY1 = cy - h * 0.185;
    const topY2 = cy - h * 0.105;

    ctx.save();
    ctx.font = `700 ${fTop}px ${DISPLAY_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const topAlpha = clamp01(topT * 2.5) * (1 - strikeT * 0.52);
    ctx.globalAlpha = topAlpha;
    ctx.fillStyle = scene.fgHex;
    const slideY = (1 - easeOutExpo(topT)) * fTop * 0.65;
    ctx.fillText('NO BIG', cx, topY1 + slideY);
    ctx.fillText('PORTFOLIO', cx, topY2 + slideY);

    if (strikeT > 0.005) {
      const textW = ctx.measureText('PORTFOLIO').width;
      const pad = w * 0.04;
      const xStart = cx - textW * 0.5 - pad;
      const xEnd = xStart + (textW + pad * 2) * strikeT;
      const yStart = topY2 + fTop * 0.12;
      const yEnd = yStart + (topY1 - fTop * 0.18 - yStart) * strikeT;
      ctx.globalAlpha = 1;
      ctx.strokeStyle = scene.accentHex;
      ctx.lineWidth = Math.max(6, w * 0.016);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(xStart, yStart);
      ctx.lineTo(xEnd, yEnd);
      ctx.stroke();
    }
    ctx.restore();

    if (craftT > 0.005) {
      const fCraft = fitFontSize(
        ctx,
        'Real Craft.',
        (s) => `italic 700 ${s}px ${DISPLAY_FONT}`,
        w * 0.195,
        w * 0.84
      );
      const craftScale = 0.88 + 0.12 * easeOutBack(craftT);
      ctx.save();
      ctx.translate(cx, cy + h * 0.095);
      ctx.scale(craftScale, craftScale);
      ctx.globalAlpha = clamp01(craftT * 2.5);
      ctx.font = `italic 700 ${fCraft}px ${DISPLAY_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = scene.accentHex;
      ctx.fillText('Just', 0, -fCraft * 0.54);
      ctx.fillText('Real Craft.', 0, fCraft * 0.54);
      ctx.restore();
    }
    return;
  }

  // Beat 0: "NO BIG PORTFOLIO"
  const fTop = Math.round(h * 0.108);
  const topY = cy - h * 0.125;

  ctx.save();
  ctx.font = `700 ${fTop}px ${DISPLAY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const topAlpha = clamp01(topT * 2.5) * (1 - strikeT * 0.52);
  ctx.globalAlpha = topAlpha;
  ctx.fillStyle = scene.fgHex;
  const slideY = (1 - easeOutExpo(topT)) * fTop * 0.65;
  ctx.fillText('NO BIG PORTFOLIO', cx, topY + slideY);

  // Expressive strawberry strikethrough sweep across "NO BIG PORTFOLIO"
  if (strikeT > 0.005) {
    const textW = ctx.measureText('NO BIG PORTFOLIO').width;
    const pad = w * 0.025;
    const xStart = cx - textW * 0.5 - pad;
    const xEnd = xStart + (textW + pad * 2) * strikeT;
    ctx.globalAlpha = 1;
    ctx.strokeStyle = scene.accentHex;
    ctx.lineWidth = Math.max(5, h * 0.013);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(xStart, topY + h * 0.008);
    ctx.lineTo(xEnd, topY - h * 0.012);
    ctx.stroke();
  }
  ctx.restore();

  // Beat 2: Giant italic rose "Just Real Craft."
  const fCraft = Math.round(h * 0.175);
  const craftScale = 0.88 + 0.12 * easeOutBack(craftT);
  if (craftT > 0.005) {
    ctx.save();
    ctx.translate(cx, cy + h * 0.075);
    ctx.scale(craftScale, craftScale);
    ctx.globalAlpha = clamp01(craftT * 2.5);
    ctx.font = `italic 700 ${fCraft}px ${DISPLAY_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = scene.accentHex;
    ctx.fillText('Just Real Craft.', 0, 0);
    ctx.restore();
  }
}

function drawScene03Traits(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  st: KineticReelState
) {
  const { scene, sceneProgress, beatPulse } = st;
  const isPortrait = h > w;
  const cx = w * 0.5;
  const cy = isPortrait ? h * 0.47 : h * 0.44;

  // Pulsing geometric concentric rings (patisserie ribbon motif)
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 248, 243, 0.18)';
  ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.0038);
  const rBase = Math.min(w, h) * ((isPortrait ? 0.38 : 0.31) + beatPulse * 0.025);
  ctx.beginPath();
  ctx.arc(cx, cy, rBase, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 232, 163, 0.26)';
  ctx.setLineDash([12, 14]);
  ctx.beginPath();
  ctx.arc(cx, cy, rBase * 1.18, sceneProgress * Math.PI, sceneProgress * Math.PI + Math.PI * 1.45);
  ctx.stroke();
  ctx.restore();

  // Rapid 3-beat kinetic word snap: CURIOUS -> PLAYFUL -> OBSESSED
  const words = [
    { text: 'CURIOUS.', italic: false, color: scene.fgHex },
    { text: 'PLAYFUL.', italic: true, color: scene.accentHex },
    { text: 'OBSESSED.', italic: false, color: scene.fgHex },
  ];

  const activeWordIdx = sceneProgress < 0.30 ? 0 : sceneProgress < 0.60 ? 1 : 2;
  const wordStart = activeWordIdx === 0 ? 0 : activeWordIdx === 1 ? 0.30 : 0.60;
  const localT = clamp01((sceneProgress - wordStart) / 0.18);
  const current = words[activeWordIdx];

  const fBig = isPortrait
    ? fitFontSize(
        ctx,
        current.text,
        (s) => `${current.italic ? 'italic ' : ''}700 ${s}px ${DISPLAY_FONT}`,
        w * 0.185,
        w * 0.84
      )
    : Math.round(h * 0.205);
  const popScale = 0.86 + 0.14 * easeOutBack(localT);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(popScale, popScale);
  ctx.font = `${current.italic ? 'italic ' : ''}700 ${fBig}px ${DISPLAY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(52, 31, 26, 0.26)';
  ctx.fillText(current.text, fBig * 0.024, fBig * 0.032);
  ctx.fillStyle = current.color;
  ctx.fillText(current.text, 0, 0);
  ctx.restore();

  // Three clean rectangular chapter indicators below the word
  const barW = isPortrait ? w * 0.12 : w * 0.055;
  const barH = Math.max(4, h * 0.0065);
  const gap = isPortrait ? w * 0.035 : w * 0.018;
  const totalBarW = barW * 3 + gap * 2;
  const startX = cx - totalBarW * 0.5;
  const barY = cy + (isPortrait ? h * 0.135 : h * 0.16);

  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i === activeWordIdx ? scene.accentHex : 'rgba(255, 248, 243, 0.34)';
    ctx.fillRect(startX + i * (barW + gap), barY, barW, barH);
  }
}

function drawScene04Triad(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  st: KineticReelState
) {
  const { scene, sceneProgress, beatPulse } = st;
  const isPortrait = h > w;
  const cx = w * 0.5;

  const items = [
    { label: 'DESIGN', start: 0.0 },
    { label: 'CODE', start: 0.22 },
    { label: 'PLAY', start: 0.44 },
  ];

  if (isPortrait) {
    // Monumental vertical Swiss poster stack: DESIGN / × / CODE / × / PLAY
    const fWord = fitFontSize(ctx, 'DESIGN', (s) => `700 ${s}px ${DISPLAY_FONT}`, w * 0.175, w * 0.8);
    const fCross = Math.round(w * 0.11);
    const stackCenterY = h * 0.415;
    const rowStep = h * 0.155;

    items.forEach((item, idx) => {
      const t = clamp01((sceneProgress - item.start) / 0.18);
      if (t <= 0.005) return;
      const y = stackCenterY + (idx - 1) * rowStep;
      const sc = 0.85 + 0.15 * easeOutBack(t);

      ctx.save();
      ctx.translate(cx, y);
      ctx.scale(sc, sc);
      ctx.globalAlpha = clamp01(t * 2.2);
      ctx.font = `700 ${fWord}px ${DISPLAY_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = scene.fgHex;
      ctx.fillText(item.label, 0, 0);
      ctx.restore();

      if (idx < 2) {
        const crossT = clamp01((sceneProgress - (item.start + 0.14)) / 0.16);
        if (crossT > 0.005) {
          const crossY = y + rowStep * 0.5;
          ctx.save();
          ctx.translate(cx, crossY);
          ctx.rotate((1 - easeOutExpo(crossT)) * Math.PI * 0.5 + beatPulse * 0.08);
          ctx.globalAlpha = crossT;
          ctx.font = `600 ${fCross}px ${DISPLAY_FONT}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = scene.accentHex;
          ctx.fillText('×', 0, 0);
          ctx.restore();
        }
      }
    });

    const divT = easeOutExpo(clamp01((sceneProgress - 0.48) / 0.24));
    if (divT > 0.01) {
      const halfW = w * 0.36 * divT;
      ctx.save();
      ctx.strokeStyle = 'rgba(59, 37, 32, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - halfW, h * 0.675);
      ctx.lineTo(cx + halfW, h * 0.675);
      ctx.stroke();
      ctx.restore();
    }

    const lineT = clamp01((sceneProgress - 0.52) / 0.24);
    const fLine = fitFontSize(
      ctx,
      'Make small things',
      (s) => `italic 600 ${s}px ${DISPLAY_FONT}`,
      w * 0.095,
      w * 0.84
    );
    drawMaskedLine(
      ctx,
      'Make small things',
      cx,
      h * 0.745,
      `italic 600 ${fLine}px ${DISPLAY_FONT}`,
      scene.accentHex,
      lineT,
      fLine
    );
    drawMaskedLine(
      ctx,
      'feel alive.',
      cx,
      h * 0.745 + fLine * 1.18,
      `italic 600 ${fLine}px ${DISPLAY_FONT}`,
      scene.accentHex,
      clamp01((sceneProgress - 0.58) / 0.24),
      fLine
    );
    return;
  }

  const rowY = h * 0.395;
  const colSpacing = w * 0.275;
  const fWord = Math.round(h * 0.118);
  const fCross = Math.round(h * 0.088);

  items.forEach((item, idx) => {
    const t = clamp01((sceneProgress - item.start) / 0.18);
    if (t <= 0.005) return;
    const x = cx + (idx - 1) * colSpacing;
    const sc = 0.85 + 0.15 * easeOutBack(t);

    ctx.save();
    ctx.translate(x, rowY);
    ctx.scale(sc, sc);
    ctx.globalAlpha = clamp01(t * 2.2);
    ctx.font = `700 ${fWord}px ${DISPLAY_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = scene.fgHex;
    ctx.fillText(item.label, 0, 0);
    ctx.restore();

    // Draw rose multiplication cross between columns
    if (idx < 2) {
      const crossT = clamp01((sceneProgress - (item.start + 0.14)) / 0.16);
      if (crossT > 0.005) {
        const crossX = x + colSpacing * 0.5;
        ctx.save();
        ctx.translate(crossX, rowY);
        ctx.rotate((1 - easeOutExpo(crossT)) * Math.PI * 0.5 + beatPulse * 0.08);
        ctx.globalAlpha = crossT;
        ctx.font = `600 ${fCross}px ${DISPLAY_FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = scene.accentHex;
        ctx.fillText('×', 0, 0);
        ctx.restore();
      }
    }
  });

  // Clean horizontal editorial divider
  const divT = easeOutExpo(clamp01((sceneProgress - 0.48) / 0.24));
  if (divT > 0.01) {
    const halfW = w * 0.38 * divT;
    ctx.save();
    ctx.strokeStyle = 'rgba(59, 37, 32, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - halfW, h * 0.515);
    ctx.lineTo(cx + halfW, h * 0.515);
    ctx.stroke();
    ctx.restore();
  }

  // Editorial italic manifesto line
  const lineT = clamp01((sceneProgress - 0.52) / 0.24);
  const fLine = Math.round(h * 0.092);
  drawMaskedLine(
    ctx,
    'Make small things feel alive.',
    cx,
    h * 0.615,
    `italic 600 ${fLine}px ${DISPLAY_FONT}`,
    scene.accentHex,
    lineT,
    fLine
  );
}

function drawScene05Making(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  st: KineticReelState
) {
  const { scene, sceneProgress, beatPulse } = st;
  const isPortrait = h > w;
  const cx = w * 0.5;
  const cy = isPortrait ? h * 0.485 : h * 0.45;

  // Soft patisserie accent geometry orbiting gently left & right
  ctx.save();
  const orbitShift = Math.sin(sceneProgress * Math.PI) * h * 0.03;
  // Left butter disc
  ctx.fillStyle = scene.secondaryHex;
  ctx.beginPath();
  ctx.arc(
    w * (isPortrait ? 0.16 : 0.12),
    cy - h * (isPortrait ? 0.28 : 0.14) + orbitShift,
    Math.min(w, h) * (0.036 + beatPulse * 0.005),
    0,
    Math.PI * 2
  );
  ctx.fill();

  // Right blush diamond
  ctx.save();
  ctx.translate(w * (isPortrait ? 0.84 : 0.88), cy + h * (isPortrait ? 0.26 : 0.11) - orbitShift);
  ctx.rotate(Math.PI * 0.25 + sceneProgress * 0.7);
  const dSize = Math.min(w, h) * (0.048 + beatPulse * 0.006);
  ctx.fillStyle = scene.accentHex;
  ctx.fillRect(-dSize * 0.5, -dSize * 0.5, dSize, dSize);
  ctx.restore();
  ctx.restore();

  if (isPortrait) {
    // 4-line sculptural alternating upright + italic vertical poster lockup
    const fMain = fitFontSize(
      ctx,
      'EXPLORING,',
      (s) => `italic 600 ${s}px ${DISPLAY_FONT}`,
      w * 0.155,
      w * 0.84
    );
    const step = fMain * 1.18;
    const t1 = clamp01(sceneProgress / 0.2);
    const t2 = clamp01((sceneProgress - 0.12) / 0.22);
    const t3 = clamp01((sceneProgress - 0.26) / 0.22);
    const t4 = clamp01((sceneProgress - 0.38) / 0.22);

    drawMaskedLine(ctx, 'STILL', cx, cy - step * 1.5, `700 ${fMain}px ${DISPLAY_FONT}`, scene.fgHex, t1, fMain);
    drawMaskedLine(ctx, 'EXPLORING,', cx, cy - step * 0.5, `italic 600 ${fMain}px ${DISPLAY_FONT}`, scene.accentHex, t2, fMain);
    drawMaskedLine(ctx, 'ALWAYS', cx, cy + step * 0.5, `700 ${fMain}px ${DISPLAY_FONT}`, scene.fgHex, t3, fMain);
    drawMaskedLine(ctx, 'MAKING.', cx, cy + step * 1.5, `italic 600 ${fMain}px ${DISPLAY_FONT}`, scene.secondaryHex, t4, fMain);
    return;
  }

  // Two-line alternating upright + italic kinetic lockup
  const fMain = Math.round(h * 0.145);
  const t1 = clamp01(sceneProgress / 0.24);
  const t2 = clamp01((sceneProgress - 0.28) / 0.24);

  // Row 1: "STILL EXPLORING,"
  const drawMixedRow = (
    leftWord: string,
    rightWord: string,
    y: number,
    revealT: number,
    leftColor: string,
    rightColor: string
  ) => {
    const t = clamp01(revealT);
    if (t <= 0.005) return;
    ctx.save();
    const clipH = fMain * 1.38;
    ctx.beginPath();
    ctx.rect(0, y - clipH * 0.54, w, clipH);
    ctx.clip();

    const slide = (1 - easeOutExpo(t)) * fMain * 0.9;
    ctx.globalAlpha = clamp01(t * 2.4);
    ctx.textBaseline = 'middle';

    ctx.font = `700 ${fMain}px ${DISPLAY_FONT}`;
    const wLeft = ctx.measureText(leftWord + ' ').width;
    ctx.font = `italic 600 ${fMain}px ${DISPLAY_FONT}`;
    const wRight = ctx.measureText(rightWord).width;
    const startX = cx - (wLeft + wRight) * 0.5;

    ctx.textAlign = 'left';
    ctx.font = `700 ${fMain}px ${DISPLAY_FONT}`;
    ctx.fillStyle = leftColor;
    ctx.fillText(leftWord, startX, y + slide);

    ctx.font = `italic 600 ${fMain}px ${DISPLAY_FONT}`;
    ctx.fillStyle = rightColor;
    ctx.fillText(rightWord, startX + wLeft, y + slide);
    ctx.restore();
  };

  drawMixedRow('STILL', 'EXPLORING,', cy - h * 0.095, t1, scene.fgHex, scene.accentHex);
  drawMixedRow('ALWAYS', 'MAKING.', cy + h * 0.09, t2, scene.fgHex, scene.secondaryHex);
}

function drawScene06Signoff(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  st: KineticReelState
) {
  const { scene, sceneProgress, beatPulse } = st;
  const isPortrait = h > w;
  const cx = w * 0.5;
  const cy = isPortrait ? h * 0.48 : h * 0.455;

  // Soft cream inner editorial frame pulsing gently on the beat
  const insetX = w * ((isPortrait ? 0.075 : 0.068) - beatPulse * 0.003);
  const insetY = h * ((isPortrait ? 0.115 : 0.145) - beatPulse * 0.004);
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 248, 243, 0.65)';
  ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.004);
  ctx.strokeRect(
    insetX,
    insetY,
    w - insetX * 2,
    h - insetY * 2 - (isPortrait ? h * 0.02 : h * 0.06)
  );
  ctx.restore();

  const fTop = isPortrait
    ? fitFontSize(ctx, 'DESIGN WITH', (s) => `700 ${s}px ${DISPLAY_FONT}`, w * 0.115, w * 0.74)
    : Math.round(h * 0.11);
  const fBot = isPortrait
    ? fitFontSize(ctx, 'ATTITUDE.', (s) => `italic 700 ${s}px ${DISPLAY_FONT}`, w * 0.19, w * 0.78)
    : Math.round(h * 0.21);

  drawMaskedLine(
    ctx,
    'DESIGN WITH',
    cx,
    cy - (isPortrait ? h * 0.09 : h * 0.115),
    `700 ${fTop}px ${DISPLAY_FONT}`,
    scene.fgHex,
    clamp01(sceneProgress / 0.22),
    fTop
  );

  // Giant cream italic "ATTITUDE." with crisp espresso editorial shadow
  const botT = clamp01((sceneProgress - 0.14) / 0.28);
  const sc = 0.88 + 0.12 * easeOutBack(botT);
  if (botT > 0.005) {
    ctx.save();
    ctx.translate(cx, cy + (isPortrait ? h * 0.035 : h * 0.065));
    ctx.scale(sc, sc);
    ctx.globalAlpha = clamp01(botT * 2.5);
    ctx.font = `italic 700 ${fBot}px ${DISPLAY_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = scene.fgHex;
    ctx.fillText('ATTITUDE.', fBot * 0.028, fBot * 0.036);
    ctx.fillStyle = scene.accentHex;
    ctx.fillText('ATTITUDE.', 0, 0);
    ctx.restore();
  }

  const subT = clamp01((sceneProgress - 0.42) / 0.22);
  const fSub = isPortrait
    ? fitFontSize(
        ctx,
        'MYUNAME · PERSONAL MANIFESTO · 2026',
        (s) => `600 ${s}px ${MONO_FONT}`,
        w * 0.031,
        w * 0.76
      )
    : Math.round(h * 0.028);
  drawMaskedLine(
    ctx,
    'MYUNAME · PERSONAL MANIFESTO · 2026',
    cx,
    cy + (isPortrait ? h * 0.17 : h * 0.225),
    `600 ${fSub}px ${MONO_FONT}`,
    scene.secondaryHex,
    subT,
    fSub
  );
}

/**
 * Renders one crisp 16:9 editorial frame of the 12-second Kinetic Typography
 * Personal Manifesto Reel, driven purely by timeSec.
 */
export function drawKineticReelFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number
): KineticReelState {
  const st = getKineticReelState(timeSec);
  const { scene, sceneIndex, exitT, loopProgress } = st;
  const nextScene = KINETIC_REEL_SCENES[(sceneIndex + 1) % KINETIC_REEL_SCENES.length];

  ctx.save();

  // 1. Base editorial color card
  ctx.fillStyle = scene.bgHex;
  ctx.fillRect(0, 0, width, height);

  // 2. Scene choreography
  switch (sceneIndex) {
    case 0:
      drawScene01Intro(ctx, width, height, st);
      break;
    case 1:
      drawScene02Honesty(ctx, width, height, st);
      break;
    case 2:
      drawScene03Traits(ctx, width, height, st);
      break;
    case 3:
      drawScene04Triad(ctx, width, height, st);
      break;
    case 4:
      drawScene05Making(ctx, width, height, st);
      break;
    default:
      drawScene06Signoff(ctx, width, height, st);
      break;
  }

  // 3. Top editorial frame metadata rail (kept high so Zone 3 bottom caption scrim never overlaps)
  const isPortrait = height > width;
  const padX = width * (isPortrait ? 0.068 : 0.055);
  const topY = height * (isPortrait ? 0.052 : 0.075);
  const fMono = isPortrait
    ? Math.max(15, Math.round(width * 0.028))
    : Math.max(13, Math.round(height * 0.026));
  const railColor = scene.isLightBg ? 'rgba(59, 37, 32, 0.72)' : 'rgba(255, 248, 243, 0.78)';
  const railTrackColor = scene.isLightBg ? 'rgba(59, 37, 32, 0.14)' : 'rgba(255, 248, 243, 0.18)';

  ctx.font = `600 ${fMono}px ${MONO_FONT}`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = railColor;

  ctx.textAlign = 'left';
  ctx.fillText(`${scene.code} / 06 · ${scene.label}`, padX, topY);

  ctx.textAlign = 'right';
  ctx.fillText(isPortrait ? st.timecode : `MYUNAME · ${st.timecode}`, width - padX, topY);

  if (isPortrait) {
    ctx.save();
    ctx.globalAlpha = 0.68;
    ctx.textAlign = 'center';
    ctx.font = `600 ${Math.max(14, Math.round(width * 0.024))}px ${MONO_FONT}`;
    ctx.fillText('SLIDE TO SCRUB · TAP FOR SOUND', width * 0.5, height * 0.945);
    ctx.restore();
  }

  // Razor-thin continuous loop progress bar along the top edge
  const barH = Math.max(3, Math.round(Math.min(width, height) * 0.0055));
  ctx.fillStyle = railTrackColor;
  ctx.fillRect(0, 0, width, barH);
  ctx.fillStyle = scene.accentHex;
  ctx.fillRect(0, 0, width * loopProgress, barH);

  // 4. Crisp diagonal/horizontal editorial wipe into the next scene's color card
  if (exitT > 0.005) {
    ctx.save();
    ctx.fillStyle = nextScene.bgHex;
    const slant = width * 0.12;
    const edgeX = width * (1 - exitT) + slant * (1 - exitT);
    ctx.beginPath();
    ctx.moveTo(edgeX, 0);
    ctx.lineTo(width + slant, 0);
    ctx.lineTo(width + slant, height);
    ctx.lineTo(edgeX - slant, height);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 5. Subtle tactile paper/cinema grain
  const grain = getGrainPattern(ctx);
  if (grain) {
    ctx.save();
    ctx.globalAlpha = 0.04;
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  ctx.restore();
  return st;
}
