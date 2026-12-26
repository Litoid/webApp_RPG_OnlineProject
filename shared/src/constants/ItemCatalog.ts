// made by alienGraphs | shared/src/constants/ItemCatalog.ts
import { ITEM_ID } from './EntityTable.js';

// ===== ITEM ENUMS (AS CONST) =====
export const ITEM_KIND = {
  MATERIAL: 0,
  POTION_HP: 1,
  POTION_MP: 2,
  WEAPON_MELEE: 3,
  WEAPON_STAFF: 4,
  WEAPON_BOW: 5,
  ARMOR: 6,
  HEADGEAR: 7,
  RING: 8,
  CARD: 9,
} as const;

export type ItemKind = (typeof ITEM_KIND)[keyof typeof ITEM_KIND];

export const EQUIP_SLOT = {
  WEAPON: 0,
  ARMOR: 1,
  HEADGEAR: 2,
  RING_1: 3,
  RING_2: 4,
} as const;

export type EquipSlot = (typeof EQUIP_SLOT)[keyof typeof EQUIP_SLOT];

export const EQUIP_SLOT_COUNT = 5;

export const ITEM_RARITY = {
  WHITE: 0,
  BLUE: 1,
  GOLD: 2,
  PURPLE: 3,
} as const;

export type ItemRarity = (typeof ITEM_RARITY)[keyof typeof ITEM_RARITY];

// ===== ITEM DEFINITION =====
export interface ItemDef {
  readonly id: number;
  readonly name: string;
  readonly kind: ItemKind;
  readonly equipSlot: number;
  readonly stackable: boolean;
  readonly weight: number;
  readonly atk: number;
  readonly matk: number;
  readonly def: number;
  readonly mdef: number;
  readonly hp: number;
  readonly str: number;
  readonly agi: number;
  readonly vit: number;
  readonly int: number;
  readonly dex: number;
  readonly luk: number;
  readonly healAmount: number;
  readonly affixLabel: string;
}

export interface ItemEffectiveStats {
  atk: number;
  matk: number;
  def: number;
  mdef: number;
  hp: number;
  str: number;
  agi: number;
  vit: number;
  int: number;
  dex: number;
  luk: number;
  offenseScore: number;
  defenseScore: number;
}

