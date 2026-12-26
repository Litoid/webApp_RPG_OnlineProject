// made by alienGraphs | ghost/src/client/GhostIdleController.ts
import {
  COLD_START_CHANNELING_DELAY_MS,
  GHOST_IDLE_TIMEOUT_MS,
  SESSION_STATE,
  TICK_MS,
  WS_CLOSE_CODE,
  type IGhostClientController,
  type IGhostClientHost,
  type QueuedPlayerAction,
  type SessionStateCode,
} from '@rpg/shared';
import { QueuedActionBuffer } from './QueuedActionBuffer.js';

export class GhostIdleController implements IGhostClientController {
  private readonly host: IGhostClientHost;
  private readonly actionBuffer: QueuedActionBuffer;
  private state: SessionStateCode;
  private lastInputMs: number;
  private resyncStartMs: number;
  private deferredRetryAtMs: number;
  private parkRequestPending: boolean;
  private channelingOverlayVisible: boolean;

  constructor(host: IGhostClientHost) {
    this.host = host;
    this.actionBuffer = new QueuedActionBuffer();
    this.state = SESSION_STATE.OFFLINE;
    this.lastInputMs = 0;
    this.resyncStartMs = 0;
    this.deferredRetryAtMs = 0;
    this.parkRequestPending = false;
    this.channelingOverlayVisible = false;
  }

  public getState(): SessionStateCode {
    return this.state;
  }

  public getRemainingIdleMs(nowMs: number): number {
    if (this.state !== SESSION_STATE.ACTIVE) {
      return 0;
    }
    const elapsed = nowMs - this.lastInputMs;
    const remaining = GHOST_IDLE_TIMEOUT_MS - elapsed;
    return remaining > 0 ? remaining : 0;
  }

  // ===== NON-QUEUED ACTIVITY RESET & WAKE =====
  public recordActivity(): void {
    if (this.state === SESSION_STATE.ACTIVE) {
      this.lastInputMs = this.host.nowMs();
      this.deferredRetryAtMs = 0;
      this.parkRequestPending = false;
      return;
    }
    if (this.state === SESSION_STATE.GHOST_IDLE) {
      this.state = SESSION_STATE.RESYNCING;
      this.resyncStartMs = this.host.nowMs();
      this.channelingOverlayVisible = false;
      this.parkRequestPending = false;
      this.deferredRetryAtMs = 0;
      this.host.openWakeWebSocket();
    }
  }

  public triggerGhostIdleNow(): boolean {
    if (this.state !== SESSION_STATE.ACTIVE || this.parkRequestPending) {
      return false;
    }
    this.deferredRetryAtMs = 0;
    this.parkRequestPending = true;
    this.host.sendGhostParkPacket(this.host.getLastServerTick());
    return true;
  }

  public onTransportAuthenticated(_serverTick: number): void {
    this.parkRequestPending = false;
    this.deferredRetryAtMs = 0;
    if (this.state === SESSION_STATE.RESYNCING) {
      return;
    }
    this.state = SESSION_STATE.ACTIVE;
    this.lastInputMs = this.host.nowMs();
    this.resyncStartMs = 0;
    if (this.channelingOverlayVisible) {
      this.channelingOverlayVisible = false;
      this.host.setChannelingOverlayVisible(false);
    }
    this.host.setWorldFreeze(false);
  }

  public onTransportClosed(closeCode: number): void {
    this.parkRequestPending = false;
    this.deferredRetryAtMs = 0;

    if (closeCode === WS_CLOSE_CODE.GHOST_IDLE_PARKED) {
      this.state = SESSION_STATE.GHOST_IDLE;
      this.host.setWorldFreeze(true);
      if (this.channelingOverlayVisible) {
        this.channelingOverlayVisible = false;
        this.host.setChannelingOverlayVisible(false);
      }
      return;
    }

    if (
      closeCode === WS_CLOSE_CODE.DUPLICATE_SESSION ||
      closeCode === WS_CLOSE_CODE.CHANNEL_FULL ||
      closeCode === WS_CLOSE_CODE.AUTH_INVALID
    ) {
      this.state = SESSION_STATE.OFFLINE;
      this.actionBuffer.clear();
      this.resyncStartMs = 0;
      if (this.channelingOverlayVisible) {
        this.channelingOverlayVisible = false;
        this.host.setChannelingOverlayVisible(false);
      }
    }
  }

