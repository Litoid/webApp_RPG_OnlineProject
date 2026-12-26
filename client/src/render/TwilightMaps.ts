// made by alienGraphs | client/src/render/TwilightMaps.ts
import {
  MAP_ID, SAFE_ZONE_MAX, SAFE_ZONE_MIN,
  TOWN_SPAWN_TX, TOWN_SPAWN_TY, VOID_WEAVER_SANCTUM_TX, VOID_WEAVER_SANCTUM_TY,
} from '@rpg/shared';
import type { IsoProjection, ScreenPoint, TileCoord } from './IsoProjection.js';

// ===== PROP COORDINATE TABLES =====
const TOWN_HUTS: readonly TileCoord[] = [{ tx: 54, ty: 54 }, { tx: 74, ty: 54 }, { tx: 54, ty: 72 }, { tx: 74, ty: 72 }];
const TOWN_LANTERNS: readonly TileCoord[] = [
  { tx: 60, ty: 58 }, { tx: 68, ty: 58 }, { tx: 60, ty: 70 }, { tx: 68, ty: 70 },
  { tx: 58, ty: 64 }, { tx: 70, ty: 64 }, { tx: 61, ty: 51 }, { tx: 67, ty: 51 },
];
const TOWN_TREES: readonly TileCoord[] = [
  { tx: 49, ty: 50 }, { tx: 79, ty: 50 }, { tx: 49, ty: 78 }, { tx: 79, ty: 78 },
  { tx: 48, ty: 62 }, { tx: 80, ty: 62 }, { tx: 56, ty: 49 }, { tx: 72, ty: 49 },
];
const OUTPOST_CRYSTALS: readonly TileCoord[] = [
  { tx: 22, ty: 24 }, { tx: 28, ty: 22 }, { tx: 34, ty: 28 }, { tx: 20, ty: 32 }, { tx: 30, ty: 36 }, { tx: 26, ty: 28 },
];
const OUTPOST_RUINS: readonly TileCoord[] = [
  { tx: 54, ty: 28 }, { tx: 74, ty: 28 }, { tx: 52, ty: 36 }, { tx: 76, ty: 36 }, { tx: 58, ty: 22 }, { tx: 70, ty: 22 },
];
const OUTPOST_FOREST: readonly TileCoord[] = [
  { tx: 18, ty: 56 }, { tx: 24, ty: 62 }, { tx: 20, ty: 72 }, { tx: 28, ty: 76 },
  { tx: 16, ty: 84 }, { tx: 30, ty: 90 }, { tx: 22, ty: 98 }, { tx: 34, ty: 66 },
];
const OUTPOST_PIPES: readonly TileCoord[] = [
  { tx: 96, ty: 44 }, { tx: 102, ty: 44 }, { tx: 108, ty: 44 }, { tx: 96, ty: 58 }, { tx: 104, ty: 58 }, { tx: 108, ty: 66 },
];
const OUTPOST_MUSHROOMS: readonly TileCoord[] = [
  { tx: 92, ty: 86 }, { tx: 98, ty: 90 }, { tx: 106, ty: 88 }, { tx: 94, ty: 98 }, { tx: 102, ty: 102 }, { tx: 108, ty: 96 },
];
const VAULT_TORCHES: readonly TileCoord[] = [
  { tx: 56, ty: 108 }, { tx: 72, ty: 108 }, { tx: 56, ty: 90 }, { tx: 72, ty: 90 },
  { tx: 38, ty: 70 }, { tx: 38, ty: 58 }, { tx: 90, ty: 70 }, { tx: 90, ty: 58 },
  { tx: 54, ty: 46 }, { tx: 74, ty: 46 }, { tx: 52, ty: 28 }, { tx: 76, ty: 28 },
];
const VAULT_PILLARS: readonly TileCoord[] = [
  { tx: 52, ty: 98 }, { tx: 76, ty: 98 }, { tx: 46, ty: 64 }, { tx: 82, ty: 64 },
  { tx: 52, ty: 38 }, { tx: 76, ty: 38 }, { tx: 56, ty: 20 }, { tx: 72, ty: 20 },
];

