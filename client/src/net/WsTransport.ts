import {
  AUTH_FLAG_BITS,
  RECONNECT_JITTER_MAX_MS,
  RECONNECT_JITTER_MIN_MS,
  S2C_OP,
  WS_CLOSE_CODE,
  WS_SILENT_RENEW_MS,
  decodeS2CCombatEvent,
  decodeS2CGhostParkAck,
  decodeS2CGhostParkDeferred,
  decodeS2CInventorySync,
  decodeS2CPong,
  decodeS2CRenewAck,
  decodeS2CSkillResult,
  decodeS2CSnapshotDelta,
  decodeS2CSnapshotFull,
  decodeS2CWelcome,
  encodeC2SAuth,
  encodeC2SGhostPark,
  encodeC2SMoveTarget,
  encodeC2SPickupDrop,
  encodeC2SPing,
  encodeC2SRenewAuth,
  encodeC2SUseSkill,
  peekOpcode,
  type S2CRenewAckPacket,
} from '@rpg/shared';
import {
  DEFAULT_WS_TIMERS,
  isTerminalCloseCode,
  toUint8Array,
  type TimerApi,
  type WebSocketCtor,
  type WebSocketLike,
  type WsTransportHandlers,
  type WsTransportOptions,
} from './WsTransportTypes.js';

export type { TimerApi, WebSocketCtor, WebSocketLike, WsTransportHandlers, WsTransportOptions };

const WS_OPEN = 1;
const MAX_BACKOFF_EXPONENT = 4;
const SCRATCH_SIZE = 2048;

export class WsTransport {
  private readonly url: string;
  private readonly getIdToken: () => Promise<string>;
  private readonly handlers: WsTransportHandlers;
  private readonly wsCtor: WebSocketCtor;
  private readonly timers: TimerApi;
  private readonly renewIntervalMs: number;
  private readonly txScratch: Uint8Array;

  private wsActive: WebSocketLike | null = null;
  private wsNext: WebSocketLike | null = null;
  private renewalTimerHandle: unknown = null;
  private reconnectTimerHandle: unknown = null;
  private activeRenewalTimers = 0;
  private inFlightConnectCount = 0;
  private connectingLock = false;
  private renewing = false;
  private manuallyClosed = false;
  private hasAuthenticated = false;
  private handoverNonce = 0;
  private moveSeq = 1;
  private skillSeq = 1;
  private reconnectAttempts = 0;

  constructor(options: WsTransportOptions) {
    this.url = options.url;
    this.getIdToken = options.getIdToken;
    this.handlers = options.handlers ?? {};
    this.wsCtor = options.WebSocketCtor ?? (globalThis.WebSocket as unknown as WebSocketCtor);
    this.timers = options.timers ?? DEFAULT_WS_TIMERS;
    this.renewIntervalMs = options.renewIntervalMs ?? WS_SILENT_RENEW_MS;
    this.txScratch = new Uint8Array(SCRATCH_SIZE);
  }

  getActiveRenewalTimerCount(): number {
    return this.activeRenewalTimers;
  }

  getInFlightConnectCount(): number {
    return this.inFlightConnectCount;
  }

  isOpen(): boolean {
    return this.wsActive !== null && this.wsActive.readyState === WS_OPEN;
  }

  connect(isGhostWake = false): void {
    if (this.connectingLock || this.isOpen()) {
      return;
    }
    this.manuallyClosed = false;
    this.clearReconnectTimer();
    this.connectingLock = true;
    this.inFlightConnectCount += 1;

    const socket = new this.wsCtor(this.url);
    socket.binaryType = 'arraybuffer';
    this.wsActive = socket;

    socket.onopen = () => {
      this.connectingLock = false;
      this.reconnectAttempts = 0;
      void this.getIdToken().then((token) => {
        if (this.wsActive !== socket || socket.readyState !== WS_OPEN) {
          return;
        }
        const flags = isGhostWake ? AUTH_FLAG_BITS.GHOST_WAKE : 0;
        const len = encodeC2SAuth(this.txScratch, flags, token);
        socket.send(this.txScratch.slice(0, len));
      });
    };

    socket.onmessage = (ev) => {
      if (this.wsActive === socket) {
        this.handleMessage(ev.data, false);
      }
    };
    socket.onerror = () => this.handlers.onStatusLog?.('WebSocket transport error.');
    socket.onclose = (ev) => this.handleActiveClose(socket, ev);
  }

