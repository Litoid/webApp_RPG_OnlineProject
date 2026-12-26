// made by alienGraphs | client/src/render/WallRenderer.ts
import { getMapSpec, getMapWallSegments, type WallSegment } from '@rpg/shared';
import type { IsoProjection, ScreenPoint } from './IsoProjection.js';

// ===== WALL STYLE PALETTES =====
interface WallPalette {
  readonly faceDark: string;
  readonly faceLight: string;
  readonly topCap: string;
  readonly trim: string;
  readonly glow: string;
  readonly archStone: string;
}

const WALL_PALETTES: readonly [WallPalette, WallPalette, WallPalette] = [
  // 0: Starhaven Base — sleek navy-silver fortress stone + cyan trim
  {
    faceDark: '#1c2438',
    faceLight: '#2c3854',
    topCap: '#3e4d70',
    trim: '#52e6f5',
    glow: 'rgba(82, 230, 245, 0.35)',
    archStone: '#323f5e',
  },
  // 1: Nebula Outpost — weathered titanium bunker + teal-gold trim
  {
    faceDark: '#1b2833',
    faceLight: '#2a3d4d',
    topCap: '#3c5366',
    trim: '#58f0d4',
    glow: 'rgba(88, 240, 212, 0.32)',
    archStone: '#2f4556',
  },
  // 2: Void Vault — obsidian monolith stone + violet-magenta runes
  {
    faceDark: '#161428',
    faceLight: '#262142',
    topCap: '#38305c',
    trim: '#b868ff',
    glow: 'rgba(184, 104, 255, 0.38)',
    archStone: '#2d2650',
  },
];

// ===== CHUNKED 3D WALL DRAW =====
interface WallChunk {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly height: number;
  readonly style: 0 | 1 | 2;
  readonly depth: number;
}

