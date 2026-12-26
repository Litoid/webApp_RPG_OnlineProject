// made by alienGraphs | shared/src/protocol/Phase4Codecs.ts
import { createBinaryView } from './BinaryView.js';
import { C2S_OP, PACKET_SIZE, S2C_OP } from './PacketIds.js';
import type {
  C2SCreateCharacterPacket,
  C2SPartyOpPacket,
  C2SSetDifficultyPacket,
  C2SSetMoveModePacket,
  C2SSocialOpPacket,
  PartyMemberEntry,
  S2CCharacterProfilePacket,
  S2CDungeonStatePacket,
  S2CPartySyncPacket,
  S2CSocialEventPacket,
} from './PacketStructs.js';

const MAX_NAME_BYTES = 24;
const MAX_SOCIAL_TEXT_BYTES = 80;
const MAX_PARTY_MEMBERS = 4;
const PARTY_MEMBER_HEADER_BYTES = 10;
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// ===== PHASE 4 C2S CODECS =====
export function encodeC2SCreateCharacter(pkt: C2SCreateCharacterPacket): Uint8Array {
  const raw = textEncoder.encode(pkt.name);
  const nameLen = raw.byteLength > MAX_NAME_BYTES ? MAX_NAME_BYTES : raw.byteLength;
  const buf = new Uint8Array(PACKET_SIZE.C2S_CREATE_CHARACTER_HEADER_BYTES + nameLen);
  const v = createBinaryView(buf);
  const hairAndGender = ((pkt.gender ? 1 : 0) << 4) | (pkt.hairStyle & 0x0f);
  v.setU8(0, C2S_OP.CREATE_CHARACTER);
  v.setU8(1, pkt.classId);
  v.setU8(2, hairAndGender);
  v.setU8(3, pkt.hairColor);
  v.setU8(4, pkt.outfitPalette);
  v.setU8(5, nameLen);
  if (nameLen > 0) {
    v.setBytes(PACKET_SIZE.C2S_CREATE_CHARACTER_HEADER_BYTES, raw.subarray(0, nameLen));
  }
  return buf;
}

export function decodeC2SCreateCharacter(bytes: Uint8Array): C2SCreateCharacterPacket | null {
  if (
    bytes.byteLength < PACKET_SIZE.C2S_CREATE_CHARACTER_HEADER_BYTES ||
    bytes[0] !== C2S_OP.CREATE_CHARACTER
  ) {
    return null;
  }
  const v = createBinaryView(bytes);
  const nameLen = v.getU8(5);
  if (
    nameLen > MAX_NAME_BYTES ||
    bytes.byteLength !== PACKET_SIZE.C2S_CREATE_CHARACTER_HEADER_BYTES + nameLen
  ) {
    return null;
  }
  const name =
    nameLen > 0
      ? textDecoder.decode(v.subarray(PACKET_SIZE.C2S_CREATE_CHARACTER_HEADER_BYTES))
      : '';
  const rawHair = v.getU8(2);
  return {
    classId: v.getU8(1),
    hairStyle: rawHair & 0x0f,
    gender: (rawHair >> 4) & 1,
    hairColor: v.getU8(3),
    outfitPalette: v.getU8(4),
    name,
  };
}

export function encodeC2SSetDifficulty(difficulty: number): Uint8Array {
  const buf = new Uint8Array(PACKET_SIZE.C2S_SET_DIFFICULTY_BYTES);
  const v = createBinaryView(buf);
  v.setU8(0, C2S_OP.SET_DIFFICULTY);
  v.setU8(1, difficulty);
  return buf;
}

export function decodeC2SSetDifficulty(bytes: Uint8Array): C2SSetDifficultyPacket | null {
  if (
    bytes.byteLength !== PACKET_SIZE.C2S_SET_DIFFICULTY_BYTES ||
    bytes[0] !== C2S_OP.SET_DIFFICULTY
  ) {
    return null;
  }
  const v = createBinaryView(bytes);
  return { difficulty: v.getU8(1) };
}

export function encodeC2SSetMoveMode(running: number): Uint8Array {
  const buf = new Uint8Array(PACKET_SIZE.C2S_SET_MOVE_MODE_BYTES);
  const v = createBinaryView(buf);
  v.setU8(0, C2S_OP.SET_MOVE_MODE);
  v.setU8(1, running ? 1 : 0);
  return buf;
}