// ===== OBSTACLE & BUILDING COLLISION =====
function hitsPropList(list: readonly TileCoord[], tx: number, ty: number, radius: number): boolean {
  for (let i = 0; i < list.length; i++) {
    const p = list[i]!;
    if (Math.abs(tx - p.tx) <= radius && Math.abs(ty - p.ty) <= radius) return true;
  }
  return false;
}

export function isVaultWallTile(tx: number, ty: number): boolean {
  if (tx < 26 || tx > 102 || ty < 12 || ty > 118) return true;
  const doorNS = tx >= 60 && tx <= 68;
  const doorEW = ty >= 60 && ty <= 68;
  if ((ty === 82 || ty === 48) && !doorNS) return true;
  if ((tx === 44 || tx === 84) && ty >= 48 && ty <= 82 && !doorEW) return true;
  return false;
}

export function isBlockedMapTile(mapId: number, tx: number, ty: number): boolean {
  const rx = Math.round(tx);
  const ry = Math.round(ty);
  if (mapId === MAP_ID.VOID_VAULT) {
    if (isVaultWallTile(rx, ry)) return true;
    return hitsPropList(VAULT_PILLARS, rx, ry, 0);
  }
  if (mapId === MAP_ID.STARHAVEN_BASE) {
    if (hitsPropList(TOWN_HUTS, rx, ry, 1)) return true;
    if (hitsPropList(TOWN_TREES, rx, ry, 0)) return true;
    return false;
  }
  // Nebula Outpost props
  if (hitsPropList(OUTPOST_CRYSTALS, rx, ry, 0)) return true;
  if (hitsPropList(OUTPOST_RUINS, rx, ry, 0)) return true;
  if (hitsPropList(OUTPOST_FOREST, rx, ry, 0)) return true;
  if (hitsPropList(OUTPOST_PIPES, rx, ry, 0)) return true;
  if (hitsPropList(OUTPOST_MUSHROOMS, rx, ry, 0)) return true;
  return false;
}

// ===== TILE COLORS BY MAP =====
export function getTwilightTileColor(mapId: number, tx: number, ty: number): string {
  const alt = ((tx + ty) & 1) === 0;
  const isCross = Math.abs(tx - TOWN_SPAWN_TX) <= 1 || Math.abs(ty - TOWN_SPAWN_TY) <= 1;
  if (mapId === MAP_ID.STARHAVEN_BASE) {
    if (isCross) return alt ? '#2e384e' : '#263044';
    const inPlaza = tx >= SAFE_ZONE_MIN && tx <= SAFE_ZONE_MAX && ty >= SAFE_ZONE_MIN && ty <= SAFE_ZONE_MAX;
    return inPlaza ? (alt ? '#252e42' : '#1f2738') : (alt ? '#13212c' : '#0f1b24');
  }
  if (mapId === MAP_ID.VOID_VAULT) {
    if (isVaultWallTile(tx, ty)) return alt ? '#272a3b' : '#202333';
    if (Math.hypot(tx - VOID_WEAVER_SANCTUM_TX, ty - VOID_WEAVER_SANCTUM_TY) <= 12) return alt ? '#201836' : '#19132b';
    return alt ? '#1a1d28' : '#151822';
  }
  const inCamp = tx >= SAFE_ZONE_MIN && tx <= SAFE_ZONE_MAX && ty >= SAFE_ZONE_MIN && ty <= SAFE_ZONE_MAX;
  if (inCamp) return alt ? '#263045' : '#20283b';
  if (isCross) return alt ? '#283344' : '#212b3a';
  if (tx < 44 && ty < 44) return alt ? '#132a38' : '#0f2330';
  if (tx > 84 && ty > 78) return alt ? '#1f1830' : '#191326';
  if (tx > 86 && ty < 76) return alt ? '#1c2430' : '#171e28';
  return alt ? '#12262e' : '#0f2027';
}

