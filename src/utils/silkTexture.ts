/**
 * Procedural animated warm macaron silk renderer:
 * Soft whipped apricot cream, strawberry blush (#FFB7B2), honey butter (#FFE8A3),
 * and caramel rose satin folds shared seamlessly between DOM canvas preview
 * and Three.js CanvasTexture.
 */
export function drawSilkFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number
): void {
  // Warm rose-apricot patisserie silk base
  const baseGrad = ctx.createLinearGradient(0, 0, width, height);
  baseGrad.addColorStop(0, '#F5C4B8');
  baseGrad.addColorStop(0.45, '#FADAD0');
  baseGrad.addColorStop(1, '#F2B5AC');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  // Broad atmospheric warm macaron glows
  const glowA = ctx.createRadialGradient(
    width * (0.32 + Math.sin(timeSec * 0.45) * 0.08),
    height * (0.42 + Math.cos(timeSec * 0.35) * 0.08),
    width * 0.04,
    width * 0.35,
    height * 0.45,
    width * 0.58
  );
  glowA.addColorStop(0, 'rgba(255, 165, 165, 0.55)');
  glowA.addColorStop(0.5, 'rgba(255, 200, 175, 0.24)');
  glowA.addColorStop(1, 'rgba(250, 218, 208, 0)');
  ctx.fillStyle = glowA;
  ctx.fillRect(0, 0, width, height);

  const glowB = ctx.createRadialGradient(
    width * (0.72 + Math.cos(timeSec * 0.4) * 0.08),
    height * (0.58 + Math.sin(timeSec * 0.32) * 0.08),
    width * 0.03,
    width * 0.72,
    height * 0.58,
    width * 0.52
  );
  glowB.addColorStop(0, 'rgba(255, 232, 163, 0.65)');
  glowB.addColorStop(0.48, 'rgba(255, 213, 184, 0.25)');
  glowB.addColorStop(1, 'rgba(250, 218, 208, 0)');
  ctx.fillStyle = glowB;
  ctx.fillRect(0, 0, width, height);

  // Flowing sculpted warm macaron satin fold ribbons
  const ribbonSpecs = [
    {
      yBase: 0.24,
      amp: 0.14,
      freq: 2.2,
      speed: 0.65,
      phase: 0.2,
      thickness: 0.24,
      stops: [
        [0, 'rgba(255, 248, 243, 0.0)'],
        [0.3, 'rgba(255, 183, 178, 0.48)'],
        [0.52, 'rgba(255, 232, 163, 0.85)'],
        [0.64, 'rgba(255, 252, 249, 0.72)'],
        [0.82, 'rgba(246, 189, 152, 0.32)'],
        [1, 'rgba(255, 248, 243, 0.0)'],
      ] as Array<[number, string]>,
    },
    {
      yBase: 0.48,
      amp: 0.18,
      freq: 1.85,
      speed: -0.52,
      phase: 1.7,
      thickness: 0.28,
      stops: [
        [0, 'rgba(255, 248, 243, 0.0)'],
        [0.25, 'rgba(228, 107, 120, 0.34)'],
        [0.48, 'rgba(255, 224, 178, 0.88)'],
        [0.58, 'rgba(255, 252, 249, 0.78)'],
        [0.78, 'rgba(255, 183, 178, 0.38)'],
        [1, 'rgba(255, 248, 243, 0.0)'],
      ] as Array<[number, string]>,
    },
    {
      yBase: 0.68,
      amp: 0.15,
      freq: 2.55,
      speed: 0.78,
      phase: 3.1,
      thickness: 0.22,
      stops: [
        [0, 'rgba(255, 248, 243, 0.0)'],
        [0.28, 'rgba(255, 213, 184, 0.5)'],
        [0.5, 'rgba(255, 183, 178, 0.82)'],
        [0.62, 'rgba(255, 232, 163, 0.65)'],
        [0.85, 'rgba(255, 248, 243, 0.0)'],
        [1, 'rgba(255, 248, 243, 0.0)'],
      ] as Array<[number, string]>,
    },
    {
      yBase: 0.84,
      amp: 0.11,
      freq: 3.1,
      speed: -0.68,
      phase: 4.5,
      thickness: 0.18,
      stops: [
        [0, 'rgba(255, 248, 243, 0.0)'],
        [0.35, 'rgba(255, 232, 163, 0.55)'],
        [0.55, 'rgba(255, 252, 249, 0.65)'],
        [0.75, 'rgba(246, 189, 152, 0.34)'],
        [1, 'rgba(255, 248, 243, 0.0)'],
      ] as Array<[number, string]>,
    },
  ];

  const steps = 28;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (const spec of ribbonSpecs) {
    const bandHalfH = height * spec.thickness * 0.5;
    const topPts: Array<[number, number]> = [];
    const botPts: Array<[number, number]> = [];

    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = u * width;
      const wave1 = Math.sin(u * Math.PI * spec.freq + timeSec * spec.speed + spec.phase);
      const wave2 = Math.cos(u * Math.PI * (spec.freq * 1.7) - timeSec * (spec.speed * 0.65) + spec.phase);
      const centerY = height * (spec.yBase + (wave1 * 0.68 + wave2 * 0.32) * spec.amp);
      const pinch = 0.55 + 0.45 * Math.sin(u * Math.PI + timeSec * 0.5 + spec.phase);
      const half = bandHalfH * pinch;

      topPts.push([x, centerY - half]);
      botPts.push([x, centerY + half]);
    }

    ctx.beginPath();
    ctx.moveTo(topPts[0][0], topPts[0][1]);
    for (let i = 1; i < topPts.length; i++) {
      ctx.lineTo(topPts[i][0], topPts[i][1]);
    }
    for (let i = botPts.length - 1; i >= 0; i--) {
      ctx.lineTo(botPts[i][0], botPts[i][1]);
    }
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, height * (spec.yBase - 0.25), 0, height * (spec.yBase + 0.25));
    for (const [offset, color] of spec.stops) {
      grad.addColorStop(offset, color);
    }
    ctx.fillStyle = grad;
    ctx.fill();
  }

  // Soft pearlescent silk crest lines
  for (let l = 0; l < 3; l++) {
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const u = i / 40;
      const x = u * width;
      const y =
        height *
        (0.28 +
          l * 0.22 +
          Math.sin(u * 5.2 + timeSec * (0.6 + l * 0.15) + l * 1.4) * 0.11 +
          Math.cos(u * 2.4 - timeSec * 0.45 + l) * 0.05);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineWidth = l === 1 ? 2.6 : 1.6;
    ctx.strokeStyle =
      l === 1
        ? 'rgba(255, 252, 249, 0.55)'
        : l === 0
          ? 'rgba(255, 232, 163, 0.45)'
          : 'rgba(228, 107, 120, 0.28)';
    ctx.stroke();
  }

  ctx.restore();

  // Gentle warm rose-cocoa edge shading to keep edges grounded
  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    width * 0.24,
    width * 0.5,
    height * 0.5,
    width * 0.74
  );
  vig.addColorStop(0, 'rgba(255, 248, 243, 0)');
  vig.addColorStop(1, 'rgba(182, 112, 100, 0.22)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);
}
