// made by alienGraphs | server/src/world/SkillSpecResolver.ts
import { getSkillBySlot, getSpellById } from '@rpg/shared';

// ===== RESOLVED SKILL SPECIFICATION =====
export interface ResolvedSkillSpec {
  readonly skillId: number;
  readonly targetMode: number;
  readonly rangeTiles: number;
  readonly aoeRadiusTiles: number;
  readonly cooldownTicks: number;
  readonly spCost: number;
  readonly power: number;
  readonly offensive: number;
  readonly element: number;
  readonly shape: number;
  readonly isSpellbook: boolean;
}

export function resolveSkillSpec(
  slotId: number,
  skillId: number,
): ResolvedSkillSpec | undefined {
  const slotSpec = getSkillBySlot(slotId);
  if (slotSpec !== undefined && slotSpec.skillId === skillId) {
    return {
      skillId: slotSpec.skillId,
      targetMode: slotSpec.targetMode,
      rangeTiles: slotSpec.rangeTiles,
      aoeRadiusTiles: slotSpec.aoeRadiusTiles,
      cooldownTicks: slotSpec.cooldownTicks,
      spCost: slotSpec.spCost,
      power: slotSpec.power,
      offensive: slotSpec.offensive,
      element: 0,
      shape: 0,
      isSpellbook: false,
    };
  }
  const spell = getSpellById(skillId);
  if (spell !== undefined) {
    return {
      skillId: spell.spellId,
      targetMode: spell.targetMode,
      rangeTiles: spell.rangeTiles,
      aoeRadiusTiles: spell.aoeRadiusTiles,
      cooldownTicks: spell.cooldownTicks,
      spCost: spell.spCost,
      power: spell.basePower,
      offensive: spell.offensive,
      element: spell.element,
      shape: spell.shape,
      isSpellbook: true,
    };
  }
  return undefined;
}
