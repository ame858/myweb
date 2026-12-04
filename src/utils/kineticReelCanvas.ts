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

let sharedEpochMs: number | null = null;
let cachedGrainPattern: CanvasPattern | null = null;
let cachedGrainCtx: CanvasRenderingContext2D | null = null;

/**
 * Shared monotonic reel clock so Zone 2 mini-screen, Zone 3 WebGL cloth,
 * and reduced-motion fallbacks stay locked to the exact same millisecond frame.
 */
export function getSharedReelTimeSec(nowMs: number = performance.now()): number {
  if (sharedEpochMs === null) {
    sharedEpochMs = nowMs;
  }
  return Math.max(0, (nowMs - sharedEpochMs) / 1000);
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
  const cx = w * 0.5;
  const cy = h * 0.455;

  // Warm rose-apricot spotlight behind the focal wordmark
  const rad = ctx.createRadialGradient(
    cx + Math.sin(sceneProgress * Math.PI) * w * 0.04,
    cy,
    w * 0.04,
    cx,
    cy,
    w * 0.52
  );
  rad.addColorStop(0, 'rgba(255, 154, 162, 0.22)');
  rad.addColorStop(0.55, 'rgba(255, 213, 184, 0.08)');
  rad.addColorStop(1, 'rgba(52, 31, 26, 0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  // Beat 0: "Hi, I'm" italic rose serif
  const line1T = clamp01(sceneProgress / 0.22);
  const f1 = Math.round(h * 0.095);
  drawMaskedLine(
    ctx,
    "Hi, I'm",
    cx,
    cy - h * 0.145,
    `italic 600 ${f1}px ${DISPLAY_FONT}`,
    scene.accentHex,
    line1T,
    f1
  );

  // Beat 0.4 -> 1.0: Giant "MYUNAME." with elastic punch
  const line2T = clamp01((sceneProgress - 0.1) / 0.26);
  const scalePop = 0.92 + 0.08 * easeOutBack(line2T) + beatPulse * 0.012;
  const f2 = Math.round(h * 0.215);
  ctx.save();
  ctx.translate(cx, cy + h * 0.025);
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
  const ruleHalfW = w * 0.23 * ruleT;
  if (ruleHalfW > 1) {
    ctx.save();
    ctx.strokeStyle = scene.secondaryHex;
    ctx.lineWidth = Math.max(2, h * 0.0045);
    ctx.beginPath();
    ctx.moveTo(cx - ruleHalfW, cy + h * 0.16);
    ctx.lineTo(cx + ruleHalfW, cy + h * 0.16);
    ctx.stroke();
    ctx.restore();
  }

  // Bilingual micro-caption
  const subT = clamp01((sceneProgress - 0.45) / 0.22);
  const fSub = Math.round(h * 0.036);
  drawMaskedLine(
    ctx,
    '一个把好奇心做成互动体验的独立创作者',
    cx,
    cy + h * 0.225,
    `500 ${fSub}px ${BODY_FONT}`,
    'rgba(255, 248, 243, 0.86)',
    subT,
    fSub
  );
}

function drawScene02Honesty(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  st: KineticReelState
) {
  const { scene, sceneProgress } = st;
  const cx = w * 0.5;
  const cy = h * 0.455;

  // Subtle cream grid accent lines for Swiss editorial structure
  ctx.save();
  ctx.strokeStyle = 'rgba(74, 52, 46, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(w * 0.08, h * 0.2);
  ctx.lineTo(w * 0.92, h * 0.2);
  ctx.moveTo(w * 0.08, h * 0.78);
  ctx.lineTo(w * 0.92, h * 0.78);
  ctx.stroke();
  ctx.restore();

  // Beat 0: "NO BIG PORTFOLIO"
  const topT = clamp01(sceneProgress / 0.2);
  const fTop = Math.round(h * 0.108);
  const topY = cy - h * 0.125;
  const strikeT = easeInOutCubic(clamp01((sceneProgress - 0.24) / 0.2));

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
  const craftT = clamp01((sceneProgress - 0.36) / 0.26);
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

  // Chinese editorial subline
  const subT = clamp01((sceneProgress - 0.54) / 0.22);
  const fSub = Math.round(h * 0.036);
  drawMaskedLine(
    ctx,
    '不堆虚头巴脑的头衔 · 只用心打磨眼前每一次交互',
    cx,
    cy + h * 0.23,
    `500 ${fSub}px ${BODY_FONT}`,
    scene.secondaryHex,
    subT,
    fSub
  );
}

function drawScene03Traits(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  st: KineticReelState
) {
  const { scene, sceneProgress, beatPulse } = st;
  const cx = w * 0.5;
  const cy = h * 0.44;

  // Pulsing geometric concentric rings (patisserie ribbon motif)
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 248, 243, 0.16)';
  ctx.lineWidth = Math.max(2, h * 0.0035);
  const rBase = Math.min(w, h) * (0.31 + beatPulse * 0.025);
  ctx.beginPath();
  ctx.arc(cx, cy, rBase, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 232, 163, 0.24)';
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

  const fBig = Math.round(h * 0.205);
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
  const barW = w * 0.055;
  const barH = Math.max(4, h * 0.008);
  const gap = w * 0.018;
  const totalBarW = barW * 3 + gap * 2;
  const startX = cx - totalBarW * 0.5;
  const barY = cy + h * 0.16;

  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i === activeWordIdx ? scene.accentHex : 'rgba(255, 248, 243, 0.34)';
    ctx.fillRect(startX + i * (barW + gap), barY, barW, barH);
  }

  // Bilingual tagline
  const fSub = Math.round(h * 0.036);
  drawMaskedLine(
    ctx,
    '对代码保持好奇 · 对动效保持玩心 · 对细节有点执拗',
    cx,
    cy + h * 0.24,
    `500 ${fSub}px ${BODY_FONT}`,
    'rgba(255, 248, 243, 0.92)',
    clamp01(sceneProgress / 0.25),
    fSub
  );
}

