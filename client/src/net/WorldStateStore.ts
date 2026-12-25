import {
  BASE_PLAYER_MAX_HP,
  BASE_PLAYER_MAX_SP,
  COMBAT_EVENT_FLAG_BITS,
  MAX_INVENTORY_SLOTS,
  TOWN_SPAWN_TX,
  TOWN_SPAWN_TY,
  type EntityRecord,
  type InventoryEntry,
  type S2CVitalsSyncPacket,
} from '@rpg/shared';

export const MAX_CLIENT_ENTITIES = 600;

export interface ClientEntity {
  active: boolean;
  entityId: number;
  kind: number;
  archetypeOrItemId: number;
  tx: number;
  ty: number;
  renderX: number;
  renderY: number;
  facingAndFlags: number;
  animState: number;
  hpOrQty: number;
  maxHpOrLockTicks: number;
  hitFlashUntilMs: number;
}

export class WorldStateStore {
  readonly entities: ClientEntity[];
  readonly skillReadyAtTicks: Uint32Array;
  readonly inventoryQtys: Uint16Array;
  private readonly idToSlot: Int16Array;
  private activeCount = 0;

  selfId = 0;
  selfHp = BASE_PLAYER_MAX_HP;
  selfMaxHp = BASE_PLAYER_MAX_HP;
  selfSp = BASE_PLAYER_MAX_SP;
  selfMaxSp = BASE_PLAYER_MAX_SP;
  selfLevel = 1;
  selfExp = 0;
  selfTx = TOWN_SPAWN_TX;
  selfTy = TOWN_SPAWN_TY;
  playerDead = false;
  deathAtMs = 0;
  lastServerTick = 0;
  graceUntilTick = 0;
  selectedTargetId = 0;
  freezeMode = false;

  constructor() {
    this.entities = new Array<ClientEntity>(MAX_CLIENT_ENTITIES);
    for (let i = 0; i < MAX_CLIENT_ENTITIES; i++) {
      this.entities[i] = {
        active: false,
        entityId: 0,
        kind: 0,
        archetypeOrItemId: 0,
        tx: 0,
        ty: 0,
        renderX: 0,
        renderY: 0,
        facingAndFlags: 0,
        animState: 0,
        hpOrQty: 0,
        maxHpOrLockTicks: 0,
        hitFlashUntilMs: 0,
      };
    }
    this.idToSlot = new Int16Array(65536);
    this.idToSlot.fill(-1);
    this.skillReadyAtTicks = new Uint32Array(3);
    this.inventoryQtys = new Uint16Array(MAX_INVENTORY_SLOTS + 8);
  }

  getActiveEntityCount(): number {
    return this.activeCount;
  }

  setFreezeMode(frozen: boolean): void {
    this.freezeMode = frozen;
  }

  clearEntities(): void {
    for (let i = 0; i < MAX_CLIENT_ENTITIES; i++) {
      const slot = this.entities[i];
      if (slot && slot.active) {
        this.idToSlot[slot.entityId] = -1;
        slot.active = false;
        slot.entityId = 0;
        slot.hitFlashUntilMs = 0;
      }
    }
    this.activeCount = 0;
  }

  applyWelcome(
    selfId: number,
    tick: number,
    tx: number,
    ty: number,
    hp: number,
    maxHp: number,
    sp: number,
    maxSp: number,
    graceTicks: number,
  ): void {
    this.selfId = selfId;
    this.lastServerTick = tick >>> 0;
    this.selfTx = tx;
    this.selfTy = ty;
    this.selfHp = hp;
    this.selfMaxHp = maxHp;
    this.selfSp = sp;
    this.selfMaxSp = maxSp;
    this.graceUntilTick = (tick + graceTicks) >>> 0;
    if (hp > 0) {
      this.playerDead = false;
      this.deathAtMs = 0;
    } else if (!this.playerDead) {
      this.playerDead = true;
      this.deathAtMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    }
  }

  applyVitalsSync(pkt: S2CVitalsSyncPacket): void {
    this.selfHp = pkt.hp;
    this.selfMaxHp = pkt.maxHp > 0 ? pkt.maxHp : this.selfMaxHp;
    this.selfSp = pkt.sp;
    this.selfMaxSp = pkt.maxSp > 0 ? pkt.maxSp : this.selfMaxSp;
    if (pkt.level > 0) {
      this.selfLevel = pkt.level;
    }
    this.selfExp = pkt.exp >>> 0;
    if (pkt.hp > 0 && this.playerDead) {
      this.playerDead = false;
      this.deathAtMs = 0;
    }
  }

