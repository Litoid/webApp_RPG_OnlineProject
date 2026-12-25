// made by alienGraphs | client/src/render/SpriteDirections.ts
export type BaseDir5 = 0 | 1 | 2 | 3 | 4;

export interface DirSpriteResolution {
  baseDir5: BaseDir5;
  mirrorX: boolean;
}

const DIR_TABLE: readonly DirSpriteResolution[] = [
  { baseDir5: 0, mirrorX: false },
  { baseDir5: 1, mirrorX: false },
  { baseDir5: 2, mirrorX: false },
  { baseDir5: 3, mirrorX: false },
  { baseDir5: 4, mirrorX: false },
  { baseDir5: 3, mirrorX: true },
  { baseDir5: 2, mirrorX: true },
  { baseDir5: 1, mirrorX: true },
];

export function resolveEightDirSpriteIndex(dir8: number): DirSpriteResolution {
  const index = ((Math.round(dir8) % 8) + 8) % 8;
  return DIR_TABLE[index] ?? DIR_TABLE[0]!;
}
