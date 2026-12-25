import {
  BASE_PLAYER_MAX_HP,
  BASE_PLAYER_MAX_SP,
  ENTITY_ANIM_STATE,
  ENTITY_FLAG_BITS,
  ENTITY_KIND,
  MAX_ACTIVE_PLAYERS,
  MAX_INVENTORY_SLOTS,
  MOVE_TICKS_PER_TILE,
  SESSION_STATE,
  TOWN_SPAWN_TX,
  TOWN_SPAWN_TY,
  clampTile,
  computeFacingDirection,
  isInSafeZone,
  isTickReached,
  packInventorySlot,
  unpackInventoryItemId,
  unpackInventoryQty,
  type EntityRecord,
  type InventoryEntry,
  type SessionStateCode,
} from '@rpg/shared';

export const PLAYER_ENTITY_ID_BASE = 1;
export const SKILL_SLOT_COUNT = 3;

export class PlayerPool {
  readonly capacity: number;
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
  private activeCount: number;
  private nonceSeq: number;

  constructor(capacity: number = MAX_ACTIVE_PLAYERS) {
    this.capacity = capacity;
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
        this.targetTx[i] = TOWN_SPAWN_TX;
        this.targetTy[i] = TOWN_SPAWN_TY;
        this.moveCooldown[i] = 0;
        this.facing[i] = 4;
        this.animState[i] = ENTITY_ANIM_STATE.IDLE;
        this.hp[i] = BASE_PLAYER_MAX_HP;
        this.maxHp[i] = BASE_PLAYER_MAX_HP;
        this.sp[i] = BASE_PLAYER_MAX_SP;
        this.maxSp[i] = BASE_PLAYER_MAX_SP;
        this.level[i] = 1;
        this.exp[i] = 0;
        this.lastCombatTick[i] = 0;
        this.wakeGraceUntilTick[i] = 0;
        const skillBase = i * SKILL_SLOT_COUNT;
        this.skillReadyTick[skillBase] = 0;
        this.skillReadyTick[skillBase + 1] = 0;
        this.skillReadyTick[skillBase + 2] = 0;
        const invBase = i * MAX_INVENTORY_SLOTS;
        for (let s = 0; s < MAX_INVENTORY_SLOTS; s++) {
          this.invSlots[invBase + s] = 0;
        }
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
    if (slotIndex < 0 || slotIndex >= this.capacity) {
      return;
    }
    if ((this.active[slotIndex] ?? 0) === 0) {
      return;
    }
    this.active[slotIndex] = 0;
    this.state[slotIndex] = SESSION_STATE.OFFLINE;
    this.aoiPrevBucket[slotIndex] = -1;
    this.handoverNonce[slotIndex] = 0;
    this.wakeGraceUntilTick[slotIndex] = 0;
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
    if (s === SESSION_STATE.ACTIVE) {
      return SESSION_STATE.ACTIVE;
    }
    if (s === SESSION_STATE.GHOST_IDLE) {
      return SESSION_STATE.GHOST_IDLE;
    }
    if (s === SESSION_STATE.RESYNCING) {
      return SESSION_STATE.RESYNCING;
    }
    return SESSION_STATE.OFFLINE;
  }

  setState(slotIndex: number, nextState: SessionStateCode): void {
    if (slotIndex >= 0 && slotIndex < this.capacity) {
      this.state[slotIndex] = nextState;
    }
  }

  findSlotByEntityId(targetEntityId: number): number {
    const idx = targetEntityId - PLAYER_ENTITY_ID_BASE;
    if (idx < 0 || idx >= this.capacity) {
      return -1;
    }
    if ((this.active[idx] ?? 0) === 0) {
      return -1;
    }
    return idx;
  }

  setMoveTarget(slotIndex: number, tx: number, ty: number): void {
    this.targetTx[slotIndex] = clampTile(tx);
    this.targetTy[slotIndex] = clampTile(ty);
  }

  getSkillReadyTick(slotIndex: number, skillSlotId: number): number {
    return this.skillReadyTick[slotIndex * SKILL_SLOT_COUNT + skillSlotId] ?? 0;
  }

  setSkillReadyTick(slotIndex: number, skillSlotId: number, tick: number): void {
    this.skillReadyTick[slotIndex * SKILL_SLOT_COUNT + skillSlotId] = tick >>> 0;
  }

