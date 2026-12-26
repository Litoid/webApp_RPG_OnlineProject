// made by alienGraphs | server/src/world/PlayerPool.ts
import {
  BASE_PLAYER_MAX_HP,
  BASE_PLAYER_MAX_SP,
  ENTITY_ANIM_STATE,
  ENTITY_FLAG_BITS,
  ENTITY_KIND,
  FIELD_SP_REGEN_PER_SEC,
  MAP_ID,
  MAX_ACTIVE_PLAYERS,
  MAX_INVENTORY_SLOTS,
  MOVE_TICKS_PER_TILE,
  SAFE_ZONE_HP_REGEN_PER_SEC,
  SAFE_ZONE_SP_REGEN_PER_SEC,
  SESSION_STATE,
  TOWN_SPAWN_TX,
  TOWN_SPAWN_TY,
  WAKE_GRACE_TICKS,
  clampTile,
  computeFacingDirection,
  isSafeTileOnMap,
  isTickReached,
  packPlayerAppearance,
  type EntityRecord,
  type InventoryEntry,
  type SessionStateCode,
} from '@rpg/shared';
import {
  addInventoryItemToBuffer,
  applyLoadedInventoryToBuffer,
  collectInventoryEntriesFromBuffer,
  copyInventoryPackedFromBuffer,
} from './PlayerInventory.js';
import { PlayerProgression } from './PlayerProgression.js';

export const PLAYER_ENTITY_ID_BASE = 1;
export const SKILL_SLOT_COUNT = 3;

export class PlayerPool {
  readonly capacity: number;
  readonly prog: PlayerProgression;
  readonly active: Uint8Array;
  readonly state: Uint8Array;
  readonly entityId: Uint16Array;
  readonly tx: Uint8Array;
  readonly ty: Uint8Array;
  readonly targetTx: Uint8Array;
  readonly targetTy: Uint8Array;
  readonly moveCooldown: Uint8Array;
  readonly facing: Uint8Array;
  readonly animState: Uint8Array;
  readonly hp: Uint16Array;
  readonly maxHp: Uint16Array;
  readonly sp: Uint16Array;
  readonly maxSp: Uint16Array;
  readonly level: Uint16Array;
  readonly exp: Uint32Array;
  readonly lastCombatTick: Uint32Array;
  readonly wakeGraceUntilTick: Uint32Array;
  readonly skillReadyTick: Uint32Array;
  readonly invSlots: Uint32Array;
  readonly handoverNonce: Uint32Array;
  readonly aoiPrevBucket: Int16Array;
  readonly dirtyMask: Uint8Array;
  readonly dead: Uint8Array;
  readonly deathTick: Uint32Array;
  readonly castSkillSlot: Uint8Array;
  readonly castSkillId: Uint8Array;
  readonly castTargetEntityId: Uint16Array;
  readonly castTargetTx: Uint8Array;
  readonly castTargetTy: Uint8Array;
  readonly castCompleteTick: Uint32Array;
  readonly animUntilTick: Uint32Array;
  private activeCount: number;
  private nonceSeq: number;

  constructor(capacity: number = MAX_ACTIVE_PLAYERS) {
    this.capacity = capacity;
    this.prog = new PlayerProgression(this, capacity);
    this.active = new Uint8Array(capacity);
    this.state = new Uint8Array(capacity);
    this.entityId = new Uint16Array(capacity);
    this.tx = new Uint8Array(capacity);
    this.ty = new Uint8Array(capacity);
    this.targetTx = new Uint8Array(capacity);
    this.targetTy = new Uint8Array(capacity);
    this.moveCooldown = new Uint8Array(capacity);
    this.facing = new Uint8Array(capacity);
    this.animState = new Uint8Array(capacity);
    this.hp = new Uint16Array(capacity);
    this.maxHp = new Uint16Array(capacity);
    this.sp = new Uint16Array(capacity);
    this.maxSp = new Uint16Array(capacity);
    this.level = new Uint16Array(capacity);
    this.exp = new Uint32Array(capacity);
    this.lastCombatTick = new Uint32Array(capacity);
    this.wakeGraceUntilTick = new Uint32Array(capacity);
    this.skillReadyTick = new Uint32Array(capacity * SKILL_SLOT_COUNT);
    this.invSlots = new Uint32Array(capacity * MAX_INVENTORY_SLOTS);
    this.handoverNonce = new Uint32Array(capacity);
    this.aoiPrevBucket = new Int16Array(capacity);
    this.dirtyMask = new Uint8Array(capacity);
    this.dead = new Uint8Array(capacity);
    this.deathTick = new Uint32Array(capacity);
    this.castSkillSlot = new Uint8Array(capacity);
    this.castSkillId = new Uint8Array(capacity);
    this.castTargetEntityId = new Uint16Array(capacity);
    this.castTargetTx = new Uint8Array(capacity);
    this.castTargetTy = new Uint8Array(capacity);
    this.castCompleteTick = new Uint32Array(capacity);
    this.animUntilTick = new Uint32Array(capacity);
    this.activeCount = 0;
    this.nonceSeq = 1001;

    for (let i = 0; i < capacity; i++) {
      this.entityId[i] = PLAYER_ENTITY_ID_BASE + i;
      this.aoiPrevBucket[i] = -1;
    }
  }

