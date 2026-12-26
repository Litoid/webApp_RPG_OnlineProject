// made by alienGraphs | client/src/net/WorldStateStore.ts
import {
  BASE_PLAYER_MAX_HP, BASE_PLAYER_MAX_SP, COMBAT_EVENT_FLAG_BITS, DEFAULT_HOTBAR_SPELLS,
  EQUIP_SLOT_COUNT, HOTBAR_SLOT_COUNT, MAX_INVENTORY_SLOTS, TICK_MS, TOWN_SPAWN_TX, TOWN_SPAWN_TY,
  expForNextLevel, unpackBagItemRarity, unpackInventoryItemId, unpackInventoryQty,
  type EntityRecord, type InventoryEntry, type PartyMemberEntry, type PlayerBaseStats,
  type S2CCharacterProfilePacket, type S2CChatEmotePacket, type S2CDungeonStatePacket,
  type S2CMapChangePacket, type S2CPartySyncPacket, type S2CProgressionSyncPacket,
  type S2CTelegraphPacket, type S2CVitalsSyncPacket,
} from '@rpg/shared';

export const MAX_CLIENT_ENTITIES = 600;

export interface ClientEntity {
  active: boolean; entityId: number; kind: number; archetypeOrItemId: number;
  tx: number; ty: number; renderX: number; renderY: number; facingAndFlags: number;
  animState: number; hpOrQty: number; maxHpOrLockTicks: number; hitFlashUntilMs: number;
}
export interface ActiveTelegraph {
  shape: number; color: number; srcTx: number; srcTy: number; dstTx: number; dstTy: number;
  radius: number; startMs: number; endMs: number; casterId: number;
}
export interface SocialBubbleState {
  name: string; text: string; textUntilMs: number; emoteId: number; emoteUntilMs: number;
}
export interface BagSlotView { itemId: number; qty: number; rarity: number; }

// ===== WORLD STATE STORE =====
export class WorldStateStore {
  readonly entities: ClientEntity[];
  readonly skillReadyAtTicks = new Uint32Array(16);
  readonly spellReadyAtTicks = new Uint32Array(16);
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
  readonly spellLevels = new Uint8Array([0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 1, 0]);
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
  aimTx = -1;
  aimTy = -1;
  aimSpellId = 0;
  skillAimDragActive = false;
  skillAimCancelHover = false;

  selfTx = TOWN_SPAWN_TX;
  selfTy = TOWN_SPAWN_TY;
  lastMoveDx = 0;
  lastMoveDy = 1;
  playerDead = false;
  deathAtMs = 0;
  lastServerTick = 0;
  graceUntilTick = 0;
  selectedTargetId = 0;
  autoAttackTargetId = 0;
  duelOpponentId = 0;
  duelActive = false;
  running = true;
  pendingInteractEntityId = 0;
  pendingInteractKind = 0;
  freezeMode = false;

  // Phase 4: Character profile, Void Vault dungeon, Party, and Social state
  charCreated = true;
  charClass = 1;
  gender = 0;
  hairStyle = 0;
  hairColor = 0;
  outfitPalette = 0;
  charName = '';
  difficulty = 0;
  unlockedDoorsMask = 0;
  room0Remaining = 0;
  room1Remaining = 0;
  room2Remaining = 0;
  eliteAlive = 0;
  partyId = 0;
  partyLeaderId = 0;
  pendingInvitePartyId = 0;
  partyMembers: PartyMemberEntry[] = [];
  friends: string[] = [];

  constructor() {
    this.entities = Array.from({ length: MAX_CLIENT_ENTITIES }, () => ({
      active: false, entityId: 0, kind: 0, archetypeOrItemId: 0,
      tx: 0, ty: 0, renderX: 0, renderY: 0, facingAndFlags: 0,
      animState: 0, hpOrQty: 0, maxHpOrLockTicks: 0, hitFlashUntilMs: 0,
    }));
  }

  getActiveEntityCount(): number { return this.activeCount; }
  setFreezeMode(frozen: boolean): void { this.freezeMode = frozen; }

  clearEntities(): void {
    for (let i = 0; i < MAX_CLIENT_ENTITIES; i++) {
      const slot = this.entities[i];
      if (slot && slot.active) {
        this.idToSlot[slot.entityId] = -1;
        slot.active = false; slot.entityId = 0; slot.hitFlashUntilMs = 0;
      }
    }
    this.activeCount = 0;
  }

  // ===== PHASE 4 STATE MUTATORS =====
  applyCharacterProfile(pkt: S2CCharacterProfilePacket): void {
    this.charCreated = pkt.created !== 0;
    this.charClass = pkt.classId > 0 ? pkt.classId : 1;
    this.gender = (pkt.gender ?? 0) & 1;
    this.hairStyle = pkt.hairStyle & 0x03;
    this.hairColor = Math.max(0, Math.min(7, pkt.hairColor | 0));
    this.outfitPalette = Math.max(0, Math.min(7, pkt.outfitPalette | 0));
    this.difficulty = Math.max(0, Math.min(2, pkt.difficulty | 0));
    if (pkt.name && pkt.name.length > 0) this.charName = pkt.name;
  }

