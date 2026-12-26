// made by alienGraphs | server/src/world/CombatSystem.ts
import {
  CHAR_CLASS,
  COMBAT_EVENT_FLAG_BITS,
  CRIT_CHANCE_PERCENT,
  CRIT_MULTIPLIER_DEN,
  CRIT_MULTIPLIER_NUM,
  ENTITY_ANIM_STATE,
  ITEM_ID,
  ITEM_RARITY,
  MAP_ID,
  MONSTER_ARCHETYPE,
  SKILL_RESULT_STATUS,
  SKILL_TARGET_MODE,
  TELEGRAPH_COLOR,
  chebyshevDistance,
  getClassSpec,
  getSkillBySlot,
  getSpellById,
  isRangedWeaponItem,
  isRareItem,
  isSafeTileOnMap,
  isSkillReady,
  nextReadyTick,
} from '@rpg/shared';
import type { DropPool } from './DropPool.js';
import type { DuelSocialManager } from './DuelSocialManager.js';
import type { DungeonController } from './DungeonController.js';
import type { MonsterPool } from './MonsterPool.js';
import type { PartyManager } from './PartyManager.js';
import { PLAYER_ENTITY_ID_BASE, type PlayerPool } from './PlayerPool.js';
import { BASIC_ATTACK_COOLDOWN_TICKS } from './PlayerProgression.js';

export interface CombatCallbacks {
  emitSkillResult(casterSlot: number, status: number, slotId: number, skillId: number, casterId: number, targetId: number, tx: number, ty: number, readyAtTick: number): void;
  emitCombatEvent(srcId: number, dstId: number, skillId: number, hpDelta: number, newHp: number, flags: number): void;
  onRareDropSpawned(itemId: number, tx: number, ty: number): void;
  markPlayerDirty(slotIndex: number): void;
  onTelegraph?(mapId: number, shape: number, color: number, srcTx: number, srcTy: number, dstTx: number, dstTy: number, radius: number, durationTicks: number, casterId: number): void;
  onProgressionChanged?(slotIndex: number): void;
  onDungeonChanged?(): void;
  onDuelEnded?(winnerSlot: number, loserSlot: number): void;
}

export interface SkillValidationResult {
  readonly status: number;
  readonly casterEntityId: number;
  readonly targetEntityId: number;
  readonly tx: number;
  readonly ty: number;
  readonly readyAtTick: number;
}

const GEAR_DROPS: readonly number[] = [
  ITEM_ID.NOVICE_KNIFE, ITEM_ID.APPRENTICE_STAFF, ITEM_ID.STARWOOD_STAFF,
  ITEM_ID.HUNTER_BOW, ITEM_ID.COTTON_SHIRT, ITEM_ID.ASTRAL_COAT,
  ITEM_ID.RUNE_CIRCLET, ITEM_ID.COMET_HAT, ITEM_ID.STAR_RING,
];

export class CombatSystem {
  private readonly players: PlayerPool;
  private readonly monsters: MonsterPool;
  private readonly drops: DropPool;
  private readonly dungeon: DungeonController | undefined;
  private readonly parties: PartyManager | undefined;
  private readonly duels: DuelSocialManager | undefined;
  private readonly shareBuf: number[];
  private dropRng: number;
  private critRng: number;

  constructor(
    players: PlayerPool,
    monsters: MonsterPool,
    drops: DropPool,
    dungeon?: DungeonController,
    parties?: PartyManager,
    duels?: DuelSocialManager,
  ) {
    this.players = players;
    this.monsters = monsters;
    this.drops = drops;
    this.dungeon = dungeon;
    this.parties = parties;
    this.duels = duels;
    this.shareBuf = [];
    this.dropRng = 0x243f6a88;
    this.critRng = 0x9e3779b9;
  }

  private nextRand(): number {
    let x = this.dropRng >>> 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.dropRng = x >>> 0;
    return this.dropRng;
  }