  triggerSilentRenewNow(): void {
    if (!this.isOpen() || this.renewing || !this.hasAuthenticated) {
      return;
    }
    this.renewing = true;
    this.clearRenewalTimer();
    const nextSocket = new this.wsCtor(this.url);
    nextSocket.binaryType = 'arraybuffer';
    this.wsNext = nextSocket;
    this.inFlightConnectCount += 1;

    nextSocket.onopen = () => {
      void this.getIdToken().then((token) => {
        if (this.wsNext !== nextSocket || nextSocket.readyState !== WS_OPEN) {
          return;
        }
        const len = encodeC2SRenewAuth(this.txScratch, this.handoverNonce, token);
        nextSocket.send(this.txScratch.slice(0, len));
      });
    };
    nextSocket.onmessage = (ev) => {
      if (this.wsNext === nextSocket) {
        this.handleMessage(ev.data, true);
      }
    };
    nextSocket.onerror = () => this.abortRenewal();
    nextSocket.onclose = () => {
      if (this.wsNext === nextSocket) {
        this.abortRenewal();
      }
    };
  }

  sendMove(tx: number, ty: number): void {
    const seq = this.moveSeq;
    this.moveSeq = (this.moveSeq + 1) & 0xffff;
    this.sendFrame(encodeC2SMoveTarget(this.txScratch, tx, ty, seq));
  }

  sendUseSkill(slotId: number, skillId: number, targetEntityId: number, tx: number, ty: number): void {
    const seq = this.skillSeq;
    this.skillSeq = (this.skillSeq + 1) & 0xff;
    this.sendFrame(encodeC2SUseSkill(this.txScratch, slotId, skillId, targetEntityId, tx, ty, seq));
  }

  sendPickup(dropEntityId: number): void {
    this.sendFrame(encodeC2SPickupDrop(this.txScratch, dropEntityId));
  }

  sendGhostPark(lastSeenServerTick: number): void {
    this.sendFrame(encodeC2SGhostPark(this.txScratch, lastSeenServerTick));
  }

  sendPing(clientTimeLowMs: number): void {
    this.sendFrame(encodeC2SPing(this.txScratch, clientTimeLowMs >>> 0));
  }

  closeLocal(): void {
    this.manuallyClosed = true;
    this.connectingLock = false;
    this.clearRenewalTimer();
    this.clearReconnectTimer();
    if (this.wsNext) {
      const next = this.wsNext;
      this.wsNext = null;
      this.renewing = false;
      next.onclose = null;
      next.onmessage = null;
      next.close(1000, 'CLIENT_CLOSE');
    }
    if (this.wsActive) {
      const active = this.wsActive;
      this.wsActive = null;
      active.onclose = null;
      active.onmessage = null;
      active.close(1000, 'CLIENT_CLOSE');
    }
  }

  private handleActiveClose(socket: WebSocketLike, ev: { code?: number }): void {
    if (this.wsActive !== socket) {
      return;
    }
    const code = typeof ev.code === 'number' ? ev.code : 1006;
    this.connectingLock = false;
    this.wsActive = null;
    this.clearRenewalTimer();

    const shouldReconnect =
      !this.manuallyClosed &&
      !isTerminalCloseCode(code) &&
      (code === WS_CLOSE_CODE.SERVER_DRAINING || this.hasAuthenticated);

    if (this.hasAuthenticated && code !== WS_CLOSE_CODE.SERVER_DRAINING && code !== 1006) {
      this.hasAuthenticated = false;
    }

    this.handlers.onClose?.(code);
    if (shouldReconnect) {
      this.scheduleReconnect();
    }
  }

  private sendFrame(length: number): void {
    if (this.wsActive && this.wsActive.readyState === WS_OPEN) {
      this.wsActive.send(this.txScratch.slice(0, length));
    }
  }

