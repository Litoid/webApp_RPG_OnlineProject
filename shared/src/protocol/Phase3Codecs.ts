// made by alienGraphs | shared/src/protocol/Phase3Codecs.ts
import { EQUIP_SLOT_COUNT } from '../constants/ItemCatalog.js';
import { HOTBAR_SLOT_COUNT, SPELLBOOK_SPELLS } from '../constants/SpellbookTable.js';
import { createBinaryView } from './BinaryView.js';
import { C2S_OP, PACKET_SIZE, S2C_OP } from './PacketIds.js';
import type {
  C2SAllocStatsPacket,
  C2SBasicAttackPacket,
  C2SChatEmotePacket,
  C2SInteractPacket,
  C2SSpellbookOpPacket,
  C2SUseItemPacket,
  C2SWarpDashPacket,
  S2CChatEmotePacket,
  S2CChestOpenPacket,
  S2CMapChangePacket,
  S2CProgressionSyncPacket,
  S2CTelegraphPacket,
} from './PacketStructs.js';

const SPELL_COUNT = SPELLBOOK_SPELLS.length;
const MAX_CHAT_BYTES = 64;
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// ===== PHASE 3 C2S CODECS =====
export function encodeC2SBasicAttack(targetEntityId: number): Uint8Array {
  const buf = new Uint8Array(PACKET_SIZE.C2S_BASIC_ATTACK_BYTES);
  const v = createBinaryView(buf);
  v.setU8(0, C2S_OP.BASIC_ATTACK);
  v.setU16(1, targetEntityId);
  return buf;
}

export function decodeC2SBasicAttack(bytes: Uint8Array): C2SBasicAttackPacket | null {
  if (bytes.byteLength !== PACKET_SIZE.C2S_BASIC_ATTACK_BYTES || bytes[0] !== C2S_OP.BASIC_ATTACK) {
    return null;
  }
  const v = createBinaryView(bytes);
  return { targetEntityId: v.getU16(1) };
}

export function encodeC2SUseItem(invSlot: number, action: number): Uint8Array {
  const buf = new Uint8Array(PACKET_SIZE.C2S_USE_ITEM_BYTES);
  const v = createBinaryView(buf);
  v.setU8(0, C2S_OP.USE_ITEM);
  v.setU8(1, invSlot);
  v.setU8(2, action);
  return buf;
}

export function decodeC2SUseItem(bytes: Uint8Array): C2SUseItemPacket | null {
  if (bytes.byteLength !== PACKET_SIZE.C2S_USE_ITEM_BYTES || bytes[0] !== C2S_OP.USE_ITEM) {
    return null;
  }
  const v = createBinaryView(bytes);
  return { invSlot: v.getU8(1), action: v.getU8(2) };
}

export function encodeC2SAllocStats(pkt: C2SAllocStatsPacket): Uint8Array {
  const buf = new Uint8Array(PACKET_SIZE.C2S_ALLOC_STATS_BYTES);
  const v = createBinaryView(buf);
  v.setU8(0, C2S_OP.ALLOC_STATS);
  v.setU8(1, pkt.dStr);
  v.setU8(2, pkt.dAgi);
  v.setU8(3, pkt.dVit);
  v.setU8(4, pkt.dInt);
  v.setU8(5, pkt.dDex);
  v.setU8(6, pkt.dLuk);
  return buf;
}

export function decodeC2SAllocStats(bytes: Uint8Array): C2SAllocStatsPacket | null {
  if (bytes.byteLength !== PACKET_SIZE.C2S_ALLOC_STATS_BYTES || bytes[0] !== C2S_OP.ALLOC_STATS) {
    return null;
  }
  const v = createBinaryView(bytes);
  return {
    dStr: v.getU8(1),
    dAgi: v.getU8(2),
    dVit: v.getU8(3),
    dInt: v.getU8(4),
    dDex: v.getU8(5),
    dLuk: v.getU8(6),
  };
}