  applyDungeonState(pkt: S2CDungeonStatePacket): void {
    this.difficulty = Math.max(0, Math.min(2, pkt.difficulty | 0));
    this.unlockedDoorsMask = pkt.unlockedDoorMask & 0xff;
    if (pkt.roomIndex === 0) this.room0Remaining = pkt.enemiesRemaining;
    else if (pkt.roomIndex === 1) this.room1Remaining = pkt.enemiesRemaining;
    else if (pkt.roomIndex === 2) this.room2Remaining = pkt.enemiesRemaining;
    this.eliteAlive = (pkt.flags & 0x01) !== 0 ? 1 : 0;
  }

  applyPartySync(pkt: S2CPartySyncPacket): void {
    if (pkt.members.length > 0 && pkt.partyId > 0) {
      this.partyId = pkt.partyId >>> 0; this.partyLeaderId = pkt.leaderEntityId >>> 0;
      this.pendingInvitePartyId = 0; this.partyMembers = pkt.members.slice(0, 4);
    } else if (pkt.partyId > 0) {
      this.pendingInvitePartyId = pkt.partyId >>> 0;
      this.partyId = 0; this.partyLeaderId = 0; this.partyMembers = [];
    } else {
      this.partyId = 0; this.partyLeaderId = 0; this.pendingInvitePartyId = 0; this.partyMembers = [];
    }
  }

