// made by alienGraphs | shared/src/protocol/Codecs.ts
import { createBinaryView, type BinaryView } from './BinaryView.js';
import { C2S_OP, PACKET_SIZE, S2C_OP } from './PacketIds.js';
import type {
  C2SAuthPacket,
  C2SGhostParkPacket,
  C2SMoveTargetPacket,
  C2SPickupDropPacket,
  C2SPingPacket,
  C2SRenewAuthPacket,
  C2SUseSkillPacket,
  EntityRecord,
  S2CRenewAckPacket,
  S2CWelcomePacket,
} from './PacketStructs.js';

export type {
  C2SAuthPacket,
  C2SGhostParkPacket,
  C2SMoveTargetPacket,
  C2SPickupDropPacket,
  C2SPingPacket,
  C2SRenewAuthPacket,
  C2SUseSkillPacket,
  EntityRecord,
  InventoryEntry,
  S2CCombatEventPacket,
  S2CGhostParkAckPacket,
  S2CGhostParkDeferredPacket,
  S2CInventorySyncPacket,
  S2CPongPacket,
  S2CRenewAckPacket,
  S2CSkillResultPacket,
  S2CSnapshotDeltaPacket,
  S2CSnapshotFullPacket,
  S2CVitalsSyncPacket,
  S2CWelcomePacket,
} from './PacketStructs.js';

export {
  decodeS2CCombatEvent,
  decodeS2CGhostParkAck,
  decodeS2CGhostParkDeferred,
  decodeS2CInventorySync,
  decodeS2CPong,
  decodeS2CSkillResult,
  decodeS2CSnapshotDelta,
  decodeS2CSnapshotFull,
  decodeS2CVitalsSync,
  encodeS2CCombatEvent,
  encodeS2CGhostParkAck,
  encodeS2CGhostParkDeferred,
  encodeS2CInventorySync,
  encodeS2CPong,
  encodeS2CSkillResult,
  encodeS2CSnapshotDelta,
  encodeS2CSnapshotFull,
  encodeS2CVitalsSync,
} from './S2CCodecs.js';

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder();

export function peekOpcode(bytes: Uint8Array): number {
  if (bytes.byteLength < 1) {
    return 0;
  }
  return bytes[0] ?? 0;
}

export function writeEntityRecord(
  view: BinaryView,
  offset: number,
  record: Readonly<EntityRecord>,
): number {
  view.setU16(offset, record.entityId);
  view.setU8(offset + 2, record.kind);
  view.setU8(offset + 3, record.archetypeOrItemId);
  view.setU8(offset + 4, record.tx);
  view.setU8(offset + 5, record.ty);
  view.setU8(offset + 6, record.facingAndFlags);
  view.setU8(offset + 7, record.animState);
  view.setU16(offset + 8, record.hpOrQty);
  view.setU16(offset + 10, record.maxHpOrLockTicks);
  return PACKET_SIZE.ENTITY_RECORD_BYTES;
}

export function readEntityRecord(view: BinaryView, offset: number): EntityRecord {
  return {
    entityId: view.getU16(offset),
    kind: view.getU8(offset + 2),
    archetypeOrItemId: view.getU8(offset + 3),
    tx: view.getU8(offset + 4),
    ty: view.getU8(offset + 5),
    facingAndFlags: view.getU8(offset + 6),
    animState: view.getU8(offset + 7),
    hpOrQty: view.getU16(offset + 8),
    maxHpOrLockTicks: view.getU16(offset + 10),
  };
}

export function encodeC2SAuth(out: Uint8Array, flags: number, idToken: string): number {
  const tokenBytes = utf8Encoder.encode(idToken);
  const total = PACKET_SIZE.C2S_AUTH_HEADER_BYTES + tokenBytes.byteLength;
  const view = createBinaryView(out);
  view.setU8(0, C2S_OP.AUTH);
  view.setU8(1, flags);
  view.setU16(2, tokenBytes.byteLength);
  view.setBytes(4, tokenBytes);
  return total;
}

export function decodeC2SAuth(bytes: Uint8Array): C2SAuthPacket | null {
  if (bytes.byteLength < PACKET_SIZE.C2S_AUTH_HEADER_BYTES) {
    return null;
  }
  const view = createBinaryView(bytes);
  if (view.getU8(0) !== C2S_OP.AUTH) {
    return null;
  }
  const flags = view.getU8(1);
  const tokenLen = view.getU16(2);
  if (view.byteLength < PACKET_SIZE.C2S_AUTH_HEADER_BYTES + tokenLen) {
    return null;
  }
  const idToken = utf8Decoder.decode(
    view.subarray(
      PACKET_SIZE.C2S_AUTH_HEADER_BYTES,
      PACKET_SIZE.C2S_AUTH_HEADER_BYTES + tokenLen,
    ),
  );
  return { flags, idToken };
}

