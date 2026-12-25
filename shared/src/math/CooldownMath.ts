// made by alienGraphs | shared/src/math/CooldownMath.ts
import { COMBAT_TAG_TICKS } from '../constants/WorldConstants.js';

export function toUint32(value: number): number {
  return value >>> 0;
}

export function isTickReached(currentTick: number, targetTick: number): boolean {
  return ((currentTick - targetTick) | 0) >= 0;
}

export function isSkillReady(currentTick: number, readyAtTick: number): boolean {
  return isTickReached(currentTick, readyAtTick);
}

export function nextReadyTick(currentTick: number, cooldownTicks: number): number {
  return (currentTick + cooldownTicks) >>> 0;
}

export function remainingCooldownTicks(currentTick: number, readyAtTick: number): number {
  const diff = (readyAtTick - currentTick) | 0;
  return diff > 0 ? diff : 0;
}

export function isCombatTagged(
  currentTick: number,
  lastCombatTick: number,
  combatTagTicks: number = COMBAT_TAG_TICKS,
): boolean {
  if (lastCombatTick === 0) {
    return false;
  }
  const expiresAt = (lastCombatTick + combatTagTicks) >>> 0;
  return ((expiresAt - currentTick) | 0) > 0;
}
