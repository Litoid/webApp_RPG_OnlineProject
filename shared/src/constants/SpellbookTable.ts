// made by alienGraphs | shared/src/constants/SpellbookTable.ts
import { TELEGRAPH_SHAPE, type TelegraphShape } from './EntityTable.js';
import { SKILL_TARGET_MODE, type SkillTargetMode } from './SkillTable.js';

// ===== SPELL ELEMENTS =====
export const SPELL_ELEMENT = {
  FIRE: 0,
  ICE: 1,
  LIGHTNING: 2,
  VOID: 3,
} as const;

export type SpellElement = (typeof SPELL_ELEMENT)[keyof typeof SPELL_ELEMENT];

export const MAX_SPELL_LEVEL = 5;
export const HOTBAR_SLOT_COUNT = 4;
export const DEFAULT_HOTBAR_SPELLS: readonly [number, number, number, number] = [1, 5, 7, 10] as const;

// ===== SPELL DEFINITION =====
export interface SpellDef {
  readonly spellId: number;
  readonly name: string;
  readonly element: SpellElement;
  readonly targetMode: SkillTargetMode;
  readonly shape: TelegraphShape;
  readonly rangeTiles: number;
  readonly aoeRadiusTiles: number;
  readonly castTicks: number;
  readonly cooldownTicks: number;
  readonly spCost: number;
  readonly basePower: number;
  readonly powerPerLevel: number;
  readonly offensive: 0 | 1;
  readonly description: string;
}

