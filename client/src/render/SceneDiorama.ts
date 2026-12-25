import { SAFE_ZONE_MAX, SAFE_ZONE_MIN, TOWN_SPAWN_TX, TOWN_SPAWN_TY } from '@rpg/shared';
import type { IsoProjection, ScreenPoint, TileCoord } from './IsoProjection.js';

const GATE_PILLARS: readonly TileCoord[] = [
  { tx: 64, ty: SAFE_ZONE_MIN },
  { tx: 64, ty: SAFE_ZONE_MAX },
  { tx: SAFE_ZONE_MIN, ty: 64 },
  { tx: SAFE_ZONE_MAX, ty: 64 },
  { tx: SAFE_ZONE_MIN, ty: SAFE_ZONE_MIN },
  { tx: SAFE_ZONE_MAX, ty: SAFE_ZONE_MIN },
  { tx: SAFE_ZONE_MIN, ty: SAFE_ZONE_MAX },
  { tx: SAFE_ZONE_MAX, ty: SAFE_ZONE_MAX },
];

const LAMP_POSTS: readonly TileCoord[] = [
  { tx: 61, ty: 54 },
  { tx: 67, ty: 54 },
  { tx: 61, ty: 74 },
  { tx: 67, ty: 74 },
  { tx: 54, ty: 61 },
  { tx: 54, ty: 67 },
  { tx: 74, ty: 61 },
  { tx: 74, ty: 67 },
];

const PLANTERS: readonly TileCoord[] = [
  { tx: 60, ty: 60 },
  { tx: 68, ty: 60 },
  { tx: 60, ty: 68 },
  { tx: 68, ty: 68 },
];

const FIELD_TREES: readonly TileCoord[] = [
  { tx: 42, ty: 44 },
  { tx: 45, ty: 56 },
  { tx: 43, ty: 71 },
  { tx: 44, ty: 84 },
  { tx: 85, ty: 43 },
  { tx: 83, ty: 57 },
  { tx: 84, ty: 72 },
  { tx: 86, ty: 85 },
  { tx: 56, ty: 42 },
  { tx: 72, ty: 41 },
  { tx: 55, ty: 86 },
  { tx: 73, ty: 85 },
  { tx: 50, ty: 38 },
  { tx: 78, ty: 38 },
  { tx: 49, ty: 90 },
  { tx: 79, ty: 91 },
];

export function drawTerrainTileDetails(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tx: number,
  ty: number,
  isSafe: boolean,
  isCrossRoad: boolean,
  scale: number,
): void {
  const hash = (tx * 73856093 ^ ty * 19349663) >>> 0;
  if (isSafe) {
    if ((hash & 7) === 0) {
      ctx.fillStyle = 'rgba(130, 112, 84, 0.25)';
      ctx.fillRect(cx - scale * 0.16, cy - 1, scale * 0.32, 1.5);
    }
    return;
  }

  if (isCrossRoad) {
    if ((hash & 3) === 0) {
      ctx.fillStyle = 'rgba(128, 102, 68, 0.48)';
      ctx.fillRect(cx - scale * 0.14, cy + 1, 2.5, 2);
      ctx.fillRect(cx + scale * 0.1, cy - 2, 2, 1.5);
    }
    return;
  }

  if ((hash & 5) === 0) {
    ctx.fillStyle = '#3f8c3a';
    ctx.fillRect(cx - 3, cy - 1, 1.5, 3);
    ctx.fillRect(cx, cy - 2, 1.5, 4);
    ctx.fillRect(cx + 3, cy, 1.5, 2.5);
  }
  if ((hash & 31) === 3) {
    ctx.fillStyle = '#ffe97a';
    ctx.fillRect(cx - 2, cy - 2, 2.5, 2.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx + 3, cy + 1, 2, 2);
  } else if ((hash & 31) === 19) {
    ctx.fillStyle = '#ffb5d0';
    ctx.fillRect(cx, cy - 1, 2.5, 2.5);
  }
}