export function decodeC2SSetMoveMode(bytes: Uint8Array): C2SSetMoveModePacket | null {
  if (
    bytes.byteLength !== PACKET_SIZE.C2S_SET_MOVE_MODE_BYTES ||
    bytes[0] !== C2S_OP.SET_MOVE_MODE
  ) {
    return null;
  }
  const v = createBinaryView(bytes);
  return { running: v.getU8(1) ? 1 : 0 };
}

export function encodeC2SPartyOp(subOp: number, targetEntityId: number): Uint8Array {
  const buf = new Uint8Array(PACKET_SIZE.C2S_PARTY_OP_BYTES);
  const v = createBinaryView(buf);
  v.setU8(0, C2S_OP.PARTY_OP);
  v.setU8(1, subOp);
  v.setU16(2, targetEntityId);
  return buf;
}

export function decodeC2SPartyOp(bytes: Uint8Array): C2SPartyOpPacket | null {
  if (bytes.byteLength !== PACKET_SIZE.C2S_PARTY_OP_BYTES || bytes[0] !== C2S_OP.PARTY_OP) {
    return null;
  }
  const v = createBinaryView(bytes);
  return {
    subOp: v.getU8(1),
    targetEntityId: v.getU16(2),
  };
}

export function encodeC2SSocialOp(pkt: C2SSocialOpPacket): Uint8Array {
  const raw = textEncoder.encode(pkt.text);
  const textLen = raw.byteLength > MAX_SOCIAL_TEXT_BYTES ? MAX_SOCIAL_TEXT_BYTES : raw.byteLength;
  const buf = new Uint8Array(PACKET_SIZE.C2S_SOCIAL_OP_HEADER_BYTES + textLen);
  const v = createBinaryView(buf);
  v.setU8(0, C2S_OP.SOCIAL_OP);
  v.setU8(1, pkt.subOp);
  v.setU16(2, pkt.targetEntityId);
  v.setU8(4, textLen);
  if (textLen > 0) {
    v.setBytes(PACKET_SIZE.C2S_SOCIAL_OP_HEADER_BYTES, raw.subarray(0, textLen));
  }
  return buf;
}

export function decodeC2SSocialOp(bytes: Uint8Array): C2SSocialOpPacket | null {
  if (
    bytes.byteLength < PACKET_SIZE.C2S_SOCIAL_OP_HEADER_BYTES ||
    bytes[0] !== C2S_OP.SOCIAL_OP
  ) {
    return null;
  }
  const v = createBinaryView(bytes);
  const textLen = v.getU8(4);
  if (
    textLen > MAX_SOCIAL_TEXT_BYTES ||
    bytes.byteLength !== PACKET_SIZE.C2S_SOCIAL_OP_HEADER_BYTES + textLen
  ) {
    return null;
  }
  const text =
    textLen > 0
      ? textDecoder.decode(v.subarray(PACKET_SIZE.C2S_SOCIAL_OP_HEADER_BYTES))
      : '';
  return {
    subOp: v.getU8(1),
    targetEntityId: v.getU16(2),
    text,
  };
}

// ===== PHASE 4 S2C CODECS =====
export function encodeS2CCharacterProfile(pkt: S2CCharacterProfilePacket): Uint8Array {
  const raw = textEncoder.encode(pkt.name);
  const nameLen = raw.byteLength > MAX_NAME_BYTES ? MAX_NAME_BYTES : raw.byteLength;
  const buf = new Uint8Array(PACKET_SIZE.S2C_CHARACTER_PROFILE_HEADER_BYTES + nameLen);
  const v = createBinaryView(buf);
  const hairAndGender = ((pkt.gender ? 1 : 0) << 4) | (pkt.hairStyle & 0x0f);
  v.setU8(0, S2C_OP.CHARACTER_PROFILE);
  v.setU8(1, pkt.created ? 1 : 0);
  v.setU8(2, pkt.classId);
  v.setU8(3, hairAndGender);
  v.setU8(4, pkt.hairColor);
  v.setU8(5, pkt.outfitPalette);
  v.setU8(6, pkt.difficulty);
  v.setU8(7, nameLen);
  if (nameLen > 0) {
    v.setBytes(PACKET_SIZE.S2C_CHARACTER_PROFILE_HEADER_BYTES, raw.subarray(0, nameLen));
  }
  return buf;
}

