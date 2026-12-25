// made by alienGraphs | shared/src/protocol/S2CCodecs.ts
import { createBinaryView } from './BinaryView.js';
import { PACKET_SIZE, S2C_OP } from './PacketIds.js';
import { readEntityRecord, writeEntityRecord } from './Codecs.js';
import type {
  EntityRecord,
  InventoryEntry,
  S2CCombatEventPacket,
  S2CGhostParkAckPacket,
  S2CGhostParkDeferredPacket,
  S2CInventorySyncPacket,
  S2CPongPacket,
  S2CSkillResultPacket,
  S2CSnapshotDeltaPacket,
  S2CSnapshotFullPacket,
  S2CVitalsSyncPacket,
} from './PacketStructs.js';

export function encodeS2CSnapshotFull(
  out: Uint8Array,
  tick: number,
  entities: readonly EntityRecord[],
  count: number = entities.length,
): number {
  const view = createBinaryView(out);
  view.setU8(0, S2C_OP.SNAPSHOT_FULL);
  view.setU32(1, tick);
  view.setU16(5, count);
  let offset = PACKET_SIZE.S2C_SNAPSHOT_FULL_HEADER_BYTES;
  for (let i = 0; i < count; i++) {
    const rec = entities[i];
    if (rec !== undefined) {
      offset += writeEntityRecord(view, offset, rec);
    }
  }
  return offset;
}

export function decodeS2CSnapshotFull(bytes: Uint8Array): S2CSnapshotFullPacket | null {
  if (bytes.byteLength < PACKET_SIZE.S2C_SNAPSHOT_FULL_HEADER_BYTES) {
    return null;
  }
  const view = createBinaryView(bytes);
  if (view.getU8(0) !== S2C_OP.SNAPSHOT_FULL) {
    return null;
  }
  const tick = view.getU32(1);
  const count = view.getU16(5);
  const required =
    PACKET_SIZE.S2C_SNAPSHOT_FULL_HEADER_BYTES + count * PACKET_SIZE.ENTITY_RECORD_BYTES;
  if (view.byteLength < required) {
    return null;
  }
  const entities: EntityRecord[] = new Array<EntityRecord>(count);
  let offset = PACKET_SIZE.S2C_SNAPSHOT_FULL_HEADER_BYTES;
  for (let i = 0; i < count; i++) {
    entities[i] = readEntityRecord(view, offset);
    offset += PACKET_SIZE.ENTITY_RECORD_BYTES;
  }
  return { tick, entities };
}

export function encodeS2CSnapshotDelta(
  out: Uint8Array,
  tick: number,
  upserts: readonly EntityRecord[],
  removes: readonly number[],
  upsertCount: number = upserts.length,
  removeCount: number = removes.length,
): number {
  const view = createBinaryView(out);
  view.setU8(0, S2C_OP.SNAPSHOT_DELTA);
  view.setU32(1, tick);
  view.setU16(5, upsertCount);
  view.setU16(7, removeCount);
  let offset = PACKET_SIZE.S2C_SNAPSHOT_DELTA_HEADER_BYTES;
  for (let i = 0; i < upsertCount; i++) {
    const rec = upserts[i];
    if (rec !== undefined) {
      offset += writeEntityRecord(view, offset, rec);
    }
  }
  for (let i = 0; i < removeCount; i++) {
    const id = removes[i] ?? 0;
    view.setU16(offset, id);
    offset += 2;
  }
  return offset;
}

export function decodeS2CSnapshotDelta(bytes: Uint8Array): S2CSnapshotDeltaPacket | null {
  if (bytes.byteLength < PACKET_SIZE.S2C_SNAPSHOT_DELTA_HEADER_BYTES) {
    return null;
  }
  const view = createBinaryView(bytes);
  if (view.getU8(0) !== S2C_OP.SNAPSHOT_DELTA) {
    return null;
  }
  const tick = view.getU32(1);
  const upsertCount = view.getU16(5);
  const removeCount = view.getU16(7);
  const required =
    PACKET_SIZE.S2C_SNAPSHOT_DELTA_HEADER_BYTES +
    upsertCount * PACKET_SIZE.ENTITY_RECORD_BYTES +
    removeCount * 2;
  if (view.byteLength < required) {
    return null;
  }
  const upserts: EntityRecord[] = new Array<EntityRecord>(upsertCount);
  let offset = PACKET_SIZE.S2C_SNAPSHOT_DELTA_HEADER_BYTES;
  for (let i = 0; i < upsertCount; i++) {
    upserts[i] = readEntityRecord(view, offset);
    offset += PACKET_SIZE.ENTITY_RECORD_BYTES;
  }
  const removes: number[] = new Array<number>(removeCount);
  for (let i = 0; i < removeCount; i++) {
    removes[i] = view.getU16(offset);
    offset += 2;
  }
  return { tick, upserts, removes };
}

