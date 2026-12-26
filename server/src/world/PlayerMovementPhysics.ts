// made by alienGraphs | server/src/world/PlayerMovementPhysics.ts
import {
  ENTITY_ANIM_STATE,
  MAP_ID,
  TOWN_SPAWN_TX,
  TOWN_SPAWN_TY,
  clampTile,
  computeFacingDirection,
  getMonsterFootprintRadius,
  isMapWallBlocked,
  isSafeTileOnMap,
} from '@rpg/shared';
import type { MonsterPool } from './MonsterPool.js';
import type { PlayerPool } from './PlayerPool.js';

// ===== MOVEMENT & COLLISION CONSTANTS =====
export const WALK_SPEED_TILES_PER_TICK = 0.36;
export const RUN_SPEED_TILES_PER_TICK = 0.68;
export const PLAYER_COLLISION_RADIUS = 0.42;
export const MAX_PICKUP_DISTANCE_TILES = 2.6;
export const MAX_INTERACT_DISTANCE_TILES = 2.6;
const ARRIVE_EPSILON = 0.08;

// ===== CONTINUOUS STEP WITH WALL AXIS-SLIDING & SOLID ENEMY COLLISION =====
export function stepPlayerContinuousMove(
  players: PlayerPool,
  slot: number,
  markPersistenceDirty: (slot: number) => void,
  onEnteredSafeZone: ((slot: number) => void) | undefined,
  isBlockedTile: ((mapId: number, tx: number, ty: number) => boolean) | undefined,
  monsters: MonsterPool | undefined,
  unlockedDoorMask: number,
): void {
  const cx = players.fx[slot] ?? (players.tx[slot] ?? TOWN_SPAWN_TX);
  const cy = players.fy[slot] ?? (players.ty[slot] ?? TOWN_SPAWN_TY);
  const gx = players.targetTx[slot] ?? Math.round(cx);
  const gy = players.targetTy[slot] ?? Math.round(cy);
  const dx = gx - cx;
  const dy = gy - cy;
  const dist = Math.hypot(dx, dy);

  if (dist <= ARRIVE_EPSILON) {
    if (cx !== gx || cy !== gy) {
      players.fx[slot] = gx;
      players.fy[slot] = gy;
      players.tx[slot] = clampTile(gx);
      players.ty[slot] = clampTile(gy);
      players.dirtyMask[slot] = 1;
    }
    if ((players.animState[slot] ?? 0) === ENTITY_ANIM_STATE.WALK) {
      players.animState[slot] = ENTITY_ANIM_STATE.IDLE;
      players.dirtyMask[slot] = 1;
    }
    return;
  }

  const mapId = players.prog.mapId[slot] ?? MAP_ID.NEBULA_OUTPOST;
  const wasSafe = isSafeTileOnMap(mapId, Math.round(cx), Math.round(cy));
  const speed = (players.running[slot] ?? 1) === 1
    ? RUN_SPEED_TILES_PER_TICK
    : WALK_SPEED_TILES_PER_TICK;
  const step = dist < speed ? dist : speed;
  const vx = (dx / dist) * step;
  const vy = (dy / dist) * step;
  const candX = cx + vx;
  const candY = cy + vy;

  const blocked = (x: number, y: number): boolean => {
    if (isMapWallBlocked(mapId, x, y, unlockedDoorMask)) {
      return true;
    }
    if (isBlockedTile !== undefined && isBlockedTile(mapId, Math.round(x), Math.round(y))) {
      return true;
    }
    return false;
  };

  let resX = cx;
  let resY = cy;
  if (!blocked(candX, candY)) {
    resX = candX;
    resY = candY;
  } else if (!blocked(candX, cy)) {
    resX = candX;
    resY = cy;
  } else if (!blocked(cx, candY)) {
    resX = cx;
    resY = candY;
  } else {
    players.facing[slot] = computeFacingDirection(dx, dy);
    players.targetTx[slot] = clampTile(Math.round(cx));
    players.targetTy[slot] = clampTile(Math.round(cy));
    players.animState[slot] = ENTITY_ANIM_STATE.IDLE;
    players.dirtyMask[slot] = 1;
    return;
  }

  // ===== SOLID ENEMY CIRCLE COLLISION + TANGENT SLIDE =====
  if (monsters !== undefined) {
    let pushed = false;
    for (let m = 0; m < monsters.capacity; m++) {
      if ((monsters.active[m] ?? 0) === 0 || (monsters.alive[m] ?? 0) === 0) continue;
      if ((monsters.mapId[m] ?? MAP_ID.NEBULA_OUTPOST) !== mapId) continue;
      const mx = monsters.tx[m] ?? 0;
      const my = monsters.ty[m] ?? 0;
      const minR =
        getMonsterFootprintRadius(monsters.archetype[m] ?? 1, monsters.variant[m] ?? 0) +
        PLAYER_COLLISION_RADIUS;
      const odx = resX - mx;
      const ody = resY - my;
      const dSq = odx * odx + ody * ody;
      if (dSq < minR * minR) {
        const d = Math.sqrt(dSq);
        let nxPush = 0;
        let nyPush = 0;
        if (d > 0.0001) {
          nxPush = odx / d;
          nyPush = ody / d;
        } else {
          const toGoalLen = Math.hypot(cx - mx, cy - my);
          nxPush = toGoalLen > 0.0001 ? (cx - mx) / toGoalLen : 0;
          nyPush = toGoalLen > 0.0001 ? (cy - my) / toGoalLen : 1;
        }
        const pushX = mx + nxPush * minR;
        const pushY = my + nyPush * minR;
        if (!blocked(pushX, pushY)) {
          resX = pushX;
          resY = pushY;
        } else {
          resX = cx;
          resY = cy;
        }
        pushed = true;
      }
    }
    if (pushed && Math.hypot(resX - cx, resY - cy) < 0.01) {
      players.facing[slot] = computeFacingDirection(dx, dy);
      players.animState[slot] = ENTITY_ANIM_STATE.IDLE;
      players.dirtyMask[slot] = 1;
      return;
    }
  }

  players.fx[slot] = resX;
  players.fy[slot] = resY;
  const ntx = clampTile(Math.round(resX));
  const nty = clampTile(Math.round(resY));
  players.tx[slot] = ntx;
  players.ty[slot] = nty;
  players.facing[slot] = computeFacingDirection(dx, dy);
  players.animState[slot] = ENTITY_ANIM_STATE.WALK;
  players.dirtyMask[slot] = 1;
  markPersistenceDirty(slot);
  if (!wasSafe && isSafeTileOnMap(mapId, ntx, nty) && onEnteredSafeZone !== undefined) {
    onEnteredSafeZone(slot);
  }
}

export function isWithinInteractionRange(
  px: number,
  py: number,
  tx: number,
  ty: number,
  maxDist: number = MAX_INTERACT_DISTANCE_TILES,
): boolean {
  return Math.hypot(px - tx, py - ty) <= maxDist;
}