  private rollCrit(chancePct: number = CRIT_CHANCE_PERCENT): boolean {
    this.critRng = (Math.imul(this.critRng, 1664525) + 1013904223) >>> 0;
    return (this.critRng % 100) < chancePct;
  }

  private resolveSkillSpec(slotId: number, skillId: number) {
    const slotSpec = getSkillBySlot(slotId);
    if (slotSpec !== undefined && slotSpec.skillId === skillId) {
      return {
        skillId: slotSpec.skillId,
        targetMode: slotSpec.targetMode,
        rangeTiles: slotSpec.rangeTiles,
        aoeRadiusTiles: slotSpec.aoeRadiusTiles,
        cooldownTicks: slotSpec.cooldownTicks,
        spCost: slotSpec.spCost,
        power: slotSpec.power,
        offensive: slotSpec.offensive,
        element: 0,
        shape: 0,
        isSpellbook: false,
      };
    }
    const spell = getSpellById(skillId);
    if (spell !== undefined) {
      return {
        skillId: spell.spellId,
        targetMode: spell.targetMode,
        rangeTiles: spell.rangeTiles,
        aoeRadiusTiles: spell.aoeRadiusTiles,
        cooldownTicks: spell.cooldownTicks,
        spCost: spell.spCost,
        power: spell.basePower,
        offensive: spell.offensive,
        element: spell.element,
        shape: spell.shape,
        isSpellbook: true,
      };
    }
    return undefined;
  }

  validateSkillCast(
    casterSlot: number,
    slotId: number,
    skillId: number,
    targetEntityId: number,
    targetTx: number,
    targetTy: number,
    currentTick: number,
  ): SkillValidationResult {
    const casterEntityId = this.players.entityId[casterSlot] ?? 0;
    const cx = this.players.tx[casterSlot] ?? 0;
    const cy = this.players.ty[casterSlot] ?? 0;
    const mapId = this.players.prog.mapId[casterSlot] ?? MAP_ID.NEBULA_OUTPOST;
    const spec = this.resolveSkillSpec(slotId, skillId);

    if ((this.players.dead[casterSlot] ?? 0) === 1 || spec === undefined) {
      return { status: SKILL_RESULT_STATUS.INVALID_TARGET, casterEntityId, targetEntityId, tx: targetTx, ty: targetTy, readyAtTick: 0 };
    }

    const readyAt = this.players.getSkillReadyTick(casterSlot, slotId % 3);
    if (!isSkillReady(currentTick, readyAt)) {
      return { status: SKILL_RESULT_STATUS.COOLDOWN, casterEntityId, targetEntityId, tx: targetTx, ty: targetTy, readyAtTick: readyAt };
    }

    const curSp = this.players.sp[casterSlot] ?? 0;
    if (curSp < spec.spCost) {
      return { status: SKILL_RESULT_STATUS.INSUFFICIENT_SP, casterEntityId, targetEntityId, tx: targetTx, ty: targetTy, readyAtTick: readyAt };
    }

    if (spec.targetMode === SKILL_TARGET_MODE.SELF && spec.offensive === 0) {
      return { status: SKILL_RESULT_STATUS.OK, casterEntityId, targetEntityId: casterEntityId, tx: cx, ty: cy, readyAtTick: nextReadyTick(currentTick, spec.cooldownTicks) };
    }

    if (spec.offensive === 1 && isSafeTileOnMap(mapId, cx, cy)) {
      return { status: SKILL_RESULT_STATUS.SAFE_ZONE_BLOCKED, casterEntityId, targetEntityId, tx: targetTx, ty: targetTy, readyAtTick: readyAt };
    }

    if (spec.targetMode === SKILL_TARGET_MODE.SELF) {
      return { status: SKILL_RESULT_STATUS.OK, casterEntityId, targetEntityId: casterEntityId, tx: cx, ty: cy, readyAtTick: nextReadyTick(currentTick, spec.cooldownTicks) };
    }

    if (spec.targetMode === SKILL_TARGET_MODE.ENTITY) {
      const mIdx = this.monsters.findIndexByEntityId(targetEntityId);
      if (mIdx < 0 || (this.monsters.mapId[mIdx] ?? MAP_ID.NEBULA_OUTPOST) !== mapId) {
        return { status: SKILL_RESULT_STATUS.INVALID_TARGET, casterEntityId, targetEntityId, tx: targetTx, ty: targetTy, readyAtTick: readyAt };
      }
      const mx = this.monsters.tx[mIdx] ?? 0;
      const my = this.monsters.ty[mIdx] ?? 0;
      if (spec.offensive === 1 && isSafeTileOnMap(mapId, mx, my)) {
        return { status: SKILL_RESULT_STATUS.SAFE_ZONE_BLOCKED, casterEntityId, targetEntityId, tx: mx, ty: my, readyAtTick: readyAt };
      }
      if (chebyshevDistance(cx, cy, mx, my) > spec.rangeTiles) {
        return { status: SKILL_RESULT_STATUS.OUT_OF_RANGE, casterEntityId, targetEntityId, tx: mx, ty: my, readyAtTick: readyAt };
      }
      return { status: SKILL_RESULT_STATUS.OK, casterEntityId, targetEntityId, tx: mx, ty: my, readyAtTick: nextReadyTick(currentTick, spec.cooldownTicks) };
    }

    if (spec.offensive === 1 && isSafeTileOnMap(mapId, targetTx, targetTy)) {
      return { status: SKILL_RESULT_STATUS.SAFE_ZONE_BLOCKED, casterEntityId, targetEntityId: 0, tx: targetTx, ty: targetTy, readyAtTick: readyAt };
    }
    if (chebyshevDistance(cx, cy, targetTx, targetTy) > spec.rangeTiles) {
      return { status: SKILL_RESULT_STATUS.OUT_OF_RANGE, casterEntityId, targetEntityId: 0, tx: targetTx, ty: targetTy, readyAtTick: readyAt };
    }
    return { status: SKILL_RESULT_STATUS.OK, casterEntityId, targetEntityId: 0, tx: targetTx, ty: targetTy, readyAtTick: nextReadyTick(currentTick, spec.cooldownTicks) };
  }