export function drawSafeZonePillars(
  ctx: CanvasRenderingContext2D,
  proj: IsoProjection,
  pt: ScreenPoint,
  nowMs: number,
): void {
  const scale = proj.getTileScale();
  const glow = 0.65 + 0.35 * Math.sin(nowMs * 0.005);
  for (let i = 0; i < GATE_PILLARS.length; i++) {
    const g = GATE_PILLARS[i];
    if (!g) {
      continue;
    }
    const p = proj.worldToScreen(g.tx, g.ty, 0, pt);
    if (p.x < -70 || p.x > proj.viewportW + 70 || p.y < -110 || p.y > proj.viewportH + 70) {
      continue;
    }
    const pw = Math.max(9, scale * 0.36);
    const ph = Math.max(26, scale * 1.24);

    ctx.fillStyle = 'rgba(20, 26, 38, 0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + 3, pw * 0.85, pw * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#b9aa8e';
    ctx.fillRect(p.x - pw * 0.5, p.y - ph, pw, ph);
    ctx.fillStyle = '#ebe0c8';
    ctx.fillRect(p.x - pw * 0.5, p.y - ph, pw * 0.45, ph);
    ctx.fillStyle = '#62d9f5';
    ctx.fillRect(p.x - pw * 0.14, p.y - ph * 0.72, pw * 0.28, ph * 0.42);
    ctx.fillStyle = '#5c4b37';
    ctx.fillRect(p.x - pw * 0.66, p.y - ph - 3, pw * 1.32, 4);
    ctx.fillRect(p.x - pw * 0.62, p.y - 4, pw * 1.24, 5);

    ctx.fillStyle = `rgba(90, 224, 255, ${glow * 0.32})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y - ph - 9, Math.max(7, pw * 0.7), 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(148, 240, 255, ${glow})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y - ph - 9, Math.max(3, pw * 0.34), 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawTownDecorations(
  ctx: CanvasRenderingContext2D,
  proj: IsoProjection,
  pt: ScreenPoint,
  nowMs: number,
): void {
  const scale = proj.getTileScale();
  const flicker = 0.78 + 0.22 * Math.sin(nowMs * 0.008);

  for (let i = 0; i < LAMP_POSTS.length; i++) {
    const lp = LAMP_POSTS[i];
    if (!lp) {
      continue;
    }
    const p = proj.worldToScreen(lp.tx, lp.ty, 0, pt);
    if (p.x < -50 || p.x > proj.viewportW + 50 || p.y < -90 || p.y > proj.viewportH + 50) {
      continue;
    }
    const lh = Math.max(20, scale * 0.92);
    ctx.fillStyle = 'rgba(20, 26, 38, 0.22)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 2, scale * 0.22, scale * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b424f';
    ctx.fillRect(p.x - 2, p.y - lh, 4, lh);
    ctx.fillStyle = '#5c6678';
    ctx.fillRect(p.x - 5, p.y - lh - 2, 10, 3);
    ctx.fillStyle = `rgba(255, 232, 148, ${flicker * 0.3})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y - lh - 5, Math.max(6, scale * 0.3), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255, 244, 184, ${flicker})`;
    ctx.fillRect(p.x - 3, p.y - lh - 8, 6, 6);
  }

  for (let i = 0; i < PLANTERS.length; i++) {
    const pl = PLANTERS[i];
    if (!pl) {
      continue;
    }
    const p = proj.worldToScreen(pl.tx, pl.ty, 0, pt);
    if (p.x < -50 || p.x > proj.viewportW + 50 || p.y < -60 || p.y > proj.viewportH + 50) {
      continue;
    }
    const w = scale * 0.56;
    ctx.fillStyle = '#a89276';
    ctx.fillRect(p.x - w * 0.5, p.y - 6, w, 9);
    ctx.fillStyle = '#c8b498';
    ctx.fillRect(p.x - w * 0.5, p.y - 7, w, 3);
    ctx.fillStyle = '#4ba852';
    ctx.fillRect(p.x - w * 0.38, p.y - 11, w * 0.76, 5);
    ctx.fillStyle = '#ff6e99';
    ctx.fillRect(p.x - w * 0.25, p.y - 13, 3, 3);
    ctx.fillStyle = '#ffe169';
    ctx.fillRect(p.x + w * 0.08, p.y - 14, 3, 3);
  }
}

export function drawFieldTrees(
  ctx: CanvasRenderingContext2D,
  proj: IsoProjection,
  pt: ScreenPoint,
  nowMs: number,
): void {
  const scale = proj.getTileScale();
  const sway = Math.sin(nowMs * 0.0018) * 1.5;

  for (let i = 0; i < FIELD_TREES.length; i++) {
    const tr = FIELD_TREES[i];
    if (!tr) {
      continue;
    }
    const p = proj.worldToScreen(tr.tx, tr.ty, 0, pt);
    if (p.x < -80 || p.x > proj.viewportW + 80 || p.y < -110 || p.y > proj.viewportH + 60) {
      continue;
    }
    ctx.fillStyle = 'rgba(20, 38, 22, 0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 3, scale * 0.58, scale * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#6e472b';
    ctx.fillRect(p.x - 4, p.y - scale * 0.65, 8, scale * 0.68);
    ctx.fillStyle = '#8a5d3b';
    ctx.fillRect(p.x - 3, p.y - scale * 0.65, 3, scale * 0.65);

    const cx = p.x + sway;
    const cy = p.y - scale * 0.85;
    ctx.fillStyle = '#2b6e35';
    ctx.beginPath();
    ctx.arc(cx, cy + 4, scale * 0.58, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f9948';
    ctx.beginPath();
    ctx.arc(cx - 2, cy - 2, scale * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6cd164';
    ctx.beginPath();
    ctx.arc(cx - scale * 0.16, cy - scale * 0.18, scale * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawPronteraFountain(
  ctx: CanvasRenderingContext2D,
  proj: IsoProjection,
  pt: ScreenPoint,
  nowMs: number,
): void {
  const p = proj.worldToScreen(TOWN_SPAWN_TX, TOWN_SPAWN_TY, 0, pt);
  if (p.x < -140 || p.x > proj.viewportW + 140 || p.y < -140 || p.y > proj.viewportH + 140) {
    return;
  }
  const scale = proj.getTileScale();
  ctx.save();
  ctx.fillStyle = 'rgba(20, 26, 38, 0.24)';
  ctx.beginPath();
  ctx.ellipse(p.x + 2, p.y + 8, scale * 1.82, scale * 1.0, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#b9ab92';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 4, scale * 1.72, scale * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e0d3ba';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, scale * 1.62, scale * 0.88, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3ab8cf';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, scale * 1.34, scale * 0.7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6fe3f5';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 2, scale * 1.08, scale * 0.54, 0, 0, Math.PI * 2);
  ctx.fill();

  const ripple = (nowMs % 1500) / 1500;
  ctx.strokeStyle = `rgba(225, 252, 255, ${1 - ripple})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, scale * (0.35 + ripple * 0.9), scale * (0.18 + ripple * 0.48), 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#cfc2aa';
  ctx.fillRect(p.x - scale * 0.24, p.y - scale * 1.05, scale * 0.48, scale * 1.05);
  ctx.fillStyle = '#ebe0c8';
  ctx.fillRect(p.x - scale * 0.24, p.y - scale * 1.05, scale * 0.2, scale * 1.05);
  ctx.fillStyle = '#ebe0c8';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - scale * 0.98, scale * 0.56, scale * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7de6f7';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - scale * 1.02, scale * 0.4, scale * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();

  const spray = Math.sin(nowMs * 0.015) * 4;
  ctx.strokeStyle = 'rgba(232, 252, 255, 0.9)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - scale * 1.06);
  ctx.quadraticCurveTo(p.x - 11, p.y - scale * 1.54 + spray, p.x - 18, p.y - scale * 0.85);
  ctx.moveTo(p.x, p.y - scale * 1.06);
  ctx.quadraticCurveTo(p.x + 11, p.y - scale * 1.54 - spray, p.x + 18, p.y - scale * 0.85);
  ctx.stroke();
  ctx.restore();
}