export function encodeS2CSkillResult(
  out: Uint8Array,
  pkt: Readonly<S2CSkillResultPacket>,
): number {
  const view = createBinaryView(out);
  view.setU8(0, S2C_OP.SKILL_RESULT);
  view.setU8(1, pkt.status);
  view.setU8(2, pkt.slotId);
  view.setU8(3, pkt.skillId);
  view.setU16(4, pkt.casterId);
  view.setU16(6, pkt.targetId);
  view.setU8(8, pkt.tx);
  view.setU8(9, pkt.ty);
  view.setU32(10, pkt.readyAtTick);
  return PACKET_SIZE.S2C_SKILL_RESULT_BYTES;
}

export function decodeS2CSkillResult(bytes: Uint8Array): S2CSkillResultPacket | null {
  if (bytes.byteLength < PACKET_SIZE.S2C_SKILL_RESULT_BYTES) {
    return null;
  }
  const view = createBinaryView(bytes);
  if (view.getU8(0) !== S2C_OP.SKILL_RESULT) {
    return null;
  }
  return {
    status: view.getU8(1),
    slotId: view.getU8(2),
    skillId: view.getU8(3),
    casterId: view.getU16(4),
    targetId: view.getU16(6),
    tx: view.getU8(8),
    ty: view.getU8(9),
    readyAtTick: view.getU32(10),
  };
}

export function encodeS2CCombatEvent(
  out: Uint8Array,
  pkt: Readonly<S2CCombatEventPacket>,
): number {
  const view = createBinaryView(out);
  view.setU8(0, S2C_OP.COMBAT_EVENT);
  view.setU16(1, pkt.srcId);
  view.setU16(3, pkt.dstId);
  view.setU8(5, pkt.skillId);
  view.setI16(6, pkt.hpDelta);
  view.setU16(8, pkt.newHp);
  view.setU16(10, pkt.flags);
  return PACKET_SIZE.S2C_COMBAT_EVENT_BYTES;
}

export function decodeS2CCombatEvent(bytes: Uint8Array): S2CCombatEventPacket | null {
  if (bytes.byteLength < PACKET_SIZE.S2C_COMBAT_EVENT_BYTES) {
    return null;
  }
  const view = createBinaryView(bytes);
  if (view.getU8(0) !== S2C_OP.COMBAT_EVENT) {
    return null;
  }
  return {
    srcId: view.getU16(1),
    dstId: view.getU16(3),
    skillId: view.getU8(5),
    hpDelta: view.getI16(6),
    newHp: view.getU16(8),
    flags: view.getU16(10),
  };
}

export function encodeS2CInventorySync(
  out: Uint8Array,
  entries: readonly InventoryEntry[],
  count: number = entries.length,
): number {
  const view = createBinaryView(out);
  view.setU8(0, S2C_OP.INVENTORY_SYNC);
  view.setU16(1, count);
  let offset = PACKET_SIZE.S2C_INVENTORY_SYNC_HEADER_BYTES;
  for (let i = 0; i < count; i++) {
    const entry = entries[i];
    if (entry !== undefined) {
      view.setU8(offset, entry.invSlot);
      view.setU8(offset + 1, entry.itemId);
      view.setU16(offset + 2, entry.qty);
    }
    offset += PACKET_SIZE.INVENTORY_ENTRY_BYTES;
  }
  return offset;
}

export function decodeS2CInventorySync(bytes: Uint8Array): S2CInventorySyncPacket | null {
  if (bytes.byteLength < PACKET_SIZE.S2C_INVENTORY_SYNC_HEADER_BYTES) {
    return null;
  }
  const view = createBinaryView(bytes);
  if (view.getU8(0) !== S2C_OP.INVENTORY_SYNC) {
    return null;
  }
  const count = view.getU16(1);
  const required =
    PACKET_SIZE.S2C_INVENTORY_SYNC_HEADER_BYTES + count * PACKET_SIZE.INVENTORY_ENTRY_BYTES;
  if (view.byteLength < required) {
    return null;
  }
  const entries: InventoryEntry[] = new Array<InventoryEntry>(count);
  let offset = PACKET_SIZE.S2C_INVENTORY_SYNC_HEADER_BYTES;
  for (let i = 0; i < count; i++) {
    entries[i] = {
      invSlot: view.getU8(offset),
      itemId: view.getU8(offset + 1),
      qty: view.getU16(offset + 2),
    };
    offset += PACKET_SIZE.INVENTORY_ENTRY_BYTES;
  }
  return { entries };
}