export function encodeC2SRenewAuth(
  out: Uint8Array,
  handoverNonce: number,
  idToken: string,
  reserved = 0,
): number {
  const tokenBytes = utf8Encoder.encode(idToken);
  const total = PACKET_SIZE.C2S_RENEW_AUTH_HEADER_BYTES + tokenBytes.byteLength;
  const view = createBinaryView(out);
  view.setU8(0, C2S_OP.RENEW_AUTH);
  view.setU8(1, reserved);
  view.setU32(2, handoverNonce);
  view.setU16(6, tokenBytes.byteLength);
  view.setBytes(8, tokenBytes);
  return total;
}

export function decodeC2SRenewAuth(bytes: Uint8Array): C2SRenewAuthPacket | null {
  if (bytes.byteLength < PACKET_SIZE.C2S_RENEW_AUTH_HEADER_BYTES) {
    return null;
  }
  const view = createBinaryView(bytes);
  if (view.getU8(0) !== C2S_OP.RENEW_AUTH) {
    return null;
  }
  const reserved = view.getU8(1);
  const handoverNonce = view.getU32(2);
  const tokenLen = view.getU16(6);
  if (view.byteLength < PACKET_SIZE.C2S_RENEW_AUTH_HEADER_BYTES + tokenLen) {
    return null;
  }
  const idToken = utf8Decoder.decode(
    view.subarray(
      PACKET_SIZE.C2S_RENEW_AUTH_HEADER_BYTES,
      PACKET_SIZE.C2S_RENEW_AUTH_HEADER_BYTES + tokenLen,
    ),
  );
  return { reserved, handoverNonce, idToken };
}

export function encodeC2SMoveTarget(
  out: Uint8Array,
  tx: number,
  ty: number,
  clientSeq: number,
): number {
  const view = createBinaryView(out);
  view.setU8(0, C2S_OP.MOVE_TARGET);
  view.setU8(1, tx);
  view.setU8(2, ty);
  view.setU16(3, clientSeq);
  return PACKET_SIZE.C2S_MOVE_TARGET_BYTES;
}

export function decodeC2SMoveTarget(bytes: Uint8Array): C2SMoveTargetPacket | null {
  if (bytes.byteLength < PACKET_SIZE.C2S_MOVE_TARGET_BYTES) {
    return null;
  }
  const view = createBinaryView(bytes);
  if (view.getU8(0) !== C2S_OP.MOVE_TARGET) {
    return null;
  }
  return { tx: view.getU8(1), ty: view.getU8(2), clientSeq: view.getU16(3) };
}

export function encodeC2SUseSkill(
  out: Uint8Array,
  slotId: number,
  skillId: number,
  targetEntityId: number,
  tx: number,
  ty: number,
  seq: number,
): number {
  const view = createBinaryView(out);
  view.setU8(0, C2S_OP.USE_SKILL);
  view.setU8(1, slotId);
  view.setU8(2, skillId);
  view.setU16(3, targetEntityId);
  view.setU8(5, tx);
  view.setU8(6, ty);
  view.setU8(7, seq);
  return PACKET_SIZE.C2S_USE_SKILL_BYTES;
}

export function decodeC2SUseSkill(bytes: Uint8Array): C2SUseSkillPacket | null {
  if (bytes.byteLength < PACKET_SIZE.C2S_USE_SKILL_BYTES) {
    return null;
  }
  const view = createBinaryView(bytes);
  if (view.getU8(0) !== C2S_OP.USE_SKILL) {
    return null;
  }
  return {
    slotId: view.getU8(1),
    skillId: view.getU8(2),
    targetEntityId: view.getU16(3),
    tx: view.getU8(5),
    ty: view.getU8(6),
    seq: view.getU8(7),
  };
}

export function encodeC2SPickupDrop(out: Uint8Array, dropEntityId: number): number {
  const view = createBinaryView(out);
  view.setU8(0, C2S_OP.PICKUP_DROP);
  view.setU16(1, dropEntityId);
  return PACKET_SIZE.C2S_PICKUP_DROP_BYTES;
}

