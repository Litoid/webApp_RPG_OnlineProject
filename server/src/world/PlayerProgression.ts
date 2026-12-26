// made by alienGraphs | server/src/world/PlayerProgression.ts
import {
  CHAR_CLASS,
  DEFAULT_HOTBAR_SPELLS,
  EQUIP_SLOT,
  EQUIP_SLOT_COUNT,
  HOTBAR_SLOT_COUNT,
  MAP_ID,
  MAX_INVENTORY_SLOTS,
  SPELLBOOK_SPELLS,
  computeDerivedStats,
  expForNextLevel,
  getClassSpec,
  getQuestStageSpec,
  type DerivedStats,
  type S2CCharacterProfilePacket,
  type S2CProgressionSyncPacket,
} from '@rpg/shared';
import { applySpellbookOp, useOrEquipPlayerItem } from './PlayerItemOps.js';
import type { PlayerPool } from './PlayerPool.js';
import { applyCharacterCreation, buildCharacterProfilePacket } from './PlayerProfileOps.js';

const SPELL_COUNT = SPELLBOOK_SPELLS.length;
export const BASIC_ATTACK_COOLDOWN_TICKS = 4;
export const WARP_DASH_COOLDOWN_TICKS = 9;
export const CHAT_COOLDOWN_TICKS = 8;

export interface LoadedProgressionFields {
  mapId?: number;
  saveMapId?: number;
  statPoints?: number;
  skillPoints?: number;
  stats?: readonly number[];
  equipIds?: readonly number[];
  equipRarities?: readonly number[];
  hotbar?: readonly number[];
  spellLevels?: readonly number[];
  invRarities?: readonly number[];
  questStage?: number;
  questProgress?: number;
  gold?: number;
  charCreated?: number;
  charClass?: number;
  hairStyle?: number;
  hairColor?: number;
  outfitPalette?: number;
  gender?: number;
  charName?: string;
  difficulty?: number;
}

export interface ItemActionResult {
  readonly ok: boolean;
  readonly inventoryChanged: boolean;
  readonly progressionChanged: boolean;
  readonly vitalsChanged: boolean;
  readonly hpDelta: number;
}

export class PlayerProgression {
  private readonly pool: PlayerPool;
  readonly mapId: Uint8Array;
  readonly saveMapId: Uint8Array;
  readonly statPoints: Uint8Array;
  readonly skillPoints: Uint8Array;
  readonly str: Uint8Array;
  readonly agi: Uint8Array;
  readonly vit: Uint8Array;
  readonly int: Uint8Array;
  readonly dex: Uint8Array;
  readonly luk: Uint8Array;
  readonly equipIds: Uint16Array;
  readonly equipRarities: Uint8Array;
  readonly hotbar: Uint8Array;
  readonly spellLevels: Uint8Array;
  readonly invRarities: Uint8Array;
  readonly questStage: Uint8Array;
  readonly questProgress: Uint8Array;
  readonly warpReadyTick: Uint32Array;
  readonly potionReadyTick: Uint32Array;
  readonly basicAttackReadyTick: Uint32Array;
  readonly chatReadyTick: Uint32Array;
  readonly gold: Uint32Array;
  readonly charCreated: Uint8Array;
  readonly charClass: Uint8Array;
  readonly hairStyle: Uint8Array;
  readonly hairColor: Uint8Array;
  readonly outfitPalette: Uint8Array;
  readonly gender: Uint8Array;
  readonly difficulty: Uint8Array;
  readonly charNames: string[];

  constructor(pool: PlayerPool, capacity: number) {
    this.pool = pool;
    this.mapId = new Uint8Array(capacity);
    this.saveMapId = new Uint8Array(capacity);
    this.statPoints = new Uint8Array(capacity);
    this.skillPoints = new Uint8Array(capacity);
    this.str = new Uint8Array(capacity);
    this.agi = new Uint8Array(capacity);
    this.vit = new Uint8Array(capacity);
    this.int = new Uint8Array(capacity);
    this.dex = new Uint8Array(capacity);
    this.luk = new Uint8Array(capacity);
    this.equipIds = new Uint16Array(capacity * EQUIP_SLOT_COUNT);
    this.equipRarities = new Uint8Array(capacity * EQUIP_SLOT_COUNT);
    this.hotbar = new Uint8Array(capacity * HOTBAR_SLOT_COUNT);
    this.spellLevels = new Uint8Array(capacity * SPELL_COUNT);
    this.invRarities = new Uint8Array(capacity * MAX_INVENTORY_SLOTS);
    this.questStage = new Uint8Array(capacity);
    this.questProgress = new Uint8Array(capacity);
    this.warpReadyTick = new Uint32Array(capacity);
    this.potionReadyTick = new Uint32Array(capacity);
    this.basicAttackReadyTick = new Uint32Array(capacity);
    this.chatReadyTick = new Uint32Array(capacity);
    this.gold = new Uint32Array(capacity);
    this.charCreated = new Uint8Array(capacity);
    this.charClass = new Uint8Array(capacity);
    this.hairStyle = new Uint8Array(capacity);
    this.hairColor = new Uint8Array(capacity);
    this.outfitPalette = new Uint8Array(capacity);
    this.gender = new Uint8Array(capacity);
    this.difficulty = new Uint8Array(capacity);
    this.charNames = new Array<string>(capacity).fill('');
  }

