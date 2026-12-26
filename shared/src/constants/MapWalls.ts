// made by alienGraphs | shared/src/constants/MapWalls.ts
import { isVaultBlockedTile } from './DungeonTable.js';
import { MAP_ID } from './MapTable.js';

// ===== WALL & OBSTACLE TYPES =====
export interface WallSegment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly height: number;
  readonly style: 0 | 1 | 2;
}

export interface StaticObstacleCircle {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

// ===== STARHAVEN BASE (MAP 0) =====
export const STARHAVEN_WALLS: readonly WallSegment[] = [
  { x1: 46, y1: 46, x2: 61, y2: 46, height: 3.4, style: 0 },
  { x1: 67, y1: 46, x2: 82, y2: 46, height: 3.4, style: 0 },
  { x1: 61, y1: 46, x2: 61, y2: 44, height: 4.2, style: 0 },
  { x1: 67, y1: 46, x2: 67, y2: 44, height: 4.2, style: 0 },
  { x1: 61, y1: 44, x2: 67, y2: 44, height: 4.2, style: 0 },
  { x1: 46, y1: 82, x2: 82, y2: 82, height: 3.4, style: 0 },
  { x1: 46, y1: 46, x2: 46, y2: 82, height: 3.4, style: 0 },
  { x1: 82, y1: 46, x2: 82, y2: 82, height: 3.4, style: 0 },
] as const;

export const STARHAVEN_OBSTACLES: readonly StaticObstacleCircle[] = [
  { x: 64, y: 56, r: 1.8 },
  { x: 53, y: 53, r: 1.5 },
  { x: 75, y: 53, r: 1.5 },
  { x: 53, y: 73, r: 1.5 },
  { x: 75, y: 73, r: 1.5 },
] as const;

// ===== NEBULA OUTPOST (MAP 1) =====
export const OUTPOST_WALLS: readonly WallSegment[] = [
  // Outer perimeter with recessed North (64,16) and South (64,115) gates
  { x1: 14, y1: 14, x2: 61, y2: 14, height: 3.8, style: 1 },
  { x1: 67, y1: 14, x2: 114, y2: 14, height: 3.8, style: 1 },
  { x1: 61, y1: 14, x2: 61, y2: 12, height: 4.6, style: 1 },
  { x1: 67, y1: 14, x2: 67, y2: 12, height: 4.6, style: 1 },
  { x1: 61, y1: 12, x2: 67, y2: 12, height: 4.6, style: 1 },
  { x1: 14, y1: 116, x2: 61, y2: 116, height: 3.8, style: 1 },
  { x1: 67, y1: 116, x2: 114, y2: 116, height: 3.8, style: 1 },
  { x1: 61, y1: 116, x2: 61, y2: 118, height: 4.6, style: 1 },
  { x1: 67, y1: 116, x2: 67, y2: 118, height: 4.6, style: 1 },
  { x1: 61, y1: 118, x2: 67, y2: 118, height: 4.6, style: 1 },
  { x1: 14, y1: 14, x2: 14, y2: 116, height: 3.8, style: 1 },
  { x1: 114, y1: 14, x2: 114, y2: 116, height: 3.8, style: 1 },
  // Inner sanctuary bunker walls [48..79, 48..79] with 8-tile gateways (60..68)
  { x1: 48, y1: 48, x2: 60, y2: 48, height: 2.8, style: 1 },
  { x1: 68, y1: 48, x2: 79, y2: 48, height: 2.8, style: 1 },
  { x1: 48, y1: 79, x2: 60, y2: 79, height: 2.8, style: 1 },
  { x1: 68, y1: 79, x2: 79, y2: 79, height: 2.8, style: 1 },
  { x1: 48, y1: 48, x2: 48, y2: 60, height: 2.8, style: 1 },
  { x1: 48, y1: 68, x2: 48, y2: 79, height: 2.8, style: 1 },
  { x1: 79, y1: 48, x2: 79, y2: 60, height: 2.8, style: 1 },
  { x1: 79, y1: 68, x2: 79, y2: 79, height: 2.8, style: 1 },
] as const;

// ===== VOID VAULT (MAP 2) =====
export const VAULT_WALLS: readonly WallSegment[] = [
  { x1: 26, y1: 12, x2: 102, y2: 12, height: 4.4, style: 2 },
  { x1: 26, y1: 118, x2: 102, y2: 118, height: 4.4, style: 2 },
  { x1: 26, y1: 12, x2: 26, y2: 118, height: 4.4, style: 2 },
  { x1: 102, y1: 12, x2: 102, y2: 118, height: 4.4, style: 2 },
  // Horizontal chamber dividers (y=82, y=48) with doorway gap x in [60..68]
  { x1: 26, y1: 82, x2: 59, y2: 82, height: 3.8, style: 2 },
  { x1: 69, y1: 82, x2: 102, y2: 82, height: 3.8, style: 2 },
  { x1: 26, y1: 48, x2: 59, y2: 48, height: 3.8, style: 2 },
  { x1: 69, y1: 48, x2: 102, y2: 48, height: 3.8, style: 2 },
  // Vertical chamber dividers (x=44, x=84) with doorway gap y in [60..68]
  { x1: 44, y1: 48, x2: 44, y2: 59, height: 3.6, style: 2 },
  { x1: 44, y1: 69, x2: 44, y2: 82, height: 3.6, style: 2 },
  { x1: 84, y1: 48, x2: 84, y2: 59, height: 3.6, style: 2 },
  { x1: 84, y1: 69, x2: 84, y2: 82, height: 3.6, style: 2 },
] as const;

const EMPTY_OBSTACLES: readonly StaticObstacleCircle[] = [] as const;
const WALL_HALF_THICKNESS_SQ = 0.55 * 0.55;

// ===== GEOMETRY & COLLISION HELPERS =====
export function getMapWallSegments(mapId: number): readonly WallSegment[] {
  if (mapId === MAP_ID.STARHAVEN_BASE) {
    return STARHAVEN_WALLS;
  }
  if (mapId === MAP_ID.VOID_VAULT) {
    return VAULT_WALLS;
  }
  return OUTPOST_WALLS;
}

export function getMapObstacleCircles(mapId: number): readonly StaticObstacleCircle[] {
  if (mapId === MAP_ID.STARHAVEN_BASE) {
    return STARHAVEN_OBSTACLES;
  }
  return EMPTY_OBSTACLES;
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) {
    const ox = px - x1;
    const oy = py - y1;
    return ox * ox + oy * oy;
  }
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  if (t < 0) {
    t = 0;
  } else if (t > 1) {
    t = 1;
  }
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  const rx = px - cx;
  const ry = py - cy;
  return rx * rx + ry * ry;
}