export function decodeS2CCharacterProfile(bytes: Uint8Array): S2CCharacterProfilePacket | null {
  if (
    bytes.byteLength < PACKET_SIZE.S2C_CHARACTER_PROFILE_HEADER_BYTES ||
    bytes[0] !== S2C_OP.CHARACTER_PROFILE
  ) {
    return null;
  }
  const v = createBinaryView(bytes);
  const nameLen = v.getU8(7);
  if (
    nameLen > MAX_NAME_BYTES ||
    bytes.byteLength !== PACKET_SIZE.S2C_CHARACTER_PROFILE_HEADER_BYTES + nameLen
  ) {
    return null;
  }
  const name =
    nameLen > 0
      ? textDecoder.decode(v.subarray(PACKET_SIZE.S2C_CHARACTER_PROFILE_HEADER_BYTES))
      : '';
  const rawHair = v.getU8(3);
  return {
    created: v.getU8(1),
    classId: v.getU8(2),
    hairStyle: rawHair & 0x0f,
    gender: (rawHair >> 4) & 1,
    hairColor: v.getU8(4),
    outfitPalette: v.getU8(5),
    difficulty: v.getU8(6),
    name,
  };
}

export function encodeS2CDungeonState(pkt: S2CDungeonStatePacket): Uint8Array {
  const buf = new Uint8Array(PACKET_SIZE.S2C_DUNGEON_STATE_BYTES);
  const v = createBinaryView(buf);
  v.setU8(0, S2C_OP.DUNGEON_STATE);
  v.setU8(1, pkt.mapId);
  v.setU8(2, pkt.difficulty);
  v.setU8(3, pkt.roomIndex);
  v.setU8(4, pkt.unlockedDoorMask);
  v.setU8(5, pkt.enemiesRemaining);
  v.setU8(6, pkt.bossesDefeated);
  v.setU8(7, pkt.flags);
  return buf;
}

export function decodeS2CDungeonState(bytes: Uint8Array): S2CDungeonStatePacket | null {
  if (
    bytes.byteLength !== PACKET_SIZE.S2C_DUNGEON_STATE_BYTES ||
    bytes[0] !== S2C_OP.DUNGEON_STATE
  ) {
    return null;
  }
  const v = createBinaryView(bytes);
  return {
    mapId: v.getU8(1),
    difficulty: v.getU8(2),
    roomIndex: v.getU8(3),
    unlockedDoorMask: v.getU8(4),
    enemiesRemaining: v.getU8(5),
    bossesDefeated: v.getU8(6),
    flags: v.getU8(7),
  };
}

export function encodeS2CPartySync(pkt: S2CPartySyncPacket): Uint8Array {
  const count =
    pkt.members.length > MAX_PARTY_MEMBERS ? MAX_PARTY_MEMBERS : pkt.members.length;
  const encodedNames: Uint8Array[] = new Array(count);
  let totalBytes = PACKET_SIZE.S2C_PARTY_SYNC_HEADER_BYTES;
  for (let i = 0; i < count; i++) {
    const raw = textEncoder.encode(pkt.members[i]!.name);
    const clipped = raw.byteLength > MAX_NAME_BYTES ? raw.subarray(0, MAX_NAME_BYTES) : raw;
    encodedNames[i] = clipped;
    totalBytes += PARTY_MEMBER_HEADER_BYTES + clipped.byteLength;
  }
  const buf = new Uint8Array(totalBytes);
  const v = createBinaryView(buf);
  v.setU8(0, S2C_OP.PARTY_SYNC);
  v.setU32(1, pkt.partyId);
  v.setU16(5, pkt.leaderEntityId);
  v.setU8(7, count);
  let cursor = PACKET_SIZE.S2C_PARTY_SYNC_HEADER_BYTES;
  for (let i = 0; i < count; i++) {
    const m = pkt.members[i]!;
    const nameBytes = encodedNames[i]!;
    v.setU16(cursor, m.entityId);
    v.setU8(cursor + 2, m.classId);
    v.setU8(cursor + 3, m.level);
    v.setU16(cursor + 4, m.hp);
    v.setU16(cursor + 6, m.maxHp);
    v.setU8(cursor + 8, m.mapId);
    v.setU8(cursor + 9, nameBytes.byteLength);
    cursor += PARTY_MEMBER_HEADER_BYTES;
    if (nameBytes.byteLength > 0) {
      v.setBytes(cursor, nameBytes);
      cursor += nameBytes.byteLength;
    }
  }
  return buf;
}

