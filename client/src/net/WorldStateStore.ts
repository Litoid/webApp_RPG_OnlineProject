// made by alienGraphs | client/src/net/WorldStateStore.ts
import {
  BASE_PLAYER_MAX_HP, BASE_PLAYER_MAX_SP, COMBAT_EVENT_FLAG_BITS, DEFAULT_HOTBAR_SPELLS,
  ENTITY_FLAG_BITS, ENTITY_KIND, EQUIP_SLOT_COUNT, HOTBAR_SLOT_COUNT, MAP_SIZE, MAX_INVENTORY_SLOTS,
  TICK_MS, TOWN_SPAWN_TX, TOWN_SPAWN_TY, expForNextLevel, unpackBagItemRarity,
  unpackInventoryItemId, unpackInventoryQty, type EntityRecord, type InventoryEntry,
  type PlayerBaseStats, type S2CChatEmotePacket, type S2CMapChangePacket,
  type S2CProgressionSyncPacket, type S2CTelegraphPacket, type S2CVitalsSyncPacket,
} from '@rpg/shared';
import { isBlockedMapTile } from '../render/TwilightMaps.js';

export const MAX_CLIENT_ENTITIES = 600;
const FREE_WALK_TILES_PER_SEC = 5.0;
const ENTITY_GLIDE_TILES_PER_SEC = 5.2;
const DASH_GLIDE_TILES_PER_SEC = 22.0;

function deltaToDir8(dx: number, dy: number): number {
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  if (sx === 0 && sy > 0) return 0;
  if (sx > 0 && sy > 0) return 1;
  if (sx > 0 && sy === 0) return 2;
  if (sx > 0 && sy < 0) return 3;
  if (sx === 0 && sy < 0) return 4;
  if (sx < 0 && sy < 0) return 5;
  if (sx < 0 && sy === 0) return 6;
  return 7;
}

export interface ClientEntity {
  active: boolean; entityId: number; kind: number; archetypeOrItemId: number;
  tx: number; ty: number; renderX: number; renderY: number; facingAndFlags: number;
  animState: number; hpOrQty: number; maxHpOrLockTicks: number; hitFlashUntilMs: number;
}

export interface ActiveTelegraph {
  shape: number; color: number; srcTx: number; srcTy: number; dstTx: number; dstTy: number;
  radius: number; startMs: number; endMs: number; durationMs: number; casterId: number;
}

export interface SocialBubbleState {
  name: string; text: string; textUntilMs: number; emoteId: number; emoteUntilMs: number;
}

export interface BagSlotView { itemId: number; qty: number; rarity: number; }

// ===== WORLD STATE STORE =====
export class WorldStateStore {
  readonly entities: ClientEntity[];
  readonly skillReadyAtTicks = new Uint32Array(13);
  readonly inventoryQtys = new Uint16Array(MAX_INVENTORY_SLOTS + 24);
  readonly inventoryIds = new Uint16Array(MAX_INVENTORY_SLOTS);
  readonly inventorySlotQtys = new Uint16Array(MAX_INVENTORY_SLOTS);
  readonly inventoryRarities = new Uint8Array(MAX_INVENTORY_SLOTS);
  readonly equipIds = new Uint16Array(EQUIP_SLOT_COUNT);
  readonly equipRarities = new Uint8Array(EQUIP_SLOT_COUNT);
  readonly hotbarSpells = new Uint8Array([
    DEFAULT_HOTBAR_SPELLS[0], DEFAULT_HOTBAR_SPELLS[1],
    DEFAULT_HOTBAR_SPELLS[2], DEFAULT_HOTBAR_SPELLS[3],
  ]);
  readonly spellLevels = new Uint8Array([0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0]);
  readonly telegraphs: ActiveTelegraph[] = [];
  readonly socialBubbles: Map<number, SocialBubbleState> = new Map();
  readonly openedChests: Set<number> = new Set();

  private readonly idToSlot = new Int16Array(65536).fill(-1);
  private activeCount = 0;

  selfId = 0;
  selfHp = BASE_PLAYER_MAX_HP;
  selfMaxHp = BASE_PLAYER_MAX_HP;
  selfSp = BASE_PLAYER_MAX_SP;
  selfMaxSp = BASE_PLAYER_MAX_SP;
  selfLevel = 1;
  selfExp = 0;
  selfNextExp = expForNextLevel(1);
  statPoints = 0;
  skillPoints = 0;
  gold = 0;
  baseStats: PlayerBaseStats = { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 };

