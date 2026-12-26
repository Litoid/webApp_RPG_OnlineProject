// made by alienGraphs | server/src/world/MonsterDropTable.ts
import {
  ITEM_ID,
  ITEM_RARITY,
  MONSTER_ARCHETYPE,
  MONSTER_VARIANT,
} from '@rpg/shared';

// ===== DROP POOLS =====
export const COMMON_DROP_POOL: readonly number[] = [
  ITEM_ID.XENOGEL,
  ITEM_ID.NANO_MEDKIT,
  ITEM_ID.MANA_CELL,
  ITEM_ID.STAR_SHARD,
];

export const GEAR_DROP_POOL: readonly number[] = [
  ITEM_ID.CADET_PULSEBLADE,
  ITEM_ID.APPRENTICE_STAFF,
  ITEM_ID.STARWOOD_STAFF,
  ITEM_ID.HUNTER_BOW,
  ITEM_ID.COTTON_SHIRT,
  ITEM_ID.ASTRAL_COAT,
  ITEM_ID.RUNE_CIRCLET,
  ITEM_ID.COMET_HAT,
  ITEM_ID.VOID_HELM,
  ITEM_ID.STAR_RING,
  ITEM_ID.NOVA_LOOP,
];

export interface MonsterDropRoll {
  readonly itemId: number;
  readonly rarity: number;
  readonly qty: number;
}

// ===== RO-STYLE DROP ROLL =====
export function rollMonsterDrop(
  arch: number,
  variant: number,
  rareBonusPct: number,
  nextRand: () => number,
): MonsterDropRoll {
  const isBoss =
    arch === MONSTER_ARCHETYPE.VOID_WEAVER ||
    arch === MONSTER_ARCHETYPE.HELL_ELITE;
  const isAlpha = variant === MONSTER_VARIANT.ALPHA_GIANT;

  // Per-mille (0..999) chances
  const bonusCard = Math.min(80, rareBonusPct * 2);
  const cardChance = (isBoss ? 180 : isAlpha ? 80 : 25) + bonusCard;
  const gearChance = (isBoss ? 650 : isAlpha ? 420 : 180) + rareBonusPct * 10;
  const commonChance = isBoss || isAlpha ? 1000 : 550;

  const roll = nextRand() % 1000;

  if (roll < cardChance) {
    return {
      itemId: ITEM_ID.STARLIGHT_CORE_CARD,
      rarity: ITEM_RARITY.PURPLE,
      qty: 1,
    };
  }

  if (roll < cardChance + gearChance) {
    const itemId =
      GEAR_DROP_POOL[nextRand() % GEAR_DROP_POOL.length] ??
      ITEM_ID.CADET_PULSEBLADE;
    const rarRoll = nextRand() % 100;
    let rarity: number = ITEM_RARITY.BLUE;
    if (isBoss) {
      rarity = rarRoll < 50 + rareBonusPct ? ITEM_RARITY.PURPLE : ITEM_RARITY.GOLD;
    } else if (isAlpha) {
      rarity =
        rarRoll < 18 + rareBonusPct
          ? ITEM_RARITY.PURPLE
          : rarRoll < 58 + rareBonusPct
            ? ITEM_RARITY.GOLD
            : ITEM_RARITY.BLUE;
    } else {
      rarity =
        rarRoll < 8 + Math.floor(rareBonusPct / 2)
          ? ITEM_RARITY.PURPLE
          : rarRoll < 32 + rareBonusPct
            ? ITEM_RARITY.GOLD
            : rarRoll < 82
              ? ITEM_RARITY.BLUE
              : ITEM_RARITY.WHITE;
    }
    return { itemId, rarity, qty: 1 };
  }

  if (roll < cardChance + gearChance + commonChance) {
    const cRoll = nextRand() % 100;
    let itemId: number = ITEM_ID.XENOGEL;
    if (cRoll < 30) {
      itemId = ITEM_ID.XENOGEL;
    } else if (cRoll < 56) {
      itemId = ITEM_ID.NANO_MEDKIT;
    } else if (cRoll < 80) {
      itemId = ITEM_ID.MANA_CELL;
    } else {
      itemId = ITEM_ID.STAR_SHARD;
    }
    return { itemId, rarity: ITEM_RARITY.WHITE, qty: 1 };
  }

  return { itemId: 0, rarity: ITEM_RARITY.WHITE, qty: 0 };
}