// ===== CATALOG (ALL 16 ITEMS) =====
export const ITEM_CATALOG: readonly ItemDef[] = [
  {
    id: ITEM_ID.XENOGEL,
    name: 'Xenogel',
    kind: ITEM_KIND.MATERIAL,
    equipSlot: -1,
    stackable: true,
    weight: 1,
    atk: 0, matk: 0, def: 0, mdef: 0, hp: 0,
    str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0,
    healAmount: 0,
    affixLabel: 'Alien Bio-Gel',
  },
  {
    id: ITEM_ID.NANO_MEDKIT,
    name: 'Nano Medkit',
    kind: ITEM_KIND.POTION_HP,
    equipSlot: -1,
    stackable: true,
    weight: 2,
    atk: 0, matk: 0, def: 0, mdef: 0, hp: 0,
    str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0,
    healAmount: 75,
    affixLabel: '+75 HP',
  },
  {
    id: ITEM_ID.STARLIGHT_CORE_CARD,
    name: 'Starlight Core Card',
    kind: ITEM_KIND.CARD,
    equipSlot: -1,
    stackable: true,
    weight: 1,
    atk: 0, matk: 0, def: 0, mdef: 0, hp: 0,
    str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0,
    healAmount: 0,
    affixLabel: 'Rare Astral Relic',
  },
  {
    id: ITEM_ID.MANA_CELL,
    name: 'Mana Cell',
    kind: ITEM_KIND.POTION_MP,
    equipSlot: -1,
    stackable: true,
    weight: 2,
    atk: 0, matk: 0, def: 0, mdef: 0, hp: 0,
    str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0,
    healAmount: 55,
    affixLabel: '+55 SP',
  },
  {
    id: ITEM_ID.STAR_SHARD,
    name: 'Star Shard',
    kind: ITEM_KIND.MATERIAL,
    equipSlot: -1,
    stackable: true,
    weight: 1,
    atk: 0, matk: 0, def: 0, mdef: 0, hp: 0,
    str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0,
    healAmount: 0,
    affixLabel: 'Void Reagent',
  },
  {
    id: ITEM_ID.CADET_PULSEBLADE,
    name: 'Cadet Pulseblade',
    kind: ITEM_KIND.WEAPON_MELEE,
    equipSlot: EQUIP_SLOT.WEAPON,
    stackable: false,
    weight: 8,
    atk: 14, matk: 0, def: 0, mdef: 0, hp: 0,
    str: 1, agi: 1, vit: 0, int: 0, dex: 0, luk: 0,
    healAmount: 0,
    affixLabel: 'Light Plasma Blade',
  },
  {
    id: ITEM_ID.APPRENTICE_STAFF,
    name: 'Apprentice Staff',
    kind: ITEM_KIND.WEAPON_STAFF,
    equipSlot: EQUIP_SLOT.WEAPON,
    stackable: false,
    weight: 10,
    atk: 6, matk: 18, def: 0, mdef: 2, hp: 0,
    str: 0, agi: 0, vit: 0, int: 2, dex: 0, luk: 0,
    healAmount: 0,
    affixLabel: 'Ranged Bolt',
  },
  {
    id: ITEM_ID.STARWOOD_STAFF,
    name: 'Starwood Staff',
    kind: ITEM_KIND.WEAPON_STAFF,
    equipSlot: EQUIP_SLOT.WEAPON,
    stackable: false,
    weight: 11,
    atk: 10, matk: 34, def: 0, mdef: 5, hp: 20,
    str: 0, agi: 0, vit: 0, int: 4, dex: 1, luk: 0,
    healAmount: 0,
    affixLabel: 'Arcane Surge',
  },
  {
    id: ITEM_ID.HUNTER_BOW,
    name: 'Hunter Bow',
    kind: ITEM_KIND.WEAPON_BOW,
    equipSlot: EQUIP_SLOT.WEAPON,
    stackable: false,
    weight: 9,
    atk: 26, matk: 0, def: 0, mdef: 0, hp: 0,
    str: 0, agi: 2, vit: 0, int: 0, dex: 3, luk: 1,
    healAmount: 0,
    affixLabel: 'Ranged Arrow',
  },
  {
    id: ITEM_ID.COTTON_SHIRT,
    name: 'Flight Tunic',
    kind: ITEM_KIND.ARMOR,
    equipSlot: EQUIP_SLOT.ARMOR,
    stackable: false,
    weight: 6,
    atk: 0, matk: 0, def: 6, mdef: 2, hp: 25,
    str: 0, agi: 0, vit: 1, int: 0, dex: 0, luk: 0,
    healAmount: 0,
    affixLabel: 'Light Weave',
  },
  {
    id: ITEM_ID.ASTRAL_COAT,
    name: 'Astral Coat',
    kind: ITEM_KIND.ARMOR,
    equipSlot: EQUIP_SLOT.ARMOR,
    stackable: false,
    weight: 9,
    atk: 0, matk: 6, def: 15, mdef: 10, hp: 65,
    str: 0, agi: 1, vit: 3, int: 2, dex: 0, luk: 0,
    healAmount: 0,
    affixLabel: 'Starlight Ward',
  },
  {
    id: ITEM_ID.RUNE_CIRCLET,
    name: 'Rune Circlet',
    kind: ITEM_KIND.HEADGEAR,
    equipSlot: EQUIP_SLOT.HEADGEAR,
    stackable: false,
    weight: 4,
    atk: 0, matk: 8, def: 3, mdef: 5, hp: 15,
    str: 0, agi: 0, vit: 0, int: 2, dex: 0, luk: 1,
    healAmount: 0,
    affixLabel: 'Focused Mind',
  },
  {
    id: ITEM_ID.COMET_HAT,
    name: 'Comet Hat',
    kind: ITEM_KIND.HEADGEAR,
    equipSlot: EQUIP_SLOT.HEADGEAR,
    stackable: false,
    weight: 5,
    atk: 4, matk: 14, def: 5, mdef: 7, hp: 25,
    str: 0, agi: 2, vit: 0, int: 3, dex: 1, luk: 1,
    healAmount: 0,
    affixLabel: 'Swift Orbit',
  },
  {
    id: ITEM_ID.VOID_HELM,
    name: 'Void Helm',
    kind: ITEM_KIND.HEADGEAR,
    equipSlot: EQUIP_SLOT.HEADGEAR,
    stackable: false,
    weight: 8,
    atk: 6, matk: 18, def: 12, mdef: 12, hp: 55,
    str: 2, agi: 0, vit: 3, int: 3, dex: 0, luk: 2,
    healAmount: 0,
    affixLabel: 'Abyssal Crest',
  },
  {
    id: ITEM_ID.STAR_RING,
    name: 'Star Ring',
    kind: ITEM_KIND.RING,
    equipSlot: EQUIP_SLOT.RING_1,
    stackable: false,
    weight: 1,
    atk: 4, matk: 5, def: 2, mdef: 2, hp: 15,
    str: 1, agi: 1, vit: 0, int: 1, dex: 1, luk: 1,
    healAmount: 0,
    affixLabel: 'Star Band',
  },
  {
    id: ITEM_ID.NOVA_LOOP,
    name: 'Nova Loop',
    kind: ITEM_KIND.RING,
    equipSlot: EQUIP_SLOT.RING_1,
    stackable: false,
    weight: 1,
    atk: 8, matk: 10, def: 4, mdef: 4, hp: 30,
    str: 2, agi: 2, vit: 1, int: 2, dex: 2, luk: 2,
    healAmount: 0,
    affixLabel: 'Supernova Signet',
  },
] as const;