  // ===== LIFECYCLE =====
  resetSlot(slot: number): void {
    this.mapId[slot] = MAP_ID.NEBULA_OUTPOST;
    this.saveMapId[slot] = MAP_ID.STARHAVEN_BASE;
    this.statPoints[slot] = 0; this.skillPoints[slot] = 0;
    this.str[slot] = 1; this.agi[slot] = 1; this.vit[slot] = 1;
    this.int[slot] = 1; this.dex[slot] = 1; this.luk[slot] = 1;
    this.questStage[slot] = 0; this.questProgress[slot] = 0;
    this.warpReadyTick[slot] = 0; this.potionReadyTick[slot] = 0;
    this.basicAttackReadyTick[slot] = 0; this.chatReadyTick[slot] = 0;
    this.gold[slot] = 0;
    this.charCreated[slot] = 0; this.charClass[slot] = 0;
    this.hairStyle[slot] = 0; this.hairColor[slot] = 0;
    this.outfitPalette[slot] = 0; this.gender[slot] = 0; this.difficulty[slot] = 0;
    this.charNames[slot] = '';
    const eqBase = slot * EQUIP_SLOT_COUNT;
    for (let i = 0; i < EQUIP_SLOT_COUNT; i++) { this.equipIds[eqBase + i] = 0; this.equipRarities[eqBase + i] = 0; }
    const hbBase = slot * HOTBAR_SLOT_COUNT;
    for (let i = 0; i < HOTBAR_SLOT_COUNT; i++) this.hotbar[hbBase + i] = DEFAULT_HOTBAR_SPELLS[i] ?? 0;
    const spBase = slot * SPELL_COUNT;
    for (let i = 0; i < SPELL_COUNT; i++) this.spellLevels[spBase + i] = 0;
    this.spellLevels[spBase + 0] = 1; this.spellLevels[spBase + 4] = 1; this.spellLevels[spBase + 6] = 1;
    const invBase = slot * MAX_INVENTORY_SLOTS;
    for (let i = 0; i < MAX_INVENTORY_SLOTS; i++) this.invRarities[invBase + i] = 0;
  }

  // ===== CHARACTER PROFILE =====
  applyProfile(slot: number, classId: number, hairStyle: number, hairColor: number, outfitPalette: number, name: string, gender: number = 0): void {
    applyCharacterCreation(this.pool, this, slot, classId, hairStyle, hairColor, outfitPalette, name, gender);
  }

  buildProfilePacket(slot: number): S2CCharacterProfilePacket {
    return buildCharacterProfilePacket(this, slot);
  }

  // ===== GEAR & STATS =====
  getEquippedWeapon(slot: number): number {
    return this.equipIds[slot * EQUIP_SLOT_COUNT + EQUIP_SLOT.WEAPON] ?? 0;
  }

  getEquippedId(slot: number, eqSlot: number): number {
    return eqSlot < 0 || eqSlot >= EQUIP_SLOT_COUNT ? 0 : (this.equipIds[slot * EQUIP_SLOT_COUNT + eqSlot] ?? 0);
  }

  getEquippedRarity(slot: number, eqSlot: number): number {
    return eqSlot < 0 || eqSlot >= EQUIP_SLOT_COUNT ? 0 : (this.equipRarities[slot * EQUIP_SLOT_COUNT + eqSlot] ?? 0);
  }

  getSpellLevel(slot: number, spellId: number): number {
    const idx = (spellId | 0) - 1;
    return idx < 0 || idx >= SPELL_COUNT ? 0 : (this.spellLevels[slot * SPELL_COUNT + idx] ?? 0);
  }

  getDerivedStats(slot: number): DerivedStats {
    const base = computeDerivedStats(
      this.pool.level[slot] ?? 1,
      {
        str: this.str[slot] ?? 1,
        agi: this.agi[slot] ?? 1,
        vit: this.vit[slot] ?? 1,
        int: this.int[slot] ?? 1,
        dex: this.dex[slot] ?? 1,
        luk: this.luk[slot] ?? 1,
      },
      this.copyEquipIds(slot),
      this.copyEquipRarities(slot),
    );
    const cls = this.charClass[slot] ?? CHAR_CLASS.UNCREATED;
    if (cls === CHAR_CLASS.UNCREATED) return base;
    const spec = getClassSpec(cls);
    return {
      ...base,
      maxHp: base.maxHp + spec.bonusMaxHp,
      critPct: Math.min(85, base.critPct + spec.bonusCritPct),
    };
  }

