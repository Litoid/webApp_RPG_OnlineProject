// made by alienGraphs | server/src/world/MonsterZoneSeed.ts
import {
  MAP_ID,
  MONSTER_ARCHETYPE,
  MONSTER_VARIANT,
  SAFE_ZONE_MAX,
  SAFE_ZONE_MIN,
  VOID_WEAVER_SANCTUM_TX,
  VOID_WEAVER_SANCTUM_TY,
  clampTile,
  isSafeTileOnMap,
} from '@rpg/shared';

export type MonsterInitFn = (
  idx: number,
  mapId: number,
  kind: number,
  sx: number,
  sy: number,
  maxHp: number,
  dmg: number,
  variant: number,
) => void;

const VAULT_COORDS: readonly [number, number, number][] = [
  [MONSTER_ARCHETYPE.CRAWLER, 48, 86],
  [MONSTER_ARCHETYPE.CRAWLER, 80, 86],
  [MONSTER_ARCHETYPE.GUNNER, 44, 70],
  [MONSTER_ARCHETYPE.GUNNER, 84, 70],
  [MONSTER_ARCHETYPE.HIVE_POD, 42, 54],
  [MONSTER_ARCHETYPE.HIVE_POD, 86, 54],
  [MONSTER_ARCHETYPE.HELL_ELITE, 64, 64],
  [MONSTER_ARCHETYPE.CRAWLER, 54, 46],
  [MONSTER_ARCHETYPE.CRAWLER, 74, 46],
  [MONSTER_ARCHETYPE.GUNNER, 50, 36],
  [MONSTER_ARCHETYPE.GUNNER, 78, 36],
  [MONSTER_ARCHETYPE.CRAWLER, 64, 40],
  [MONSTER_ARCHETYPE.HELL_ELITE, 58, 32],
  [MONSTER_ARCHETYPE.VOID_WEAVER, VOID_WEAVER_SANCTUM_TX, VOID_WEAVER_SANCTUM_TY],
];

// ===== VARIANT SELECTION =====
function pickVariant(index: number, arch: number): number {
  if (arch === MONSTER_ARCHETYPE.VOID_WEAVER || arch === MONSTER_ARCHETYPE.HELL_ELITE) {
    return MONSTER_VARIANT.NORMAL;
  }
  const slot = (index * 37 + 13) % 100;
  if (slot < 18) {
    return MONSTER_VARIANT.SWIFT_MINI;
  }
  if (slot < 32) {
    return MONSTER_VARIANT.ALPHA_GIANT;
  }
  return MONSTER_VARIANT.NORMAL;
}

function scaleVariantStats(baseHp: number, baseDmg: number, variant: number): [number, number] {
  if (variant === MONSTER_VARIANT.SWIFT_MINI) {
    return [Math.max(20, Math.round(baseHp * 0.72)), Math.max(5, Math.round(baseDmg * 0.9))];
  }
  if (variant === MONSTER_VARIANT.ALPHA_GIANT) {
    return [Math.round(baseHp * 2.4), Math.round(baseDmg * 1.45)];
  }
  return [baseHp, baseDmg];
}

// ===== ZONE SEEDING =====
export function seedMonsterZones(capacity: number, initMonster: MonsterInitFn): void {
  const voidStart = capacity >= 22 ? capacity - 14 : capacity;
  const innerMin = SAFE_ZONE_MIN - 14;
  const innerMax = SAFE_ZONE_MAX + 14;
  for (let i = 0; i < voidStart; i++) {
    const side = i & 3;
    const offset = (i >>> 2) % 28;
    let sx = 64;
    let sy = 64;
    if (side === 0) {
      sx = SAFE_ZONE_MIN - 3 - (offset % 10);
      sy = clampTile(innerMin + ((i * 7) % (innerMax - innerMin)));
    } else if (side === 1) {
      sx = SAFE_ZONE_MAX + 3 + (offset % 10);
      sy = clampTile(innerMin + ((i * 5) % (innerMax - innerMin)));
    } else if (side === 2) {
      sx = clampTile(innerMin + ((i * 11) % (innerMax - innerMin)));
      sy = SAFE_ZONE_MIN - 3 - (offset % 10);
    } else {
      sx = clampTile(innerMin + ((i * 13) % (innerMax - innerMin)));
      sy = SAFE_ZONE_MAX + 3 + (offset % 10);
    }
    if (isSafeTileOnMap(MAP_ID.NEBULA_OUTPOST, sx, sy)) {
      sx = SAFE_ZONE_MAX + 5;
    }
    const mod = i % 10;
    let kind: number = MONSTER_ARCHETYPE.CRAWLER;
    let baseHp = 75;
    let baseDmg = 12;
    if (mod >= 4 && mod < 7) {
      kind = MONSTER_ARCHETYPE.GUNNER;
      baseHp = 85;
      baseDmg = 15;
    } else if (mod === 7) {
      kind = MONSTER_ARCHETYPE.HIVE_POD;
      baseHp = 150;
      baseDmg = 16;
    } else if (mod >= 8) {
      kind = MONSTER_ARCHETYPE.PORING;
      baseHp = 60;
      baseDmg = 10;
    }
    const variant = pickVariant(i, kind);
    const [maxHp, dmg] = scaleVariantStats(baseHp, baseDmg, variant);
    initMonster(i, MAP_ID.NEBULA_OUTPOST, kind, sx, sy, maxHp, dmg, variant);
  }

  for (let k = 0; k < capacity - voidStart; k++) {
    const spec = VAULT_COORDS[k];
    if (spec === undefined) break;
    const arch = spec[0];
    const baseHp =
      arch === MONSTER_ARCHETYPE.VOID_WEAVER
        ? 1200
        : arch === MONSTER_ARCHETYPE.HELL_ELITE
          ? 750
          : arch === MONSTER_ARCHETYPE.HIVE_POD
            ? 210
            : arch === MONSTER_ARCHETYPE.GUNNER
              ? 130
              : 120;
    const baseDmg =
      arch === MONSTER_ARCHETYPE.VOID_WEAVER
        ? 34
        : arch === MONSTER_ARCHETYPE.HELL_ELITE
          ? 30
          : arch === MONSTER_ARCHETYPE.HIVE_POD
            ? 22
            : arch === MONSTER_ARCHETYPE.GUNNER
              ? 20
              : 18;
    const variant = pickVariant(voidStart + k, arch);
    const [maxHp, dmg] = scaleVariantStats(baseHp, baseDmg, variant);
    initMonster(voidStart + k, MAP_ID.VOID_VAULT, arch, spec[1], spec[2], maxHp, dmg, variant);
  }
}
