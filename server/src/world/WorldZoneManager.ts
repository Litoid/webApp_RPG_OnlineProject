// made by alienGraphs | server/src/world/WorldZoneManager.ts
import {
  ENTITY_ANIM_STATE,
  ENTITY_KIND,
  ITEM_ID,
  ITEM_RARITY,
  MAP_TABLE,
  NPC_KIND,
  getMapSpec,
  isTickReached,
  type EntityRecord,
  type MapChestSpec,
  type MapNpcSpec,
  type MapPortalSpec,
} from '@rpg/shared';
import type { DropPool } from './DropPool.js';
import { MAX_INTERACT_DISTANCE_TILES, isWithinInteractionRange } from './PlayerMovementPhysics.js';
import type { PlayerPool } from './PlayerPool.js';

export const NPC_ENTITY_ID_BASE = 2000;
export const PORTAL_ENTITY_ID_BASE = 2100;
export const CHEST_ENTITY_ID_BASE = 2200;
const CHEST_RESPAWN_TICKS = 600;
const INTERACT_RANGE_TILES = MAX_INTERACT_DISTANCE_TILES;

export interface ZoneInteractCallbacks {
  onMapChange(slot: number, mapId: number, tx: number, ty: number): void;
  onHealed(slot: number, hpDelta: number, newHp: number): void;
  onChestOpen(chestEntityId: number, itemId: number, rarity: number, qty: number): void;
  onProgressionChanged(slot: number): void;
  onVitalsChanged(slot: number): void;
  markDirty(slot: number): void;
}

const LOOT_GEAR_TIER1: readonly number[] = [
  ITEM_ID.NOVICE_KNIFE,
  ITEM_ID.APPRENTICE_STAFF,
  ITEM_ID.COTTON_SHIRT,
  ITEM_ID.RUNE_CIRCLET,
  ITEM_ID.STAR_RING,
];

const LOOT_GEAR_TIER2: readonly number[] = [
  ITEM_ID.STARWOOD_STAFF,
  ITEM_ID.HUNTER_BOW,
  ITEM_ID.ASTRAL_COAT,
  ITEM_ID.COMET_HAT,
  ITEM_ID.VOID_HELM,
  ITEM_ID.NOVA_LOOP,
];

export class WorldZoneManager {
  private readonly npcs: MapNpcSpec[];
  private readonly portals: MapPortalSpec[];
  private readonly chests: MapChestSpec[];
  private readonly chestRespawnTick: Uint32Array;
  private rng: number;

  constructor() {
    this.npcs = [];
    this.portals = [];
    this.chests = [];
    for (let m = 0; m < MAP_TABLE.length; m++) {
      const spec = MAP_TABLE[m];
      if (spec === undefined) continue;
      for (let i = 0; i < spec.npcs.length; i++) {
        const n = spec.npcs[i];
        if (n !== undefined) this.npcs.push(n);
      }
      for (let i = 0; i < spec.portals.length; i++) {
        const p = spec.portals[i];
        if (p !== undefined) this.portals.push(p);
      }
      for (let i = 0; i < spec.chests.length; i++) {
        const c = spec.chests[i];
        if (c !== undefined) this.chests.push(c);
      }
    }
    this.chestRespawnTick = new Uint32Array(this.chests.length);
    this.rng = 0x7f4a7c15;
  }

  private nextRand(): number {
    let x = this.rng >>> 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rng = x >>> 0;
    return this.rng;
  }