  public onPlayerActionInput(action: Readonly<QueuedPlayerAction>): boolean {
    if (this.state === SESSION_STATE.ACTIVE) {
      this.lastInputMs = this.host.nowMs();
      this.deferredRetryAtMs = 0;
      this.parkRequestPending = false;
      return false;
    }

    if (this.state === SESSION_STATE.GHOST_IDLE) {
      this.actionBuffer.latch(action);
      this.state = SESSION_STATE.RESYNCING;
      this.resyncStartMs = this.host.nowMs();
      this.channelingOverlayVisible = false;
      this.parkRequestPending = false;
      this.deferredRetryAtMs = 0;
      this.host.openWakeWebSocket();
      return true;
    }

    if (this.state === SESSION_STATE.RESYNCING) {
      this.actionBuffer.latch(action);
      return true;
    }

    return false;
  }

  public onParkDeferred(_serverTick: number, retryAfterTicks: number): void {
    this.parkRequestPending = false;
    if (this.state !== SESSION_STATE.ACTIVE) {
      return;
    }
    const ticks = retryAfterTicks > 0 ? retryAfterTicks : 1;
    this.deferredRetryAtMs = this.host.nowMs() + ticks * TICK_MS;
  }

  public onParkAck(_savedTick: number, _savedTx: number, _savedTy: number): void {
    this.parkRequestPending = false;
    this.deferredRetryAtMs = 0;
    this.state = SESSION_STATE.GHOST_IDLE;
    this.host.setWorldFreeze(true);
  }

  public onFullSnapshotReceived(_serverTick: number): void {
    if (this.channelingOverlayVisible) {
      this.channelingOverlayVisible = false;
    }
    this.host.setChannelingOverlayVisible(false);
    this.host.setWorldFreeze(false);

    const shouldReplay =
      this.state === SESSION_STATE.RESYNCING || this.actionBuffer.hasPending();
    this.state = SESSION_STATE.ACTIVE;
    this.parkRequestPending = false;
    this.deferredRetryAtMs = 0;
    this.resyncStartMs = 0;
    this.lastInputMs = this.host.nowMs();

    if (shouldReplay) {
      const validAction = this.actionBuffer.consumeValidated((entityId) =>
        this.host.entityExistsInFreshSnapshot(entityId),
      );
      if (validAction !== null) {
        this.host.dispatchLiveAction(validAction);
      }
    }
  }

  public tickFrame(nowMs: number): void {
    if (this.state === SESSION_STATE.ACTIVE) {
      if (this.parkRequestPending) {
        return;
      }
      if (this.deferredRetryAtMs > 0) {
        if (nowMs >= this.deferredRetryAtMs) {
          this.deferredRetryAtMs = 0;
          this.parkRequestPending = true;
          this.host.sendGhostParkPacket(this.host.getLastServerTick());
        }
        return;
      }
      if (nowMs - this.lastInputMs >= GHOST_IDLE_TIMEOUT_MS) {
        this.parkRequestPending = true;
        this.host.sendGhostParkPacket(this.host.getLastServerTick());
      }
      return;
    }

    if (this.state === SESSION_STATE.RESYNCING) {
      if (
        !this.channelingOverlayVisible &&
        nowMs - this.resyncStartMs >= COLD_START_CHANNELING_DELAY_MS
      ) {
        this.channelingOverlayVisible = true;
        this.host.setChannelingOverlayVisible(true);
      }
    }
  }
}