  stepMovementAndRegen(currentTick: number, markPersistenceDirty: (slot: number) => void): void {
    const doRegen = (currentTick % 10) === 0;
    for (let i = 0; i < this.capacity; i++) {
      if ((this.active[i] ?? 0) === 0) {
        continue;
      }
      if ((this.state[i] ?? 0) !== SESSION_STATE.ACTIVE) {
        continue;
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
          const dx = gx > cx ? 1 : gx < cx ? -1 : 0;
          const dy = gy > cy ? 1 : gy < cy ? -1 : 0;
          this.tx[i] = cx + dx;
          this.ty[i] = cy + dy;
          this.facing[i] = computeFacingDirection(dx, dy);
          this.animState[i] = ENTITY_ANIM_STATE.WALK;
          this.moveCooldown[i] = MOVE_TICKS_PER_TILE - 1;
          this.dirtyMask[i] = 1;
          markPersistenceDirty(i);
        }
      } else if ((this.animState[i] ?? 0) === ENTITY_ANIM_STATE.WALK) {
        this.animState[i] = ENTITY_ANIM_STATE.IDLE;
        this.dirtyMask[i] = 1;
      }

      if (doRegen && isInSafeZone(this.tx[i] ?? 0, this.ty[i] ?? 0)) {
        const curHp = this.hp[i] ?? 0;
        const capHp = this.maxHp[i] ?? BASE_PLAYER_MAX_HP;
        const curSp = this.sp[i] ?? 0;
        const capSp = this.maxSp[i] ?? BASE_PLAYER_MAX_SP;
        if (curHp < capHp) {
          this.hp[i] = Math.min(capHp, curHp + 10);
          this.dirtyMask[i] = 1;
        }
        if (curSp < capSp) {
          this.sp[i] = Math.min(capSp, curSp + 8);
          this.dirtyMask[i] = 1;
        }
      }
    }
  }

  addInventoryItem(slotIndex: number, itemId: number, qty: number): number {
    if (qty <= 0 || itemId <= 0) {
      return -1;
    }
    const base = slotIndex * MAX_INVENTORY_SLOTS;
    for (let s = 0; s < MAX_INVENTORY_SLOTS; s++) {
      const packed = this.invSlots[base + s] ?? 0;
      if (packed !== 0 && unpackInventoryItemId(packed) === itemId) {
        const nextQty = Math.min(65535, unpackInventoryQty(packed) + qty);
        this.invSlots[base + s] = packInventorySlot(itemId, nextQty);
        return s;
      }
    }
    for (let s = 0; s < MAX_INVENTORY_SLOTS; s++) {
      if ((this.invSlots[base + s] ?? 0) === 0) {
        this.invSlots[base + s] = packInventorySlot(itemId, Math.min(65535, qty));
        return s;
      }
    }
    return -1;
  }

  collectInventoryEntries(slotIndex: number): InventoryEntry[] {
    const entries: InventoryEntry[] = [];
    const base = slotIndex * MAX_INVENTORY_SLOTS;
    for (let s = 0; s < MAX_INVENTORY_SLOTS; s++) {
      const packed = this.invSlots[base + s] ?? 0;
      if (packed !== 0) {
        entries.push({
          invSlot: s,
          itemId: unpackInventoryItemId(packed),
          qty: unpackInventoryQty(packed),
        });
      }
    }
    return entries;
  }

  copyInventoryPacked(slotIndex: number): number[] {
    const out = new Array<number>(MAX_INVENTORY_SLOTS);
    const base = slotIndex * MAX_INVENTORY_SLOTS;
    for (let s = 0; s < MAX_INVENTORY_SLOTS; s++) {
      out[s] = this.invSlots[base + s] ?? 0;
    }
    return out;
  }

  applyLoadedInventory(slotIndex: number, invSlots: readonly number[]): void {
    const base = slotIndex * MAX_INVENTORY_SLOTS;
    for (let s = 0; s < MAX_INVENTORY_SLOTS; s++) {
      this.invSlots[base + s] = (invSlots[s] ?? 0) >>> 0;
    }
  }

  fillEntityRecord(slotIndex: number, currentTick: number, out: EntityRecord): void {
    const px = this.tx[slotIndex] ?? 0;
    const py = this.ty[slotIndex] ?? 0;
    let flags = (this.facing[slotIndex] ?? 0) & ENTITY_FLAG_BITS.DIR_MASK;
    if (isInSafeZone(px, py)) {
      flags |= ENTITY_FLAG_BITS.SAFE_ZONE;
    }
    const graceUntil = this.wakeGraceUntilTick[slotIndex] ?? 0;
    if (graceUntil > 0 && !isTickReached(currentTick, graceUntil)) {
      flags |= ENTITY_FLAG_BITS.WAKE_GRACE;
    }
    out.entityId = this.entityId[slotIndex] ?? 0;
    out.kind = ENTITY_KIND.PLAYER;
    out.archetypeOrItemId = 1;
    out.tx = px;
    out.ty = py;
    out.facingAndFlags = flags;
    out.animState = this.animState[slotIndex] ?? 0;
    out.hpOrQty = this.hp[slotIndex] ?? 0;
    out.maxHpOrLockTicks = this.maxHp[slotIndex] ?? BASE_PLAYER_MAX_HP;
  }
}