  private handleMessage(raw: unknown, fromNextSocket: boolean): void {
    const bytes = toUint8Array(raw);
    if (!bytes || bytes.length === 0) {
      return;
    }
    const op = peekOpcode(bytes);
    if (fromNextSocket) {
      if (op === S2C_OP.RENEW_ACK) {
        const pkt = decodeS2CRenewAck(bytes);
        this.promoteNextSocket(pkt);
        this.handlers.onRenewAck?.(pkt);
      }
      return;
    }
    switch (op) {
      case S2C_OP.WELCOME: {
        const pkt = decodeS2CWelcome(bytes);
        this.handoverNonce = pkt.handoverNonce >>> 0;
        this.hasAuthenticated = true;
        this.scheduleRenewalTimer();
        this.handlers.onWelcome?.(pkt);
        break;
      }
      case S2C_OP.RENEW_ACK: {
        const pkt = decodeS2CRenewAck(bytes);
        this.handoverNonce = pkt.nextHandoverNonce >>> 0;
        this.scheduleRenewalTimer();
        this.handlers.onRenewAck?.(pkt);
        break;
      }
      case S2C_OP.SNAPSHOT_FULL:
        this.handlers.onSnapshotFull?.(decodeS2CSnapshotFull(bytes));
        break;
      case S2C_OP.SNAPSHOT_DELTA:
        this.handlers.onSnapshotDelta?.(decodeS2CSnapshotDelta(bytes));
        break;
      case S2C_OP.SKILL_RESULT:
        this.handlers.onSkillResult?.(decodeS2CSkillResult(bytes));
        break;
      case S2C_OP.COMBAT_EVENT:
        this.handlers.onCombatEvent?.(decodeS2CCombatEvent(bytes));
        break;
      case S2C_OP.INVENTORY_SYNC:
        this.handlers.onInventorySync?.(decodeS2CInventorySync(bytes));
        break;
      case S2C_OP.GHOST_PARK_DEFERRED:
        this.handlers.onGhostParkDeferred?.(decodeS2CGhostParkDeferred(bytes));
        break;
      case S2C_OP.GHOST_PARK_ACK:
        this.handlers.onGhostParkAck?.(decodeS2CGhostParkAck(bytes));
        break;
      case S2C_OP.PONG:
        this.handlers.onPong?.(decodeS2CPong(bytes));
        break;
      default:
        break;
    }
  }

  private promoteNextSocket(ack: S2CRenewAckPacket): void {
    const oldSocket = this.wsActive;
    const promoted = this.wsNext;
    if (!promoted) {
      return;
    }
    this.wsNext = null;
    this.renewing = false;
    this.clearRenewalTimer();
    if (oldSocket) {
      oldSocket.onclose = null;
      oldSocket.onmessage = null;
      oldSocket.onerror = null;
    }
    this.wsActive = promoted;
    this.handoverNonce = ack.nextHandoverNonce >>> 0;
    promoted.onmessage = (ev) => {
      if (this.wsActive === promoted) {
        this.handleMessage(ev.data, false);
      }
    };
    promoted.onerror = () => this.handlers.onStatusLog?.('WebSocket transport error.');
    promoted.onclose = (ev) => this.handleActiveClose(promoted, ev);
    if (oldSocket) {
      oldSocket.close(WS_CLOSE_CODE.RENEWAL_SUPERSEDED, 'RENEWED');
    }
    this.scheduleRenewalTimer();
  }

  private abortRenewal(): void {
    this.wsNext = null;
    this.renewing = false;
    if (this.isOpen()) {
      this.scheduleRenewalTimer();
    }
  }

  private scheduleRenewalTimer(): void {
    this.clearRenewalTimer();
    this.activeRenewalTimers = 1;
    this.renewalTimerHandle = this.timers.setTimeout(() => {
      this.activeRenewalTimers = 0;
      this.renewalTimerHandle = null;
      this.triggerSilentRenewNow();
    }, this.renewIntervalMs);
  }

  private clearRenewalTimer(): void {
    if (this.renewalTimerHandle !== null) {
      this.timers.clearTimeout(this.renewalTimerHandle);
      this.renewalTimerHandle = null;
    }
    this.activeRenewalTimers = 0;
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimerHandle !== null || this.connectingLock) {
      return;
    }
    const exp = Math.min(this.reconnectAttempts, MAX_BACKOFF_EXPONENT);
    const mult = 1 << exp;
    const baseSpan = RECONNECT_JITTER_MAX_MS - RECONNECT_JITTER_MIN_MS;
    const jitter = RECONNECT_JITTER_MIN_MS + Math.floor(this.timers.random() * baseSpan);
    const delay = this.reconnectAttempts === 0 ? jitter : Math.min(30_000, jitter * mult);
    this.reconnectAttempts += 1;
    this.reconnectTimerHandle = this.timers.setTimeout(() => {
      this.reconnectTimerHandle = null;
      this.connect(false);
    }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimerHandle !== null) {
      this.timers.clearTimeout(this.reconnectTimerHandle);
      this.reconnectTimerHandle = null;
    }
  }
}
