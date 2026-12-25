// made by alienGraphs | shared/src/contracts/GhostContracts.ts
import type { SessionStateCode } from '../constants/SessionState.js';
import type { SkillId, SkillSlotId } from '../constants/SkillTable.js';

export const QUEUED_ACTION_KIND = {
  NONE: 0,
  MOVE: 1,
  SKILL: 2,
  PICKUP: 3,
} as const;

export type QueuedActionKind = (typeof QUEUED_ACTION_KIND)[keyof typeof QUEUED_ACTION_KIND];

export interface QueuedPlayerAction {
  kind: QueuedActionKind;
  tx: number;
  ty: number;
  slotId: SkillSlotId;
  skillId: SkillId;
  targetEntityId: number;
}

export interface IGhostClientHost {
  nowMs(): number;
  getLastServerTick(): number;
  sendGhostParkPacket(lastSeenTick: number): void;
  setWorldFreeze(frozen: boolean): void;
  setChannelingOverlayVisible(visible: boolean): void;
  openWakeWebSocket(): void;
  entityExistsInFreshSnapshot(entityId: number): boolean;
  dispatchLiveAction(action: Readonly<QueuedPlayerAction>): void;
}

export interface IGhostClientController {
  getState(): SessionStateCode;
  onTransportAuthenticated(serverTick: number): void;
  onTransportClosed(closeCode: number): void;
  onPlayerActionInput(action: Readonly<QueuedPlayerAction>): boolean;
  onParkDeferred(serverTick: number, retryAfterTicks: number): void;
  onParkAck(savedTick: number, savedTx: number, savedTy: number): void;
  onFullSnapshotReceived(serverTick: number): void;
  tickFrame(nowMs: number): void;
}

export interface IGhostServerSlotAccess {
  getSlotState(slotIndex: number): SessionStateCode;
  setSlotState(slotIndex: number, state: SessionStateCode): void;
  getLastCombatTick(slotIndex: number): number;
  getSlotCoords(slotIndex: number): { tx: number; ty: number };
  setWakeGraceUntilTick(slotIndex: number, graceUntilTick: number): void;
  flushSlotToFirestoreImmediate(slotIndex: number): Promise<void>;
  sendParkDeferred(slotIndex: number, serverTick: number, retryAfterTicks: number): void;
  sendParkAckAndClose4000(slotIndex: number, serverTick: number, tx: number, ty: number): void;
}

export interface IGhostServerParkCoordinator {
  handleParkRequest(
    slotIndex: number,
    currentTick: number,
    host: IGhostServerSlotAccess,
  ): Promise<void>;
  applyWakeProtection(
    slotIndex: number,
    isGhostWake: boolean,
    currentTick: number,
    host: IGhostServerSlotAccess,
  ): number;
}