  fillZoneEntities(
    mapId: number,
    recordPool: EntityRecord[],
    outList: EntityRecord[],
    outIds: Uint16Array,
    startIdx: number,
    currentTick: number,
  ): number {
    let writeIdx = startIdx;
    for (let i = 0; i < this.npcs.length && writeIdx < recordPool.length; i++) {
      const n = this.npcs[i];
      if (n === undefined || n.mapId !== mapId) continue;
      const rec = recordPool[writeIdx];
      if (rec === undefined) break;
      const id = NPC_ENTITY_ID_BASE + n.id;
      rec.entityId = id;
      rec.kind = ENTITY_KIND.NPC;
      rec.archetypeOrItemId = n.npcKind;
      rec.tx = n.tx;
      rec.ty = n.ty;
      rec.facingAndFlags = 4;
      rec.animState = ENTITY_ANIM_STATE.IDLE;
      rec.hpOrQty = 1;
      rec.maxHpOrLockTicks = 1;
      outIds[writeIdx] = id;
      outList.push(rec);
      writeIdx += 1;
    }
    for (let i = 0; i < this.portals.length && writeIdx < recordPool.length; i++) {
      const p = this.portals[i];
      if (p === undefined || p.fromMap !== mapId) continue;
      const rec = recordPool[writeIdx];
      if (rec === undefined) break;
      const id = PORTAL_ENTITY_ID_BASE + p.id;
      rec.entityId = id;
      rec.kind = ENTITY_KIND.PORTAL;
      rec.archetypeOrItemId = p.toMap;
      rec.tx = p.tx;
      rec.ty = p.ty;
      rec.facingAndFlags = 0;
      rec.animState = ENTITY_ANIM_STATE.IDLE;
      rec.hpOrQty = 1;
      rec.maxHpOrLockTicks = 1;
      outIds[writeIdx] = id;
      outList.push(rec);
      writeIdx += 1;
    }
    for (let i = 0; i < this.chests.length && writeIdx < recordPool.length; i++) {
      const c = this.chests[i];
      if (c === undefined || c.mapId !== mapId) continue;
      const respawnAt = this.chestRespawnTick[i] ?? 0;
      const isOpen = respawnAt > 0 && !isTickReached(currentTick, respawnAt);
      const rec = recordPool[writeIdx];
      if (rec === undefined) break;
      const id = CHEST_ENTITY_ID_BASE + c.id;
      rec.entityId = id;
      rec.kind = ENTITY_KIND.CHEST;
      rec.archetypeOrItemId = c.tier;
      rec.tx = c.tx;
      rec.ty = c.ty;
      rec.facingAndFlags = isOpen ? 1 : 0;
      rec.animState = isOpen ? ENTITY_ANIM_STATE.DEAD : ENTITY_ANIM_STATE.IDLE;
      rec.hpOrQty = isOpen ? 0 : 1;
      rec.maxHpOrLockTicks = 1;
      outIds[writeIdx] = id;
      outList.push(rec);
      writeIdx += 1;
    }
    return writeIdx;
  }

  stepPortals(
    players: PlayerPool,
    onMapChange: (slot: number, mapId: number, tx: number, ty: number) => void,
  ): void {
    for (let slot = 0; slot < players.capacity; slot++) {
      if ((players.active[slot] ?? 0) === 0 || (players.dead[slot] ?? 0) === 1) continue;
      const mapId = players.prog.mapId[slot] ?? 0;
      const px = players.tx[slot] ?? 0;
      const py = players.ty[slot] ?? 0;
      for (let i = 0; i < this.portals.length; i++) {
        const p = this.portals[i];
        if (p !== undefined && p.fromMap === mapId && p.tx === px && p.ty === py) {
          this.teleportPlayer(players, slot, p.toMap, p.destTx, p.destTy, onMapChange);
          break;
        }
      }
    }
  }