// ===== HELPERS =====
export function getItemDef(itemId: number): ItemDef | undefined {
  const idx = (itemId | 0) - 1;
  if (idx < 0 || idx >= ITEM_CATALOG.length) {
    return undefined;
  }
  return ITEM_CATALOG[idx];
}

export function isRangedWeaponItem(itemId: number): boolean {
  const def = getItemDef(itemId);
  if (!def) {
    return false;
  }
  return def.kind === ITEM_KIND.WEAPON_STAFF || def.kind === ITEM_KIND.WEAPON_BOW;
}

export function canClassEquipItem(classId: number, itemId: number): boolean {
  const def = getItemDef(itemId);
  if (!def || def.equipSlot < 0) {
    return false;
  }
  if (
    classId === 2 &&
    (def.kind === ITEM_KIND.WEAPON_MELEE || def.kind === ITEM_KIND.WEAPON_STAFF)
  ) {
    return false;
  }
  if (classId === 1 && def.kind === ITEM_KIND.WEAPON_BOW) {
    return false;
  }
  return true;
}

export function getItemClassLabel(itemId: number): string {
  const def = getItemDef(itemId);
  if (!def) {
    return 'All Classes';
  }
  if (def.kind === ITEM_KIND.WEAPON_BOW) {
    return 'Magick Archer';
  }
  if (def.kind === ITEM_KIND.WEAPON_MELEE || def.kind === ITEM_KIND.WEAPON_STAFF) {
    return 'Magi Fighter';
  }
  return 'All Classes';
}

export function getRarityMultiplier(rarity: number): number {
  if (rarity === ITEM_RARITY.BLUE) {
    return 1.2;
  }
  if (rarity === ITEM_RARITY.GOLD) {
    return 1.45;
  }
  if (rarity >= ITEM_RARITY.PURPLE) {
    return 1.8;
  }
  return 1.0;
}

export function packBagItem(itemId: number, qty: number, rarity: number): number {
  return ((((rarity & 0x03) << 30) | ((itemId & 0x3fff) << 16) | (qty & 0xffff)) >>> 0);
}

export function unpackBagItemRarity(packed: number): number {
  return (packed >>> 30) & 0x03;
}

export function computeItemEffectiveStats(itemId: number, rarity: number): ItemEffectiveStats {
  const def = getItemDef(itemId);
  if (!def) {
    return {
      atk: 0, matk: 0, def: 0, mdef: 0, hp: 0,
      str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0,
      offenseScore: 0, defenseScore: 0,
    };
  }
  const m = getRarityMultiplier(rarity);
  const atk = Math.round(def.atk * m);
  const matk = Math.round(def.matk * m);
  const d = Math.round(def.def * m);
  const mdef = Math.round(def.mdef * m);
  const hp = Math.round(def.hp * m);
  const str = Math.round(def.str * m);
  const agi = Math.round(def.agi * m);
  const vit = Math.round(def.vit * m);
  const intel = Math.round(def.int * m);
  const dex = Math.round(def.dex * m);
  const luk = Math.round(def.luk * m);
  const offenseScore = atk + matk + str * 2 + intel * 2 + dex;
  const defenseScore = d + mdef + Math.round(hp / 10) + vit * 2 + agi;
  return {
    atk,
    matk,
    def: d,
    mdef,
    hp,
    str,
    agi,
    vit,
    int: intel,
    dex,
    luk,
    offenseScore,
    defenseScore,
  };
}
