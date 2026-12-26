// made by alienGraphs | server/src/persistence/FirestoreWriteCoalescer.ts
import {
  BASE_PLAYER_MAX_HP,
  BASE_PLAYER_MAX_SP,
  DEFAULT_HOTBAR_SPELLS,
  EQUIP_SLOT_COUNT,
  ITEM_ID,
  MAP_ID,
  MAX_ACTIVE_PLAYERS,
  MAX_INVENTORY_SLOTS,
  SPELLBOOK_SPELLS,
  TOWN_SPAWN_TX,
  TOWN_SPAWN_TY,
  packInventorySlot,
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
  mapId?: number;
  saveMapId?: number;
  statPoints?: number;
  skillPoints?: number;
  stats?: number[];
  equipIds?: number[];
  equipRarities?: number[];
  hotbar?: number[];
  spellLevels?: number[];
  invRarities?: number[];
  questStage?: number;
  questProgress?: number;
  gold?: number;
  charCreated?: number;
  charClass?: number;
  hairStyle?: number;
  hairColor?: number;
  outfitPalette?: number;
  gender?: number;
  charName?: string;
  difficulty?: number;
}

export interface ICharacterPersistenceStore {
  load(uid: string): Promise<PersistedCharacterRecord | null>;
  saveOne(record: Readonly<PersistedCharacterRecord>): Promise<void>;
  saveBatch(records: readonly Readonly<PersistedCharacterRecord>[]): Promise<void>;
}

export function createDefaultCharacterRecord(uid: string, nowMs: number = Date.now()): PersistedCharacterRecord {
  const invSlots = new Array<number>(MAX_INVENTORY_SLOTS).fill(0);
  invSlots[0] = packInventorySlot(ITEM_ID.APPRENTICE_STAFF, 1);
  invSlots[1] = packInventorySlot(ITEM_ID.NOVICE_KNIFE, 1);
  invSlots[2] = packInventorySlot(ITEM_ID.RED_POTION, 3);
  invSlots[3] = packInventorySlot(ITEM_ID.MANA_CELL, 3);
  const spellLevels = new Array<number>(SPELLBOOK_SPELLS.length).fill(0);
  spellLevels[0] = 1;
  spellLevels[4] = 1;
  spellLevels[6] = 1;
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
    mapId: MAP_ID.STARHAVEN_BASE,
    saveMapId: MAP_ID.STARHAVEN_BASE,
    statPoints: 5,
    skillPoints: 1,
    stats: [1, 1, 1, 1, 1, 1],
    equipIds: new Array<number>(EQUIP_SLOT_COUNT).fill(0),
    equipRarities: new Array<number>(EQUIP_SLOT_COUNT).fill(0),
    hotbar: [...DEFAULT_HOTBAR_SPELLS],
    spellLevels,
    invRarities: new Array<number>(MAX_INVENTORY_SLOTS).fill(0),
    questStage: 0,
    questProgress: 0,
    gold: 50,
    charCreated: 0,
    charClass: 0,
    hairStyle: 0,
    hairColor: 0,
    outfitPalette: 0,
    gender: 0,
    charName: '',
    difficulty: 0,
  };
}

function cloneRecord(rec: Readonly<PersistedCharacterRecord>): PersistedCharacterRecord {
  return {
    ...rec,
    invSlots: rec.invSlots.slice(),
    stats: rec.stats?.slice(),
    equipIds: rec.equipIds?.slice(),
    equipRarities: rec.equipRarities?.slice(),
    hotbar: rec.hotbar?.slice(),
    spellLevels: rec.spellLevels?.slice(),
    invRarities: rec.invRarities?.slice(),
  };
}

export class InMemoryPersistenceStore implements ICharacterPersistenceStore {
  private readonly records: Map<string, PersistedCharacterRecord>;

  constructor() {
    this.records = new Map<string, PersistedCharacterRecord>();
  }

  async load(uid: string): Promise<PersistedCharacterRecord | null> {
    const existing = this.records.get(uid);
    return existing === undefined ? null : cloneRecord(existing);
  }

  async saveOne(record: Readonly<PersistedCharacterRecord>): Promise<void> {
    this.records.set(record.uid, cloneRecord(record));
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