  currentMapId = 0;
  saveMapId = 0;
  questStage = 0;
  questProgress = 0;
  questGoal = 15;
  warpReadyAtTick = 0;
  potionReadyAtMs = 0;
  lastHitAtMs = 0;
  lastLevelUpAtMs = 0;
  lastAttackAtMs = 0;
  lastCastAtMs = 0;
  lastDashAtMs = 0;
  aimTx = -1;
  aimTy = -1;
  aimSpellId = 0;

  selfTx = TOWN_SPAWN_TX;
  selfTy = TOWN_SPAWN_TY;
  localMoveWx = 0;
  localMoveWy = 0;
  localFacingDir8 = -1;
  playerDead = false;
  deathAtMs = 0;
  lastServerTick = 0;
  graceUntilTick = 0;
  selectedTargetId = 0;
  selectedTx = -1;
  selectedTy = -1;
  autoAttackTargetId = 0;
  autoAttackNextAtMs = 0;
  freezeMode = false;

  constructor() {
    this.entities = Array.from({ length: MAX_CLIENT_ENTITIES }, () => ({
      active: false, entityId: 0, kind: 0, archetypeOrItemId: 0,
      tx: 0, ty: 0, renderX: 0, renderY: 0, facingAndFlags: 0,
      animState: 0, hpOrQty: 0, maxHpOrLockTicks: 0, hitFlashUntilMs: 0,
    }));
  }

  getActiveEntityCount(): number { return this.activeCount; }
  setFreezeMode(frozen: boolean): void { this.freezeMode = frozen; }