  applyFullSnapshot(tick: number, records: readonly EntityRecord[]): void {
    this.clearEntities();
    this.lastServerTick = tick >>> 0;
    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      if (rec) {
        this.upsertEntity(rec, true);
      }
    }
    if (this.selectedTargetId !== 0 && !this.hasEntity(this.selectedTargetId)) {
      this.selectedTargetId = 0;
    }
  }

  applyDeltaSnapshot(
    tick: number,
    upserts: readonly EntityRecord[],
    removes: readonly number[],
  ): void {
    if (this.freezeMode) {
      return;
    }
    this.lastServerTick = tick >>> 0;
    for (let i = 0; i < upserts.length; i++) {
      const rec = upserts[i];
      if (rec) {
        this.upsertEntity(rec, false);
      }
    }
    for (let i = 0; i < removes.length; i++) {
      const id = removes[i];
      if (id !== undefined) {
        this.removeEntity(id);
      }
    }
    if (this.selectedTargetId !== 0 && !this.hasEntity(this.selectedTargetId)) {
      this.selectedTargetId = 0;
    }
  }

  upsertEntity(rec: Readonly<EntityRecord>, snapImmediate: boolean): void {
    const id = rec.entityId & 0xffff;
    let slotIdx = this.idToSlot[id] ?? -1;
    if (slotIdx < 0) {
      slotIdx = this.findFreeSlot();
      if (slotIdx < 0) {
        return;
      }
      this.idToSlot[id] = slotIdx;
      this.activeCount += 1;
      snapImmediate = true;
    }
    const ent = this.entities[slotIdx];
    if (!ent) {
      return;
    }
    ent.active = true;
    ent.entityId = id;
    ent.kind = rec.kind;
    ent.archetypeOrItemId = rec.archetypeOrItemId;
    ent.tx = rec.tx;
    ent.ty = rec.ty;
    if (snapImmediate) {
      ent.renderX = rec.tx;
      ent.renderY = rec.ty;
    }
    ent.facingAndFlags = rec.facingAndFlags;
    ent.animState = rec.animState;
    ent.hpOrQty = rec.hpOrQty;
    ent.maxHpOrLockTicks = rec.maxHpOrLockTicks;

    if (id === this.selfId) {
      this.selfTx = rec.tx;
      this.selfTy = rec.ty;
      this.selfHp = rec.hpOrQty;
      if (rec.maxHpOrLockTicks > 0) {
        this.selfMaxHp = rec.maxHpOrLockTicks;
      }
    }
  }

  removeEntity(entityId: number): void {
    const id = entityId & 0xffff;
    const slotIdx = this.idToSlot[id] ?? -1;
    if (slotIdx < 0) {
      return;
    }
    const ent = this.entities[slotIdx];
    if (ent) {
      ent.active = false;
      ent.entityId = 0;
    }
    this.idToSlot[id] = -1;
    this.activeCount = Math.max(0, this.activeCount - 1);
  }

  getEntityById(entityId: number): ClientEntity | undefined {
    const id = entityId & 0xffff;
    const slotIdx = this.idToSlot[id] ?? -1;
    if (slotIdx < 0) {
      return undefined;
    }
    const ent = this.entities[slotIdx];
    return ent && ent.active ? ent : undefined;
  }

  hasEntity(entityId: number): boolean {
    return this.getEntityById(entityId) !== undefined;
  }

  setSkillReadyAt(slotId: number, readyAtTick: number): void {
    if (slotId >= 0 && slotId < 3) {
      this.skillReadyAtTicks[slotId] = readyAtTick >>> 0;
    }
  }

  applyCombatEvent(dstId: number, hpDelta: number, newHp: number, nowMs: number, flags = 0): void {
    const ent = this.getEntityById(dstId);
    if (ent) {
      ent.hpOrQty = newHp;
      if (hpDelta < 0) {
        ent.hitFlashUntilMs = nowMs + 160;
      }
    }
    if (dstId === this.selfId) {
      this.selfHp = newHp;
      if ((flags & COMBAT_EVENT_FLAG_BITS.PLAYER_DIED) !== 0) {
        this.playerDead = true;
        this.selfHp = 0;
        this.deathAtMs = nowMs;
      }
      if ((flags & COMBAT_EVENT_FLAG_BITS.RESPAWNED_TOWN) !== 0) {
        this.playerDead = false;
        this.deathAtMs = 0;
      }
    }
  }

  applyInventorySync(entries: readonly InventoryEntry[]): void {
    this.inventoryQtys.fill(0);
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (!entry) {
        continue;
      }
      if (entry.itemId >= 0 && entry.itemId < this.inventoryQtys.length) {
        this.inventoryQtys[entry.itemId] = entry.qty;
      }
    }
  }

  getItemQty(itemId: number): number {
    if (itemId < 0 || itemId >= this.inventoryQtys.length) {
      return 0;
    }
    return this.inventoryQtys[itemId] ?? 0;
  }

  stepInterpolation(dtSec: number): void {
    const lerp = Math.min(1, dtSec * 14);
    for (let i = 0; i < MAX_CLIENT_ENTITIES; i++) {
      const ent = this.entities[i];
      if (!ent || !ent.active) {
        continue;
      }
      const dx = ent.tx - ent.renderX;
      const dy = ent.ty - ent.renderY;
      if (Math.abs(dx) + Math.abs(dy) > 8) {
        ent.renderX = ent.tx;
        ent.renderY = ent.ty;
      } else {
        ent.renderX += dx * lerp;
        ent.renderY += dy * lerp;
      }
    }
  }

  private findFreeSlot(): number {
    for (let i = 0; i < MAX_CLIENT_ENTITIES; i++) {
      const ent = this.entities[i];
      if (ent && !ent.active) {
        return i;
      }
    }
    return -1;
  }
}
