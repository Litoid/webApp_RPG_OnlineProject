// made by alienGraphs | client/src/net/WsTransport.ts
import {
  AUTH_FLAG_BITS, RECONNECT_JITTER_MAX_MS, RECONNECT_JITTER_MIN_MS, S2C_OP, WS_CLOSE_CODE, WS_SILENT_RENEW_MS,
  decodeS2CCharacterProfile, decodeS2CChatEmote, decodeS2CChestOpen, decodeS2CCombatEvent,
  decodeS2CDungeonState, decodeS2CGhostParkAck, decodeS2CGhostParkDeferred, decodeS2CInventorySync,
  decodeS2CMapChange, decodeS2CPartySync, decodeS2CPong, decodeS2CProgressionSync,
  decodeS2CRenewAck, decodeS2CSkillResult, decodeS2CSnapshotDelta, decodeS2CSnapshotFull,
  decodeS2CSocialEvent, decodeS2CTelegraph, decodeS2CVitalsSync, decodeS2CWelcome,
  encodeC2SAllocStats, encodeC2SAuth, encodeC2SBasicAttack, encodeC2SChatEmote,
  encodeC2SCreateCharacter, encodeC2SGhostPark, encodeC2SInteract, encodeC2SMoveTarget,
  encodeC2SPartyOp, encodeC2SPickupDrop, encodeC2SPing, encodeC2SRenewAuth,
  encodeC2SRespawn, encodeC2SSetDifficulty, encodeC2SSetMoveMode, encodeC2SSocialOp, encodeC2SSpellbookOp, encodeC2SUseItem,
  encodeC2SUseSkill, encodeC2SWarpDash,
  peekOpcode, type S2CRenewAckPacket,
} from '@rpg/shared';
import { NetTelemetryTracker, getMonoNowMs } from './NetTelemetryTracker.js';
import {
  DEFAULT_WS_TIMERS, isTerminalCloseCode, toUint8Array,
  type NetStability, type NetTelemetry, type TimerApi, type WebSocketCtor,
  type WebSocketLike, type WsTransportHandlers, type WsTransportOptions,
} from './WsTransportTypes.js';

export type { NetStability, NetTelemetry, TimerApi, WebSocketCtor, WebSocketLike, WsTransportHandlers, WsTransportOptions };

const WS_OPEN = 1;
const MAX_BACKOFF_EXPONENT = 4;
const SCRATCH_SIZE = 2048;
const DEFAULT_PING_INTERVAL_MS = 2500;

export class WsTransport {
  private readonly url: string;
  private readonly getIdToken: () => Promise<string>;
  private readonly handlers: WsTransportHandlers;
  private readonly wsCtor: WebSocketCtor;
  private readonly timers: TimerApi;
  private readonly renewIntervalMs: number;
  private readonly pingIntervalMs: number;
  private readonly txScratch = new Uint8Array(SCRATCH_SIZE);
  private readonly telemetry = new NetTelemetryTracker();