  setLocalMoveInput(wx: number, wy: number, dir8: number): void {
    this.localMoveWx = wx;
    this.localMoveWy = wy;
    if (wx !== 0 || wy !== 0) {
      this.localFacingDir8 = dir8 & ENTITY_FLAG_BITS.DIR_MASK;
      const selfEnt = this.getEntityById(this.selfId);
      if (selfEnt) {
        selfEnt.facingAndFlags = (selfEnt.facingAndFlags & ~ENTITY_FLAG_BITS.DIR_MASK) | this.localFacingDir8;
      }
    }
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
    selfId: number, tick: number, tx: number, ty: number,
    hp: number, maxHp: number, sp: number, maxSp: number, graceTicks: number,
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
      if (pkt.level > this.selfLevel) {
        this.lastLevelUpAtMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      }
      this.selfLevel = pkt.level;
    }
    this.selfExp = pkt.exp >>> 0;
    if (this.selfNextExp <= 0) this.selfNextExp = expForNextLevel(this.selfLevel);
    if (pkt.hp > 0 && this.playerDead) {
      this.playerDead = false;
      this.deathAtMs = 0;
    }
  }

  applyProgressionSync(pkt: S2CProgressionSyncPacket): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (pkt.level > this.selfLevel && this.selfLevel > 0) this.lastLevelUpAtMs = nowMs;
    this.selfLevel = pkt.level > 0 ? pkt.level : 1;
    this.selfExp = pkt.exp >>> 0;
    this.selfNextExp = pkt.nextExp > 0 ? pkt.nextExp >>> 0 : expForNextLevel(this.selfLevel);
    this.statPoints = Math.max(0, pkt.statPoints | 0);
    this.skillPoints = Math.max(0, pkt.skillPoints | 0);
    this.gold = Math.max(0, pkt.gold >>> 0);
    this.baseStats = {
      str: Math.max(1, pkt.str | 0), agi: Math.max(1, pkt.agi | 0), vit: Math.max(1, pkt.vit | 0),
      int: Math.max(1, pkt.int | 0), dex: Math.max(1, pkt.dex | 0), luk: Math.max(1, pkt.luk | 0),
    };
    for (let i = 0; i < EQUIP_SLOT_COUNT; i++) {
      this.equipIds[i] = (pkt.equipIds[i] ?? 0) & 0xffff;
      this.equipRarities[i] = (pkt.equipRarities[i] ?? 0) & 0x03;
    }
    for (let i = 0; i < HOTBAR_SLOT_COUNT; i++) {
      const s = pkt.hotbar[i];
      if (typeof s === 'number') this.hotbarSpells[i] = s & 0xff;
    }
    this.spellLevels[0] = 0;
    for (let i = 0; i < pkt.spellLevels.length && i + 1 < this.spellLevels.length; i++) {
      this.spellLevels[i + 1] = (pkt.spellLevels[i] ?? 0) & 0xff;
    }
    this.questStage = pkt.questStage & 0xff;
    this.questProgress = Math.max(0, pkt.questProgress | 0);
    this.questGoal = Math.max(1, pkt.questGoal | 0);
    this.currentMapId = pkt.mapId & 0xff;
    this.warpReadyAtTick = pkt.warpReadyInTicks > 0 ? (this.lastServerTick + pkt.warpReadyInTicks) >>> 0 : 0;
  }

  applyMapChange(pkt: S2CMapChangePacket): void {
    this.currentMapId = pkt.mapId & 0xff;
    this.selfTx = pkt.tx;
    this.selfTy = pkt.ty;
    this.localMoveWx = 0;
    this.localMoveWy = 0;
    this.telegraphs.length = 0;
    this.openedChests.clear();
    this.aimTx = -1;
    this.aimTy = -1;
    this.aimSpellId = 0;
    this.selectedTargetId = 0;
    this.selectedTx = -1;
    this.selectedTy = -1;
    this.autoAttackTargetId = 0;
    this.clearEntities();
  }

  applyFullSnapshot(tick: number, records: readonly EntityRecord[]): void {
    this.clearEntities();
    this.lastServerTick = tick >>> 0;
    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      if (rec) this.upsertEntity(rec, true);
    }
    if (this.selectedTargetId !== 0 && !this.hasEntity(this.selectedTargetId)) this.selectedTargetId = 0;
    if (this.autoAttackTargetId !== 0 && !this.hasEntity(this.autoAttackTargetId)) this.autoAttackTargetId = 0;
  }

  applyDeltaSnapshot(tick: number, upserts: readonly EntityRecord[], removes: readonly number[]): void {
    if (this.freezeMode) return;
    this.lastServerTick = tick >>> 0;
    for (let i = 0; i < upserts.length; i++) {
      const rec = upserts[i];
      if (rec) this.upsertEntity(rec, false);
    }
    for (let i = 0; i < removes.length; i++) {
      const id = removes[i];
      if (id !== undefined && id !== this.selfId) this.removeEntity(id);
    }
    if (this.selectedTargetId !== 0 && !this.hasEntity(this.selectedTargetId)) this.selectedTargetId = 0;
    if (this.autoAttackTargetId !== 0 && !this.hasEntity(this.autoAttackTargetId)) this.autoAttackTargetId = 0;
  }

  upsertEntity(rec: Readonly<EntityRecord>, snapImmediate: boolean): void {
    const id = rec.entityId & 0xffff;
    let slotIdx = this.idToSlot[id] ?? -1;
    const isNew = slotIdx < 0;
    if (slotIdx < 0) {
      slotIdx = this.findFreeSlot();
      if (slotIdx < 0) return;
      this.idToSlot[id] = slotIdx;
      this.activeCount += 1;
      snapImmediate = true;
    }
    const ent = this.entities[slotIdx];
    if (!ent) return;
    const prevTx = ent.tx;
    const prevTy = ent.ty;
    const prevFacing = ent.facingAndFlags & ENTITY_FLAG_BITS.DIR_MASK;
    ent.active = true;
    ent.entityId = id;
    ent.kind = rec.kind;
    ent.archetypeOrItemId = rec.archetypeOrItemId;
    ent.tx = rec.tx;
    ent.ty = rec.ty;
    if (snapImmediate) { ent.renderX = rec.tx; ent.renderY = rec.ty; }

    const isMovingLocally = id === this.selfId && (this.localMoveWx !== 0 || this.localMoveWy !== 0) && this.localFacingDir8 >= 0;
    if (isMovingLocally) {
      ent.facingAndFlags = (rec.facingAndFlags & ~ENTITY_FLAG_BITS.DIR_MASK) | this.localFacingDir8;
    } else if (!isNew && rec.kind === ENTITY_KIND.MONSTER && (rec.tx !== prevTx || rec.ty !== prevTy)) {
      const moveDir = deltaToDir8(rec.tx - prevTx, rec.ty - prevTy);
      ent.facingAndFlags = (rec.facingAndFlags & ~ENTITY_FLAG_BITS.DIR_MASK) | moveDir;
    } else if (!isNew && rec.kind === ENTITY_KIND.MONSTER && (rec.facingAndFlags & ENTITY_FLAG_BITS.DIR_MASK) === 0 && prevFacing !== 0) {
      ent.facingAndFlags = (rec.facingAndFlags & ~ENTITY_FLAG_BITS.DIR_MASK) | prevFacing;
    } else {
      ent.facingAndFlags = rec.facingAndFlags;
    }

    ent.animState = rec.animState;
    ent.hpOrQty = rec.hpOrQty;
    ent.maxHpOrLockTicks = rec.maxHpOrLockTicks;
    if (id === this.selfId) {
      this.selfTx = rec.tx;
      this.selfTy = rec.ty;
      this.selfHp = rec.hpOrQty;
      if (rec.maxHpOrLockTicks > 0) this.selfMaxHp = rec.maxHpOrLockTicks;
    }
  }

  removeEntity(entityId: number): void {
    const id = entityId & 0xffff;
    const slotIdx = this.idToSlot[id] ?? -1;
    if (slotIdx < 0) return;
    const ent = this.entities[slotIdx];
    if (ent) { ent.active = false; ent.entityId = 0; }
    this.idToSlot[id] = -1;
    this.activeCount = Math.max(0, this.activeCount - 1);
  }

  getEntityById(entityId: number): ClientEntity | undefined {
    const slotIdx = this.idToSlot[entityId & 0xffff] ?? -1;
    if (slotIdx < 0) return undefined;
    const ent = this.entities[slotIdx];
    return ent && ent.active ? ent : undefined;
  }

  hasEntity(entityId: number): boolean { return this.getEntityById(entityId) !== undefined; }

  setSkillReadyAt(slotId: number, readyAtTick: number): void {
    if (slotId >= 0 && slotId < this.skillReadyAtTicks.length) {
      this.skillReadyAtTicks[slotId] = readyAtTick >>> 0;
    }
  }

  applyCombatEvent(dstId: number, hpDelta: number, newHp: number, nowMs: number, flags = 0): void {
    const ent = this.getEntityById(dstId);
    if (ent) {
      ent.hpOrQty = newHp;
      if (hpDelta < 0) ent.hitFlashUntilMs = nowMs + 160;
    }
    if (dstId === this.autoAttackTargetId && newHp <= 0) {
      this.autoAttackTargetId = 0;
    }
    if (dstId === this.selfId) {
      this.selfHp = newHp;
      if (hpDelta < 0) this.lastHitAtMs = nowMs;
      if ((flags & COMBAT_EVENT_FLAG_BITS.LEVEL_UP) !== 0) this.lastLevelUpAtMs = nowMs;
      if ((flags & COMBAT_EVENT_FLAG_BITS.PLAYER_DIED) !== 0) {
        this.playerDead = true;
        this.selfHp = 0;
        this.deathAtMs = nowMs;
        this.autoAttackTargetId = 0;
      }
      if ((flags & COMBAT_EVENT_FLAG_BITS.RESPAWNED_TOWN) !== 0) {
        this.playerDead = false;
        this.deathAtMs = 0;
      }
    }
  }

  addTelegraph(pkt: S2CTelegraphPacket, nowMs: number): void {
    this.pruneTelegraphs(nowMs);
    const durMs = Math.max(150, pkt.durationTicks * TICK_MS);
    this.telegraphs.push({
      shape: pkt.shape, color: pkt.color, srcTx: pkt.srcTx, srcTy: pkt.srcTy,
      dstTx: pkt.dstTx, dstTy: pkt.dstTy, radius: pkt.radius,
      startMs: nowMs, endMs: nowMs + durMs, durationMs: durMs, casterId: pkt.casterId,
    });
  }

  pruneTelegraphs(nowMs: number): void {
    let write = 0;
    for (let i = 0; i < this.telegraphs.length; i++) {
      const t = this.telegraphs[i]!;
      if (t.endMs > nowMs) this.telegraphs[write++] = t;
    }
    this.telegraphs.length = write;
  }

  applyChatEmote(pkt: S2CChatEmotePacket, nowMs: number): void {
    const next = this.socialBubbles.get(pkt.entityId) ?? {
      name: '', text: '', textUntilMs: 0, emoteId: 0, emoteUntilMs: 0,
    };
    if (pkt.text && pkt.text.length > 0) { next.text = pkt.text; next.textUntilMs = nowMs + 4200; }
    if (pkt.emoteId > 0) { next.emoteId = pkt.emoteId; next.emoteUntilMs = nowMs + 2800; }
    this.socialBubbles.set(pkt.entityId, next);
  }

  markChestOpened(chestEntityId: number): void { this.openedChests.add(chestEntityId); }

  applyInventorySync(entries: readonly InventoryEntry[]): void {
    this.inventoryQtys.fill(0);
    this.inventoryIds.fill(0);
    this.inventorySlotQtys.fill(0);
    this.inventoryRarities.fill(0);
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (!entry) continue;
      const packed = entry.itemId > 0xffff;
      const itemId = packed ? unpackInventoryItemId(entry.itemId) : entry.itemId;
      const qty = packed && entry.qty === 0 ? unpackInventoryQty(entry.itemId) : entry.qty;
      const rarity = packed ? unpackBagItemRarity(entry.itemId) : 0;
      if (entry.invSlot >= 0 && entry.invSlot < MAX_INVENTORY_SLOTS) {
        this.inventoryIds[entry.invSlot] = itemId;
        this.inventorySlotQtys[entry.invSlot] = qty;
        this.inventoryRarities[entry.invSlot] = rarity;
      }
      if (itemId >= 0 && itemId < this.inventoryQtys.length) {
        this.inventoryQtys[itemId] = (this.inventoryQtys[itemId] ?? 0) + qty;
      }
    }
  }

  getItemQty(itemId: number): number {
    return itemId < 0 || itemId >= this.inventoryQtys.length ? 0 : (this.inventoryQtys[itemId] ?? 0);
  }

  getBagItemAt(slot: number): BagSlotView {
    if (slot < 0 || slot >= MAX_INVENTORY_SLOTS) return { itemId: 0, qty: 0, rarity: 0 };
    return {
      itemId: this.inventoryIds[slot] ?? 0,
      qty: this.inventorySlotQtys[slot] ?? 0,
      rarity: this.inventoryRarities[slot] ?? 0,
    };
  }

  findBagSlotByItemId(itemId: number): number {
    for (let i = 0; i < MAX_INVENTORY_SLOTS; i++) {
      if ((this.inventoryIds[i] ?? 0) === itemId && (this.inventorySlotQtys[i] ?? 0) > 0) return i;
    }
    return -1;
  }

  stepInterpolation(dtSec: number): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const isDashing = this.lastDashAtMs > 0 && nowMs - this.lastDashAtMs < 350;
    const glideStep = (isDashing ? DASH_GLIDE_TILES_PER_SEC : ENTITY_GLIDE_TILES_PER_SEC) * dtSec;
    const freeStep = FREE_WALK_TILES_PER_SEC * dtSec;
    const hasLocalMove = !this.playerDead && !this.freezeMode && (this.localMoveWx !== 0 || this.localMoveWy !== 0);

    for (let i = 0; i < MAX_CLIENT_ENTITIES; i++) {
      const ent = this.entities[i];
      if (!ent || !ent.active) continue;

      if (ent.entityId === this.selfId && hasLocalMove) {
        const nextX = Math.max(0, Math.min(MAP_SIZE - 1, ent.renderX + this.localMoveWx * freeStep));
        const nextY = Math.max(0, Math.min(MAP_SIZE - 1, ent.renderY + this.localMoveWy * freeStep));
        if (!isBlockedMapTile(this.currentMapId, nextX, nextY)) {
          ent.renderX = nextX;
          ent.renderY = nextY;
        } else if (!isBlockedMapTile(this.currentMapId, nextX, ent.renderY)) {
          ent.renderX = nextX;
        } else if (!isBlockedMapTile(this.currentMapId, ent.renderX, nextY)) {
          ent.renderY = nextY;
        }
        const dx = ent.tx - ent.renderX;
        const dy = ent.ty - ent.renderY;
        const dist = Math.hypot(dx, dy);
        if (dist > 8) {
          ent.renderX = ent.tx; ent.renderY = ent.ty;
        } else if (dist > 1.35) {
          const pull = Math.min(1, dtSec * 4.5);
          ent.renderX += dx * pull; ent.renderY += dy * pull;
        }
        continue;
      }

      const dx = ent.tx - ent.renderX;
      const dy = ent.ty - ent.renderY;
      const dist = Math.hypot(dx, dy);
      const step = ent.entityId === this.selfId ? glideStep : ENTITY_GLIDE_TILES_PER_SEC * dtSec;
      if (dist > 8) {
        ent.renderX = ent.tx; ent.renderY = ent.ty;
      } else if (dist <= step || dist < 1e-4) {
        ent.renderX = ent.tx; ent.renderY = ent.ty;
      } else {
        const inv = step / dist;
        ent.renderX += dx * inv; ent.renderY += dy * inv;
      }
    }
  }

  private findFreeSlot(): number {
    for (let i = 0; i < MAX_CLIENT_ENTITIES; i++) {
      if (this.entities[i] && !this.entities[i]!.active) return i;
    }
    return -1;
  }
}
