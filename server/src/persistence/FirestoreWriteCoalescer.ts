import {
  BASE_PLAYER_MAX_HP,
  BASE_PLAYER_MAX_SP,
  MAX_ACTIVE_PLAYERS,
  MAX_INVENTORY_SLOTS,
  TOWN_SPAWN_TX,
  TOWN_SPAWN_TY,
} from '@rpg/shared';

export interface PersistedCharacterRecord {
  uid: string;
  tx: number;
  ty: number;
  hp: number;
  maxHp: number;
  sp: number;
  maxSp: number;
  level: number;
  exp: number;
  invSlots: number[];
  updatedAtMs: number;
}

export interface ICharacterPersistenceStore {
  load(uid: string): Promise<PersistedCharacterRecord | null>;
  saveOne(record: Readonly<PersistedCharacterRecord>): Promise<void>;
  saveBatch(records: readonly Readonly<PersistedCharacterRecord>[]): Promise<void>;
}

export function createDefaultCharacterRecord(uid: string, nowMs: number = Date.now()): PersistedCharacterRecord {
  const invSlots = new Array<number>(MAX_INVENTORY_SLOTS);
  for (let i = 0; i < MAX_INVENTORY_SLOTS; i++) {
    invSlots[i] = 0;
  }
  return {
    uid,
    tx: TOWN_SPAWN_TX,
    ty: TOWN_SPAWN_TY,
    hp: BASE_PLAYER_MAX_HP,
    maxHp: BASE_PLAYER_MAX_HP,
    sp: BASE_PLAYER_MAX_SP,
    maxSp: BASE_PLAYER_MAX_SP,
    level: 1,
    exp: 0,
    invSlots,
    updatedAtMs: nowMs,
  };
}

export class InMemoryPersistenceStore implements ICharacterPersistenceStore {
  private readonly records: Map<string, PersistedCharacterRecord>;

  constructor() {
    this.records = new Map<string, PersistedCharacterRecord>();
  }

  async load(uid: string): Promise<PersistedCharacterRecord | null> {
    const existing = this.records.get(uid);
    if (existing === undefined) {
      return null;
    }
    return {
      uid: existing.uid,
      tx: existing.tx,
      ty: existing.ty,
      hp: existing.hp,
      maxHp: existing.maxHp,
      sp: existing.sp,
      maxSp: existing.maxSp,
      level: existing.level,
      exp: existing.exp,
      invSlots: existing.invSlots.slice(),
      updatedAtMs: existing.updatedAtMs,
    };
  }

  async saveOne(record: Readonly<PersistedCharacterRecord>): Promise<void> {
    this.records.set(record.uid, {
      uid: record.uid,
      tx: record.tx,
      ty: record.ty,
      hp: record.hp,
      maxHp: record.maxHp,
      sp: record.sp,
      maxSp: record.maxSp,
      level: record.level,
      exp: record.exp,
      invSlots: record.invSlots.slice(),
      updatedAtMs: record.updatedAtMs,
    });
  }

  async saveBatch(records: readonly Readonly<PersistedCharacterRecord>[]): Promise<void> {
    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      if (record !== undefined) {
        await this.saveOne(record);
      }
    }
  }
}

export class FirestoreWriteCoalescer {
  private readonly store: ICharacterPersistenceStore;
  private readonly maxSlots: number;
  private readonly dirtyBits: Uint32Array;
  private flushCount: number;
  private readCount: number;

  constructor(
    store: ICharacterPersistenceStore = new InMemoryPersistenceStore(),
    maxSlots: number = MAX_ACTIVE_PLAYERS,
  ) {
    this.store = store;
    this.maxSlots = maxSlots;
    const wordCount = Math.ceil(maxSlots / 32);
    this.dirtyBits = new Uint32Array(wordCount);
    this.flushCount = 0;
    this.readCount = 0;
  }

  getFlushCount(): number {
    return this.flushCount;
  }

  getReadCount(): number {
    return this.readCount;
  }

  resetCounters(): void {
    this.flushCount = 0;
    this.readCount = 0;
  }

  async loadCharacter(uid: string): Promise<PersistedCharacterRecord> {
    this.readCount += 1;
    const loaded = await this.store.load(uid);
    if (loaded !== null) {
      return loaded;
    }
    return createDefaultCharacterRecord(uid);
  }

  markDirty(slotIndex: number): void {
    if (slotIndex < 0 || slotIndex >= this.maxSlots) {
      return;
    }
    const wordIndex = slotIndex >>> 5;
    const bitMask = 1 << (slotIndex & 31);
    this.dirtyBits[wordIndex] = (this.dirtyBits[wordIndex] ?? 0) | bitMask;
  }

  isDirty(slotIndex: number): boolean {
    if (slotIndex < 0 || slotIndex >= this.maxSlots) {
      return false;
    }
    const wordIndex = slotIndex >>> 5;
    const bitMask = 1 << (slotIndex & 31);
    return (((this.dirtyBits[wordIndex] ?? 0) & bitMask) !== 0);
  }

  clearDirty(slotIndex: number): void {
    if (slotIndex < 0 || slotIndex >= this.maxSlots) {
      return;
    }
    const wordIndex = slotIndex >>> 5;
    const bitMask = 1 << (slotIndex & 31);
    this.dirtyBits[wordIndex] = (this.dirtyBits[wordIndex] ?? 0) & (~bitMask);
  }

  async flushSlotImmediate(
    slotIndex: number,
    uid: string,
    snapshot: Readonly<PersistedCharacterRecord>,
  ): Promise<void> {
    if (uid.length === 0) {
      return;
    }
    await this.store.saveOne(snapshot);
    this.clearDirty(slotIndex);
    this.flushCount += 1;
  }

  async flushAllDirtyBatch(
    collectRecord: (slotIndex: number) => PersistedCharacterRecord | null,
  ): Promise<number> {
    const batch: PersistedCharacterRecord[] = [];
    const flushedSlots: number[] = [];

    for (let wordIndex = 0; wordIndex < this.dirtyBits.length; wordIndex++) {
      let word = this.dirtyBits[wordIndex] ?? 0;
      if (word === 0) {
        continue;
      }
      for (let bit = 0; bit < 32; bit++) {
        if ((word & (1 << bit)) === 0) {
          continue;
        }
        const slotIndex = (wordIndex << 5) + bit;
        if (slotIndex >= this.maxSlots) {
          break;
        }
        const rec = collectRecord(slotIndex);
        if (rec !== null) {
          batch.push(rec);
          flushedSlots.push(slotIndex);
        } else {
          this.clearDirty(slotIndex);
        }
      }
      word = 0;
      void word;
    }

    if (batch.length === 0) {
      return 0;
    }

    await this.store.saveBatch(batch);
    for (let i = 0; i < flushedSlots.length; i++) {
      const slotIndex = flushedSlots[i];
      if (slotIndex !== undefined) {
        this.clearDirty(slotIndex);
      }
    }
    this.flushCount += 1;
    return batch.length;
  }
}