  executeBasicAttack(casterSlot: number, targetEntityId: number, currentTick: number, cb: CombatCallbacks): boolean {
    if ((this.players.dead[casterSlot] ?? 0) === 1) return false;
    const readyAt = this.players.prog.basicAttackReadyTick[casterSlot] ?? 0;
    if (!isSkillReady(currentTick, readyAt)) return false;
    const mapId = this.players.prog.mapId[casterSlot] ?? MAP_ID.NEBULA_OUTPOST;
    const cx = this.players.tx[casterSlot] ?? 0;
    const cy = this.players.ty[casterSlot] ?? 0;
    if (this.duels !== undefined && targetEntityId >= PLAYER_ENTITY_ID_BASE) {
      const targetSlot = this.players.findSlotByEntityId(targetEntityId);
      if (targetSlot >= 0 && targetSlot !== casterSlot && this.duels.areDueling(casterSlot, targetSlot)) {
        return this.duels.executeDuelAttack(casterSlot, targetSlot, this.players, mapId, cx, cy, currentTick, (p) => this.rollCrit(p), cb);
      }
    }
    if (isSafeTileOnMap(mapId, cx, cy)) return false;

    const mIdx = this.monsters.findIndexByEntityId(targetEntityId);
    if (mIdx < 0 || (this.monsters.mapId[mIdx] ?? MAP_ID.NEBULA_OUTPOST) !== mapId) return false;
    const mx = this.monsters.tx[mIdx] ?? 0;
    const my = this.monsters.ty[mIdx] ?? 0;
    if (isSafeTileOnMap(mapId, mx, my)) return false;

    const weaponId = this.players.prog.getEquippedWeapon(casterSlot);
    const cls = this.players.prog.charClass[casterSlot] ?? CHAR_CLASS.UNCREATED;
    const rangeBonus = cls === CHAR_CLASS.UNCREATED ? 0 : getClassSpec(cls).bonusRangeTiles;
    const maxRange = (isRangedWeaponItem(weaponId) ? 8 : 2) + rangeBonus;
    if (chebyshevDistance(cx, cy, mx, my) > maxRange) return false;

    this.players.prog.basicAttackReadyTick[casterSlot] = nextReadyTick(currentTick, BASIC_ATTACK_COOLDOWN_TICKS);
    this.players.lastCombatTick[casterSlot] = currentTick >>> 0;
    this.players.animState[casterSlot] = ENTITY_ANIM_STATE.ATTACK;
    this.players.animUntilTick[casterSlot] = (currentTick + 4) >>> 0;
    this.players.dirtyMask[casterSlot] = 1;
    const derived = this.players.prog.getDerivedStats(casterSlot);
    this.applyDamageToMonster(casterSlot, this.players.entityId[casterSlot] ?? 0, mIdx, 0, Math.max(10, derived.atk), derived.critPct, currentTick, cb);
    cb.markPlayerDirty(casterSlot);
    return true;
  }