export function decodeS2CPartySync(bytes: Uint8Array): S2CPartySyncPacket | null {
  if (
    bytes.byteLength < PACKET_SIZE.S2C_PARTY_SYNC_HEADER_BYTES ||
    bytes[0] !== S2C_OP.PARTY_SYNC
  ) {
    return null;
  }
  const v = createBinaryView(bytes);
  const partyId = v.getU32(1);
  const leaderEntityId = v.getU16(5);
  const count = v.getU8(7);
  if (count > MAX_PARTY_MEMBERS) {
    return null;
  }
  const members: PartyMemberEntry[] = new Array(count);
  let cursor = PACKET_SIZE.S2C_PARTY_SYNC_HEADER_BYTES;
  for (let i = 0; i < count; i++) {
    if (cursor + PARTY_MEMBER_HEADER_BYTES > bytes.byteLength) {
      return null;
    }
    const entityId = v.getU16(cursor);
    const classId = v.getU8(cursor + 2);
    const level = v.getU8(cursor + 3);
    const hp = v.getU16(cursor + 4);
    const maxHp = v.getU16(cursor + 6);
    const mapId = v.getU8(cursor + 8);
    const nameLen = v.getU8(cursor + 9);
    cursor += PARTY_MEMBER_HEADER_BYTES;
    if (nameLen > MAX_NAME_BYTES || cursor + nameLen > bytes.byteLength) {
      return null;
    }
    const name = nameLen > 0 ? textDecoder.decode(v.subarray(cursor, cursor + nameLen)) : '';
    cursor += nameLen;
    members[i] = { entityId, classId, level, hp, maxHp, mapId, name };
  }
  if (cursor !== bytes.byteLength) {
    return null;
  }
  return { partyId, leaderEntityId, members };
}

export function encodeS2CSocialEvent(pkt: S2CSocialEventPacket): Uint8Array {
  const rawName = textEncoder.encode(pkt.srcName);
  const nameLen = rawName.byteLength > MAX_NAME_BYTES ? MAX_NAME_BYTES : rawName.byteLength;
  const rawText = textEncoder.encode(pkt.text);
  const textLen =
    rawText.byteLength > MAX_SOCIAL_TEXT_BYTES ? MAX_SOCIAL_TEXT_BYTES : rawText.byteLength;
  const buf = new Uint8Array(PACKET_SIZE.S2C_SOCIAL_EVENT_HEADER_BYTES + nameLen + textLen);
  const v = createBinaryView(buf);
  v.setU8(0, S2C_OP.SOCIAL_EVENT);
  v.setU8(1, pkt.subOp);
  v.setU16(2, pkt.srcEntityId);
  v.setU16(4, pkt.dstEntityId);
  v.setU8(6, nameLen);
  v.setU8(7, textLen);
  let cursor = PACKET_SIZE.S2C_SOCIAL_EVENT_HEADER_BYTES;
  if (nameLen > 0) {
    v.setBytes(cursor, rawName.subarray(0, nameLen));
    cursor += nameLen;
  }
  if (textLen > 0) {
    v.setBytes(cursor, rawText.subarray(0, textLen));
  }
  return buf;
}

export function decodeS2CSocialEvent(bytes: Uint8Array): S2CSocialEventPacket | null {
  if (
    bytes.byteLength < PACKET_SIZE.S2C_SOCIAL_EVENT_HEADER_BYTES ||
    bytes[0] !== S2C_OP.SOCIAL_EVENT
  ) {
    return null;
  }
  const v = createBinaryView(bytes);
  const nameLen = v.getU8(6);
  const textLen = v.getU8(7);
  if (
    nameLen > MAX_NAME_BYTES ||
    textLen > MAX_SOCIAL_TEXT_BYTES ||
    bytes.byteLength !== PACKET_SIZE.S2C_SOCIAL_EVENT_HEADER_BYTES + nameLen + textLen
  ) {
    return null;
  }
  const nameStart = PACKET_SIZE.S2C_SOCIAL_EVENT_HEADER_BYTES;
  const textStart = nameStart + nameLen;
  const srcName = nameLen > 0 ? textDecoder.decode(v.subarray(nameStart, textStart)) : '';
  const text = textLen > 0 ? textDecoder.decode(v.subarray(textStart, textStart + textLen)) : '';
  return {
    subOp: v.getU8(1),
    srcEntityId: v.getU16(2),
    dstEntityId: v.getU16(4),
    srcName,
    text,
  };
}
