// made by alienGraphs | shared/src/math/GridMath.ts
import {
  AOI_CELL_SHIFT,
  AOI_GRID_SIZE,
  MAP_SIZE,
  SAFE_ZONE_MAX,
  SAFE_ZONE_MIN,
} from '../constants/WorldConstants.js';

export const TILE_FLAG_WALKABLE = 0x01;
export const TILE_FLAG_SAFE_ZONE = 0x02;

const TILE_COUNT = MAP_SIZE * MAP_SIZE;
export const TILE_FLAGS: Uint8Array = new Uint8Array(TILE_COUNT);

for (let ty = 0; ty < MAP_SIZE; ty++) {
  const rowOffset = ty * MAP_SIZE;
  const inSafeY = ty >= SAFE_ZONE_MIN && ty <= SAFE_ZONE_MAX;
  for (let tx = 0; tx < MAP_SIZE; tx++) {
    let flags = TILE_FLAG_WALKABLE;
    if (inSafeY && tx >= SAFE_ZONE_MIN && tx <= SAFE_ZONE_MAX) {
      flags |= TILE_FLAG_SAFE_ZONE;
    }
    TILE_FLAGS[rowOffset + tx] = flags;
  }
}

export function clampTile(value: number): number {
  const intVal = value | 0;
  if (intVal < 0) {
    return 0;
  }
  if (intVal >= MAP_SIZE) {
    return MAP_SIZE - 1;
  }
  return intVal;
}

export function isValidTile(tx: number, ty: number): boolean {
  return tx >= 0 && tx < MAP_SIZE && ty >= 0 && ty < MAP_SIZE;
}

export function getTileFlags(tx: number, ty: number): number {
  const ix = tx | 0;
  const iy = ty | 0;
  if (!isValidTile(ix, iy)) {
    return 0;
  }
  return TILE_FLAGS[iy * MAP_SIZE + ix] ?? 0;
}

export function isTileWalkable(tx: number, ty: number): boolean {
  return (getTileFlags(tx, ty) & TILE_FLAG_WALKABLE) !== 0;
}

export function isInSafeZone(tx: number, ty: number): boolean {
  return (getTileFlags(tx, ty) & TILE_FLAG_SAFE_ZONE) !== 0;
}

export function chebyshevDistance(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax > bx ? ax - bx : bx - ax;
  const dy = ay > by ? ay - by : by - ay;
  return dx > dy ? dx : dy;
}

export function manhattanDistance(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax > bx ? ax - bx : bx - ax;
  const dy = ay > by ? ay - by : by - ay;
  return dx + dy;
}

export function tileToAoiCellX(tx: number): number {
  return clampTile(tx) >>> AOI_CELL_SHIFT;
}

export function tileToAoiCellY(ty: number): number {
  return clampTile(ty) >>> AOI_CELL_SHIFT;
}

export function tileToAoiBucketIndex(tx: number, ty: number): number {
  const cx = tileToAoiCellX(tx);
  const cy = tileToAoiCellY(ty);
  return cy * AOI_GRID_SIZE + cx;
}

export function computeFacingDirection(
  fromTx: number,
  fromTy: number,
  toTx: number,
  toTy: number,
): number {
  const dx = toTx - fromTx;
  const dy = toTy - fromTy;
  if (dx === 0 && dy < 0) {
    return 0;
  }
  if (dx > 0 && dy < 0) {
    return 1;
  }
  if (dx > 0 && dy === 0) {
    return 2;
  }
  if (dx > 0 && dy > 0) {
    return 3;
  }
  if (dx === 0 && dy > 0) {
    return 4;
  }
  if (dx < 0 && dy > 0) {
    return 5;
  }
  if (dx < 0 && dy === 0) {
    return 6;
  }
  if (dx < 0 && dy < 0) {
    return 7;
  }
  return 0;
}

export function packInventorySlot(itemId: number, qty: number): number {
  return (((itemId & 0xffff) << 16) | (qty & 0xffff)) >>> 0;
}

export function unpackInventoryItemId(packed: number): number {
  return (packed >>> 16) & 0xffff;
}

export function unpackInventoryQty(packed: number): number {
  return packed & 0xffff;
}