  executeSkill(
    casterSlot: number,
    slotId: number,
    skillId: number,
    targetEntityId: number,
    targetTx: number,
    targetTy: number,
    currentTick: number,
    cb: CombatCallbacks,
    emitResult: boolean = true,
  ): boolean {
    const check = this.validateSkillCast(casterSlot, slotId, skillId, targetEntityId, targetTx, targetTy, currentTick);
    if (check.status !== SKILL_RESULT_STATUS.OK) {
      if (emitResult) {
        cb.emitSkillResult(casterSlot, check.status, slotId, skillId, check.casterEntityId, check.targetEntityId, check.tx, check.ty, check.readyAtTick);
      }
      return false;
    }

    const spec = this.resolveSkillSpec(slotId, skillId);
    if (spec === undefined) return false;
    const mapId = this.players.prog.mapId[casterSlot] ?? MAP_ID.NEBULA_OUTPOST;
    const curSp = this.players.sp[casterSlot] ?? 0;
    this.players.sp[casterSlot] = curSp - spec.spCost;
    this.players.setSkillReadyTick(casterSlot, slotId % 3, check.readyAtTick);
    this.players.animState[casterSlot] = ENTITY_ANIM_STATE.ATTACK;
    this.players.dirtyMask[casterSlot] = 1;
    cb.markPlayerDirty(casterSlot);

    if (emitResult) {
      cb.emitSkillResult(casterSlot, SKILL_RESULT_STATUS.OK, slotId, skillId, check.casterEntityId, check.targetEntityId, check.tx, check.ty, check.readyAtTick);
    }

    const spellLv = Math.max(1, this.players.prog.getSpellLevel(casterSlot, skillId));
    const derived = this.players.prog.getDerivedStats(casterSlot);
    const spellDef = getSpellById(skillId);
    const scaledPower =
      !spec.isSpellbook && skillId === 1 && (this.players.level[casterSlot] ?? 1) === 1 && (this.players.prog.int[casterSlot] ?? 1) === 1 && this.players.prog.getEquippedWeapon(casterSlot) === 0
        ? spec.power
        : Math.round(spec.power + (spellLv - 1) * (spellDef?.powerPerLevel ?? 10) + Math.max(0, derived.matk - 16));
    const critPct = spec.isSpellbook ? derived.critPct : CRIT_CHANCE_PERCENT;

    if (cb.onTelegraph !== undefined && spellDef !== undefined) {
      cb.onTelegraph(mapId, spellDef.shape, TELEGRAPH_COLOR.FIRE + (spellDef.element % 4), this.players.tx[casterSlot] ?? 0, this.players.ty[casterSlot] ?? 0, check.tx, check.ty, Math.max(1, spec.aoeRadiusTiles), 5, check.casterEntityId);
    }

    if (spec.targetMode === SKILL_TARGET_MODE.SELF && spec.offensive === 0) {
      const curHp = this.players.hp[casterSlot] ?? 0;
      const maxHp = this.players.maxHp[casterSlot] ?? 200;
      const nextHp = Math.min(maxHp, curHp + scaledPower);
      this.players.hp[casterSlot] = nextHp;
      cb.emitCombatEvent(check.casterEntityId, check.casterEntityId, skillId, nextHp - curHp, nextHp, 0);
      return true;
    }

    this.players.lastCombatTick[casterSlot] = currentTick >>> 0;

    if (spec.targetMode === SKILL_TARGET_MODE.ENTITY) {
      const mIdx = this.monsters.findIndexByEntityId(targetEntityId);
      if (mIdx >= 0) {
        this.applyDamageToMonster(casterSlot, check.casterEntityId, mIdx, skillId, scaledPower, critPct, currentTick, cb);
      }
      return true;
    }

    const originX = spec.targetMode === SKILL_TARGET_MODE.SELF ? (this.players.tx[casterSlot] ?? 0) : targetTx;
    const originY = spec.targetMode === SKILL_TARGET_MODE.SELF ? (this.players.ty[casterSlot] ?? 0) : targetTy;
    for (let mIdx = 0; mIdx < this.monsters.capacity; mIdx++) {
      if ((this.monsters.active[mIdx] ?? 0) === 0 || (this.monsters.alive[mIdx] ?? 0) === 0) continue;
      if ((this.monsters.mapId[mIdx] ?? MAP_ID.NEBULA_OUTPOST) !== mapId) continue;
      const mx = this.monsters.tx[mIdx] ?? 0;
      const my = this.monsters.ty[mIdx] ?? 0;
      if (isSafeTileOnMap(mapId, mx, my)) continue;
      if (chebyshevDistance(originX, originY, mx, my) <= spec.aoeRadiusTiles) {
        this.applyDamageToMonster(casterSlot, check.casterEntityId, mIdx, skillId, scaledPower, critPct, currentTick, cb);
      }
    }
    return true;
  }