  recalcDerivedStats(slot: number): DerivedStats {
    const d = this.getDerivedStats(slot);
    this.pool.maxHp[slot] = d.maxHp;
    this.pool.maxSp[slot] = d.maxSp;
    if ((this.pool.hp[slot] ?? 0) > d.maxHp) this.pool.hp[slot] = d.maxHp;
    if ((this.pool.sp[slot] ?? 0) > d.maxSp) this.pool.sp[slot] = d.maxSp;
    this.pool.dirtyMask[slot] = 1;
    return d;
  }

  grantExp(slot: number, amount: number): boolean {
    if (amount <= 0) return false;
    let lv = this.pool.level[slot] ?? 1;
    let xp = (this.pool.exp[slot] ?? 0) + (amount | 0);
    let leveledUp = false;
    while (lv < 99) {
      const needed = expForNextLevel(lv);
      if (xp < needed) break;
      xp -= needed;
      lv += 1;
      this.statPoints[slot] = Math.min(255, (this.statPoints[slot] ?? 0) + 5);
      this.skillPoints[slot] = Math.min(255, (this.skillPoints[slot] ?? 0) + 1);
      leveledUp = true;
    }
    this.pool.level[slot] = lv;
    this.pool.exp[slot] = xp >>> 0;
    if (leveledUp) {
      const d = this.recalcDerivedStats(slot);
      this.pool.hp[slot] = d.maxHp;
      this.pool.sp[slot] = d.maxSp;
    }
    return leveledUp;
  }

  allocateStats(slot: number, dStr: number, dAgi: number, dVit: number, dInt: number, dDex: number, dLuk: number): boolean {
    if (dStr < 0 || dAgi < 0 || dVit < 0 || dInt < 0 || dDex < 0 || dLuk < 0) return false;
    const total = dStr + dAgi + dVit + dInt + dDex + dLuk;
    const avail = this.statPoints[slot] ?? 0;
    if (total <= 0 || total > avail) return false;
    this.statPoints[slot] = avail - total;
    this.str[slot] = Math.min(255, (this.str[slot] ?? 1) + dStr);
    this.agi[slot] = Math.min(255, (this.agi[slot] ?? 1) + dAgi);
    this.vit[slot] = Math.min(255, (this.vit[slot] ?? 1) + dVit);
    this.int[slot] = Math.min(255, (this.int[slot] ?? 1) + dInt);
    this.dex[slot] = Math.min(255, (this.dex[slot] ?? 1) + dDex);
    this.luk[slot] = Math.min(255, (this.luk[slot] ?? 1) + dLuk);
    this.recalcDerivedStats(slot);
    return true;
  }

  // ===== ITEMS & SPELLBOOK =====
  useOrEquipItem(
    slot: number,
    invSlot: number,
    action: number,
    currentTick: number,
    onDropItem?: (itemId: number, qty: number, rarity: number) => void,
  ): ItemActionResult {
    return useOrEquipPlayerItem(this.pool, this, slot, invSlot, action, currentTick, onDropItem);
  }

  handleSpellbookOp(slot: number, subOp: number, spellId: number, hotbarSlot: number): boolean {
    return applySpellbookOp(this, slot, subOp, spellId, hotbarSlot);
  }

  incrementQuestProgress(slot: number, kind: 'alien' | 'hive_pod' | 'void_weaver'): boolean {
    const stage = this.questStage[slot] ?? 0;
    const matches =
      (stage === 0 && kind === 'alien') ||
      (stage === 1 && kind === 'hive_pod') ||
      (stage === 2 && kind === 'void_weaver');
    if (!matches) return false;
    const spec = getQuestStageSpec(stage);
    const next = (this.questProgress[slot] ?? 0) + 1;
    if (next >= spec.goal) {
      this.questStage[slot] = stage + 1;
      this.questProgress[slot] = 0;
      this.gold[slot] = (this.gold[slot] ?? 0) + (stage + 1) * 150;
      this.grantExp(slot, (stage + 1) * 120);
    } else {
      this.questProgress[slot] = next;
    }
    return true;
  }

