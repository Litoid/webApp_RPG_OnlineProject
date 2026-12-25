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
    if (p.x < -60 || p.x > proj.viewportW + 60 || p.y < -100 || p.y > proj.viewportH + 60) {
      continue;
    }
    const pw = Math.max(8, scale * 0.34);
    const ph = Math.max(24, scale * 1.18);
    ctx.fillStyle = '#c8b89a';
    ctx.fillRect(p.x - pw * 0.5, p.y - ph, pw, ph);
    ctx.fillStyle = '#e8dcc2';
    ctx.fillRect(p.x - pw * 0.5, p.y - ph, pw * 0.45, ph);
    ctx.fillStyle = '#5c4b37';
    ctx.fillRect(p.x - pw * 0.62, p.y - ph - 3, pw * 1.24, 4);
    ctx.fillStyle = `rgba(110, 228, 255, ${glow})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y - ph - 8, Math.max(3, pw * 0.34), 0, Math.PI * 2);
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
  if (p.x < -120 || p.x > proj.viewportW + 120 || p.y < -120 || p.y > proj.viewportH + 120) {
    return;
  }
  const scale = proj.getTileScale();
  ctx.save();
  ctx.fillStyle = '#b9ab92';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 4, scale * 1.65, scale * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d9ccb2';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, scale * 1.56, scale * 0.86, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4ec7d9';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, scale * 1.28, scale * 0.68, 0, 0, Math.PI * 2);
  ctx.fill();

  const ripple = (nowMs % 1500) / 1500;
  ctx.strokeStyle = `rgba(220, 252, 255, ${1 - ripple})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, scale * (0.35 + ripple * 0.85), scale * (0.18 + ripple * 0.45), 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#cfc2aa';
  ctx.fillRect(p.x - scale * 0.22, p.y - scale * 1.0, scale * 0.44, scale * 1.0);
  ctx.fillStyle = '#e8dcc4';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - scale * 0.95, scale * 0.52, scale * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7de6f7';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - scale * 0.98, scale * 0.36, scale * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();

  const spray = Math.sin(nowMs * 0.015) * 4;
  ctx.strokeStyle = 'rgba(225, 252, 255, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - scale * 1.02);
  ctx.quadraticCurveTo(p.x - 10, p.y - scale * 1.48 + spray, p.x - 16, p.y - scale * 0.85);
  ctx.moveTo(p.x, p.y - scale * 1.02);
  ctx.quadraticCurveTo(p.x + 10, p.y - scale * 1.48 - spray, p.x + 16, p.y - scale * 0.85);
  ctx.stroke();
  ctx.restore();
}
