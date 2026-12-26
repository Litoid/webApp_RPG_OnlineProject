// made by alienGraphs | server/src/net/PacketSender.ts
import {
  SESSION_STATE,
  encodeS2CCharacterProfile,
  encodeS2CChatEmote,
  encodeS2CChestOpen,
  encodeS2CCombatEvent,
  encodeS2CDungeonState,
  encodeS2CGhostParkAck,
  encodeS2CGhostParkDeferred,
  encodeS2CInventorySync,
  encodeS2CMapChange,
  encodeS2CPartySync,
  encodeS2CPong,
  encodeS2CProgressionSync,
  encodeS2CRenewAck,
  encodeS2CSkillResult,
  encodeS2CSocialEvent,
  encodeS2CTelegraph,
  encodeS2CVitalsSync,
  encodeS2CWelcome,
  type S2CDungeonStatePacket,
  type S2CPartySyncPacket,
  type S2CSocialEventPacket,
  type S2CWelcomePacket,
} from '@rpg/shared';
import type { PlayerPool } from '../world/PlayerPool.js';
import type { WsConnection } from './Rfc6455Server.js';
import type { SessionRegistry } from './SessionRegistry.js';

export class PacketSender {
  private readonly players: PlayerPool;
  private readonly sessions: SessionRegistry;
  private readonly txBuf: Uint8Array;

  constructor(players: PlayerPool, sessions: SessionRegistry, txBuf: Uint8Array) {
    this.players = players;
    this.sessions = sessions;
    this.txBuf = txBuf;
  }

  sendWelcome(conn: WsConnection, pkt: Readonly<S2CWelcomePacket>): void {
    const len = encodeS2CWelcome(this.txBuf, pkt);
    conn.sendBinary(this.txBuf.subarray(0, len));
  }

  sendRenewAck(conn: WsConnection, tick: number, nextNonce: number): void {
    const len = encodeS2CRenewAck(this.txBuf, tick, nextNonce);
    conn.sendBinary(this.txBuf.subarray(0, len));
  }

  sendPong(conn: WsConnection, clientTimeLowMs: number, tick: number): void {
    const len = encodeS2CPong(this.txBuf, clientTimeLowMs, tick);
    conn.sendBinary(this.txBuf.subarray(0, len));
  }

  sendVitalsSync(
    socket: WsConnection,
    hp: number,
    maxHp: number,
    sp: number,
    maxSp: number,
    level: number,
    exp: number,
  ): void {
    if (!socket.isOpen()) return;
    const len = encodeS2CVitalsSync(this.txBuf, { hp, maxHp, sp, maxSp, level, exp });
    socket.sendBinary(this.txBuf.subarray(0, len));
  }

  sendVitalsSyncForSlot(slotIndex: number): void {
    const sock = this.sessions.getSocketBySlot(slotIndex);
    if (sock === null || !sock.isOpen()) return;
    this.sendVitalsSync(
      sock,
      this.players.hp[slotIndex] ?? 0,
      this.players.maxHp[slotIndex] ?? 0,
      this.players.sp[slotIndex] ?? 0,
      this.players.maxSp[slotIndex] ?? 0,
      this.players.level[slotIndex] ?? 1,
      this.players.exp[slotIndex] ?? 0,
    );
  }

  sendProgressionSync(slotIndex: number, currentTick: number): void {
    const sock = this.sessions.getSocketBySlot(slotIndex);
    if (sock === null || !sock.isOpen()) return;
    const pkt = this.players.prog.buildProgressionPacket(slotIndex, currentTick);
    sock.sendBinary(encodeS2CProgressionSync(pkt));
  }

  sendMapChange(slotIndex: number, mapId: number, tx: number, ty: number, flags: number = 0): void {
    const sock = this.sessions.getSocketBySlot(slotIndex);
    if (sock === null || !sock.isOpen()) return;
    sock.sendBinary(encodeS2CMapChange(mapId, tx, ty, flags));
  }

  sendParkDeferred(slotIndex: number, serverTick: number, retryAfterTicks: number): void {
    const sock = this.sessions.getSocketBySlot(slotIndex);
    if (sock !== null && sock.isOpen()) {
      const len = encodeS2CGhostParkDeferred(this.txBuf, serverTick, retryAfterTicks);
      sock.sendBinary(this.txBuf.subarray(0, len));
    }
  }

  sendParkAck(slotIndex: number, serverTick: number, tx: number, ty: number): WsConnection | null {
    const sock = this.sessions.getSocketBySlot(slotIndex);
    if (sock !== null && sock.isOpen()) {
      const len = encodeS2CGhostParkAck(this.txBuf, serverTick, tx, ty);
      sock.sendBinary(this.txBuf.subarray(0, len));
    }
    return sock;
  }