// ===== 14 SPELLBOOK SPELLS =====
export const SPELLBOOK_SPELLS: readonly SpellDef[] = [
  {
    spellId: 1,
    name: 'Fireball',
    element: SPELL_ELEMENT.FIRE,
    targetMode: SKILL_TARGET_MODE.GROUND_TILE,
    shape: TELEGRAPH_SHAPE.CIRCLE,
    rangeTiles: 7,
    aoeRadiusTiles: 2,
    castTicks: 3,
    cooldownTicks: 15,
    spCost: 10,
    basePower: 35,
    powerPerLevel: 12,
    offensive: 1,
    description: 'Blazing sphere that explodes on impact.',
  },
  {
    spellId: 2,
    name: 'Ice Armor',
    element: SPELL_ELEMENT.ICE,
    targetMode: SKILL_TARGET_MODE.SELF,
    shape: TELEGRAPH_SHAPE.SELF,
    rangeTiles: 0,
    aoeRadiusTiles: 0,
    castTicks: 2,
    cooldownTicks: 40,
    spCost: 15,
    basePower: 45,
    powerPerLevel: 18,
    offensive: 0,
    description: 'Restores HP and shields with frost.',
  },
  {
    spellId: 3,
    name: 'Meteora',
    element: SPELL_ELEMENT.FIRE,
    targetMode: SKILL_TARGET_MODE.GROUND_TILE,
    shape: TELEGRAPH_SHAPE.CIRCLE,
    rangeTiles: 6,
    aoeRadiusTiles: 3,
    castTicks: 6,
    cooldownTicks: 60,
    spCost: 25,
    basePower: 50,
    powerPerLevel: 18,
    offensive: 1,
    description: 'Summons a scorching meteor strike.',
  },
  {
    spellId: 4,
    name: 'Firewall',
    element: SPELL_ELEMENT.FIRE,
    targetMode: SKILL_TARGET_MODE.GROUND_TILE,
    shape: TELEGRAPH_SHAPE.LINE,
    rangeTiles: 6,
    aoeRadiusTiles: 2,
    castTicks: 4,
    cooldownTicks: 32,
    spCost: 20,
    basePower: 32,
    powerPerLevel: 11,
    offensive: 1,
    description: 'Erects a burning line of embers.',
  },
  {
    spellId: 5,
    name: 'Ice Shards',
    element: SPELL_ELEMENT.ICE,
    targetMode: SKILL_TARGET_MODE.GROUND_TILE,
    shape: TELEGRAPH_SHAPE.CONE,
    rangeTiles: 6,
    aoeRadiusTiles: 2,
    castTicks: 3,
    cooldownTicks: 20,
    spCost: 16,
    basePower: 30,
    powerPerLevel: 10,
    offensive: 1,
    description: 'Volley of piercing glacial shards.',
  },
  {
    spellId: 6,
    name: 'Blizzard',
    element: SPELL_ELEMENT.ICE,
    targetMode: SKILL_TARGET_MODE.GROUND_TILE,
    shape: TELEGRAPH_SHAPE.CIRCLE,
    rangeTiles: 7,
    aoeRadiusTiles: 3,
    castTicks: 6,
    cooldownTicks: 55,
    spCost: 28,
    basePower: 42,
    powerPerLevel: 15,
    offensive: 1,
    description: 'Howling frost storm that chills foes.',
  },
  {
    spellId: 7,
    name: 'Lightning Ray',
    element: SPELL_ELEMENT.LIGHTNING,
    targetMode: SKILL_TARGET_MODE.GROUND_TILE,
    shape: TELEGRAPH_SHAPE.LINE,
    rangeTiles: 9,
    aoeRadiusTiles: 1,
    castTicks: 3,
    cooldownTicks: 26,
    spCost: 22,
    basePower: 46,
    powerPerLevel: 16,
    offensive: 1,
    description: 'Piercing beam of high-voltage plasma.',
  },
  {
    spellId: 8,
    name: 'Thunderstorm',
    element: SPELL_ELEMENT.LIGHTNING,
    targetMode: SKILL_TARGET_MODE.SELF,
    shape: TELEGRAPH_SHAPE.SELF,
    rangeTiles: 0,
    aoeRadiusTiles: 4,
    castTicks: 5,
    cooldownTicks: 50,
    spCost: 30,
    basePower: 40,
    powerPerLevel: 14,
    offensive: 1,
    description: 'Calls bolts down around the caster.',
  },
  {
    spellId: 9,
    name: 'Sparklings',
    element: SPELL_ELEMENT.LIGHTNING,
    targetMode: SKILL_TARGET_MODE.SELF,
    shape: TELEGRAPH_SHAPE.SELF,
    rangeTiles: 0,
    aoeRadiusTiles: 3,
    castTicks: 2,
    cooldownTicks: 30,
    spCost: 24,
    basePower: 34,
    powerPerLevel: 12,
    offensive: 1,
    description: 'Orbiting sparks zap nearby enemies.',
  },
  {
    spellId: 10,
    name: 'Gravity Orb',
    element: SPELL_ELEMENT.VOID,
    targetMode: SKILL_TARGET_MODE.GROUND_TILE,
    shape: TELEGRAPH_SHAPE.CIRCLE,
    rangeTiles: 7,
    aoeRadiusTiles: 3,
    castTicks: 5,
    cooldownTicks: 48,
    spCost: 28,
    basePower: 38,
    powerPerLevel: 13,
    offensive: 1,
    description: 'Collapsing singularity that damages foes.',
  },
  {
    spellId: 11,
    name: 'Void Comet',
    element: SPELL_ELEMENT.VOID,
    targetMode: SKILL_TARGET_MODE.GROUND_TILE,
    shape: TELEGRAPH_SHAPE.CIRCLE,
    rangeTiles: 7,
    aoeRadiusTiles: 2,
    castTicks: 4,
    cooldownTicks: 36,
    spCost: 24,
    basePower: 44,
    powerPerLevel: 15,
    offensive: 1,
    description: 'Dark-matter comet crashing from orbit.',
  },
  {
    spellId: 12,
    name: 'Quantum Void',
    element: SPELL_ELEMENT.VOID,
    targetMode: SKILL_TARGET_MODE.GROUND_TILE,
    shape: TELEGRAPH_SHAPE.CIRCLE,
    rangeTiles: 7,
    aoeRadiusTiles: 3,
    castTicks: 5,
    cooldownTicks: 58,
    spCost: 28,
    basePower: 36,
    powerPerLevel: 14,
    offensive: 1,
    description: 'Rips open a pulsing void rift.',
  },
  {
    spellId: 13,
    name: 'Rune Slash',
    element: SPELL_ELEMENT.FIRE,
    targetMode: SKILL_TARGET_MODE.GROUND_TILE,
    shape: TELEGRAPH_SHAPE.CONE,
    rangeTiles: 3,
    aoeRadiusTiles: 2,
    castTicks: 2,
    cooldownTicks: 12,
    spCost: 12,
    basePower: 44,
    powerPerLevel: 14,
    offensive: 1,
    description: 'Magi Fighter blade cleave ignited with rune flame.',
  },
  {
    spellId: 14,
    name: 'Starlight Volley',
    element: SPELL_ELEMENT.LIGHTNING,
    targetMode: SKILL_TARGET_MODE.GROUND_TILE,
    shape: TELEGRAPH_SHAPE.CONE,
    rangeTiles: 9,
    aoeRadiusTiles: 2,
    castTicks: 2,
    cooldownTicks: 14,
    spCost: 14,
    basePower: 42,
    powerPerLevel: 13,
    offensive: 1,
    description: 'Magick Archer piercing cone of radiant star-bolts.',
  },
] as const;

// ===== HELPERS =====
export function getSpellById(spellId: number): SpellDef | undefined {
  const idx = (spellId | 0) - 1;
  if (idx < 0 || idx >= SPELLBOOK_SPELLS.length) {
    return undefined;
  }
  return SPELLBOOK_SPELLS[idx];
}