  getActiveCount(): number {
    return this.activeCount;
  }

  allocateSlot(): number {
    for (let i = 0; i < this.capacity; i++) {
      if ((this.active[i] ?? 0) === 0) {
        this.active[i] = 1;
        this.state[i] = SESSION_STATE.ACTIVE;
        this.tx[i] = TOWN_SPAWN_TX;
        this.ty[i] = TOWN_SPAWN_TY;
        this.targetTx[i] = TOWN_SPAWN_TX; this.targetTy[i] = TOWN_SPAWN_TY;
        this.moveCooldown[i] = 0; this.facing[i] = 4; this.animState[i] = ENTITY_ANIM_STATE.IDLE;
        this.hp[i] = BASE_PLAYER_MAX_HP; this.maxHp[i] = BASE_PLAYER_MAX_HP;
        this.sp[i] = BASE_PLAYER_MAX_SP; this.maxSp[i] = BASE_PLAYER_MAX_SP;
        this.level[i] = 1; this.exp[i] = 0;
        this.lastCombatTick[i] = 0; this.wakeGraceUntilTick[i] = 0;
        this.dead[i] = 0; this.deathTick[i] = 0;
        this.castSkillSlot[i] = 0; this.castSkillId[i] = 0;
        this.castTargetEntityId[i] = 0; this.castTargetTx[i] = 0; this.castTargetTy[i] = 0;
        this.castCompleteTick[i] = 0; this.animUntilTick[i] = 0;
        this.prog.resetSlot(i);
        const skillBase = i * SKILL_SLOT_COUNT;
        this.skillReadyTick[skillBase] = 0; this.skillReadyTick[skillBase + 1] = 0; this.skillReadyTick[skillBase + 2] = 0;
        const invBase = i * MAX_INVENTORY_SLOTS;
        for (let s = 0; s < MAX_INVENTORY_SLOTS; s++) this.invSlots[invBase + s] = 0;
        this.handoverNonce[i] = this.nextNonce();
        this.aoiPrevBucket[i] = -1;
        this.dirtyMask[i] = 1;
        this.activeCount += 1;
        return i;
      }
    }
    return -1;
  }

  releaseSlot(slotIndex: number): void {
    if (slotIndex < 0 || slotIndex >= this.capacity || (this.active[slotIndex] ?? 0) === 0) {
      return;
    }
    this.active[slotIndex] = 0;
    this.state[slotIndex] = SESSION_STATE.OFFLINE;
    this.aoiPrevBucket[slotIndex] = -1;
    this.handoverNonce[slotIndex] = 0;
    this.wakeGraceUntilTick[slotIndex] = 0;
    this.dead[slotIndex] = 0;
    this.deathTick[slotIndex] = 0;
    this.castCompleteTick[slotIndex] = 0;
    this.animUntilTick[slotIndex] = 0;
    this.dirtyMask[slotIndex] = 0;
    this.activeCount -= 1;
  }

  nextNonce(): number {
    this.nonceSeq = (this.nonceSeq + 7919) >>> 0;
    if (this.nonceSeq === 0) {
      this.nonceSeq = 1;
    }
    return this.nonceSeq;
  }

  rotateNonce(slotIndex: number): number {
    const nonce = this.nextNonce();
    this.handoverNonce[slotIndex] = nonce;
    return nonce;
  }

  getState(slotIndex: number): SessionStateCode {
    const s = this.state[slotIndex] ?? 0;
    if (s === SESSION_STATE.ACTIVE) return SESSION_STATE.ACTIVE;
    if (s === SESSION_STATE.GHOST_IDLE) return SESSION_STATE.GHOST_IDLE;
    if (s === SESSION_STATE.RESYNCING) return SESSION_STATE.RESYNCING;
    return SESSION_STATE.OFFLINE;
  }

  setState(slotIndex: number, nextState: SessionStateCode): void {
    if (slotIndex >= 0 && slotIndex < this.capacity) {
      this.state[slotIndex] = nextState;
    }
  }

  findSlotByEntityId(targetEntityId: number): number {
    const idx = targetEntityId - PLAYER_ENTITY_ID_BASE;
    if (idx < 0 || idx >= this.capacity || (this.active[idx] ?? 0) === 0) {
      return -1;
    }
    return idx;
  }