// ===== ATMOSPHERE: SKY, LANTERN & VIGNETTE =====
export function drawTwilightSky(ctx: CanvasRenderingContext2D, w: number, h: number, mapId: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  if (mapId === MAP_ID.VOID_VAULT) {
    sky.addColorStop(0, '#04050c'); sky.addColorStop(0.6, '#080716'); sky.addColorStop(1, '#0d091f');
  } else if (mapId === MAP_ID.STARHAVEN_BASE) {
    sky.addColorStop(0, '#05070f'); sky.addColorStop(0.55, '#0b1226'); sky.addColorStop(1, '#101d30');
  } else {
    sky.addColorStop(0, '#05070f'); sky.addColorStop(0.55, '#0a0f1f'); sky.addColorStop(1, '#0c1d28');
  }
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
}

export function drawPlayerLanternAndVignette(
  ctx: CanvasRenderingContext2D, proj: IsoProjection, px: number, py: number, mapId: number, pt: ScreenPoint,
): void {
  const p = proj.worldToScreen(px, py, 0, pt);
  const w = proj.viewportW;
  const h = proj.viewportH;
  const r = proj.getTileScale() * (mapId === MAP_ID.VOID_VAULT ? 5.6 : 4.8);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const warm = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, r);
  warm.addColorStop(0, 'rgba(255, 176, 112, 0.24)');
  warm.addColorStop(0.45, 'rgba(255, 148, 86, 0.09)');
  warm.addColorStop(1, 'rgba(255, 120, 60, 0)');
  ctx.fillStyle = warm; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  const darkAlpha = mapId === MAP_ID.VOID_VAULT ? 0.62 : mapId === MAP_ID.STARHAVEN_BASE ? 0.3 : 0.42;
  vig.addColorStop(0, 'rgba(5, 7, 15, 0)');
  vig.addColorStop(1, `rgba(5, 7, 15, ${darkAlpha})`);
  ctx.fillStyle = vig; ctx.fillRect(0, 0, w, h);
}

// ===== SHARED PROP PRIMITIVES =====
function drawLantern(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, flick: number): void {
  const lh = Math.max(20, s * 0.95);
  ctx.fillStyle = '#1b2030'; ctx.fillRect(x - 2, y - lh, 4, lh);
  ctx.fillStyle = '#48526a'; ctx.fillRect(x - 5, y - lh - 2, 10, 3);
  ctx.fillStyle = `rgba(255, 176, 112, ${0.24 * flick})`;
  ctx.beginPath(); ctx.arc(x, y - lh - 4, Math.max(12, s * 0.65), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `rgba(255, 224, 156, ${flick})`; ctx.fillRect(x - 3, y - lh - 7, 6, 6);
}

function drawAlienTree(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, sway: number, teal: boolean): void {
  ctx.fillStyle = 'rgba(5, 8, 16, 0.35)';
  ctx.beginPath(); ctx.ellipse(x, y + 3, s * 0.55, s * 0.25, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = teal ? '#222b3c' : '#3a2c24'; ctx.fillRect(x - 3, y - s * 0.65, 6, s * 0.68);
  const cx = x + sway;
  const cy = y - s * 0.9;
  ctx.fillStyle = teal ? '#144452' : '#1b3e4a';
  ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.7); ctx.lineTo(cx + s * 0.52, cy + s * 0.25); ctx.lineTo(cx - s * 0.52, cy + s * 0.25); ctx.closePath(); ctx.fill();
  ctx.fillStyle = teal ? '#26808f' : '#2f7282';
  ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.62); ctx.lineTo(cx + s * 0.36, cy + s * 0.1); ctx.lineTo(cx - s * 0.24, cy + s * 0.1); ctx.closePath(); ctx.fill();
}

