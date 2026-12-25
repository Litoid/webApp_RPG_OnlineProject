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