export function encodeS2CGhostParkDeferred(
  out: Uint8Array,
  tick: number,
  retryAfterTicks: number,
): number {
  const view = createBinaryView(out);
  view.setU8(0, S2C_OP.GHOST_PARK_DEFERRED);
  view.setU32(1, tick);
  view.setU16(5, retryAfterTicks);
  return PACKET_SIZE.S2C_GHOST_PARK_DEFERRED_BYTES;
}

export function decodeS2CGhostParkDeferred(
  bytes: Uint8Array,
): S2CGhostParkDeferredPacket | null {
  if (bytes.byteLength < PACKET_SIZE.S2C_GHOST_PARK_DEFERRED_BYTES) {
    return null;
  }
  const view = createBinaryView(bytes);
  if (view.getU8(0) !== S2C_OP.GHOST_PARK_DEFERRED) {
    return null;
  }
  return { tick: view.getU32(1), retryAfterTicks: view.getU16(5) };
}

export function encodeS2CGhostParkAck(
  out: Uint8Array,
  savedTick: number,
  savedTx: number,
  savedTy: number,
): number {
  const view = createBinaryView(out);
  view.setU8(0, S2C_OP.GHOST_PARK_ACK);
  view.setU32(1, savedTick);
  view.setU8(5, savedTx);
  view.setU8(6, savedTy);
  return PACKET_SIZE.S2C_GHOST_PARK_ACK_BYTES;
}

export function decodeS2CGhostParkAck(bytes: Uint8Array): S2CGhostParkAckPacket | null {
  if (bytes.byteLength < PACKET_SIZE.S2C_GHOST_PARK_ACK_BYTES) {
    return null;
  }
  const view = createBinaryView(bytes);
  if (view.getU8(0) !== S2C_OP.GHOST_PARK_ACK) {
    return null;
  }
  return {
    savedTick: view.getU32(1),
    savedTx: view.getU8(5),
    savedTy: view.getU8(6),
  };
}

export function encodeS2CPong(
  out: Uint8Array,
  clientTimeLowMs: number,
  serverTick: number,
): number {
  const view = createBinaryView(out);
  view.setU8(0, S2C_OP.PONG);
  view.setU32(1, clientTimeLowMs);
  view.setU32(5, serverTick);
  return PACKET_SIZE.S2C_PONG_BYTES;
}

export function decodeS2CPong(bytes: Uint8Array): S2CPongPacket | null {
  if (bytes.byteLength < PACKET_SIZE.S2C_PONG_BYTES) {
    return null;
  }
  const view = createBinaryView(bytes);
  if (view.getU8(0) !== S2C_OP.PONG) {
    return null;
  }
  return { clientTimeLowMs: view.getU32(1), serverTick: view.getU32(5) };
}

export function encodeS2CVitalsSync(
  buf: Uint8Array,
  pkt: Readonly<S2CVitalsSyncPacket>,
): number {
  const view = createBinaryView(buf);
  view.setU8(0, S2C_OP.VITALS_SYNC);
  view.setU16(1, pkt.hp);
  view.setU16(3, pkt.maxHp);
  view.setU16(5, pkt.sp);
  view.setU16(7, pkt.maxSp);
  view.setU16(9, pkt.level);
  view.setU32(11, pkt.exp);
  return PACKET_SIZE.S2C_VITALS_SYNC;
}

export function decodeS2CVitalsSync(bytes: Uint8Array): S2CVitalsSyncPacket | null {
  if (bytes.byteLength < PACKET_SIZE.S2C_VITALS_SYNC) {
    return null;
  }
  const view = createBinaryView(bytes);
  if (view.getU8(0) !== S2C_OP.VITALS_SYNC) {
    return null;
  }
  return {
    hp: view.getU16(1),
    maxHp: view.getU16(3),
    sp: view.getU16(5),
    maxSp: view.getU16(7),
    level: view.getU16(9),
    exp: view.getU32(11),
  };
}