  private applyDamageToMonster(
    casterSlot: number,
    casterEntityId: number,
    mIdx: number,
    skillId: number,
    baseDamage: number,
    critPct: number,
    currentTick: number,
    cb: CombatCallbacks,
  ): void {
    const isCrit = this.rollCrit(critPct);
    let damage = isCrit ? Math.floor((baseDamage * CRIT_MULTIPLIER_NUM) / CRIT_MULTIPLIER_DEN) : baseDamage;
    const cls = this.players.prog.charClass[casterSlot] ?? CHAR_CLASS.UNCREATED;
    if (cls === CHAR_CLASS.MAGI_FIGHTER && (skillId === 0 || skillId === 13)) {
      damage = Math.floor((damage * 115) / 100);
    }
    if (this.parties !== undefined && this.parties.hasAuraBonus(casterSlot, this.players)) {
      damage = Math.floor((damage * 110) / 100);
    }
    const prevHp = this.monsters.hp[mIdx] ?? 0;
    const nextHp = prevHp > damage ? prevHp - damage : 0;
    const monsterEntityId = this.monsters.entityId[mIdx] ?? 0;
    const mx = this.monsters.tx[mIdx] ?? 0;
    const my = this.monsters.ty[mIdx] ?? 0;
    const mMap = this.monsters.mapId[mIdx] ?? MAP_ID.NEBULA_OUTPOST;
    const arch = this.monsters.archetype[mIdx] ?? MONSTER_ARCHETYPE.PORING;
    this.monsters.hp[mIdx] = nextHp;
    this.monsters.setAggro(mIdx, casterSlot);
    this.monsters.animState[mIdx] = nextHp === 0 ? ENTITY_ANIM_STATE.DEAD : ENTITY_ANIM_STATE.HIT;
    let flags: number = COMBAT_EVENT_FLAG_BITS.COMBAT_TAGGED;
    if (isCrit) flags |= COMBAT_EVENT_FLAG_BITS.CRITICAL_HIT;
    if (nextHp === 0) {
      this.monsters.killMonster(mIdx, currentTick);
      const isBoss = arch === MONSTER_ARCHETYPE.VOID_WEAVER || arch === MONSTER_ARCHETYPE.HELL_ELITE;
      const baseExp = arch === MONSTER_ARCHETYPE.VOID_WEAVER ? 220 : arch === MONSTER_ARCHETYPE.HELL_ELITE ? 140 : arch === MONSTER_ARCHETYPE.HIVE_POD ? 48 : 22;
      const expScale = this.dungeon !== undefined ? this.dungeon.getExpScale(mMap) : { num: 10, den: 10 };
      const scaledExp = Math.round((baseExp * expScale.num) / expScale.den);
      const hasShare = this.parties !== undefined && this.parties.isInParty(casterSlot);
      if (hasShare && this.parties !== undefined) {
        this.parties.collectExpShareSlots(casterSlot, this.players, this.shareBuf);
      } else {
        this.shareBuf.length = 0;
      }
      const partyExp = this.shareBuf.length > 0 ? Math.round((scaledExp * 12) / 10) : scaledExp;
      if (this.players.prog.grantExp(casterSlot, partyExp)) flags |= COMBAT_EVENT_FLAG_BITS.LEVEL_UP;
      for (let i = 0; i < this.shareBuf.length; i++) {
        const allySlot = this.shareBuf[i]!;
        this.players.prog.grantExp(allySlot, partyExp);
        cb.markPlayerDirty(allySlot);
        if (cb.onProgressionChanged !== undefined) cb.onProgressionChanged(allySlot);
      }
      this.players.prog.gold[casterSlot] = (this.players.prog.gold[casterSlot] ?? 0) + (isBoss ? 180 : 12);
      this.players.prog.incrementQuestProgress(casterSlot, arch === MONSTER_ARCHETYPE.VOID_WEAVER ? 'void_weaver' : arch === MONSTER_ARCHETYPE.HIVE_POD ? 'hive_pod' : 'alien');
      if (cb.onProgressionChanged !== undefined) cb.onProgressionChanged(casterSlot);
      if (this.dungeon !== undefined && this.dungeon.onMonsterKilled(mIdx, this.monsters) && cb.onDungeonChanged !== undefined) {
        cb.onDungeonChanged();
      }
      const rareBonus = this.dungeon !== undefined ? this.dungeon.getRareBonusPct(mMap) : 0;
      const roll = this.nextRand() % 100;
      let itemId: number = ITEM_ID.JELLOPY;
      let rarity: number = ITEM_RARITY.WHITE;
      if (isBoss || roll < 18 + rareBonus) {
        itemId = GEAR_DROPS[this.nextRand() % GEAR_DROPS.length] ?? ITEM_ID.NOVICE_KNIFE;
        rarity = isBoss ? ITEM_RARITY.PURPLE : roll < 4 + Math.floor(rareBonus / 3) ? ITEM_RARITY.GOLD : ITEM_RARITY.BLUE;
      } else if (roll < 38 + rareBonus) {
        itemId = roll < 28 + Math.floor(rareBonus / 2) ? ITEM_ID.RED_POTION : ITEM_ID.MANA_CELL;
      }
      this.drops.spawnDrop(itemId, 1, mx, my, casterEntityId, currentTick, mMap, rarity);
      if (isRareItem(itemId)) cb.onRareDropSpawned(itemId, mx, my);
    }
    cb.emitCombatEvent(casterEntityId, monsterEntityId, skillId, -damage, nextHp, flags);
  }
}
