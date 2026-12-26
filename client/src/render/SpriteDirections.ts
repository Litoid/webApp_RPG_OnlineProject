// made by alienGraphs | client/src/render/SpriteDirections.ts
// ===== DIRECTION TYPES =====
export type BaseDir5 = 0 | 1 | 2 | 3 | 4;

export interface DirSpriteResolution {
  baseDir5: BaseDir5;
  mirrorX: boolean;
}

// GridMath dir8: 0=N(0,-1), 1=NE(1,-1), 2=E(1,0), 3=SE(1,1), 4=S(0,1), 5=SW(-1,1), 6=W(-1,0), 7=NW(-1,-1)
// PNG sheet layout: Row0=Front(S), Row1[0..1]=Side facing LEFT(W), Row1[2..3]=Back(N)
const DIR_TABLE: readonly DirSpriteResolution[] = [
  { baseDir5: 4, mirrorX: false }, // 0: N (back)
  { baseDir5: 3, mirrorX: true },  // 1: NE (back-right)
  { baseDir5: 2, mirrorX: true },  // 2: E (right -> mirror left side)
  { baseDir5: 1, mirrorX: true },  // 3: SE (front-right)
  { baseDir5: 0, mirrorX: false }, // 4: S (front)
  { baseDir5: 1, mirrorX: false }, // 5: SW (front-left)
  { baseDir5: 2, mirrorX: false }, // 6: W (left -> native side)
  { baseDir5: 3, mirrorX: false }, // 7: NW (back-left)
];

const DIR_UNIT_VEC: readonly [number, number][] = [
  [0, -1],  // 0: N
  [1, -1],  // 1: NE
  [1, 0],   // 2: E
  [1, 1],   // 3: SE
  [0, 1],   // 4: S
  [-1, 1],  // 5: SW
  [-1, 0],  // 6: W
  [-1, -1], // 7: NW
];

// ===== RESOLUTION HELPERS =====
export function resolveEightDirSpriteIndex(dir8: number): DirSpriteResolution {
  const index = ((Math.round(dir8) % 8) + 8) % 8;
  return DIR_TABLE[index] ?? DIR_TABLE[4]!;
}

export function dir8ToWorldVector(dir8: number): readonly [number, number] {
  const index = ((Math.round(dir8) % 8) + 8) % 8;
  return DIR_UNIT_VEC[index] ?? DIR_UNIT_VEC[4]!;
}

export function resolveScreenDirSprite(
  dx: number,
  dy: number,
  cosYaw: number,
  sinYaw: number,
): DirSpriteResolution {
  const sx = dx * cosYaw - dy * sinYaw;
  const sy = dx * sinYaw + dy * cosYaw;
  const absX = Math.abs(sx);
  const absY = Math.abs(sy);

  if (absX < 0.0001 && absY < 0.0001) {
    return { baseDir5: 0, mirrorX: false };
  }

  // Strongly vertical on screen: front (sy > 0) or back (sy < 0)
  if (absY >= absX * 0.65) {
    if (sy >= 0) {
      return { baseDir5: 0, mirrorX: sx > 0.25 };
    }
    return { baseDir5: 4, mirrorX: false };
  }

  // Strongly horizontal on screen: left side (mirrorX=false) or right side (mirrorX=true)
  return {
    baseDir5: 2,
    mirrorX: sx > 0,
  };
}
