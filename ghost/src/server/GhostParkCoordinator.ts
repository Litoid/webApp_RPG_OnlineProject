// made by alienGraphs | ghost/src/server/GhostParkCoordinator.ts
import {
  COMBAT_TAG_TICKS,
  SESSION_STATE,
  WAKE_GRACE_TICKS,
  isCombatTagged,
  toUint32,
  type IGhostServerParkCoordinator,
  type IGhostServerSlotAccess,
} from '@rpg/shared';

export class GhostParkCoordinator implements IGhostServerParkCoordinator {
  public async handleParkRequest(
    slotIndex: number,
    currentTick: number,
    host: IGhostServerSlotAccess,
  ): Promise<void> {
    if (host.getSlotState(slotIndex) !== SESSION_STATE.ACTIVE) {
      return;
    }

    const lastCombatTick = host.getLastCombatTick(slotIndex);
    if (isCombatTagged(currentTick, lastCombatTick, COMBAT_TAG_TICKS)) {
      const elapsedTicks = toUint32(currentTick - lastCombatTick);
      const remainingTicks = Math.max(1, COMBAT_TAG_TICKS - elapsedTicks);
      host.sendParkDeferred(slotIndex, currentTick, remainingTicks);
      return;
    }

    await host.flushSlotToFirestoreImmediate(slotIndex);

    if (host.getSlotState(slotIndex) !== SESSION_STATE.ACTIVE) {
      return;
    }

    const coords = host.getSlotCoords(slotIndex);
    host.setSlotState(slotIndex, SESSION_STATE.GHOST_IDLE);
    host.sendParkAckAndClose4000(slotIndex, currentTick, coords.tx, coords.ty);
  }

  public applyWakeProtection(
    slotIndex: number,
    isGhostWake: boolean,
    currentTick: number,
    host: IGhostServerSlotAccess,
  ): number {
    if (isGhostWake) {
      host.setWakeGraceUntilTick(
        slotIndex,
        toUint32(currentTick + WAKE_GRACE_TICKS),
      );
      return WAKE_GRACE_TICKS;
    }
    host.setWakeGraceUntilTick(slotIndex, 0);
    return 0;
  }
}