  private wsActive: WebSocketLike | null = null;
  private wsNext: WebSocketLike | null = null;
  private renewalTimerHandle: unknown = null;
  private reconnectTimerHandle: unknown = null;
  private pingTimerHandle: unknown = null;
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
    this.pingIntervalMs = options.pingIntervalMs ?? DEFAULT_PING_INTERVAL_MS;
  }

  getActiveRenewalTimerCount(): number { return this.activeRenewalTimers; }
  getInFlightConnectCount(): number { return this.inFlightConnectCount; }
  isOpen(): boolean { return this.wsActive !== null && this.wsActive.readyState === WS_OPEN; }
  getNetTelemetry(isGhostIdle: boolean): NetTelemetry { return this.telemetry.snapshot(this.isOpen(), isGhostIdle); }

  // ===== CONNECTION & SILENT RENEWAL =====
  connect(isGhostWake = false): void {
    if (this.connectingLock || this.isOpen()) return;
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
        if (this.wsActive !== socket || socket.readyState !== WS_OPEN) return;
        const len = encodeC2SAuth(this.txScratch, isGhostWake ? AUTH_FLAG_BITS.GHOST_WAKE : 0, token);
        socket.send(this.txScratch.slice(0, len));
        this.telemetry.recordTraffic(len);
      });
    };
    socket.onmessage = (ev) => { if (this.wsActive === socket) this.handleMessage(ev.data, false); };
    socket.onerror = () => this.handlers.onStatusLog?.('WebSocket transport error.');
    socket.onclose = (ev) => this.handleActiveClose(socket, ev);
  }

  triggerSilentRenewNow(): void {
    if (!this.isOpen() || this.renewing || !this.hasAuthenticated) return;
    this.renewing = true;
    this.clearRenewalTimer();
    const nextSocket = new this.wsCtor(this.url);
    nextSocket.binaryType = 'arraybuffer';
    this.wsNext = nextSocket;
    this.inFlightConnectCount += 1;

    nextSocket.onopen = () => {
      void this.getIdToken().then((token) => {
        if (this.wsNext !== nextSocket || nextSocket.readyState !== WS_OPEN) return;
        const len = encodeC2SRenewAuth(this.txScratch, this.handoverNonce, token);
        nextSocket.send(this.txScratch.slice(0, len));
        this.telemetry.recordTraffic(len);
      });
    };
    nextSocket.onmessage = (ev) => { if (this.wsNext === nextSocket) this.handleMessage(ev.data, true); };
    nextSocket.onerror = () => this.abortRenewal();
    nextSocket.onclose = () => { if (this.wsNext === nextSocket) this.abortRenewal(); };
  }

  // ===== C2S SENDERS (PHASE 1-3) =====
  sendMove(tx: number, ty: number): void {
    const seq = this.moveSeq; this.moveSeq = (this.moveSeq + 1) & 0xffff;
    this.sendFrame(encodeC2SMoveTarget(this.txScratch, tx, ty, seq));
  }
  sendUseSkill(slotId: number, skillId: number, targetEntityId: number, tx: number, ty: number): void {
    const seq = this.skillSeq; this.skillSeq = (this.skillSeq + 1) & 0xff;
    this.sendFrame(encodeC2SUseSkill(this.txScratch, slotId, skillId, targetEntityId, tx, ty, seq));
  }
  sendPickup(dropEntityId: number): void { this.sendFrame(encodeC2SPickupDrop(this.txScratch, dropEntityId)); }
  sendRespawn(): void { this.sendFrame(encodeC2SRespawn(this.txScratch)); }
  sendGhostPark(lastSeenServerTick: number): void { this.sendFrame(encodeC2SGhostPark(this.txScratch, lastSeenServerTick)); }
  sendPing(clientTimeLowMs: number): void { this.sendFrame(encodeC2SPing(this.txScratch, clientTimeLowMs >>> 0)); }
  sendBasicAttack(targetEntityId: number): void { this.sendRaw(encodeC2SBasicAttack(targetEntityId)); }
  sendUseItem(invSlot: number, action: number): void { this.sendRaw(encodeC2SUseItem(invSlot, action)); }
  sendAllocStats(dStr: number, dAgi: number, dVit: number, dInt: number, dDex: number, dLuk: number): void {
    this.sendRaw(encodeC2SAllocStats({ dStr, dAgi, dVit, dInt, dDex, dLuk }));
  }
  sendSpellbookOp(subOp: number, spellId: number, hotbarSlot: number): void {
    this.sendRaw(encodeC2SSpellbookOp(subOp, spellId, hotbarSlot));
  }
  sendInteract(targetEntityId: number, option: number): void { this.sendRaw(encodeC2SInteract(targetEntityId, option)); }
  sendWarpDash(tx: number, ty: number): void { this.sendRaw(encodeC2SWarpDash(tx, ty)); }
  sendChatEmote(emoteId: number, text: string): void { this.sendRaw(encodeC2SChatEmote(emoteId, text)); }

  // ===== C2S SENDERS (PHASE 4) =====
  sendCreateCharacter(
    classId: number,
    hairStyle: number,
    hairColor: number,
    outfitPalette: number,
    name: string,
    gender = 0,
  ): void {
    this.sendRaw(encodeC2SCreateCharacter({ classId, hairStyle, hairColor, outfitPalette, name, gender: gender & 1 }));
  }
  sendSetDifficulty(difficulty: number): void {
    this.sendRaw(encodeC2SSetDifficulty(difficulty));
  }
  sendSetMoveMode(running: boolean): void {
    this.sendRaw(encodeC2SSetMoveMode(running ? 1 : 0));
  }
  sendPartyOp(subOp: number, targetEntityId: number): void {
    this.sendRaw(encodeC2SPartyOp(subOp, targetEntityId));
  }
  sendSocialOp(subOp: number, targetEntityId: number, text = ''): void {
    this.sendRaw(encodeC2SSocialOp({ subOp, targetEntityId, text }));
  }

  closeLocal(): void {
    this.manuallyClosed = true;
    this.connectingLock = false;
    this.clearRenewalTimer();
    this.clearReconnectTimer();
    this.clearPingTimer();
    this.telemetry.clearAll();
    if (this.wsNext) {
      const next = this.wsNext; this.wsNext = null; this.renewing = false;
      next.onclose = null; next.onmessage = null; next.close(1000, 'CLIENT_CLOSE');
    }
    if (this.wsActive) {
      const active = this.wsActive; this.wsActive = null;
      active.onclose = null; active.onmessage = null; active.close(1000, 'CLIENT_CLOSE');
    }
  }

  // ===== INTERNAL DISPATCH =====
  private handleActiveClose(socket: WebSocketLike, ev: { code?: number }): void {
    if (this.wsActive !== socket) return;
    const code = typeof ev.code === 'number' ? ev.code : 1006;
    this.connectingLock = false;
    this.wsActive = null;
    this.clearRenewalTimer();
    this.clearPingTimer();
    this.telemetry.resetPing();

    const shouldReconnect =
      !this.manuallyClosed && !isTerminalCloseCode(code) &&
      (code === WS_CLOSE_CODE.SERVER_DRAINING || this.hasAuthenticated);
    if (this.hasAuthenticated && code !== WS_CLOSE_CODE.SERVER_DRAINING && code !== 1006) {
      this.hasAuthenticated = false;
    }
    this.handlers.onClose?.(code);
    if (shouldReconnect) this.scheduleReconnect();
  }

  private sendFrame(length: number): void {
    if (this.wsActive && this.wsActive.readyState === WS_OPEN) {
      this.wsActive.send(this.txScratch.slice(0, length));
      this.telemetry.recordTraffic(length);
    }
  }

  private sendRaw(frame: Uint8Array): void {
    if (this.wsActive && this.wsActive.readyState === WS_OPEN) {
      this.wsActive.send(frame);
      this.telemetry.recordTraffic(frame.length);
    }
  }

  private handleMessage(raw: unknown, fromNextSocket: boolean): void {
    const bytes = toUint8Array(raw);
    if (!bytes || bytes.length === 0) return;
    this.telemetry.recordTraffic(bytes.length);
    const op = peekOpcode(bytes);
    if (fromNextSocket) {
      if (op === S2C_OP.RENEW_ACK) {
        const pkt = decodeS2CRenewAck(bytes);
        if (pkt) { this.promoteNextSocket(pkt); this.handlers.onRenewAck?.(pkt); }
      }
      return;
    }
    this.dispatchS2C(op, bytes);
  }

  private dispatchS2C(op: number, bytes: Uint8Array): void {
    switch (op) {
      case S2C_OP.WELCOME: {
        const pkt = decodeS2CWelcome(bytes);
        if (pkt) {
          this.handoverNonce = pkt.handoverNonce >>> 0;
          this.hasAuthenticated = true;
          this.scheduleRenewalTimer();
          this.schedulePingTimer();
          this.handlers.onWelcome?.(pkt);
        }
        break;
      }
      case S2C_OP.RENEW_ACK: {
        const pkt = decodeS2CRenewAck(bytes);
        if (pkt) { this.handoverNonce = pkt.nextHandoverNonce >>> 0; this.scheduleRenewalTimer(); this.handlers.onRenewAck?.(pkt); }
        break;
      }
      case S2C_OP.SNAPSHOT_FULL: { const p = decodeS2CSnapshotFull(bytes); if (p) this.handlers.onSnapshotFull?.(p); break; }
      case S2C_OP.SNAPSHOT_DELTA: { const p = decodeS2CSnapshotDelta(bytes); if (p) this.handlers.onSnapshotDelta?.(p); break; }
      case S2C_OP.SKILL_RESULT: { const p = decodeS2CSkillResult(bytes); if (p) this.handlers.onSkillResult?.(p); break; }
      case S2C_OP.COMBAT_EVENT: { const p = decodeS2CCombatEvent(bytes); if (p) this.handlers.onCombatEvent?.(p); break; }
      case S2C_OP.INVENTORY_SYNC: { const p = decodeS2CInventorySync(bytes); if (p) this.handlers.onInventorySync?.(p); break; }
      case S2C_OP.VITALS_SYNC: { const p = decodeS2CVitalsSync(bytes); if (p) this.handlers.onVitalsSync?.(p); break; }
      case S2C_OP.PROGRESSION_SYNC: { const p = decodeS2CProgressionSync(bytes); if (p) this.handlers.onProgressionSync?.(p); break; }
      case S2C_OP.MAP_CHANGE: { const p = decodeS2CMapChange(bytes); if (p) this.handlers.onMapChange?.(p); break; }
      case S2C_OP.TELEGRAPH: { const p = decodeS2CTelegraph(bytes); if (p) this.handlers.onTelegraph?.(p); break; }
      case S2C_OP.CHAT_EMOTE: { const p = decodeS2CChatEmote(bytes); if (p) this.handlers.onChatEmote?.(p); break; }
      case S2C_OP.CHEST_OPEN: { const p = decodeS2CChestOpen(bytes); if (p) this.handlers.onChestOpen?.(p); break; }
      case S2C_OP.GHOST_PARK_DEFERRED: { const p = decodeS2CGhostParkDeferred(bytes); if (p) this.handlers.onGhostParkDeferred?.(p); break; }
      case S2C_OP.GHOST_PARK_ACK: { const p = decodeS2CGhostParkAck(bytes); if (p) { this.clearPingTimer(); this.handlers.onGhostParkAck?.(p); } break; }
      case S2C_OP.CHARACTER_PROFILE: { const p = decodeS2CCharacterProfile(bytes); if (p) this.handlers.onCharacterProfile?.(p); break; }
      case S2C_OP.DUNGEON_STATE: { const p = decodeS2CDungeonState(bytes); if (p) this.handlers.onDungeonState?.(p); break; }
      case S2C_OP.PARTY_SYNC: { const p = decodeS2CPartySync(bytes); if (p) this.handlers.onPartySync?.(p); break; }
      case S2C_OP.SOCIAL_EVENT: { const p = decodeS2CSocialEvent(bytes); if (p) this.handlers.onSocialEvent?.(p); break; }
      case S2C_OP.PONG: { const p = decodeS2CPong(bytes); if (p) { this.telemetry.recordPong(p.clientTimeLowMs); this.handlers.onPong?.(p); } break; }
      default: break;
    }
  }

  private promoteNextSocket(ack: S2CRenewAckPacket): void {
    const oldSocket = this.wsActive;
    const promoted = this.wsNext;
    if (!promoted) return;
    this.wsNext = null; this.renewing = false; this.clearRenewalTimer();
    if (oldSocket) { oldSocket.onclose = null; oldSocket.onmessage = null; oldSocket.onerror = null; }
    this.wsActive = promoted;
    this.handoverNonce = ack.nextHandoverNonce >>> 0;
    promoted.onmessage = (ev) => { if (this.wsActive === promoted) this.handleMessage(ev.data, false); };
    promoted.onerror = () => this.handlers.onStatusLog?.('WebSocket transport error.');
    promoted.onclose = (ev) => this.handleActiveClose(promoted, ev);
    if (oldSocket) oldSocket.close(WS_CLOSE_CODE.RENEWAL_SUPERSEDED, 'RENEWED');
    this.scheduleRenewalTimer();
  }

  private abortRenewal(): void {
    this.wsNext = null; this.renewing = false;
    if (this.isOpen()) this.scheduleRenewalTimer();
  }

  private scheduleRenewalTimer(): void {
    this.clearRenewalTimer();
    this.activeRenewalTimers = 1;
    this.renewalTimerHandle = this.timers.setTimeout(() => {
      this.activeRenewalTimers = 0; this.renewalTimerHandle = null; this.triggerSilentRenewNow();
    }, this.renewIntervalMs);
  }

  private clearRenewalTimer(): void {
    if (this.renewalTimerHandle !== null) {
      this.timers.clearTimeout(this.renewalTimerHandle); this.renewalTimerHandle = null;
    }
    this.activeRenewalTimers = 0;
  }

  private schedulePingTimer(): void {
    this.clearPingTimer();
    this.pingTimerHandle = this.timers.setTimeout(() => {
      this.pingTimerHandle = null;
      if (this.isOpen() && this.hasAuthenticated) {
        this.sendPing(getMonoNowMs() >>> 0); this.schedulePingTimer();
      }
    }, this.pingIntervalMs);
  }

  private clearPingTimer(): void {
    if (this.pingTimerHandle !== null) { this.timers.clearTimeout(this.pingTimerHandle); this.pingTimerHandle = null; }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimerHandle !== null || this.connectingLock) return;
    const exp = Math.min(this.reconnectAttempts, MAX_BACKOFF_EXPONENT);
    const jitter = RECONNECT_JITTER_MIN_MS + Math.floor(this.timers.random() * (RECONNECT_JITTER_MAX_MS - RECONNECT_JITTER_MIN_MS));
    const delay = this.reconnectAttempts === 0 ? jitter : Math.min(30_000, jitter * (1 << exp));
    this.reconnectAttempts += 1;
    this.reconnectTimerHandle = this.timers.setTimeout(() => { this.reconnectTimerHandle = null; this.connect(false); }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimerHandle !== null) { this.timers.clearTimeout(this.reconnectTimerHandle); this.reconnectTimerHandle = null; }
  }
}
