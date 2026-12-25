// made by alienGraphs | shared/src/constants/SkillTable.ts
export const SKILL_TARGET_MODE = {
  SELF: 0,
  ENTITY: 1,
  GROUND_TILE: 2,
} as const;

export type SkillTargetMode = (typeof SKILL_TARGET_MODE)[keyof typeof SKILL_TARGET_MODE];

export const SKILL_RESULT_STATUS = {
  OK: 0,
  COOLDOWN: 1,
  OUT_OF_RANGE: 2,
  SAFE_ZONE_BLOCKED: 3,
  INSUFFICIENT_SP: 4,
  INVALID_TARGET: 5,
} as const;

export type SkillResultStatus = (typeof SKILL_RESULT_STATUS)[keyof typeof SKILL_RESULT_STATUS];

export type SkillSlotId = 0 | 1 | 2;
export type SkillId = 1 | 2 | 3;

export interface SkillSpec {
  readonly slotId: SkillSlotId;
  readonly skillId: SkillId;
  readonly targetMode: SkillTargetMode;
  readonly rangeTiles: number;
  readonly aoeRadiusTiles: number;
  readonly cooldownTicks: number;
  readonly spCost: number;
  readonly power: number;
  readonly offensive: 0 | 1;
}

export const SKILL_SLOTS: readonly [SkillSpec, SkillSpec, SkillSpec] = [
  {
    slotId: 0,
    skillId: 1,
    targetMode: SKILL_TARGET_MODE.ENTITY,
    rangeTiles: 6,
    aoeRadiusTiles: 0,
    cooldownTicks: 15,
    spCost: 10,
    power: 35,
    offensive: 1,
  },
  {
    slotId: 1,
    skillId: 2,
    targetMode: SKILL_TARGET_MODE.SELF,
    rangeTiles: 0,
    aoeRadiusTiles: 0,
    cooldownTicks: 40,
    spCost: 15,
    power: 45,
    offensive: 0,
  },
  {
    slotId: 2,
    skillId: 3,
    targetMode: SKILL_TARGET_MODE.GROUND_TILE,
    rangeTiles: 3,
    aoeRadiusTiles: 2,
    cooldownTicks: 60,
    spCost: 25,
    power: 50,
    offensive: 1,
  },
] as const;

export function getSkillBySlot(slotId: number): SkillSpec | undefined {
  if (slotId === 0) {
    return SKILL_SLOTS[0];
  }
  if (slotId === 1) {
    return SKILL_SLOTS[1];
  }
  if (slotId === 2) {
    return SKILL_SLOTS[2];
  }
  return undefined;
}

export function getSkillById(skillId: number): SkillSpec | undefined {
  switch (skillId) {
    case 1:
      return SKILL_SLOTS[0];
    case 2:
      return SKILL_SLOTS[1];
    case 3:
      return SKILL_SLOTS[2];
    default:
      return undefined;
  }
}
