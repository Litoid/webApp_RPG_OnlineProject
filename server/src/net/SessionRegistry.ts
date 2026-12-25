import { MAX_ACTIVE_PLAYERS } from '@rpg/shared';
import type { WsConnection } from './Rfc6455Server.js';

export class SessionRegistry {
  private readonly uidToSlot: Map<string, number>;
  private readonly slotToUid: (string | null)[];
  private readonly slotToSocket: (WsConnection | null)[];
  private readonly socketIdToSlot: Map<number, number>;

  constructor(capacity: number = MAX_ACTIVE_PLAYERS) {
    this.uidToSlot = new Map<string, number>();
    this.slotToUid = new Array<string | null>(capacity).fill(null);
    this.slotToSocket = new Array<WsConnection | null>(capacity).fill(null);
    this.socketIdToSlot = new Map<number, number>();
  }

  getSlotByUid(uid: string): number {
    const slot = this.uidToSlot.get(uid);
    return slot === undefined ? -1 : slot;
  }

  getUidBySlot(slotIndex: number): string | null {
    return this.slotToUid[slotIndex] ?? null;
  }

  getSocketBySlot(slotIndex: number): WsConnection | null {
    return this.slotToSocket[slotIndex] ?? null;
  }

  getSlotBySocketId(socketId: number): number {
    const slot = this.socketIdToSlot.get(socketId);
    return slot === undefined ? -1 : slot;
  }

  bind(slotIndex: number, uid: string, socket: WsConnection): void {
    this.uidToSlot.set(uid, slotIndex);
    this.slotToUid[slotIndex] = uid;
    this.slotToSocket[slotIndex] = socket;
    this.socketIdToSlot.set(socket.id, slotIndex);
  }

  swapSocket(slotIndex: number, nextSocket: WsConnection): WsConnection | null {
    const oldSocket = this.slotToSocket[slotIndex] ?? null;
    if (oldSocket !== null) {
      this.socketIdToSlot.delete(oldSocket.id);
    }
    this.slotToSocket[slotIndex] = nextSocket;
    this.socketIdToSlot.set(nextSocket.id, slotIndex);
    return oldSocket;
  }

  unbindSlot(slotIndex: number): { uid: string | null; socket: WsConnection | null } {
    const uid = this.slotToUid[slotIndex] ?? null;
    const socket = this.slotToSocket[slotIndex] ?? null;
    if (uid !== null) {
      this.uidToSlot.delete(uid);
    }
    if (socket !== null) {
      this.socketIdToSlot.delete(socket.id);
    }
    this.slotToUid[slotIndex] = null;
    this.slotToSocket[slotIndex] = null;
    return { uid, socket };
  }

  unbindIfCurrentSocket(slotIndex: number, socketId: number): boolean {
    const current = this.slotToSocket[slotIndex] ?? null;
    if (current === null || current.id !== socketId) {
      this.socketIdToSlot.delete(socketId);
      return false;
    }
    this.unbindSlot(slotIndex);
    return true;
  }

  getConnectedCount(): number {
    return this.uidToSlot.size;
  }
}