export function decodeC2SPickupDrop(bytes: Uint8Array): C2SPickupDropPacket | null {
  if (bytes.byteLength < PACKET_SIZE.C2S_PICKUP_DROP_BYTES) {
    return null;
  }
  const view = createBinaryView(bytes);
  if (view.getU8(0) !== C2S_OP.PICKUP_DROP) {
    return null;
  }
  return { dropEntityId: view.getU16(1) };
}

export function encodeC2SGhostPark(out: Uint8Array, lastSeenServerTick: number): number {
  const view = createBinaryView(out);
  view.setU8(0, C2S_OP.GHOST_PARK);
  view.setU32(1, lastSeenServerTick);
  return PACKET_SIZE.C2S_GHOST_PARK_BYTES;
}

export function decodeC2SGhostPark(bytes: Uint8Array): C2SGhostParkPacket | null {
  if (bytes.byteLength < PACKET_SIZE.C2S_GHOST_PARK_BYTES) {
    return null;
  }
  const view = createBinaryView(bytes);
  if (view.getU8(0) !== C2S_OP.GHOST_PARK) {
    return null;
  }
  return { lastSeenServerTick: view.getU32(1) };
}

export function encodeC2SPing(out: Uint8Array, clientTimeLowMs: number): number {
  const view = createBinaryView(out);
  view.setU8(0, C2S_OP.PING);
  view.setU32(1, clientTimeLowMs);
  return PACKET_SIZE.C2S_PING_BYTES;
}

export function decodeC2SPing(bytes: Uint8Array): C2SPingPacket | null {
  if (bytes.byteLength < PACKET_SIZE.C2S_PING_BYTES) {
    return null;
  }
  const view = createBinaryView(bytes);
  if (view.getU8(0) !== C2S_OP.PING) {
    return null;
  }
  return { clientTimeLowMs: view.getU32(1) };
}

export function encodeC2SRespawn(buf: Uint8Array): number {
  buf[0] = C2S_OP.RESPAWN;
  return PACKET_SIZE.C2S_RESPAWN;
}

export function decodeC2SRespawn(bytes: Uint8Array): boolean {
  if (bytes.byteLength < PACKET_SIZE.C2S_RESPAWN) {
    return false;
  }
  return bytes[0] === C2S_OP.RESPAWN;
}

export function encodeS2CWelcome(out: Uint8Array, pkt: Readonly<S2CWelcomePacket>): number {
  const view = createBinaryView(out);
  view.setU8(0, S2C_OP.WELCOME);
  view.setU16(1, pkt.selfId);
  view.setU32(3, pkt.tick);
  view.setU32(7, pkt.handoverNonce);
  view.setU8(11, pkt.tx);
  view.setU8(12, pkt.ty);
  view.setU16(13, pkt.hp);
  view.setU16(15, pkt.maxHp);
  view.setU16(17, pkt.sp);
  view.setU16(19, pkt.maxSp);
  view.setU16(21, pkt.graceTicks);
  view.setU8(23, pkt.slotMask);
  return PACKET_SIZE.S2C_WELCOME_BYTES;
}

export function decodeS2CWelcome(bytes: Uint8Array): S2CWelcomePacket | null {
  if (bytes.byteLength < PACKET_SIZE.S2C_WELCOME_BYTES) {
    return null;
  }
  const view = createBinaryView(bytes);
  if (view.getU8(0) !== S2C_OP.WELCOME) {
    return null;
  }
  return {
    selfId: view.getU16(1),
    tick: view.getU32(3),
    handoverNonce: view.getU32(7),
    tx: view.getU8(11),
    ty: view.getU8(12),
    hp: view.getU16(13),
    maxHp: view.getU16(15),
    sp: view.getU16(17),
    maxSp: view.getU16(19),
    graceTicks: view.getU16(21),
    slotMask: view.getU8(23),
  };
}

export function encodeS2CRenewAck(
  out: Uint8Array,
  tick: number,
  nextHandoverNonce: number,
): number {
  const view = createBinaryView(out);
  view.setU8(0, S2C_OP.RENEW_ACK);
  view.setU32(1, tick);
  view.setU32(5, nextHandoverNonce);
  return PACKET_SIZE.S2C_RENEW_ACK_BYTES;
}

export function decodeS2CRenewAck(bytes: Uint8Array): S2CRenewAckPacket | null {
  if (bytes.byteLength < PACKET_SIZE.S2C_RENEW_ACK_BYTES) {
    return null;
  }
  const view = createBinaryView(bytes);
  if (view.getU8(0) !== S2C_OP.RENEW_ACK) {
    return null;
  }
  return { tick: view.getU32(1), nextHandoverNonce: view.getU32(5) };
}