function drawWallQuad(
  ctx: CanvasRenderingContext2D,
  proj: IsoProjection,
  chunk: WallChunk,
  p0: ScreenPoint,
  p1: ScreenPoint,
  p2: ScreenPoint,
  p3: ScreenPoint,
  nowMs: number,
): void {
  const pal = WALL_PALETTES[chunk.style] ?? WALL_PALETTES[0];
  const b0 = proj.worldToScreen(chunk.x1, chunk.y1, 0, p0);
  const b1 = proj.worldToScreen(chunk.x2, chunk.y2, 0, p1);
  const t0 = proj.worldToScreen(chunk.x1, chunk.y1, chunk.height, p2);
  const t1 = proj.worldToScreen(chunk.x2, chunk.y2, chunk.height, p3);

  const minX = Math.min(b0.x, b1.x, t0.x, t1.x);
  const maxX = Math.max(b0.x, b1.x, t0.x, t1.x);
  const minY = Math.min(b0.y, b1.y, t0.y, t1.y);
  const maxY = Math.max(b0.y, b1.y, t0.y, t1.y);
  if (maxX < -60 || minX > proj.viewportW + 60 || maxY < -60 || minY > proj.viewportH + 60) {
    return;
  }

  // Ground ambient shadow along wall base
  ctx.strokeStyle = 'rgba(4, 6, 14, 0.42)';
  ctx.lineWidth = Math.max(4, proj.getTileScale() * 0.22);
  ctx.beginPath();
  ctx.moveTo(b0.x, b0.y + 2);
  ctx.lineTo(b1.x, b1.y + 2);
  ctx.stroke();

  // Main bevelled vertical face
  const grad = ctx.createLinearGradient(t0.x, t0.y, b1.x, b1.y);
  grad.addColorStop(0, pal.faceLight);
  grad.addColorStop(0.55, pal.faceDark);
  grad.addColorStop(1, pal.faceDark);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(b0.x, b0.y);
  ctx.lineTo(b1.x, b1.y);
  ctx.lineTo(t1.x, t1.y);
  ctx.lineTo(t0.x, t0.y);
  ctx.closePath();
  ctx.fill();

  // Subtle architectural stone edge
  ctx.strokeStyle = 'rgba(10, 14, 24, 0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Top parapet cap bevel strip
  ctx.strokeStyle = pal.topCap;
  ctx.lineWidth = Math.max(3.5, proj.getTileScale() * 0.14);
  ctx.beginPath();
  ctx.moveTo(t0.x, t0.y);
  ctx.lineTo(t1.x, t1.y);
  ctx.stroke();

  // Glowing sci-fi trim strip near upper third
  const pulse = 0.72 + 0.28 * Math.sin(nowMs * 0.003 + (chunk.x1 + chunk.y1) * 0.25);
  const f1x = b0.x + (t0.x - b0.x) * 0.76;
  const f1y = b0.y + (t0.y - b0.y) * 0.76;
  const f2x = b1.x + (t1.x - b1.x) * 0.76;
  const f2y = b1.y + (t1.y - b1.y) * 0.76;
  ctx.strokeStyle = pal.trim;
  ctx.globalAlpha = 0.55 * pulse;
  ctx.lineWidth = Math.max(1.4, proj.getTileScale() * 0.045);
  ctx.beginPath();
  ctx.moveTo(f1x, f1y);
  ctx.lineTo(f2x, f2y);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

// ===== RECESSED STAR-GATE ARCHWAY FOR PORTALS =====
function drawStarGateArchway(
  ctx: CanvasRenderingContext2D,
  proj: IsoProjection,
  tx: number,
  ty: number,
  style: 0 | 1 | 2,
  p0: ScreenPoint,
  p1: ScreenPoint,
  p2: ScreenPoint,
  p3: ScreenPoint,
  nowMs: number,
): void {
  const pal = WALL_PALETTES[style] ?? WALL_PALETTES[0];
  const s = proj.getTileScale();
  const pulse = 0.65 + 0.35 * Math.sin(nowMs * 0.005);
  const left = proj.worldToScreen(tx - 1.9, ty, 0, p0);
  const right = proj.worldToScreen(tx + 1.9, ty, 0, p1);
  const topL = proj.worldToScreen(tx - 1.9, ty, 3.2, p2);
  const topR = proj.worldToScreen(tx + 1.9, ty, 3.2, p3);

  if (Math.max(left.x, right.x) < -120 || Math.min(left.x, right.x) > proj.viewportW + 120) {
    return;
  }

  ctx.save();
  // Heavy stone gatehouse pillars anchored flush to wall gap
  const pw = Math.max(10, s * 0.42);
  for (const [bx, by, txp, typ] of [
    [left.x, left.y, topL.x, topL.y],
    [right.x, right.y, topR.x, topR.y],
  ] as const) {
    ctx.fillStyle = pal.faceDark;
    ctx.beginPath();
    ctx.moveTo(bx - pw * 0.5, by);
    ctx.lineTo(bx + pw * 0.5, by);
    ctx.lineTo(txp + pw * 0.45, typ);
    ctx.lineTo(txp - pw * 0.45, typ);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = pal.trim;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(bx, by - 4);
    ctx.lineTo(txp, typ + 4);
    ctx.stroke();
  }

  // Overhead lintel beam spanning the gatehouse
  ctx.fillStyle = pal.archStone;
  ctx.strokeStyle = pal.topCap;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(topL.x - pw * 0.55, topL.y + s * 0.28);
  ctx.lineTo(topR.x + pw * 0.55, topR.y + s * 0.28);
  ctx.lineTo(topR.x + pw * 0.45, topR.y - s * 0.22);
  ctx.lineTo(topL.x - pw * 0.45, topL.y - s * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle recessed portal energy glow strip beneath lintel
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = pal.glow;
  ctx.lineWidth = Math.max(3, s * 0.14 * pulse);
  ctx.beginPath();
  ctx.moveTo(topL.x, topL.y + s * 0.16);
  ctx.lineTo(topR.x, topR.y + s * 0.16);
  ctx.stroke();
  ctx.restore();
}

// ===== PUBLIC WALL & PORTAL ARCH RENDERER =====
export function drawMapWalls(
  ctx: CanvasRenderingContext2D,
  proj: IsoProjection,
  mapId: number,
  nowMs: number,
  p0: ScreenPoint,
  p1: ScreenPoint,
  p2: ScreenPoint,
  p3: ScreenPoint,
): void {
  const segments: readonly WallSegment[] = getMapWallSegments(mapId);
  const chunks: WallChunk[] = [];
  const stepTiles = 6;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!;
    const dist = Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1);
    const n = Math.max(1, Math.ceil(dist / stepTiles));
    for (let k = 0; k < n; k++) {
      const tA = k / n;
      const tB = (k + 1) / n;
      const x1 = seg.x1 + (seg.x2 - seg.x1) * tA;
      const y1 = seg.y1 + (seg.y2 - seg.y1) * tA;
      const x2 = seg.x1 + (seg.x2 - seg.x1) * tB;
      const y2 = seg.y1 + (seg.y2 - seg.y1) * tB;
      const mid = proj.worldToScreen((x1 + x2) * 0.5, (y1 + y2) * 0.5, 0, p0);
      chunks.push({ x1, y1, x2, y2, height: seg.height, style: seg.style, depth: mid.depth });
    }
  }

  chunks.sort((a, b) => a.depth - b.depth);
  ctx.save();
  for (let i = 0; i < chunks.length; i++) {
    drawWallQuad(ctx, proj, chunks[i]!, p0, p1, p2, p3, nowMs);
  }
  ctx.restore();

  // Anchor Star-Gate archways flush over every map portal
  const spec = getMapSpec(mapId);
  const style: 0 | 1 | 2 = mapId === 0 ? 0 : mapId === 2 ? 2 : 1;
  for (let i = 0; i < spec.portals.length; i++) {
    const portal = spec.portals[i]!;
    drawStarGateArchway(ctx, proj, portal.tx, portal.ty, style, p0, p1, p2, p3, nowMs);
  }
}
