// made by alienGraphs | client/src/render/HairstyleOverlay.ts
import { HAIR_COLOR_SPECS } from '@rpg/shared';

// ===== COLOR HELPERS =====
function rgbStr(r: number, g: number, b: number, a = 1): string {
  const cr = Math.max(0, Math.min(255, Math.round(r)));
  const cg = Math.max(0, Math.min(255, Math.round(g)));
  const cb = Math.max(0, Math.min(255, Math.round(b)));
  return a < 1 ? `rgba(${cr},${cg},${cb},${a})` : `rgb(${cr},${cg},${cb})`;
}

function resolveHairPalette(hairColor: number): {
  base: string;
  hi: string;
  shade: string;
  outline: string;
} {
  const spec = HAIR_COLOR_SPECS[Math.max(0, Math.min(HAIR_COLOR_SPECS.length - 1, hairColor))] ?? HAIR_COLOR_SPECS[0]!;
  const { r, g, b } = spec;
  return {
    base: rgbStr(r, g, b),
    hi: rgbStr(r * 1.18 + 38, g * 1.18 + 38, b * 1.18 + 38),
    shade: rgbStr(r * 0.62, g * 0.62, b * 0.62),
    outline: rgbStr(r * 0.28 + 10, g * 0.28 + 10, b * 0.28 + 16),
  };
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  fill: string,
): void {
  const innerR = outerR * 0.34;
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = (i & 1) === 0 ? outerR : innerR;
    const ang = (i * Math.PI) / 4;
    const px = x + Math.cos(ang) * rad;
    const py = y + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

// ===== 4 UNMISTAKABLE ANIME/RO HAIRSTYLES =====
export function drawHairstyleOverlay(
  ctx: CanvasRenderingContext2D,
  cx: number,
  headTopY: number,
  scale: number,
  hairStyle: number,
  hairColor: number,
  mirrorX = false,
  nowMs = 0,
): void {
  const style = hairStyle & 0x03;
  const dir = mirrorX ? -1 : 1;
  const pal = resolveHairPalette(hairColor);
  const s = scale;
  const sway = Math.sin(nowMs * 0.0042) * s * 0.018;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (style === 0) {
    // 0: Classic Cut — swept bangs + subtle side locks matching base art
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = Math.max(1.2, s * 0.022);
    ctx.fillStyle = pal.base;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.17, headTopY + s * 0.16);
    ctx.quadraticCurveTo(cx - s * 0.04, headTopY + s * 0.09, cx + s * 0.15, headTopY + s * 0.15);
    ctx.quadraticCurveTo(cx + s * 0.05, headTopY + s * 0.21, cx - s * 0.02, headTopY + s * 0.23);
    ctx.quadraticCurveTo(cx - s * 0.1, headTopY + s * 0.19, cx - s * 0.17, headTopY + s * 0.16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Specular highlight arc
    ctx.strokeStyle = pal.hi;
    ctx.lineWidth = Math.max(1, s * 0.022);
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.11, headTopY + s * 0.14);
    ctx.quadraticCurveTo(cx, headTopY + s * 0.11, cx + s * 0.1, headTopY + s * 0.14);
    ctx.stroke();
  } else if (style === 1) {
    // 1: Star Visor — sleek glowing cyan/gold cyber-star visor headband + spiky back tuft
    // Spiky back tuft colored with selected hair RGB
    ctx.fillStyle = pal.shade;
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = Math.max(1.2, s * 0.022);
    ctx.beginPath();
    ctx.moveTo(cx - dir * s * 0.16, headTopY + s * 0.14);
    ctx.lineTo(cx - dir * s * 0.3, headTopY + s * 0.04 + sway * 0.5);
    ctx.lineTo(cx - dir * s * 0.21, headTopY + s * 0.17);
    ctx.lineTo(cx - dir * s * 0.32, headTopY + s * 0.21 + sway * 0.4);
    ctx.lineTo(cx - dir * s * 0.15, headTopY + s * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cyber-star visor headband
    ctx.strokeStyle = '#182438';
    ctx.lineWidth = Math.max(4, s * 0.085);
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.21, headTopY + s * 0.2);
    ctx.quadraticCurveTo(cx, headTopY + s * 0.12, cx + s * 0.21, headTopY + s * 0.2);
    ctx.stroke();

    ctx.strokeStyle = '#4ef0ff';
    ctx.lineWidth = Math.max(2, s * 0.038);
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.19, headTopY + s * 0.2);
    ctx.quadraticCurveTo(cx, headTopY + s * 0.125, cx + s * 0.19, headTopY + s * 0.2);
    ctx.stroke();

    drawFourPointStar(ctx, cx + dir * s * 0.15, headTopY + s * 0.175, Math.max(4.5, s * 0.09), '#ffe470');
  } else if (style === 2) {
    // 2: Twin Ribbons — flowing twin anime side-tails + star ribbon clips
    for (const side of [-1, 1] as const) {
      const baseX = cx + side * s * 0.19;
      const baseY = headTopY + s * 0.19;
      const tipX = cx + side * s * 0.35 + sway * side * 1.4;
      const tipY = headTopY + s * 0.5 + Math.abs(sway) * 0.8;

      ctx.fillStyle = pal.base;
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = Math.max(1.2, s * 0.022);
      ctx.beginPath();
      ctx.moveTo(baseX, baseY - s * 0.03);
      ctx.quadraticCurveTo(cx + side * s * 0.37, headTopY + s * 0.24, tipX, tipY);
      ctx.quadraticCurveTo(cx + side * s * 0.26, headTopY + s * 0.42, baseX - side * s * 0.02, baseY + s * 0.06);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Highlight ribbon strand
      ctx.strokeStyle = pal.hi;
      ctx.lineWidth = Math.max(1, s * 0.02);
      ctx.beginPath();
      ctx.moveTo(baseX + side * s * 0.03, baseY + s * 0.01);
      ctx.quadraticCurveTo(cx + side * s * 0.31, headTopY + s * 0.25, tipX - side * s * 0.02, tipY - s * 0.08);
      ctx.stroke();

      // Star ribbon clip
      ctx.fillStyle = '#ff72be';
      ctx.strokeStyle = '#621442';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(baseX, baseY + s * 0.01, Math.max(2.6, s * 0.048), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawFourPointStar(ctx, baseX, baseY + s * 0.01, Math.max(3, s * 0.055), '#fff1a8');
    }
  } else {
    // 3: Celestial Crown — radiant floating golden-star halo crown + long flowing royal hair strands
    // Flowing royal side hair strands
    ctx.fillStyle = pal.base;
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = Math.max(1.2, s * 0.022);
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(cx + side * s * 0.16, headTopY + s * 0.18);
      ctx.quadraticCurveTo(cx + side * s * 0.25, headTopY + s * 0.36, cx + side * s * 0.22 + sway, headTopY + s * 0.54);
      ctx.lineTo(cx + side * s * 0.13 + sway * 0.5, headTopY + s * 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Floating golden-star halo crown
    const hover = Math.sin(nowMs * 0.0052) * s * 0.028;
    const crownY = headTopY + s * 0.04 + hover;
    const pulse = 0.72 + 0.28 * Math.sin(nowMs * 0.008);

    ctx.strokeStyle = `rgba(255, 224, 112, ${0.42 * pulse})`;
    ctx.lineWidth = Math.max(3.5, s * 0.075);
    ctx.beginPath();
    ctx.ellipse(cx, crownY, s * 0.25, s * 0.078, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ffdf66';
    ctx.lineWidth = Math.max(1.6, s * 0.032);
    ctx.beginPath();
    ctx.ellipse(cx, crownY, s * 0.22, s * 0.068, 0, 0, Math.PI * 2);
    ctx.stroke();

    drawFourPointStar(ctx, cx, crownY - s * 0.06, Math.max(4.5, s * 0.088), '#fff5b8');
    drawFourPointStar(ctx, cx - s * 0.16, crownY, Math.max(2.8, s * 0.052), '#7cf4ff');
    drawFourPointStar(ctx, cx + s * 0.16, crownY, Math.max(2.8, s * 0.052), '#7cf4ff');
  }

  ctx.restore();
}
