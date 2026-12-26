// made by alienGraphs | client/src/render/SceneDiorama.ts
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

// ===== TERRAIN DETAILS =====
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
  const hash = ((tx * 73856093) ^ (ty * 19349663)) >>> 0;
  if (isSafe || isCrossRoad) {
    if ((hash & 7) === 0) {
      ctx.fillStyle = 'rgba(130, 160, 210, 0.14)';
      ctx.fillRect(cx - scale * 0.14, cy - 1, scale * 0.28, 1.5);
    }
    return;
  }
  if ((hash & 15) === 3) {
    ctx.fillStyle = 'rgba(79, 230, 240, 0.35)';
    ctx.fillRect(cx - 1, cy - 1, 2, 2);
  } else if ((hash & 31) === 19) {
    ctx.fillStyle = 'rgba(224, 92, 208, 0.42)';
    ctx.fillRect(cx, cy - 1, 2, 2);
  }
}

// ===== SAFE ZONE PILLARS =====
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
    if (!g) continue;
    const p = proj.worldToScreen(g.tx, g.ty, 0, pt);
    if (p.x < -70 || p.x > proj.viewportW + 70 || p.y < -110 || p.y > proj.viewportH + 70) continue;
    const pw = Math.max(9, scale * 0.36);
    const ph = Math.max(26, scale * 1.24);

    ctx.fillStyle = 'rgba(5, 8, 18, 0.4)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + 3, pw * 0.85, pw * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2a3246';
    ctx.fillRect(p.x - pw * 0.5, p.y - ph, pw, ph);
    ctx.fillStyle = '#3f4b66';
    ctx.fillRect(p.x - pw * 0.5, p.y - ph, pw * 0.42, ph);
    ctx.fillStyle = '#4fe6f0';
    ctx.fillRect(p.x - pw * 0.14, p.y - ph * 0.72, pw * 0.28, ph * 0.42);
    ctx.fillStyle = `rgba(79, 230, 240, ${glow * 0.32})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y - ph - 8, Math.max(8, pw * 0.72), 0, Math.PI * 2);
    ctx.fill();
  }
}

// ===== VOID VAULT ENERGY DOOR ARCH =====
export function drawVaultDoorBarrier(
  ctx: CanvasRenderingContext2D,
  proj: IsoProjection,
  ty: number,
  unlocked: boolean,
  pt: ScreenPoint,
  nowMs: number,
): void {
  const s = proj.getTileScale();
  const pulse = 0.65 + 0.35 * Math.sin(nowMs * 0.008);
  const left = proj.worldToScreen(60, ty, 0, pt);
  const lx = left.x;
  const ly = left.y;
  const right = proj.worldToScreen(68, ty, 0, pt);
  const rx = right.x;
  const ry = right.y;

  if (
    Math.max(lx, rx) < -120 ||
    Math.min(lx, rx) > proj.viewportW + 120 ||
    Math.max(ly, ry) < -120 ||
    Math.min(ly, ry) > proj.viewportH + 120
  ) {
    return;
  }

  ctx.save();
  // Anchor archway pillars
  const ph = s * 1.45;
  const pw = Math.max(8, s * 0.34);
  for (const [px, py] of [[lx, ly], [rx, ry]] as const) {
    ctx.fillStyle = '#25293c';
    ctx.fillRect(px - pw * 0.5, py - ph, pw, ph);
    ctx.fillStyle = unlocked ? '#4ef0d0' : '#ff55aa';
    ctx.fillRect(px - 2, py - ph * 0.8, 4, ph * 0.55);
  }

  if (!unlocked) {
    // Sealed laser/rune energy barrier across tx 60..68
    ctx.strokeStyle = `rgba(255, 72, 168, ${0.42 * pulse})`;
    ctx.lineWidth = s * 0.24;
    ctx.beginPath();
    ctx.moveTo(lx, ly - ph * 0.45);
    ctx.lineTo(rx, ry - ph * 0.45);
    ctx.stroke();

    for (let i = 0; i < 3; i++) {
      const yOff = -ph * (0.2 + i * 0.26);
      ctx.strokeStyle = `rgba(255, 196, 240, ${0.78 + 0.2 * Math.sin(nowMs * 0.012 + i)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(lx, ly + yOff);
      ctx.lineTo(rx, ry + yOff);
      ctx.stroke();
    }
  } else {
    // Opened cyan energy shimmer along floor threshold
    ctx.strokeStyle = `rgba(88, 242, 255, ${0.35 * pulse})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(rx, ry);
    ctx.stroke();
  }
  ctx.restore();
}

// ===== STARHAVEN AETHER CORE =====
export function drawStarhavenAetherCore(
  ctx: CanvasRenderingContext2D,
  proj: IsoProjection,
  pt: ScreenPoint,
  nowMs: number,
): void {
  const p = proj.worldToScreen(TOWN_SPAWN_TX, TOWN_SPAWN_TY, 0, pt);
  if (p.x < -140 || p.x > proj.viewportW + 140 || p.y < -140 || p.y > proj.viewportH + 140) return;
  const scale = proj.getTileScale();
  ctx.save();
  ctx.fillStyle = '#1e2538';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 4, scale * 1.72, scale * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#303b54';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, scale * 1.56, scale * 0.84, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1e88a8';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, scale * 1.28, scale * 0.66, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4fe6f0';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 2, scale * 0.95, scale * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();

  const ripple = (nowMs % 1500) / 1500;
  ctx.strokeStyle = `rgba(180, 250, 255, ${1 - ripple})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, scale * (0.35 + ripple * 0.9), scale * (0.18 + ripple * 0.48), 0, 0, Math.PI * 2);
  ctx.stroke();

  // Starlight Beacon spire
  ctx.fillStyle = '#424e6b';
  ctx.fillRect(p.x - scale * 0.2, p.y - scale * 1.1, scale * 0.4, scale * 1.1);
  ctx.fillStyle = '#8ef8ff';
  ctx.beginPath();
  ctx.arc(p.x, p.y - scale * 1.18, scale * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