function drawScene04Triad(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  st: KineticReelState
) {
  const { scene, sceneProgress, beatPulse } = st;
  const cx = w * 0.5;
  const rowY = h * 0.395;

  const items = [
    { label: 'DESIGN', start: 0.0 },
    { label: 'CODE', start: 0.22 },
    { label: 'PLAY', start: 0.44 },
  ];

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
  const cx = w * 0.5;
  const cy = h * 0.45;

  // Soft patisserie accent geometry orbiting gently left & right
  ctx.save();
  const orbitShift = Math.sin(sceneProgress * Math.PI) * h * 0.03;
  // Left butter disc
  ctx.fillStyle = scene.secondaryHex;
  ctx.beginPath();
  ctx.arc(w * 0.12, cy - h * 0.14 + orbitShift, h * (0.032 + beatPulse * 0.005), 0, Math.PI * 2);
  ctx.fill();

  // Right blush diamond
  ctx.save();
  ctx.translate(w * 0.88, cy + h * 0.11 - orbitShift);
  ctx.rotate(Math.PI * 0.25 + sceneProgress * 0.7);
  const dSize = h * (0.044 + beatPulse * 0.006);
  ctx.fillStyle = scene.accentHex;
  ctx.fillRect(-dSize * 0.5, -dSize * 0.5, dSize, dSize);
  ctx.restore();
  ctx.restore();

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

  // Bilingual bottom line
  const subT = clamp01((sceneProgress - 0.52) / 0.22);
  const fSub = Math.round(h * 0.036);
  drawMaskedLine(
    ctx,
    '保持探索，永远在动手创造下一件好玩的作品',
    cx,
    cy + h * 0.24,
    `500 ${fSub}px ${BODY_FONT}`,
    'rgba(255, 232, 214, 0.84)',
    subT,
    fSub
  );
}

function drawScene06Signoff(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  st: KineticReelState
) {
  const { scene, sceneProgress, beatPulse } = st;
  const cx = w * 0.5;
  const cy = h * 0.455;

  // Soft cream inner editorial frame pulsing gently on the beat
  const insetX = w * (0.068 - beatPulse * 0.003);
  const insetY = h * (0.145 - beatPulse * 0.004);
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 248, 243, 0.65)';
  ctx.lineWidth = Math.max(2, h * 0.004);
  ctx.strokeRect(insetX, insetY, w - insetX * 2, h - insetY * 2 - h * 0.06);
  ctx.restore();

  const fTop = Math.round(h * 0.11);
  const fBot = Math.round(h * 0.21);

  drawMaskedLine(
    ctx,
    'DESIGN WITH',
    cx,
    cy - h * 0.115,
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
    ctx.translate(cx, cy + h * 0.065);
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
  const fSub = Math.round(h * 0.028);
  drawMaskedLine(
    ctx,
    'MYUNAME · PERSONAL MANIFESTO · 2026',
    cx,
    cy + h * 0.225,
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
  const padX = width * 0.055;
  const topY = height * 0.075;
  const fMono = Math.max(13, Math.round(height * 0.026));
  const railColor = scene.isLightBg ? 'rgba(59, 37, 32, 0.72)' : 'rgba(255, 248, 243, 0.78)';
  const railTrackColor = scene.isLightBg ? 'rgba(59, 37, 32, 0.14)' : 'rgba(255, 248, 243, 0.18)';

  ctx.font = `600 ${fMono}px ${MONO_FONT}`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = railColor;

  ctx.textAlign = 'left';
  ctx.fillText(`${scene.code} / 06 · ${scene.label}`, padX, topY);

  ctx.textAlign = 'right';
  ctx.fillText(`MYUNAME · ${st.timecode}`, width - padX, topY);

  // Razor-thin continuous loop progress bar along the top edge
  const barH = Math.max(3, Math.round(height * 0.0055));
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
