// made by alienGraphs | shared/src/constants/DungeonTable.ts

// ===== DIFFICULTY MODES =====
export const DIFFICULTY_MODE = {
  NORMAL: 0,
  NIGHTMARE: 1,
  HELL: 2,
} as const;

export type DifficultyMode = (typeof DIFFICULTY_MODE)[keyof typeof DIFFICULTY_MODE];

export interface DifficultySpec {
  readonly mode: DifficultyMode;
  readonly label: string;
  readonly hpNum: number;
  readonly hpDen: number;
  readonly dmgNum: number;
  readonly dmgDen: number;
  readonly expNum: number;
  readonly expDen: number;
  readonly rareBonusPct: number;
}

export const DIFFICULTY_SPECS: readonly [DifficultySpec, DifficultySpec, DifficultySpec] = [
  {
    mode: DIFFICULTY_MODE.NORMAL,
    label: 'Normal',
    hpNum: 10,
    hpDen: 10,
    dmgNum: 10,
    dmgDen: 10,
    expNum: 10,
    expDen: 10,
    rareBonusPct: 0,
  },
  {
    mode: DIFFICULTY_MODE.NIGHTMARE,
    label: 'Nightmare',
    hpNum: 18,
    hpDen: 10,
    dmgNum: 14,
    dmgDen: 10,
    expNum: 18,
    expDen: 10,
    rareBonusPct: 18,
  },
  {
    mode: DIFFICULTY_MODE.HELL,
    label: 'Hell',
    hpNum: 30,
    hpDen: 10,
    dmgNum: 21,
    dmgDen: 10,
    expNum: 28,
    expDen: 10,
    rareBonusPct: 38,
  },
] as const;

export function getDifficultySpec(mode: number): DifficultySpec {
  if (mode === DIFFICULTY_MODE.NIGHTMARE) {
    return DIFFICULTY_SPECS[1];
  }
  if (mode === DIFFICULTY_MODE.HELL) {
    return DIFFICULTY_SPECS[2];
  }
  return DIFFICULTY_SPECS[0];
}

// ===== VOID VAULT DOORS & ROOMS =====
export const VAULT_DOOR_BIT = {
  SOUTH_DOOR: 0x01,
  SANCTUM_DOOR: 0x02,
} as const;

export function isVaultStaticWall(tx: number, ty: number): boolean {
  if (tx < 26 || tx > 102 || ty < 12 || ty > 118) {
    return true;
  }
  if ((ty === 82 || ty === 48) && !(tx >= 60 && tx <= 68)) {
    return true;
  }
  if ((tx === 44 || tx === 84) && ty >= 48 && ty <= 82 && !(ty >= 60 && ty <= 68)) {
    return true;
  }
  return false;
}

export function isVaultDoorTile(tx: number, ty: number): number {
  if (tx >= 60 && tx <= 68) {
    if (ty === 82) {
      return 1;
    }
    if (ty === 48) {
      return 2;
    }
  }
  return 0;
}

export function isVaultBlockedTile(tx: number, ty: number, unlockedMask: number): boolean {
  if (isVaultStaticWall(tx, ty)) {
    return true;
  }
  const door = isVaultDoorTile(tx, ty);
  if (door === 1 && (unlockedMask & VAULT_DOOR_BIT.SOUTH_DOOR) === 0) {
    return true;
  }
  if (door === 2 && (unlockedMask & VAULT_DOOR_BIT.SANCTUM_DOOR) === 0) {
    return true;
  }
  return false;
}

export function getVaultRoomForTile(tx: number, ty: number): number {
  if (tx < 26 || tx > 102 || ty < 12 || ty > 118) {
    return -1;
  }
  if (ty === 82 || ty === 48) {
    return -1;
  }
  if (ty > 82) {
    return 0;
  }
  if (ty > 48) {
    return 1;
  }
  return 2;
}