export function encodeC2SSpellbookOp(subOp: number, spellId: number, hotbarSlot: number): Uint8Array {
  const buf = new Uint8Array(PACKET_SIZE.C2S_SPELLBOOK_OP_BYTES);
  const v = createBinaryView(buf);
  v.setU8(0, C2S_OP.SPELLBOOK_OP);
  v.setU8(1, subOp);
  v.setU8(2, spellId);
  v.setU8(3, hotbarSlot);
  return buf;
}

export function decodeC2SSpellbookOp(bytes: Uint8Array): C2SSpellbookOpPacket | null {
  if (bytes.byteLength !== PACKET_SIZE.C2S_SPELLBOOK_OP_BYTES || bytes[0] !== C2S_OP.SPELLBOOK_OP) {
    return null;
  }
  const v = createBinaryView(bytes);
  return { subOp: v.getU8(1), spellId: v.getU8(2), hotbarSlot: v.getU8(3) };
}

export function encodeC2SInteract(targetEntityId: number, option: number): Uint8Array {
  const buf = new Uint8Array(PACKET_SIZE.C2S_INTERACT_BYTES);
  const v = createBinaryView(buf);
  v.setU8(0, C2S_OP.INTERACT);
  v.setU16(1, targetEntityId);
  v.setU8(3, option);
  return buf;
}

export function decodeC2SInteract(bytes: Uint8Array): C2SInteractPacket | null {
  if (bytes.byteLength !== PACKET_SIZE.C2S_INTERACT_BYTES || bytes[0] !== C2S_OP.INTERACT) {
    return null;
  }
  const v = createBinaryView(bytes);
  return { targetEntityId: v.getU16(1), option: v.getU8(3) };
}

export function encodeC2SWarpDash(tx: number, ty: number): Uint8Array {
  const buf = new Uint8Array(PACKET_SIZE.C2S_WARP_DASH_BYTES);
  const v = createBinaryView(buf);
  v.setU8(0, C2S_OP.WARP_DASH);
  v.setU8(1, tx);
  v.setU8(2, ty);
  return buf;
}

export function decodeC2SWarpDash(bytes: Uint8Array): C2SWarpDashPacket | null {
  if (bytes.byteLength !== PACKET_SIZE.C2S_WARP_DASH_BYTES || bytes[0] !== C2S_OP.WARP_DASH) {
    return null;
  }
  const v = createBinaryView(bytes);
  return { tx: v.getU8(1), ty: v.getU8(2) };
}

export function encodeC2SChatEmote(emoteId: number, text: string): Uint8Array {
  const raw = textEncoder.encode(text);
  const len = raw.byteLength > MAX_CHAT_BYTES ? MAX_CHAT_BYTES : raw.byteLength;
  const buf = new Uint8Array(PACKET_SIZE.C2S_CHAT_EMOTE_HEADER_BYTES + len);
  const v = createBinaryView(buf);
  v.setU8(0, C2S_OP.CHAT_EMOTE);
  v.setU8(1, emoteId);
  v.setU8(2, len);
  if (len > 0) {
    v.setBytes(PACKET_SIZE.C2S_CHAT_EMOTE_HEADER_BYTES, raw.subarray(0, len));
  }
  return buf;
}

export function decodeC2SChatEmote(bytes: Uint8Array): C2SChatEmotePacket | null {
  if (bytes.byteLength < PACKET_SIZE.C2S_CHAT_EMOTE_HEADER_BYTES || bytes[0] !== C2S_OP.CHAT_EMOTE) {
    return null;
  }
  const v = createBinaryView(bytes);
  const emoteId = v.getU8(1);
  const len = v.getU8(2);
  if (len > MAX_CHAT_BYTES || bytes.byteLength !== PACKET_SIZE.C2S_CHAT_EMOTE_HEADER_BYTES + len) {
    return null;
  }
  const text = len > 0 ? textDecoder.decode(v.subarray(PACKET_SIZE.C2S_CHAT_EMOTE_HEADER_BYTES)) : '';
  return { emoteId, text };
}

