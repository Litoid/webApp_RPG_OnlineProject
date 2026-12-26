// made by alienGraphs | client/src/net/WsTransportTypes.ts
import {
  WS_CLOSE_CODE,
  type S2CCharacterProfilePacket,
  type S2CChatEmotePacket,
  type S2CChestOpenPacket,
  type S2CCombatEventPacket,
  type S2CDungeonStatePacket,
  type S2CGhostParkAckPacket,
  type S2CGhostParkDeferredPacket,
  type S2CInventorySyncPacket,
  type S2CMapChangePacket,
  type S2CPartySyncPacket,
  type S2CPongPacket,
  type S2CProgressionSyncPacket,
  type S2CRenewAckPacket,
  type S2CSkillResultPacket,
  type S2CSnapshotDeltaPacket,
  type S2CSnapshotFullPacket,
  type S2CSocialEventPacket,
  type S2CTelegraphPacket,
  type S2CVitalsSyncPacket,
  type S2CWelcomePacket,
} from '@rpg/shared';

export type NetStability = 'IDLE' | 'GOOD' | 'FAIR' | 'POOR' | 'OFFLINE';

export interface NetTelemetry {
  pingMs: number;
  packetsPerSec: number;
  bytesPerSec: number;
  stability: NetStability;
}

export interface WebSocketLike {
  binaryType: string;
  readyState: number;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: ((ev: { code?: number; reason?: string }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  send(data: ArrayBuffer | Uint8Array): void;
  close(code?: number, reason?: string): void;
}

export type WebSocketCtor = new (url: string) => WebSocketLike;

export interface TimerApi {
  setTimeout(cb: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
  random(): number;
}

export interface WsTransportHandlers {
  onWelcome?: (pkt: S2CWelcomePacket) => void;
  onRenewAck?: (pkt: S2CRenewAckPacket) => void;
  onSnapshotFull?: (pkt: S2CSnapshotFullPacket) => void;
  onSnapshotDelta?: (pkt: S2CSnapshotDeltaPacket) => void;
  onSkillResult?: (pkt: S2CSkillResultPacket) => void;
  onCombatEvent?: (pkt: S2CCombatEventPacket) => void;
  onInventorySync?: (pkt: S2CInventorySyncPacket) => void;
  onVitalsSync?: (pkt: S2CVitalsSyncPacket) => void;
  onProgressionSync?: (pkt: S2CProgressionSyncPacket) => void;
  onMapChange?: (pkt: S2CMapChangePacket) => void;
  onTelegraph?: (pkt: S2CTelegraphPacket) => void;
  onChatEmote?: (pkt: S2CChatEmotePacket) => void;
  onChestOpen?: (pkt: S2CChestOpenPacket) => void;
  onGhostParkDeferred?: (pkt: S2CGhostParkDeferredPacket) => void;
  onGhostParkAck?: (pkt: S2CGhostParkAckPacket) => void;
  onCharacterProfile?: (pkt: S2CCharacterProfilePacket) => void;
  onDungeonState?: (pkt: S2CDungeonStatePacket) => void;
  onPartySync?: (pkt: S2CPartySyncPacket) => void;
  onSocialEvent?: (pkt: S2CSocialEventPacket) => void;
  onPong?: (pkt: S2CPongPacket) => void;
  onClose?: (code: number) => void;
  onStatusLog?: (msg: string) => void;
}

export interface WsTransportOptions {
  url: string;
  getIdToken: () => Promise<string>;
  handlers?: WsTransportHandlers;
  WebSocketCtor?: WebSocketCtor;
  timers?: TimerApi;
  renewIntervalMs?: number;
  pingIntervalMs?: number;
}

export const DEFAULT_WS_TIMERS: TimerApi = {
  setTimeout: (cb, ms) => globalThis.setTimeout(cb, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
  random: () => Math.random(),
};

export function isTerminalCloseCode(code: number): boolean {
  return (
    code === WS_CLOSE_CODE.GHOST_IDLE_PARKED ||
    code === WS_CLOSE_CODE.RENEWAL_SUPERSEDED ||
    code === WS_CLOSE_CODE.CHANNEL_FULL ||
    code === WS_CLOSE_CODE.DUPLICATE_SESSION ||
    code === WS_CLOSE_CODE.AUTH_INVALID
  );
}

export function toUint8Array(data: unknown): Uint8Array | null {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (data instanceof Uint8Array) return data;
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  return null;
}