export function isMapWallBlocked(
  mapId: number,
  x: number,
  y: number,
  unlockedDoorsMask = 0,
): boolean {
  if (mapId === MAP_ID.VOID_VAULT) {
    return isVaultBlockedTile(Math.round(x), Math.round(y), unlockedDoorsMask);
  }
  if (mapId === MAP_ID.STARHAVEN_BASE) {
    if (x < 46.5 || x > 81.5 || y > 81.5) {
      return true;
    }
    if (y < 46.5 && (x < 61.5 || x > 66.5 || y < 44.5)) {
      return true;
    }
  } else {
    if (x < 14.5 || x > 113.5) {
      return true;
    }
    if (y < 14.5 && (x < 61.5 || x > 66.5 || y < 12.5)) {
      return true;
    }
    if (y > 115.5 && (x < 61.5 || x > 66.5 || y > 117.5)) {
      return true;
    }
  }

  const walls = getMapWallSegments(mapId);
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i]!;
    if (pointToSegmentDistSq(x, y, w.x1, w.y1, w.x2, w.y2) <= WALL_HALF_THICKNESS_SQ) {
      return true;
    }
  }

  const obstacles = getMapObstacleCircles(mapId);
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i]!;
    const dx = x - o.x;
    const dy = y - o.y;
    if (dx * dx + dy * dy <= o.r * o.r) {
      return true;
    }
  }
  return false;
}
