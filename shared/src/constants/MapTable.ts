// made by alienGraphs | shared/src/constants/MapTable.ts
import { isInSafeZone } from '../math/GridMath.js';

// ===== MAP IDS =====
export const MAP_ID = {
  STARHAVEN_BASE: 0,
  NEBULA_OUTPOST: 1,
  VOID_VAULT: 2,
} as const;

export type MapId = (typeof MAP_ID)[keyof typeof MAP_ID];

export const NPC_KIND = {
  HEALER: 1,
  KAFRA_WARP: 2,
  STARGATE_OFFICER: 2,
  STYLIST: 3,
} as const;

export type NpcKind = (typeof NPC_KIND)[keyof typeof NPC_KIND];

// ===== MAP INTERFACES =====
export interface MapPortalSpec {
  readonly id: number;
  readonly fromMap: MapId;
  readonly tx: number;
  readonly ty: number;
  readonly toMap: MapId;
  readonly destTx: number;
  readonly destTy: number;
  readonly label: string;
}

export interface MapNpcSpec {
  readonly id: number;
  readonly mapId: MapId;
  readonly tx: number;
  readonly ty: number;
  readonly npcKind: NpcKind;
  readonly name: string;
}

export interface MapChestSpec {
  readonly id: number;
  readonly mapId: MapId;
  readonly tx: number;
  readonly ty: number;
  readonly tier: number;
}

export interface MapSpec {
  readonly id: MapId;
  readonly name: string;
  readonly isSafeMap: boolean;
  readonly spawnTx: number;
  readonly spawnTy: number;
  readonly hasSafeCenterPlaza: boolean;
  readonly ambientDarkness: number;
  readonly portals: readonly MapPortalSpec[];
  readonly npcs: readonly MapNpcSpec[];
  readonly chests: readonly MapChestSpec[];
}

// ===== MAP TABLE =====
export const MAP_TABLE: readonly [MapSpec, MapSpec, MapSpec] = [
  {
    id: MAP_ID.STARHAVEN_BASE,
    name: 'Starhaven Base',
    isSafeMap: true,
    spawnTx: 64,
    spawnTy: 64,
    hasSafeCenterPlaza: true,
    ambientDarkness: 0.08,
    portals: [
      {
        id: 1,
        fromMap: MAP_ID.STARHAVEN_BASE,
        tx: 64,
        ty: 47,
        toMap: MAP_ID.NEBULA_OUTPOST,
        destTx: 64,
        destTy: 112,
        label: 'Nebula Outpost',
      },
    ],
    npcs: [
      {
        id: 1,
        mapId: MAP_ID.STARHAVEN_BASE,
        tx: 60,
        ty: 62,
        npcKind: NPC_KIND.HEALER,
        name: 'Medic Aria',
      },
      {
        id: 2,
        mapId: MAP_ID.STARHAVEN_BASE,
        tx: 68,
        ty: 62,
        npcKind: NPC_KIND.STARGATE_OFFICER,
        name: 'Gatekeeper Lyra',
      },
      {
        id: 3,
        mapId: MAP_ID.STARHAVEN_BASE,
        tx: 64,
        ty: 58,
        npcKind: NPC_KIND.STYLIST,
        name: 'Stylist Lumina',
      },
    ],
    chests: [],
  },
  {
    id: MAP_ID.NEBULA_OUTPOST,
    name: 'Nebula Outpost',
    isSafeMap: false,
    spawnTx: 64,
    spawnTy: 108,
    hasSafeCenterPlaza: true,
    ambientDarkness: 0.18,
    portals: [
      {
        id: 2,
        fromMap: MAP_ID.NEBULA_OUTPOST,
        tx: 64,
        ty: 115,
        toMap: MAP_ID.STARHAVEN_BASE,
        destTx: 64,
        destTy: 50,
        label: 'Starhaven Base',
      },
      {
        id: 3,
        fromMap: MAP_ID.NEBULA_OUTPOST,
        tx: 64,
        ty: 16,
        toMap: MAP_ID.VOID_VAULT,
        destTx: 64,
        destTy: 112,
        label: 'Void Vault',
      },
    ],
    npcs: [],
    chests: [
      { id: 1, mapId: MAP_ID.NEBULA_OUTPOST, tx: 24, ty: 24, tier: 1 },
      { id: 2, mapId: MAP_ID.NEBULA_OUTPOST, tx: 104, ty: 26, tier: 1 },
      { id: 3, mapId: MAP_ID.NEBULA_OUTPOST, tx: 102, ty: 94, tier: 1 },
      { id: 4, mapId: MAP_ID.NEBULA_OUTPOST, tx: 24, ty: 96, tier: 1 },
    ],
  },
  {
    id: MAP_ID.VOID_VAULT,
    name: 'Void Vault',
    isSafeMap: false,
    spawnTx: 64,
    spawnTy: 108,
    hasSafeCenterPlaza: false,
    ambientDarkness: 0.52,
    portals: [
      {
        id: 4,
        fromMap: MAP_ID.VOID_VAULT,
        tx: 64,
        ty: 116,
        toMap: MAP_ID.NEBULA_OUTPOST,
        destTx: 64,
        destTy: 19,
        label: 'Nebula Outpost',
      },
    ],
    npcs: [],
    chests: [
      { id: 5, mapId: MAP_ID.VOID_VAULT, tx: 34, ty: 64, tier: 2 },
      { id: 6, mapId: MAP_ID.VOID_VAULT, tx: 94, ty: 64, tier: 2 },
      { id: 7, mapId: MAP_ID.VOID_VAULT, tx: 64, ty: 20, tier: 3 },
    ],
  },
] as const;

export const VOID_WEAVER_SANCTUM_TX = 64;
export const VOID_WEAVER_SANCTUM_TY = 28;

// ===== HELPERS =====
export function getMapSpec(mapId: number): MapSpec {
  if (mapId === MAP_ID.STARHAVEN_BASE) {
    return MAP_TABLE[0];
  }
  if (mapId === MAP_ID.VOID_VAULT) {
    return MAP_TABLE[2];
  }
  return MAP_TABLE[1];
}

export function isSafeTileOnMap(mapId: number, tx: number, ty: number): boolean {
  if (mapId === MAP_ID.STARHAVEN_BASE) {
    return true;
  }
  if (mapId === MAP_ID.NEBULA_OUTPOST) {
    return isInSafeZone(tx, ty);
  }
  return false;
}