  setMoveTarget(slotIndex: number, tx: number, ty: number): void {
    if ((this.dead[slotIndex] ?? 0) === 1) {
      return;
    }
    const ntx = clampTile(tx);
    const nty = clampTile(ty);
    const cx = this.tx[slotIndex] ?? ntx;
    const cy = this.ty[slotIndex] ?? nty;
    if (ntx !== cx || nty !== cy) {
      this.facing[slotIndex] = computeFacingDirection(ntx - cx, nty - cy);
      this.dirtyMask[slotIndex] = 1;
    }
    this.targetTx[slotIndex] = ntx;
    this.targetTy[slotIndex] = nty;
  }

  getSkillReadyTick(slotIndex: number, skillSlotId: number): number {
    return this.skillReadyTick[slotIndex * SKILL_SLOT_COUNT + skillSlotId] ?? 0;
  }

  setSkillReadyTick(slotIndex: number, skillSlotId: number, tick: number): void {
    this.skillReadyTick[slotIndex * SKILL_SLOT_COUNT + skillSlotId] = tick >>> 0;
  }

  respawnPlayerAtTown(slotIndex: number, currentTick: number): void {
    if (slotIndex < 0 || slotIndex >= this.capacity) {
      return;
    }
    this.prog.mapId[slotIndex] = this.prog.saveMapId[slotIndex] ?? MAP_ID.STARHAVEN_BASE;
    this.hp[slotIndex] = this.maxHp[slotIndex] ?? BASE_PLAYER_MAX_HP;
    this.sp[slotIndex] = this.maxSp[slotIndex] ?? BASE_PLAYER_MAX_SP;
    this.tx[slotIndex] = TOWN_SPAWN_TX;
    this.ty[slotIndex] = TOWN_SPAWN_TY;
    this.targetTx[slotIndex] = TOWN_SPAWN_TX;
    this.targetTy[slotIndex] = TOWN_SPAWN_TY;
    this.dead[slotIndex] = 0;
    this.deathTick[slotIndex] = 0;
    this.castCompleteTick[slotIndex] = 0;
    this.animUntilTick[slotIndex] = 0;
    this.animState[slotIndex] = ENTITY_ANIM_STATE.IDLE;
    this.wakeGraceUntilTick[slotIndex] = (currentTick + WAKE_GRACE_TICKS) >>> 0;
    this.dirtyMask[slotIndex] = 1;
  }

  stepVitalsRegen(currentTick: number, onVitalsChanged: (slot: number) => void): void {
    if ((currentTick % 10) !== 0) {
      return;
    }
    for (let i = 0; i < this.capacity; i++) {
      if (
        (this.active[i] ?? 0) === 0 ||
        (this.state[i] ?? 0) !== SESSION_STATE.ACTIVE ||
        (this.dead[i] ?? 0) === 1
      ) {
        continue;
      }
      const inSafe = isSafeTileOnMap(this.prog.mapId[i] ?? MAP_ID.NEBULA_OUTPOST, this.tx[i] ?? 0, this.ty[i] ?? 0);
      let changed = false;
      if (inSafe) {
        const curHp = this.hp[i] ?? 0;
        const capHp = this.maxHp[i] ?? BASE_PLAYER_MAX_HP;
        if (curHp < capHp) {
          this.hp[i] = Math.min(capHp, curHp + SAFE_ZONE_HP_REGEN_PER_SEC);
          changed = true;
        }
      }
      const curSp = this.sp[i] ?? 0;
      const capSp = this.maxSp[i] ?? BASE_PLAYER_MAX_SP;
      const spGain = inSafe ? SAFE_ZONE_SP_REGEN_PER_SEC : FIELD_SP_REGEN_PER_SEC;
      if (curSp < capSp) {
        this.sp[i] = Math.min(capSp, curSp + spGain);
        changed = true;
      }
      if (changed) {
        this.dirtyMask[i] = 1;
        onVitalsChanged(i);
      }
    }
  }

