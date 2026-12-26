// made by alienGraphs | shared/src/constants/CharacterTable.ts
import { ITEM_ID } from './EntityTable.js';

// ===== CHARACTER CLASS IDS =====
export const CHAR_CLASS = {
  UNCREATED: 0,
  MAGI_FIGHTER: 1,
  MAGICK_ARCHER: 2,
} as const;

export type CharClassId = (typeof CHAR_CLASS)[keyof typeof CHAR_CLASS];

export const CHAR_GENDER = {
  MALE: 0,
  FEMALE: 1,
} as const;

export type CharGender = (typeof CHAR_GENDER)[keyof typeof CHAR_GENDER];

// ===== CUSTOMIZATION LIMITS =====
export const HAIR_STYLE_COUNT = 4;
export const HAIR_COLOR_COUNT = 8;
export const OUTFIT_PALETTE_COUNT = 8;

export const HAIR_STYLE_NAMES: readonly string[] = [
  'Starward Crop',
  'Astral Bob',
  'Nebula Braid',
  'Comet Spikes',
] as const;

export interface HairColorSpec {
  readonly id: number;
  readonly name: string;
  readonly hex: string;
  readonly hueDeg: number;
  readonly satMul: number;
  readonly lightMul: number;
}

export const HAIR_COLOR_SPECS: readonly HairColorSpec[] = [
  { id: 0, name: 'Celestial Gold', hex: '#f4c95d', hueDeg: 0, satMul: 1.0, lightMul: 1.0 },
  { id: 1, name: 'Crimson Flare', hex: '#d9534f', hueDeg: -38, satMul: 1.25, lightMul: 0.92 },
  { id: 2, name: 'Starlight Cyan', hex: '#5bc0de', hueDeg: 155, satMul: 1.15, lightMul: 1.02 },
  { id: 3, name: 'Void Violet', hex: '#9b6bdf', hueDeg: 225, satMul: 1.18, lightMul: 0.95 },
  { id: 4, name: 'Emerald Drift', hex: '#5cb874', hueDeg: 95, satMul: 1.05, lightMul: 0.96 },
  { id: 5, name: 'Silver Moon', hex: '#d8dee9', hueDeg: 180, satMul: 0.25, lightMul: 1.15 },
  { id: 6, name: 'Obsidian Jet', hex: '#252a38', hueDeg: 0, satMul: 0.12, lightMul: 0.35 },
  { id: 7, name: 'Sakura Pink', hex: '#f07ab8', hueDeg: -85, satMul: 1.15, lightMul: 1.05 },
] as const;

export interface OutfitPaletteSpec {
  readonly id: number;
  readonly name: string;
  readonly hex: string;
  readonly hueDeg: number;
  readonly satMul: number;
}

export const OUTFIT_PALETTE_SPECS: readonly OutfitPaletteSpec[] = [
  { id: 0, name: 'Royal Cobalt', hex: '#3b6cd4', hueDeg: 0, satMul: 1.0 },
  { id: 1, name: 'Solar Ember', hex: '#d45d36', hueDeg: -195, satMul: 1.15 },
  { id: 2, name: 'Jade Vanguard', hex: '#2f9e79', hueDeg: -65, satMul: 1.08 },
  { id: 3, name: 'Dusk Amethyst', hex: '#7a49b5', hueDeg: 55, satMul: 1.12 },
  { id: 4, name: 'Crimson Knight', hex: '#c9364e', hueDeg: 140, satMul: 1.2 },
  { id: 5, name: 'Obsidian Gold', hex: '#363c4f', hueDeg: 10, satMul: 0.22 },
  { id: 6, name: 'Pearl Paladin', hex: '#d8e2f5', hueDeg: -10, satMul: 0.18 },
  { id: 7, name: 'Sakura Rose', hex: '#d962a8', hueDeg: 105, satMul: 1.12 },
] as const;

// ===== CLASS SPEC TABLE =====
export interface ClassSpec {
  readonly id: CharClassId;
  readonly name: string;
  readonly role: string;
  readonly baseStats: readonly [number, number, number, number, number, number];
  readonly bonusMaxHp: number;
  readonly meleeBonusPct: number;
  readonly bonusRangeTiles: number;
  readonly bonusCritPct: number;
  readonly starterWeaponId: number;
  readonly starterHotbar: readonly [number, number, number, number];
  readonly signatureSpellId: number;
  readonly portraitKey: string;
  readonly spriteKey: string;
}

export const CLASS_SPECS: readonly ClassSpec[] = [
  {
    id: CHAR_CLASS.MAGI_FIGHTER,
    name: 'Magi Fighter',
    role: 'Spellblade Vanguard',
    baseStats: [5, 2, 4, 4, 2, 2],
    bonusMaxHp: 40,
    meleeBonusPct: 15,
    bonusRangeTiles: 0,
    bonusCritPct: 2,
    starterWeaponId: ITEM_ID.NOVICE_KNIFE,
    starterHotbar: [13, 1, 2, 3],
    signatureSpellId: 13,
    portraitKey: 'portrait_magi_fighter',
    spriteKey: 'player_magi_fighter',
  },
  {
    id: CHAR_CLASS.MAGICK_ARCHER,
    name: 'Magick Archer',
    role: 'Arcane Ranger',
    baseStats: [2, 5, 2, 3, 6, 3],
    bonusMaxHp: 10,
    meleeBonusPct: 0,
    bonusRangeTiles: 2,
    bonusCritPct: 8,
    starterWeaponId: ITEM_ID.HUNTER_BOW,
    starterHotbar: [14, 5, 7, 10],
    signatureSpellId: 14,
    portraitKey: 'portrait_magick_archer',
    spriteKey: 'player_magick_archer',
  },
] as const;

export function getClassSpec(classId: number): ClassSpec {
  if (classId === CHAR_CLASS.MAGICK_ARCHER) {
    return CLASS_SPECS[1]!;
  }
  return CLASS_SPECS[0]!;
}

// ===== APPEARANCE BIT-PACKING =====
export interface UnpackedAppearance {
  classId: CharClassId;
  gender: CharGender;
  hairStyle: number;
  hairColor: number;
  outfitPalette: number;
}

export function packPlayerAppearance(
  classId: number,
  _hairStyle: number,
  hairColor: number,
  outfitPalette: number,
  gender = 0,
): number {
  const cBit = classId === CHAR_CLASS.MAGICK_ARCHER ? 1 : 0;
  return (cBit << 7) | ((gender & 1) << 6) | ((outfitPalette & 7) << 3) | (hairColor & 7);
}

export function unpackPlayerAppearance(packed: number): UnpackedAppearance {
  const byte = packed & 0xff;
  return {
    classId: (byte & 0x80) !== 0 ? CHAR_CLASS.MAGICK_ARCHER : CHAR_CLASS.MAGI_FIGHTER,
    gender: (byte & 0x40) !== 0 ? CHAR_GENDER.FEMALE : CHAR_GENDER.MALE,
    hairStyle: 0,
    outfitPalette: (byte >> 3) & 0x07,
    hairColor: byte & 0x07,
  };
}
