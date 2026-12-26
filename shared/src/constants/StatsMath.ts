// made by alienGraphs | shared/src/constants/StatsMath.ts
import { computeItemEffectiveStats, EQUIP_SLOT_COUNT } from './ItemCatalog.js';
import { BASE_PLAYER_MAX_HP, BASE_PLAYER_MAX_SP } from './WorldConstants.js';

// ===== STAT INTERFACES =====
export interface PlayerBaseStats {
  str: number;
  agi: number;
  vit: number;
  int: number;
  dex: number;
  luk: number;
}

export interface DerivedStats {
  maxHp: number;
  maxSp: number;
  atk: number;
  matk: number;
  def: number;
  mdef: number;
  hit: number;
  evasion: number;
  critPct: number;
  luckyDodgePct: number;
  moveSpeedPct: number;
  cooldownMultPct: number;
  carryWeight: number;
  dropBonusPct: number;
  mpRegenPerSec: number;
}

export interface QuestStageSpec {
  readonly stage: number;
  readonly title: string;
  readonly objective: string;
  readonly goal: number;
}

// ===== QUEST STAGES =====
export const QUEST_STAGES: readonly QuestStageSpec[] = [
  {
    stage: 0,
    title: 'Purge the Outpost',
    objective: 'Defeat 15 aliens in Nebula Outpost',
    goal: 15,
  },
  {
    stage: 1,
    title: 'Break the Hive',
    objective: 'Destroy 2 Hive Pods',
    goal: 2,
  },
  {
    stage: 2,
    title: 'Slay the Void Weaver',
    objective: 'Defeat Void Weaver in Void Vault',
    goal: 1,
  },
  {
    stage: 3,
    title: 'Starfields Secured',
    objective: 'Hold the line.',
    goal: 1,
  },
] as const;

export function getQuestStageSpec(stage: number): QuestStageSpec {
  if (stage <= 0) {
    return QUEST_STAGES[0];
  }
  if (stage === 1) {
    return QUEST_STAGES[1];
  }
  if (stage === 2) {
    return QUEST_STAGES[2];
  }
  return QUEST_STAGES[3];
}

// ===== RO TIERED PROGRESSION MATH =====
export function tieredStat(n: number): number {
  const count = n | 0;
  if (count <= 0) {
    return 0;
  }
  let total = 0;
  for (let i = 1; i <= count; i++) {
    total += 1 + Math.floor((i - 1) / 5);
  }
  return total;
}

export function expForNextLevel(level: number): number {
  const lv = level < 1 ? 1 : level | 0;
  return Math.round(60 * Math.pow(1.35, Math.max(0, lv - 1)));
}

export function computeDerivedStats(
  level: number,
  base: PlayerBaseStats,
  equipIds: readonly number[],
  equipRarities: readonly number[],
): DerivedStats {
  const lv = level < 1 ? 1 : level | 0;
  let bonusAtk = 0;
  let bonusMatk = 0;
  let bonusDef = 0;
  let bonusMdef = 0;
  let bonusHp = 0;
  let bonusStr = 0;
  let bonusAgi = 0;
  let bonusVit = 0;
  let bonusInt = 0;
  let bonusDex = 0;
  let bonusLuk = 0;

  const limit = equipIds.length < EQUIP_SLOT_COUNT ? equipIds.length : EQUIP_SLOT_COUNT;
  for (let i = 0; i < limit; i++) {
    const itemId = equipIds[i] ?? 0;
    if (itemId <= 0) {
      continue;
    }
    const rarity = equipRarities[i] ?? 0;
    const eff = computeItemEffectiveStats(itemId, rarity);
    bonusAtk += eff.atk;
    bonusMatk += eff.matk;
    bonusDef += eff.def;
    bonusMdef += eff.mdef;
    bonusHp += eff.hp;
    bonusStr += eff.str;
    bonusAgi += eff.agi;
    bonusVit += eff.vit;
    bonusInt += eff.int;
    bonusDex += eff.dex;
    bonusLuk += eff.luk;
  }

  const totalStr = (base.str | 0) + bonusStr;
  const totalAgi = (base.agi | 0) + bonusAgi;
  const totalVit = (base.vit | 0) + bonusVit;
  const totalInt = (base.int | 0) + bonusInt;
  const totalDex = (base.dex | 0) + bonusDex;
  const totalLuk = (base.luk | 0) + bonusLuk;

  const vitGain = Math.max(0, totalVit - 1);
  const intGain = Math.max(0, totalInt - 1);
  const strTier = tieredStat(totalStr);
  const intTier = tieredStat(totalInt);
  const agiTier = tieredStat(totalAgi);
  const dexTier = tieredStat(totalDex);
  const lukTier = tieredStat(totalLuk);

  const maxHp = BASE_PLAYER_MAX_HP + (lv - 1) * 28 + vitGain * 22 + bonusHp;
  const maxSp = BASE_PLAYER_MAX_SP + (lv - 1) * 12 + intGain * 14;
  const atk = 10 + (lv - 1) * 2 + strTier * 3 + Math.floor(dexTier / 2) + bonusAtk;
  const matk = 12 + (lv - 1) * 2 + intTier * 4 + bonusMatk;
  const def = Math.floor(tieredStat(totalVit) * 2) + bonusDef;
  const mdef = Math.floor(intTier * 1.5) + bonusMdef;
  const hit = 80 + lv * 2 + totalDex * 3;
  const evasion = lv + agiTier * 3 + Math.floor(lukTier / 2);
  const critPct = Math.min(80, 10 + totalLuk * 2 + Math.floor(dexTier / 3));
  const luckyDodgePct = Math.min(40, Math.floor(totalLuk / 2) + Math.floor(agiTier / 4));
  const moveSpeedPct = Math.min(160, 100 + Math.floor(Math.max(0, totalAgi - 1) * 2));
  const cooldownMultPct = Math.max(60, 100 - Math.floor(Math.max(0, totalDex - 1) * 1.5));
  const carryWeight = 50 + totalStr * 8;
  const dropBonusPct = Math.min(100, Math.max(0, totalLuk - 1) * 2);
  const mpRegenPerSec = 2 + Math.floor(Math.max(0, totalInt - 1) / 3);

  return {
    maxHp,
    maxSp,
    atk,
    matk,
    def,
    mdef,
    hit,
    evasion,
    critPct,
    luckyDodgePct,
    moveSpeedPct,
    cooldownMultPct,
    carryWeight,
    dropBonusPct,
    mpRegenPerSec,
  };
}