// ===== PHASE 3 S2C CODECS =====
export function encodeS2CProgressionSync(pkt: S2CProgressionSyncPacket): Uint8Array {
  const buf = new Uint8Array(PACKET_SIZE.S2C_PROGRESSION_SYNC);
  const v = createBinaryView(buf);
  v.setU8(0, S2C_OP.PROGRESSION_SYNC);
  v.setU8(1, pkt.level);
  v.setU32(2, pkt.exp);
  v.setU32(6, pkt.nextExp);
  v.setU8(10, pkt.statPoints);
  v.setU8(11, pkt.skillPoints);
  v.setU8(12, pkt.str);
  v.setU8(13, pkt.agi);
  v.setU8(14, pkt.vit);
  v.setU8(15, pkt.int);
  v.setU8(16, pkt.dex);
  v.setU8(17, pkt.luk);
  for (let i = 0; i < EQUIP_SLOT_COUNT; i++) {
    v.setU8(18 + i, pkt.equipIds[i] ?? 0);
    v.setU8(23 + i, pkt.equipRarities[i] ?? 0);
  }
  for (let i = 0; i < HOTBAR_SLOT_COUNT; i++) {
    v.setU8(28 + i, pkt.hotbar[i] ?? 0);
  }
  for (let i = 0; i < SPELL_COUNT; i++) {
    v.setU8(32 + i, pkt.spellLevels[i] ?? 0);
  }
  v.setU8(44, pkt.questStage);
  v.setU8(45, pkt.questProgress);
  v.setU8(46, pkt.questGoal);
  v.setU8(47, pkt.mapId);
  v.setU16(48, pkt.warpReadyInTicks);
  v.setU32(50, pkt.gold);
  return buf;
}

export function decodeS2CProgressionSync(bytes: Uint8Array): S2CProgressionSyncPacket | null {
  if (bytes.byteLength !== PACKET_SIZE.S2C_PROGRESSION_SYNC || bytes[0] !== S2C_OP.PROGRESSION_SYNC) {
    return null;
  }
  const v = createBinaryView(bytes);
  const equipIds: number[] = new Array(EQUIP_SLOT_COUNT);
  const equipRarities: number[] = new Array(EQUIP_SLOT_COUNT);
  for (let i = 0; i < EQUIP_SLOT_COUNT; i++) {
    equipIds[i] = v.getU8(18 + i);
    equipRarities[i] = v.getU8(23 + i);
  }
  const hotbar: number[] = new Array(HOTBAR_SLOT_COUNT);
  for (let i = 0; i < HOTBAR_SLOT_COUNT; i++) {
    hotbar[i] = v.getU8(28 + i);
  }
  const spellLevels: number[] = new Array(SPELL_COUNT);
  for (let i = 0; i < SPELL_COUNT; i++) {
    spellLevels[i] = v.getU8(32 + i);
  }
  return {
    level: v.getU8(1),
    exp: v.getU32(2),
    nextExp: v.getU32(6),
    statPoints: v.getU8(10),
    skillPoints: v.getU8(11),
    str: v.getU8(12),
    agi: v.getU8(13),
    vit: v.getU8(14),
    int: v.getU8(15),
    dex: v.getU8(16),
    luk: v.getU8(17),
    equipIds,
    equipRarities,
    hotbar,
    spellLevels,
    questStage: v.getU8(44),
    questProgress: v.getU8(45),
    questGoal: v.getU8(46),
    mapId: v.getU8(47),
    warpReadyInTicks: v.getU16(48),
    gold: v.getU32(50),
  };
}

export function encodeS2CMapChange(mapId: number, tx: number, ty: number, flags: number): Uint8Array {
  const buf = new Uint8Array(PACKET_SIZE.S2C_MAP_CHANGE_BYTES);
  const v = createBinaryView(buf);
  v.setU8(0, S2C_OP.MAP_CHANGE);
  v.setU8(1, mapId);
  v.setU8(2, tx);
  v.setU8(3, ty);
  v.setU8(4, flags);
  return buf;
}

export function decodeS2CMapChange(bytes: Uint8Array): S2CMapChangePacket | null {
  if (bytes.byteLength !== PACKET_SIZE.S2C_MAP_CHANGE_BYTES || bytes[0] !== S2C_OP.MAP_CHANGE) {
    return null;
  }
  const v = createBinaryView(bytes);
  return { mapId: v.getU8(1), tx: v.getU8(2), ty: v.getU8(3), flags: v.getU8(4) };
}

