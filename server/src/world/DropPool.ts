// made by alienGraphs | server/src/world/DropPool.ts
import {
  DROP_DESPAWN_TICKS,
  DROP_OWNER_LOCK_TICKS,
  ENTITY_ANIM_STATE,
  ENTITY_FLAG_BITS,
  ENTITY_KIND,
  MAP_ID,
  MAX_DROPS,
  isTickReached,
  type EntityRecord,
} from '@rpg/shared';

export const DROP_ENTITY_ID_BASE = 3001;

export interface PickupResult {
  ok: boolean;
  itemId: number;
  qty: number;
  rarity: number;
}

export class DropPool {
  readonly capacity: number;
  readonly active: Uint8Array;
  readonly entityId: Uint16Array;
  readonly itemId: Uint8Array;
  readonly qty: Uint16Array;
  readonly tx: Uint8Array;
  readonly ty: Uint8Array;
  readonly mapId: Uint8Array;
  readonly rarity: Uint8Array;
  readonly ownerPlayerEntityId: Uint16Array;
  readonly lockUntilTick: Uint32Array;
  readonly despawnTick: Uint32Array;

  constructor(capacity: number = MAX_DROPS) {
    this.capacity = capacity;
    this.active = new Uint8Array(capacity);
    this.entityId = new Uint16Array(capacity);
    this.itemId = new Uint8Array(capacity);
    this.qty = new Uint16Array(capacity);
    this.tx = new Uint8Array(capacity);
    this.ty = new Uint8Array(capacity);
    this.mapId = new Uint8Array(capacity);
    this.rarity = new Uint8Array(capacity);
    this.ownerPlayerEntityId = new Uint16Array(capacity);
    this.lockUntilTick = new Uint32Array(capacity);
    this.despawnTick = new Uint32Array(capacity);

    for (let i = 0; i < capacity; i++) {
      this.entityId[i] = DROP_ENTITY_ID_BASE + i;
      this.mapId[i] = MAP_ID.NEBULA_OUTPOST;
    }
  }

  spawnDrop(
    itemId: number,
    qty: number,
    tx: number,
    ty: number,
    ownerPlayerEntityId: number,
    currentTick: number,
    mapId: number = MAP_ID.NEBULA_OUTPOST,
    rarity: number = 0,
  ): number {
    for (let i = 0; i < this.capacity; i++) {
      if ((this.active[i] ?? 0) === 0) {
        this.active[i] = 1;
        this.itemId[i] = itemId;
        this.qty[i] = qty;
        this.tx[i] = tx;
        this.ty[i] = ty;
        this.mapId[i] = mapId;
        this.rarity[i] = rarity;
        this.ownerPlayerEntityId[i] = ownerPlayerEntityId;
        this.lockUntilTick[i] = (currentTick + DROP_OWNER_LOCK_TICKS) >>> 0;
        this.despawnTick[i] = (currentTick + DROP_DESPAWN_TICKS) >>> 0;
        return this.entityId[i] ?? 0;
      }
    }
    return 0;
  }

  tryPickup(
    dropEntityId: number,
    playerEntityId: number,
    currentTick: number,
  ): PickupResult {
    const idx = dropEntityId - DROP_ENTITY_ID_BASE;
    if (idx < 0 || idx >= this.capacity || (this.active[idx] ?? 0) === 0) {
      return { ok: false, itemId: 0, qty: 0, rarity: 0 };
    }
    const owner = this.ownerPlayerEntityId[idx] ?? 0;
    const lockUntil = this.lockUntilTick[idx] ?? 0;
    if (owner !== 0 && owner !== playerEntityId && !isTickReached(currentTick, lockUntil)) {
      return { ok: false, itemId: 0, qty: 0, rarity: 0 };
    }
    const itemId = this.itemId[idx] ?? 0;
    const qty = this.qty[idx] ?? 0;
    const rarity = this.rarity[idx] ?? 0;
    this.active[idx] = 0;
    return { ok: true, itemId, qty, rarity };
  }

  stepDrops(currentTick: number): void {
    for (let i = 0; i < this.capacity; i++) {
      if ((this.active[i] ?? 0) === 0) {
        continue;
      }
      if (isTickReached(currentTick, this.despawnTick[i] ?? 0)) {
        this.active[i] = 0;
      }
    }
  }

  fillEntityRecord(
    idx: number,
    viewerEntityId: number,
    currentTick: number,
    out: EntityRecord,
  ): void {
    const owner = this.ownerPlayerEntityId[idx] ?? 0;
    const lockUntil = this.lockUntilTick[idx] ?? 0;
    const locked = owner !== 0 && !isTickReached(currentTick, lockUntil);
    const lockRemaining = locked ? Math.min(65535, (lockUntil - currentTick) >>> 0) : 0;
    let flags = 0;
    if (locked && owner === viewerEntityId) {
      flags |= ENTITY_FLAG_BITS.LOOT_LOCKED_SELF;
    }
    out.entityId = this.entityId[idx] ?? 0;
    out.kind = ENTITY_KIND.GROUND_DROP;
    out.archetypeOrItemId = this.itemId[idx] ?? 0;
    out.tx = this.tx[idx] ?? 0;
    out.ty = this.ty[idx] ?? 0;
    out.facingAndFlags = flags;
    out.animState = ENTITY_ANIM_STATE.IDLE;
    out.hpOrQty = this.qty[idx] ?? 1;
    out.maxHpOrLockTicks = lockRemaining;
  }
}