  // ===== SNAPSHOTS & VITALS =====
  applyWelcome(
    selfId: number, tick: number, tx: number, ty: number,
    hp: number, maxHp: number, sp: number, maxSp: number, graceTicks: number,
  ): void {
    this.selfId = selfId; this.lastServerTick = tick >>> 0;
    this.selfTx = tx; this.selfTy = ty;
    this.selfHp = hp; this.selfMaxHp = maxHp; this.selfSp = sp; this.selfMaxSp = maxSp;
    this.graceUntilTick = (tick + graceTicks) >>> 0;
    if (hp > 0) { this.playerDead = false; this.deathAtMs = 0; }
    else if (!this.playerDead) {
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
    if (pkt.hp > 0 && this.playerDead) { this.playerDead = false; this.deathAtMs = 0; }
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
    this.currentMapId = pkt.mapId & 0xff; this.selfTx = pkt.tx; this.selfTy = pkt.ty;
    this.telegraphs.length = 0; this.openedChests.clear();
    this.aimTx = -1; this.aimTy = -1; this.aimSpellId = 0;
    this.pendingInteractEntityId = 0; this.pendingInteractKind = 0; this.clearEntities();
  }
  applyFullSnapshot(tick: number, records: readonly EntityRecord[]): void {
    this.clearEntities(); this.lastServerTick = tick >>> 0;
    for (let i = 0; i < records.length; i++) { const rec = records[i]; if (rec) this.upsertEntity(rec, true); }
    if (this.selectedTargetId !== 0 && !this.hasEntity(this.selectedTargetId)) this.selectedTargetId = 0;
  }
  applyDeltaSnapshot(tick: number, upserts: readonly EntityRecord[], removes: readonly number[]): void {
    if (this.freezeMode) return;
    this.lastServerTick = tick >>> 0;
    for (let i = 0; i < upserts.length; i++) { const rec = upserts[i]; if (rec) this.upsertEntity(rec, false); }
    for (let i = 0; i < removes.length; i++) { const id = removes[i]; if (id !== undefined) this.removeEntity(id); }
    if (this.selectedTargetId !== 0 && !this.hasEntity(this.selectedTargetId)) this.selectedTargetId = 0;
  }
  upsertEntity(rec: Readonly<EntityRecord>, snapImmediate: boolean): void {
    const id = rec.entityId & 0xffff;
    let slotIdx = this.idToSlot[id] ?? -1;
    if (slotIdx < 0) {
      slotIdx = this.findFreeSlot(); if (slotIdx < 0) return;
      this.idToSlot[id] = slotIdx; this.activeCount += 1; snapImmediate = true;
    }
    const ent = this.entities[slotIdx]; if (!ent) return;
    ent.active = true; ent.entityId = id; ent.kind = rec.kind;
    ent.archetypeOrItemId = rec.archetypeOrItemId; ent.tx = rec.tx; ent.ty = rec.ty;
    if (snapImmediate) { ent.renderX = rec.tx; ent.renderY = rec.ty; }
    ent.facingAndFlags = rec.facingAndFlags; ent.animState = rec.animState;
    ent.hpOrQty = rec.hpOrQty; ent.maxHpOrLockTicks = rec.maxHpOrLockTicks;
    if (id === this.selfId) {
      this.selfTx = rec.tx; this.selfTy = rec.ty; this.selfHp = rec.hpOrQty;
      if (rec.maxHpOrLockTicks > 0) this.selfMaxHp = rec.maxHpOrLockTicks;
    }
  }
  removeEntity(entityId: number): void {
    const id = entityId & 0xffff;
    if (id === this.selfId) return;
    const slotIdx = this.idToSlot[id] ?? -1; if (slotIdx < 0) return;
    const ent = this.entities[slotIdx]; if (ent) { ent.active = false; ent.entityId = 0; }
    this.idToSlot[id] = -1; this.activeCount = Math.max(0, this.activeCount - 1);
  }

  getEntityById(entityId: number): ClientEntity | undefined {
    const slotIdx = this.idToSlot[entityId & 0xffff] ?? -1;
    if (slotIdx < 0) return undefined;
    const ent = this.entities[slotIdx];
    return ent && ent.active ? ent : undefined;
  }
  hasEntity(entityId: number): boolean { return this.getEntityById(entityId) !== undefined; }
  setSkillReadyAt(slotId: number, readyAtTick: number, skillId = 0): void {
    const tick = readyAtTick >>> 0;
    if (slotId >= 0 && slotId < this.skillReadyAtTicks.length) this.skillReadyAtTicks[slotId] = tick;
    if (skillId > 0 && skillId < this.spellReadyAtTicks.length) this.spellReadyAtTicks[skillId] = tick;
  }

  // ===== COMBAT, TELEGRAPHS & SOCIAL =====
  applyCombatEvent(dstId: number, hpDelta: number, newHp: number, nowMs: number, flags = 0): void {
    const ent = this.getEntityById(dstId);
    if (ent) { ent.hpOrQty = newHp; if (hpDelta < 0) ent.hitFlashUntilMs = nowMs + 160; }
    if (dstId === this.selfId) {
      this.selfHp = newHp;
      if (hpDelta < 0) this.lastHitAtMs = nowMs;
      if ((flags & COMBAT_EVENT_FLAG_BITS.LEVEL_UP) !== 0) this.lastLevelUpAtMs = nowMs;
      if ((flags & COMBAT_EVENT_FLAG_BITS.PLAYER_DIED) !== 0) { this.playerDead = true; this.selfHp = 0; this.deathAtMs = nowMs; }
      if ((flags & COMBAT_EVENT_FLAG_BITS.RESPAWNED_TOWN) !== 0) { this.playerDead = false; this.deathAtMs = 0; }
    }
  }

  addTelegraph(pkt: S2CTelegraphPacket, nowMs: number): void {
    this.pruneTelegraphs(nowMs);
    const durMs = Math.max(150, pkt.durationTicks * TICK_MS);
    this.telegraphs.push({
      shape: pkt.shape, color: pkt.color, srcTx: pkt.srcTx, srcTy: pkt.srcTy,
      dstTx: pkt.dstTx, dstTy: pkt.dstTy, radius: pkt.radius,
      startMs: nowMs, endMs: nowMs + durMs, casterId: pkt.casterId,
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
    const next = this.socialBubbles.get(pkt.entityId) ?? { name: '', text: '', textUntilMs: 0, emoteId: 0, emoteUntilMs: 0 };
    if (pkt.text && pkt.text.length > 0) { next.text = pkt.text; next.textUntilMs = nowMs + 4200; }
    if (pkt.emoteId > 0) { next.emoteId = pkt.emoteId; next.emoteUntilMs = nowMs + 2800; }
    this.socialBubbles.set(pkt.entityId, next);
  }
  markChestOpened(chestEntityId: number): void { this.openedChests.add(chestEntityId); }

  // ===== INVENTORY & INTERPOLATION =====
  applyInventorySync(entries: readonly InventoryEntry[]): void {
    this.inventoryQtys.fill(0); this.inventoryIds.fill(0);
    this.inventorySlotQtys.fill(0); this.inventoryRarities.fill(0);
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
    return { itemId: this.inventoryIds[slot] ?? 0, qty: this.inventorySlotQtys[slot] ?? 0, rarity: this.inventoryRarities[slot] ?? 0 };
  }
  findBagSlotByItemId(itemId: number): number {
    for (let i = 0; i < MAX_INVENTORY_SLOTS; i++) {
      if ((this.inventoryIds[i] ?? 0) === itemId && (this.inventorySlotQtys[i] ?? 0) > 0) return i;
    }
    return -1;
  }
  clearPendingInteract(): void { this.pendingInteractEntityId = 0; this.pendingInteractKind = 0; }
  tickInterpolation(dtSec: number): void { this.stepInterpolation(dtSec); }
  stepInterpolation(dtSec: number): void {
    const clampedDt = Math.min(0.08, Math.max(0, dtSec));
    const lerp = 1 - Math.exp(-clampedDt * 16);
    for (let i = 0; i < MAX_CLIENT_ENTITIES; i++) {
      const ent = this.entities[i];
      if (!ent || !ent.active) continue;
      const dx = ent.tx - ent.renderX; const dy = ent.ty - ent.renderY;
      if (Math.abs(dx) + Math.abs(dy) > 8) { ent.renderX = ent.tx; ent.renderY = ent.ty; }
      else { ent.renderX += dx * lerp; ent.renderY += dy * lerp; }
    }
  }
  private findFreeSlot(): number {
    for (let i = 0; i < MAX_CLIENT_ENTITIES; i++) {
      if (this.entities[i] && !this.entities[i]!.active) return i;
    }
    return -1;
  }
}