export function encodeS2CTelegraph(pkt: S2CTelegraphPacket): Uint8Array {
  const buf = new Uint8Array(PACKET_SIZE.S2C_TELEGRAPH_BYTES);
  const v = createBinaryView(buf);
  v.setU8(0, S2C_OP.TELEGRAPH);
  v.setU8(1, pkt.shape);
  v.setU8(2, pkt.color);
  v.setU8(3, pkt.srcTx);
  v.setU8(4, pkt.srcTy);
  v.setU8(5, pkt.dstTx);
  v.setU8(6, pkt.dstTy);
  v.setU8(7, pkt.radius);
  v.setU8(8, pkt.durationTicks);
  v.setU16(9, pkt.casterId);
  return buf;
}

export function decodeS2CTelegraph(bytes: Uint8Array): S2CTelegraphPacket | null {
  if (bytes.byteLength !== PACKET_SIZE.S2C_TELEGRAPH_BYTES || bytes[0] !== S2C_OP.TELEGRAPH) {
    return null;
  }
  const v = createBinaryView(bytes);
  return {
    shape: v.getU8(1),
    color: v.getU8(2),
    srcTx: v.getU8(3),
    srcTy: v.getU8(4),
    dstTx: v.getU8(5),
    dstTy: v.getU8(6),
    radius: v.getU8(7),
    durationTicks: v.getU8(8),
    casterId: v.getU16(9),
  };
}

export function encodeS2CChatEmote(entityId: number, emoteId: number, text: string): Uint8Array {
  const raw = textEncoder.encode(text);
  const len = raw.byteLength > MAX_CHAT_BYTES ? MAX_CHAT_BYTES : raw.byteLength;
  const buf = new Uint8Array(PACKET_SIZE.S2C_CHAT_EMOTE_HEADER_BYTES + len);
  const v = createBinaryView(buf);
  v.setU8(0, S2C_OP.CHAT_EMOTE);
  v.setU16(1, entityId);
  v.setU8(3, emoteId);
  v.setU8(4, len);
  if (len > 0) {
    v.setBytes(PACKET_SIZE.S2C_CHAT_EMOTE_HEADER_BYTES, raw.subarray(0, len));
  }
  return buf;
}

export function decodeS2CChatEmote(bytes: Uint8Array): S2CChatEmotePacket | null {
  if (bytes.byteLength < PACKET_SIZE.S2C_CHAT_EMOTE_HEADER_BYTES || bytes[0] !== S2C_OP.CHAT_EMOTE) {
    return null;
  }
  const v = createBinaryView(bytes);
  const entityId = v.getU16(1);
  const emoteId = v.getU8(3);
  const len = v.getU8(4);
  if (len > MAX_CHAT_BYTES || bytes.byteLength !== PACKET_SIZE.S2C_CHAT_EMOTE_HEADER_BYTES + len) {
    return null;
  }
  const text = len > 0 ? textDecoder.decode(v.subarray(PACKET_SIZE.S2C_CHAT_EMOTE_HEADER_BYTES)) : '';
  return { entityId, emoteId, text };
}

export function encodeS2CChestOpen(chestEntityId: number, itemId: number, rarity: number, qty: number): Uint8Array {
  const buf = new Uint8Array(PACKET_SIZE.S2C_CHEST_OPEN_BYTES);
  const v = createBinaryView(buf);
  v.setU8(0, S2C_OP.CHEST_OPEN);
  v.setU16(1, chestEntityId);
  v.setU8(3, itemId);
  v.setU8(4, rarity);
  v.setU8(5, qty);
  return buf;
}

export function decodeS2CChestOpen(bytes: Uint8Array): S2CChestOpenPacket | null {
  if (bytes.byteLength !== PACKET_SIZE.S2C_CHEST_OPEN_BYTES || bytes[0] !== S2C_OP.CHEST_OPEN) {
    return null;
  }
  const v = createBinaryView(bytes);
  return {
    chestEntityId: v.getU16(1),
    itemId: v.getU8(3),
    rarity: v.getU8(4),
    qty: v.getU8(5),
  };
}