  interact(
    players: PlayerPool,
    drops: DropPool,
    slot: number,
    targetEntityId: number,
    option: number,
    currentTick: number,
    cb: ZoneInteractCallbacks,
  ): boolean {
    const mapId = players.prog.mapId[slot] ?? 0;
    const tx = players.tx[slot] ?? 0;
    const ty = players.ty[slot] ?? 0;
    const rawFx = players.fx[slot] ?? tx;
    const rawFy = players.fy[slot] ?? ty;
    const px = Math.abs(rawFx - tx) <= 1.5 ? rawFx : tx;
    const py = Math.abs(rawFy - ty) <= 1.5 ? rawFy : ty;

    if (targetEntityId >= CHEST_ENTITY_ID_BASE && targetEntityId < CHEST_ENTITY_ID_BASE + 100) {
      const chestId = targetEntityId - CHEST_ENTITY_ID_BASE;
      for (let i = 0; i < this.chests.length; i++) {
        const c = this.chests[i];
        if (c === undefined || c.id !== chestId || c.mapId !== mapId) continue;
        if (!isWithinInteractionRange(px, py, c.tx, c.ty, INTERACT_RANGE_TILES)) return false;
        const respawnAt = this.chestRespawnTick[i] ?? 0;
        if (respawnAt > 0 && !isTickReached(currentTick, respawnAt)) return false;
        this.chestRespawnTick[i] = (currentTick + CHEST_RESPAWN_TICKS) >>> 0;
        const playerId = players.entityId[slot] ?? 0;
        const table = c.tier >= 2 ? LOOT_GEAR_TIER2 : LOOT_GEAR_TIER1;
        for (let k = 0; k < 2; k++) {
          const itemId = table[this.nextRand() % table.length] ?? ITEM_ID.RED_POTION;
          const roll = this.nextRand() % 100;
          const rarity =
            c.tier >= 3 && roll < 25
              ? ITEM_RARITY.PURPLE
              : roll < 20 + c.tier * 12
                ? ITEM_RARITY.GOLD
                : roll < 65
                  ? ITEM_RARITY.BLUE
                  : ITEM_RARITY.WHITE;
          drops.spawnDrop(itemId, 1, c.tx + k, c.ty, playerId, currentTick, mapId, rarity);
          cb.onChestOpen(targetEntityId, itemId, rarity, 1);
        }
        return true;
      }
      return false;
    }

    if (targetEntityId >= PORTAL_ENTITY_ID_BASE && targetEntityId < PORTAL_ENTITY_ID_BASE + 100) {
      const portalId = targetEntityId - PORTAL_ENTITY_ID_BASE;
      for (let i = 0; i < this.portals.length; i++) {
        const p = this.portals[i];
        if (p === undefined || p.id !== portalId || p.fromMap !== mapId) continue;
        if (!isWithinInteractionRange(px, py, p.tx, p.ty, INTERACT_RANGE_TILES)) return false;
        this.teleportPlayer(players, slot, p.toMap, p.destTx, p.destTy, cb.onMapChange);
        cb.onProgressionChanged(slot);
        cb.markDirty(slot);
        return true;
      }
      return false;
    }

    if (targetEntityId >= NPC_ENTITY_ID_BASE && targetEntityId < NPC_ENTITY_ID_BASE + 100) {
      const npcId = targetEntityId - NPC_ENTITY_ID_BASE;
      for (let i = 0; i < this.npcs.length; i++) {
        const n = this.npcs[i];
        if (n === undefined || n.id !== npcId || n.mapId !== mapId) continue;
        if (!isWithinInteractionRange(px, py, n.tx, n.ty, INTERACT_RANGE_TILES)) return false;
        if (n.npcKind === NPC_KIND.HEALER) {
          const curHp = players.hp[slot] ?? 0;
          const maxHp = players.maxHp[slot] ?? 200;
          players.hp[slot] = maxHp;
          players.sp[slot] = players.maxSp[slot] ?? 100;
          players.dirtyMask[slot] = 1;
          cb.onHealed(slot, maxHp - curHp, maxHp);
          cb.onVitalsChanged(slot);
          cb.markDirty(slot);
          return true;
        }
        if (n.npcKind === NPC_KIND.KAFRA_WARP) {
          if (option === 3) {
            players.prog.saveMapId[slot] = mapId;
            cb.markDirty(slot);
            return true;
          }
          const destMap = option >= 0 && option <= 2 ? option : 1;
          const spec = getMapSpec(destMap);
          this.teleportPlayer(players, slot, spec.id, spec.spawnTx, spec.spawnTy, cb.onMapChange);
          cb.onProgressionChanged(slot);
          cb.markDirty(slot);
          return true;
        }
        if (n.npcKind === NPC_KIND.STYLIST) {
          return true;
        }
      }
    }
    return false;
  }

  private teleportPlayer(
    players: PlayerPool,
    slot: number,
    mapId: number,
    tx: number,
    ty: number,
    onMapChange: (slot: number, mapId: number, tx: number, ty: number) => void,
  ): void {
    players.prog.mapId[slot] = mapId;
    players.tx[slot] = tx;
    players.ty[slot] = ty;
    players.fx[slot] = tx;
    players.fy[slot] = ty;
    players.targetTx[slot] = tx;
    players.targetTy[slot] = ty;
    players.castCompleteTick[slot] = 0;
    players.animState[slot] = ENTITY_ANIM_STATE.IDLE;
    players.dirtyMask[slot] = 1;
    onMapChange(slot, mapId, tx, ty);
  }
}