function drawHut(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, flick: number): void {
  const hw = s * 1.4;
  const hh = s * 1.05;
  ctx.fillStyle = 'rgba(5, 7, 15, 0.4)';
  ctx.beginPath(); ctx.ellipse(x, y + 6, hw * 0.72, s * 0.42, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#252b3d'; ctx.fillRect(x - hw * 0.5, y - hh, hw, hh);
  ctx.fillStyle = '#333b52'; ctx.fillRect(x - hw * 0.5, y - hh, hw * 0.45, hh);
  ctx.fillStyle = '#1b2038';
  ctx.beginPath(); ctx.moveTo(x - hw * 0.62, y - hh + 2); ctx.lineTo(x, y - hh - s * 0.7); ctx.lineTo(x + hw * 0.62, y - hh + 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3b4a78'; ctx.fillRect(x - hw * 0.56, y - hh, hw * 1.12, 3);
  ctx.fillStyle = `rgba(255, 176, 112, ${0.22 * flick})`;
  ctx.beginPath(); ctx.arc(x + hw * 0.16, y - hh * 0.5, s * 0.45, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffb070'; ctx.fillRect(x + hw * 0.06, y - hh * 0.64, s * 0.28, s * 0.28);
  ctx.fillStyle = '#ffe5b0'; ctx.fillRect(x + hw * 0.1, y - hh * 0.6, s * 0.14, s * 0.14);
}

// ===== MAP PROP RENDERER =====
export function drawTwilightMapProps(
  ctx: CanvasRenderingContext2D, proj: IsoProjection, mapId: number, pt: ScreenPoint, nowMs: number,
): void {
  const s = proj.getTileScale();
  const flick = 0.8 + 0.2 * Math.sin(nowMs * 0.008);
  const pulse = 0.65 + 0.35 * Math.sin(nowMs * 0.004);
  const sway = Math.sin(nowMs * 0.0018) * 1.8;
  const vis = (x: number, y: number, pad = 90): boolean =>
    x > -pad && x < proj.viewportW + pad && y > -pad - 40 && y < proj.viewportH + pad;

  if (mapId === MAP_ID.STARHAVEN_BASE) {
    for (const h of TOWN_HUTS) { const p = proj.worldToScreen(h.tx, h.ty, 0, pt); if (vis(p.x, p.y, 120)) drawHut(ctx, p.x, p.y, s, flick); }
    for (const l of TOWN_LANTERNS) { const p = proj.worldToScreen(l.tx, l.ty, 0, pt); if (vis(p.x, p.y, 60)) drawLantern(ctx, p.x, p.y, s, flick); }
    for (const t of TOWN_TREES) { const p = proj.worldToScreen(t.tx, t.ty, 0, pt); if (vis(p.x, p.y, 80)) drawAlienTree(ctx, p.x, p.y, s, sway, false); }
    return;
  }

  if (mapId === MAP_ID.VOID_VAULT) {
    const sp = proj.worldToScreen(VOID_WEAVER_SANCTUM_TX, VOID_WEAVER_SANCTUM_TY, 0, pt);
    if (vis(sp.x, sp.y, 240)) {
      ctx.save();
      ctx.strokeStyle = `rgba(182, 102, 255, ${0.42 * pulse})`; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(sp.x, sp.y, s * 4.5, s * 2.5, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgba(102, 232, 255, ${0.28 * pulse})`;
      ctx.beginPath(); ctx.ellipse(sp.x, sp.y, s * 2.9, s * 1.6, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    for (const pl of VAULT_PILLARS) {
      const p = proj.worldToScreen(pl.tx, pl.ty, 0, pt);
      if (vis(p.x, p.y, 70)) {
        ctx.fillStyle = '#242736'; ctx.fillRect(p.x - s * 0.24, p.y - s * 1.4, s * 0.48, s * 1.4);
        ctx.fillStyle = '#383d54'; ctx.fillRect(p.x - s * 0.24, p.y - s * 1.4, s * 0.2, s * 1.4);
        ctx.fillStyle = '#9955ff'; ctx.fillRect(p.x - 2, p.y - s * 0.95, 4, s * 0.5);
      }
    }
    for (const tc of VAULT_TORCHES) { const p = proj.worldToScreen(tc.tx, tc.ty, 0, pt); if (vis(p.x, p.y, 60)) drawLantern(ctx, p.x, p.y, s * 0.9, flick); }
    return;
  }

  for (const cr of OUTPOST_CRYSTALS) {
    const p = proj.worldToScreen(cr.tx, cr.ty, 0, pt);
    if (vis(p.x, p.y, 70)) {
      ctx.fillStyle = `rgba(79, 230, 240, ${0.22 * pulse})`; ctx.beginPath(); ctx.arc(p.x, p.y - s * 0.45, s * 0.72, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#20a8be'; ctx.beginPath(); ctx.moveTo(p.x, p.y - s * 1.05); ctx.lineTo(p.x + s * 0.28, p.y); ctx.lineTo(p.x - s * 0.28, p.y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8ef8ff'; ctx.beginPath(); ctx.moveTo(p.x - 2, p.y - s * 0.95); ctx.lineTo(p.x + s * 0.1, p.y); ctx.lineTo(p.x - s * 0.2, p.y); ctx.closePath(); ctx.fill();
    }
  }
  for (const r of OUTPOST_RUINS) {
    const p = proj.worldToScreen(r.tx, r.ty, 0, pt);
    if (vis(p.x, p.y, 70)) {
      ctx.fillStyle = '#32384c'; ctx.fillRect(p.x - s * 0.28, p.y - s * 1.1, s * 0.56, s * 1.1);
      ctx.fillStyle = '#4c5570'; ctx.fillRect(p.x - s * 0.28, p.y - s * 1.1, s * 0.24, s * 1.1);
      ctx.fillStyle = '#62d9f5'; ctx.fillRect(p.x - 2, p.y - s * 0.7, 4, s * 0.35);
    }
  }
  for (const t of OUTPOST_FOREST) { const p = proj.worldToScreen(t.tx, t.ty, 0, pt); if (vis(p.x, p.y, 80)) drawAlienTree(ctx, p.x, p.y, s, sway, true); }
  for (const pp of OUTPOST_PIPES) {
    const p = proj.worldToScreen(pp.tx, pp.ty, 0, pt);
    if (vis(p.x, p.y, 80)) {
      ctx.fillStyle = '#2d3342'; ctx.fillRect(p.x - s * 0.35, p.y - s * 0.85, s * 0.7, s * 0.85);
      ctx.fillStyle = '#535d73'; ctx.fillRect(p.x - s * 0.35, p.y - s * 0.85, s * 0.22, s * 0.85);
      ctx.fillStyle = '#ff9848'; ctx.fillRect(p.x - s * 0.35, p.y - s * 0.6, s * 0.7, 3);
    }
  }
  for (const m of OUTPOST_MUSHROOMS) {
    const p = proj.worldToScreen(m.tx, m.ty, 0, pt);
    if (vis(p.x, p.y, 70)) {
      ctx.fillStyle = `rgba(224, 92, 208, ${0.24 * pulse})`; ctx.beginPath(); ctx.arc(p.x, p.y - s * 0.38, s * 0.52, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#a89cb8'; ctx.fillRect(p.x - 3, p.y - s * 0.4, 6, s * 0.4);
      ctx.fillStyle = '#e05cd0'; ctx.beginPath(); ctx.ellipse(p.x, p.y - s * 0.42, s * 0.36, s * 0.2, 0, Math.PI, Math.PI * 2); ctx.fill();
    }
  }
}