  stepMovementAndRegen(
    currentTick: number,
    markPersistenceDirty: (slot: number) => void,
    onVitalsChanged?: (slot: number) => void,
    onEnteredSafeZone?: (slot: number) => void,
    isBlockedTile?: (mapId: number, tx: number, ty: number) => boolean,
  ): void {
    for (let i = 0; i < this.capacity; i++) {
      if ((this.active[i] ?? 0) === 0 || (this.state[i] ?? 0) !== SESSION_STATE.ACTIVE || (this.dead[i] ?? 0) === 1) continue;
      const animUntil = this.animUntilTick[i] ?? 0;
      if (animUntil > 0 && (this.castCompleteTick[i] ?? 0) === 0 && isTickReached(currentTick, animUntil)) {
        this.animUntilTick[i] = 0;
        if ((this.animState[i] ?? 0) !== ENTITY_ANIM_STATE.WALK) {
          this.animState[i] = ENTITY_ANIM_STATE.IDLE;
          this.dirtyMask[i] = 1;
        }
      }
      const cx = this.tx[i] ?? TOWN_SPAWN_TX;
      const cy = this.ty[i] ?? TOWN_SPAWN_TY;
      const gx = this.targetTx[i] ?? cx;
      const gy = this.targetTy[i] ?? cy;
      if (cx !== gx || cy !== gy) {
        const cd = this.moveCooldown[i] ?? 0;
        if (cd > 0) {
          this.moveCooldown[i] = cd - 1;
        } else {
          const mapId = this.prog.mapId[i] ?? MAP_ID.NEBULA_OUTPOST;
          const wasSafe = isSafeTileOnMap(mapId, cx, cy);
          const dx = gx > cx ? 1 : gx < cx ? -1 : 0;
          const dy = gy > cy ? 1 : gy < cy ? -1 : 0;
          const nx = cx + dx;
          const ny = cy + dy;
          if (isBlockedTile !== undefined && isBlockedTile(mapId, nx, ny)) {
            this.targetTx[i] = cx;
            this.targetTy[i] = cy;
            this.animState[i] = ENTITY_ANIM_STATE.IDLE;
            this.dirtyMask[i] = 1;
            continue;
          }
          this.tx[i] = nx;
          this.ty[i] = ny;
          this.facing[i] = computeFacingDirection(dx, dy);
          this.animState[i] = ENTITY_ANIM_STATE.WALK;
          this.moveCooldown[i] = MOVE_TICKS_PER_TILE - 1;
          this.dirtyMask[i] = 1;
          markPersistenceDirty(i);
          if (!wasSafe && isSafeTileOnMap(mapId, nx, ny) && onEnteredSafeZone !== undefined) {
            onEnteredSafeZone(i);
          }
        }
      } else if ((this.animState[i] ?? 0) === ENTITY_ANIM_STATE.WALK) {
        this.animState[i] = ENTITY_ANIM_STATE.IDLE;
        this.dirtyMask[i] = 1;
      }
    }
    this.stepVitalsRegen(currentTick, onVitalsChanged ?? (() => {}));
  }

  addInventoryItem(slotIndex: number, itemId: number, qty: number, rarity: number = 0): number {
    const invSlot = addInventoryItemToBuffer(this.invSlots, slotIndex, itemId, qty);
    if (invSlot >= 0 && rarity > 0) {
      this.prog.invRarities[slotIndex * MAX_INVENTORY_SLOTS + invSlot] = rarity;
    }
    return invSlot;
  }

  collectInventoryEntries(slotIndex: number): InventoryEntry[] {
    return collectInventoryEntriesFromBuffer(this.invSlots, slotIndex);
  }

  copyInventoryPacked(slotIndex: number): number[] {
    return copyInventoryPackedFromBuffer(this.invSlots, slotIndex);
  }

  applyLoadedInventory(slotIndex: number, invSlots: readonly number[]): void {
    applyLoadedInventoryToBuffer(this.invSlots, slotIndex, invSlots);
  }

  fillEntityRecord(slotIndex: number, currentTick: number, out: EntityRecord): void {
    const px = this.tx[slotIndex] ?? 0;
    const py = this.ty[slotIndex] ?? 0;
    let flags = (this.facing[slotIndex] ?? 0) & ENTITY_FLAG_BITS.DIR_MASK;
    if (isSafeTileOnMap(this.prog.mapId[slotIndex] ?? MAP_ID.NEBULA_OUTPOST, px, py)) {
      flags |= ENTITY_FLAG_BITS.SAFE_ZONE;
    }
    const graceUntil = this.wakeGraceUntilTick[slotIndex] ?? 0;
    if (graceUntil > 0 && !isTickReached(currentTick, graceUntil)) {
      flags |= ENTITY_FLAG_BITS.WAKE_GRACE;
    }
    out.entityId = this.entityId[slotIndex] ?? 0;
    out.kind = ENTITY_KIND.PLAYER;
    out.archetypeOrItemId = packPlayerAppearance(
      this.prog.charClass[slotIndex] ?? 0,
      this.prog.hairStyle[slotIndex] ?? 0,
      this.prog.hairColor[slotIndex] ?? 0,
      this.prog.outfitPalette[slotIndex] ?? 0,
      this.prog.gender[slotIndex] ?? 0,
    );
    out.tx = px;
    out.ty = py;
    out.facingAndFlags = flags;
    out.animState = this.animState[slotIndex] ?? 0;
    out.hpOrQty = this.hp[slotIndex] ?? 0;
    out.maxHpOrLockTicks = this.maxHp[slotIndex] ?? BASE_PLAYER_MAX_HP;
  }
}