  // ===== SNAPSHOT / PERSISTENCE =====
  buildProgressionPacket(slot: number, currentTick: number): S2CProgressionSyncPacket {
    const lv = this.pool.level[slot] ?? 1;
    const stage = this.questStage[slot] ?? 0;
    const warpReady = this.warpReadyTick[slot] ?? 0;
    return {
      level: lv,
      exp: this.pool.exp[slot] ?? 0,
      nextExp: expForNextLevel(lv),
      statPoints: this.statPoints[slot] ?? 0,
      skillPoints: this.skillPoints[slot] ?? 0,
      str: this.str[slot] ?? 1,
      agi: this.agi[slot] ?? 1,
      vit: this.vit[slot] ?? 1,
      int: this.int[slot] ?? 1,
      dex: this.dex[slot] ?? 1,
      luk: this.luk[slot] ?? 1,
      equipIds: this.copyEquipIds(slot),
      equipRarities: this.copyEquipRarities(slot),
      hotbar: this.copyHotbar(slot),
      spellLevels: this.copySpellLevels(slot),
      questStage: stage,
      questProgress: this.questProgress[slot] ?? 0,
      questGoal: getQuestStageSpec(stage).goal,
      mapId: this.mapId[slot] ?? MAP_ID.STARHAVEN_BASE,
      warpReadyInTicks: warpReady > currentTick ? Math.min(65535, warpReady - currentTick) : 0,
      gold: this.gold[slot] ?? 0,
    };
  }

  private copySlice(arr: Uint8Array | Uint16Array, slot: number, count: number): number[] {
    const out = new Array<number>(count);
    const base = slot * count;
    for (let i = 0; i < count; i++) out[i] = arr[base + i] ?? 0;
    return out;
  }

  copyEquipIds(slot: number): number[] { return this.copySlice(this.equipIds, slot, EQUIP_SLOT_COUNT); }
  copyEquipRarities(slot: number): number[] { return this.copySlice(this.equipRarities, slot, EQUIP_SLOT_COUNT); }
  copyHotbar(slot: number): number[] { return this.copySlice(this.hotbar, slot, HOTBAR_SLOT_COUNT); }
  copySpellLevels(slot: number): number[] { return this.copySlice(this.spellLevels, slot, SPELL_COUNT); }
  copyInvRarities(slot: number): number[] { return this.copySlice(this.invRarities, slot, MAX_INVENTORY_SLOTS); }

  applyLoaded(slot: number, loaded: LoadedProgressionFields): void {
    this.mapId[slot] = loaded.mapId ?? MAP_ID.STARHAVEN_BASE;
    this.saveMapId[slot] = loaded.saveMapId ?? MAP_ID.STARHAVEN_BASE;
    this.statPoints[slot] = loaded.statPoints ?? 5;
    this.skillPoints[slot] = loaded.skillPoints ?? 1;
    const st = loaded.stats;
    if (st !== undefined && st.length >= 6) {
      this.str[slot] = st[0] ?? 1;
      this.agi[slot] = st[1] ?? 1;
      this.vit[slot] = st[2] ?? 1;
      this.int[slot] = st[3] ?? 1;
      this.dex[slot] = st[4] ?? 1;
      this.luk[slot] = st[5] ?? 1;
    }
    const eqBase = slot * EQUIP_SLOT_COUNT;
    for (let i = 0; i < EQUIP_SLOT_COUNT; i++) {
      this.equipIds[eqBase + i] = loaded.equipIds?.[i] ?? 0;
      this.equipRarities[eqBase + i] = loaded.equipRarities?.[i] ?? 0;
    }
    const hbBase = slot * HOTBAR_SLOT_COUNT;
    for (let i = 0; i < HOTBAR_SLOT_COUNT; i++) {
      this.hotbar[hbBase + i] = loaded.hotbar?.[i] ?? DEFAULT_HOTBAR_SPELLS[i] ?? 0;
    }
    if (loaded.spellLevels !== undefined && loaded.spellLevels.length > 0) {
      const spBase = slot * SPELL_COUNT;
      for (let i = 0; i < SPELL_COUNT; i++) this.spellLevels[spBase + i] = loaded.spellLevels[i] ?? 0;
    }
    if (loaded.invRarities !== undefined) {
      const invBase = slot * MAX_INVENTORY_SLOTS;
      for (let i = 0; i < MAX_INVENTORY_SLOTS; i++) this.invRarities[invBase + i] = loaded.invRarities[i] ?? 0;
    }
    this.questStage[slot] = loaded.questStage ?? 0;
    this.questProgress[slot] = loaded.questProgress ?? 0;
    this.gold[slot] = loaded.gold ?? 0;
    this.charCreated[slot] = loaded.charCreated ?? 0;
    this.charClass[slot] = loaded.charClass ?? 0;
    this.hairStyle[slot] = loaded.hairStyle ?? 0;
    this.hairColor[slot] = loaded.hairColor ?? 0;
    this.outfitPalette[slot] = loaded.outfitPalette ?? 0;
    this.gender[slot] = loaded.gender ? 1 : 0;
    this.charNames[slot] = loaded.charName ?? '';
    this.difficulty[slot] = loaded.difficulty ?? 0;
  }
}