  sendInventorySync(slotIndex: number): void {
    const sock = this.sessions.getSocketBySlot(slotIndex);
    if (sock === null || !sock.isOpen()) return;
    const entries = this.players.collectInventoryEntries(slotIndex);
    const len = encodeS2CInventorySync(this.txBuf, entries, entries.length);
    sock.sendBinary(this.txBuf.subarray(0, len));
  }

  sendSkillResult(
    casterSlot: number,
    status: number,
    slotId: number,
    skillId: number,
    casterId: number,
    targetId: number,
    tx: number,
    ty: number,
    readyAtTick: number,
  ): void {
    const sock = this.sessions.getSocketBySlot(casterSlot);
    if (sock === null || !sock.isOpen()) return;
    const len = encodeS2CSkillResult(this.txBuf, {
      status,
      slotId,
      skillId,
      casterId,
      targetId,
      tx,
      ty,
      readyAtTick,
    });
    sock.sendBinary(this.txBuf.subarray(0, len));
  }

  broadcastCombatEvent(
    srcId: number,
    dstId: number,
    skillId: number,
    hpDelta: number,
    newHp: number,
    flags: number,
  ): void {
    const len = encodeS2CCombatEvent(this.txBuf, { srcId, dstId, skillId, hpDelta, newHp, flags });
    const packet = this.txBuf.subarray(0, len);
    for (let slot = 0; slot < this.players.capacity; slot++) {
      if ((this.players.active[slot] ?? 0) === 1 && (this.players.state[slot] ?? 0) === SESSION_STATE.ACTIVE) {
        const sock = this.sessions.getSocketBySlot(slot);
        if (sock !== null && sock.isOpen()) {
          sock.sendBinary(packet);
        }
      }
    }
  }

  broadcastTelegraph(
    mapId: number,
    shape: number,
    color: number,
    srcTx: number,
    srcTy: number,
    dstTx: number,
    dstTy: number,
    radius: number,
    durationTicks: number,
    casterId: number,
  ): void {
    const packet = encodeS2CTelegraph({
      shape,
      color,
      srcTx,
      srcTy,
      dstTx,
      dstTy,
      radius,
      durationTicks,
      casterId,
    });
    this.broadcastToMap(mapId, packet);
  }

  broadcastChatEmote(mapId: number, entityId: number, emoteId: number, text: string): void {
    this.broadcastToMap(mapId, encodeS2CChatEmote(entityId, emoteId, text));
  }

  broadcastChestOpen(mapId: number, chestEntityId: number, itemId: number, rarity: number, qty: number): void {
    this.broadcastToMap(mapId, encodeS2CChestOpen(chestEntityId, itemId, rarity, qty));
  }

  sendCharacterProfile(slotIndex: number): void {
    const sock = this.sessions.getSocketBySlot(slotIndex);
    if (sock === null || !sock.isOpen()) return;
    sock.sendBinary(encodeS2CCharacterProfile(this.players.prog.buildProfilePacket(slotIndex)));
  }

  sendDungeonState(slotIndex: number, pkt: S2CDungeonStatePacket): void {
    const sock = this.sessions.getSocketBySlot(slotIndex);
    if (sock === null || !sock.isOpen()) return;
    sock.sendBinary(encodeS2CDungeonState(pkt));
  }

  broadcastDungeonState(pkt: S2CDungeonStatePacket): void {
    const bytes = encodeS2CDungeonState(pkt);
    for (let slot = 0; slot < this.players.capacity; slot++) {
      if ((this.players.active[slot] ?? 0) === 1 && (this.players.state[slot] ?? 0) === SESSION_STATE.ACTIVE) {
        const sock = this.sessions.getSocketBySlot(slot);
        if (sock !== null && sock.isOpen()) sock.sendBinary(bytes);
      }
    }
  }

  sendPartySync(slotIndex: number, pkt: S2CPartySyncPacket): void {
    const sock = this.sessions.getSocketBySlot(slotIndex);
    if (sock === null || !sock.isOpen()) return;
    sock.sendBinary(encodeS2CPartySync(pkt));
  }

  sendSocialEvent(slotIndex: number, pkt: S2CSocialEventPacket): void {
    const sock = this.sessions.getSocketBySlot(slotIndex);
    if (sock === null || !sock.isOpen()) return;
    sock.sendBinary(encodeS2CSocialEvent(pkt));
  }

  private broadcastToMap(mapId: number, packet: Uint8Array): void {
    for (let slot = 0; slot < this.players.capacity; slot++) {
      if (
        (this.players.active[slot] ?? 0) === 1 &&
        (this.players.state[slot] ?? 0) === SESSION_STATE.ACTIVE &&
        (this.players.prog.mapId[slot] ?? 0) === mapId
      ) {
        const sock = this.sessions.getSocketBySlot(slot);
        if (sock !== null && sock.isOpen()) {
          sock.sendBinary(packet);
        }
      }
    }
  }
}
