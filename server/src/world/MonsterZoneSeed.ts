// made by alienGraphs | server/src/world/MonsterZoneSeed.ts
import {
  MAP_ID,
  MONSTER_ARCHETYPE,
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
    let maxHp = 75;
    let dmg = 12;
    if (mod >= 4 && mod < 7) {
      kind = MONSTER_ARCHETYPE.GUNNER;
      maxHp = 85;
      dmg = 15;
    } else if (mod === 7) {
      kind = MONSTER_ARCHETYPE.HIVE_POD;
      maxHp = 150;
      dmg = 16;
    } else if (mod >= 8) {
      kind = MONSTER_ARCHETYPE.PORING;
      maxHp = 60;
      dmg = 10;
    }
    initMonster(i, MAP_ID.NEBULA_OUTPOST, kind, sx, sy, maxHp, dmg);
  }

  for (let k = 0; k < capacity - voidStart; k++) {
    const spec = VAULT_COORDS[k];
    if (spec === undefined) break;
    const arch = spec[0];
    const maxHp =
      arch === MONSTER_ARCHETYPE.VOID_WEAVER
        ? 1200
        : arch === MONSTER_ARCHETYPE.HELL_ELITE
          ? 750
          : arch === MONSTER_ARCHETYPE.HIVE_POD
            ? 210
            : arch === MONSTER_ARCHETYPE.GUNNER
              ? 130
              : 120;
    const dmg =
      arch === MONSTER_ARCHETYPE.VOID_WEAVER
        ? 34
        : arch === MONSTER_ARCHETYPE.HELL_ELITE
          ? 30
          : arch === MONSTER_ARCHETYPE.HIVE_POD
            ? 22
            : arch === MONSTER_ARCHETYPE.GUNNER
              ? 20
              : 18;
    initMonster(voidStart + k, MAP_ID.VOID_VAULT, arch, spec[1], spec[2], maxHp, dmg);
  }
}
