// made by alienGraphs | shared/src/protocol/PacketStructs.ts

// ===== SHARED RECORD STRUCTS =====
export interface EntityRecord {
  entityId: number;
  kind: number;
  archetypeOrItemId: number;
  tx: number;
  ty: number;
  facingAndFlags: number;
  animState: number;
  hpOrQty: number;
  maxHpOrLockTicks: number;
}

export interface InventoryEntry {
  invSlot: number;
  itemId: number;
  qty: number;
}

// ===== PHASE 1-2 C2S PACKETS =====
export interface C2SAuthPacket {
  flags: number;
  idToken: string;
}

export interface C2SRenewAuthPacket {
  reserved: number;
  handoverNonce: number;
  idToken: string;
}

export interface C2SMoveTargetPacket {
  tx: number;
  ty: number;
  clientSeq: number;
}

export interface C2SUseSkillPacket {
  slotId: number;
  skillId: number;
  targetEntityId: number;
  tx: number;
  ty: number;
  seq: number;
}

export interface C2SPickupDropPacket {
  dropEntityId: number;
}

export interface C2SGhostParkPacket {
  lastSeenServerTick: number;
}

export interface C2SPingPacket {
  clientTimeLowMs: number;
}

// ===== PHASE 3 C2S PACKETS =====
export interface C2SBasicAttackPacket {
  targetEntityId: number;
}

export interface C2SUseItemPacket {
  invSlot: number;
  action: number;
}

export interface C2SAllocStatsPacket {
  dStr: number;
  dAgi: number;
  dVit: number;
  dInt: number;
  dDex: number;
  dLuk: number;
}

export interface C2SSpellbookOpPacket {
  subOp: number;
  spellId: number;
  hotbarSlot: number;
}

export interface C2SInteractPacket {
  targetEntityId: number;
  option: number;
}

export interface C2SWarpDashPacket {
  tx: number;
  ty: number;
}

export interface C2SChatEmotePacket {
  emoteId: number;
  text: string;
}

// ===== PHASE 1-2 S2C PACKETS =====
export interface S2CWelcomePacket {
  selfId: number;
  tick: number;
  handoverNonce: number;
  tx: number;
  ty: number;
  hp: number;
  maxHp: number;
  sp: number;
  maxSp: number;
  graceTicks: number;
  slotMask: number;
}

export interface S2CRenewAckPacket {
  tick: number;
  nextHandoverNonce: number;
}

export interface S2CSnapshotFullPacket {
  tick: number;
  entities: EntityRecord[];
}

export interface S2CSnapshotDeltaPacket {
  tick: number;
  upserts: EntityRecord[];
  removes: number[];
}

export interface S2CSkillResultPacket {
  status: number;
  slotId: number;
  skillId: number;
  casterId: number;
  targetId: number;
  tx: number;
  ty: number;
  readyAtTick: number;
}

export interface S2CCombatEventPacket {
  srcId: number;
  dstId: number;
  skillId: number;
  hpDelta: number;
  newHp: number;
  flags: number;
}

export interface S2CInventorySyncPacket {
  entries: InventoryEntry[];
}

export interface S2CGhostParkDeferredPacket {
  tick: number;
  retryAfterTicks: number;
}

export interface S2CGhostParkAckPacket {
  savedTick: number;
  savedTx: number;
  savedTy: number;
}

export interface S2CPongPacket {
  clientTimeLowMs: number;
  serverTick: number;
}

export interface S2CVitalsSyncPacket {
  hp: number;
  maxHp: number;
  sp: number;
  maxSp: number;
  level: number;
  exp: number;
}

// ===== PHASE 3 S2C PACKETS =====
export interface S2CProgressionSyncPacket {
  level: number;
  exp: number;
  nextExp: number;
  statPoints: number;
  skillPoints: number;
  str: number;
  agi: number;
  vit: number;
  int: number;
  dex: number;
  luk: number;
  equipIds: number[];
  equipRarities: number[];
  hotbar: number[];
  spellLevels: number[];
  questStage: number;
  questProgress: number;
  questGoal: number;
  mapId: number;
  warpReadyInTicks: number;
  gold: number;
}

export interface S2CMapChangePacket {
  mapId: number;
  tx: number;
  ty: number;
  flags: number;
}

export interface S2CTelegraphPacket {
  shape: number;
  color: number;
  srcTx: number;
  srcTy: number;
  dstTx: number;
  dstTy: number;
  radius: number;
  durationTicks: number;
  casterId: number;
}

export interface S2CChatEmotePacket {
  entityId: number;
  emoteId: number;
  text: string;
}

export interface S2CChestOpenPacket {
  chestEntityId: number;
  itemId: number;
  rarity: number;
  qty: number;
}

// ===== PHASE 4 C2S & S2C PACKETS =====
export interface C2SCreateCharacterPacket {
  classId: number;
  hairStyle: number;
  hairColor: number;
  outfitPalette: number;
  gender?: number;
  name: string;
}

export interface C2SSetDifficultyPacket {
  difficulty: number;
}

export interface C2SPartyOpPacket {
  subOp: number;
  targetEntityId: number;
}

export interface C2SSocialOpPacket {
  subOp: number;
  targetEntityId: number;
  text: string;
}

export interface C2SSetMoveModePacket {
  running: number;
}

export interface S2CCharacterProfilePacket {
  created: number;
  classId: number;
  hairStyle: number;
  hairColor: number;
  outfitPalette: number;
  gender?: number;
  difficulty: number;
  name: string;
}

export interface S2CDungeonStatePacket {
  mapId: number;
  difficulty: number;
  roomIndex: number;
  unlockedDoorMask: number;
  enemiesRemaining: number;
  bossesDefeated: number;
  flags: number;
}

export interface PartyMemberEntry {
  entityId: number;
  classId: number;
  level: number;
  hp: number;
  maxHp: number;
  mapId: number;
  name: string;
}

export interface S2CPartySyncPacket {
  partyId: number;
  leaderEntityId: number;
  members: PartyMemberEntry[];
}

export interface S2CSocialEventPacket {
  subOp: number;
  srcEntityId: number;
  dstEntityId: number;
  srcName: string;
  text: string;
}
