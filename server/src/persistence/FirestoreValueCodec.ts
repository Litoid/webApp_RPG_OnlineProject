// made by alienGraphs | server/src/persistence/FirestoreValueCodec.ts
import {
  DEFAULT_HOTBAR_SPELLS,
  EQUIP_SLOT_COUNT,
  HOTBAR_SLOT_COUNT,
  MAP_ID,
  MAX_INVENTORY_SLOTS,
  SPELLBOOK_SPELLS,
} from '@rpg/shared';
import type { PersistedCharacterRecord } from './FirestoreWriteCoalescer.js';

export interface FirestoreValue {
  integerValue?: string;
  stringValue?: string;
  arrayValue?: { values?: FirestoreValue[] };
}

export interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}

function readIntField(
  fields: Record<string, FirestoreValue> | undefined,
  key: string,
  fallback: number,
): number {
  const raw = fields?.[key]?.integerValue;
  if (typeof raw !== 'string') return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function readIntArray(
  fields: Record<string, FirestoreValue> | undefined,
  key: string,
  length: number,
  fallback?: readonly number[],
): number[] {
  const out = new Array<number>(length);
  const values = fields?.[key]?.arrayValue?.values;
  for (let i = 0; i < length; i++) {
    const raw = values?.[i]?.integerValue;
    const def = fallback?.[i] ?? 0;
    const parsed = typeof raw === 'string' ? Number.parseInt(raw, 10) : def;
    out[i] = Number.isFinite(parsed) ? parsed >>> 0 : def;
  }
  return out;
}

function toIntArrayValue(arr: readonly number[] | undefined, length: number, fallback?: readonly number[]): FirestoreValue {
  const values: FirestoreValue[] = new Array<FirestoreValue>(length);
  for (let i = 0; i < length; i++) {
    values[i] = { integerValue: String(((arr?.[i] ?? fallback?.[i] ?? 0)) >>> 0) };
  }
  return { arrayValue: { values } };
}

export function toFirestoreFields(record: Readonly<PersistedCharacterRecord>): Record<string, FirestoreValue> {
  return {
    uid: { stringValue: record.uid },
    tx: { integerValue: String(Math.trunc(record.tx)) },
    ty: { integerValue: String(Math.trunc(record.ty)) },
    hp: { integerValue: String(Math.trunc(record.hp)) },
    maxHp: { integerValue: String(Math.trunc(record.maxHp)) },
    sp: { integerValue: String(Math.trunc(record.sp)) },
    maxSp: { integerValue: String(Math.trunc(record.maxSp)) },
    level: { integerValue: String(Math.trunc(record.level)) },
    exp: { integerValue: String(Math.trunc(record.exp)) },
    invSlots: toIntArrayValue(record.invSlots, MAX_INVENTORY_SLOTS),
    updatedAtMs: { integerValue: String(Math.trunc(record.updatedAtMs)) },
    mapId: { integerValue: String(Math.trunc(record.mapId ?? MAP_ID.STARHAVEN_BASE)) },
    saveMapId: { integerValue: String(Math.trunc(record.saveMapId ?? MAP_ID.STARHAVEN_BASE)) },
    statPoints: { integerValue: String(Math.trunc(record.statPoints ?? 0)) },
    skillPoints: { integerValue: String(Math.trunc(record.skillPoints ?? 0)) },
    stats: toIntArrayValue(record.stats, 6, [1, 1, 1, 1, 1, 1]),
    equipIds: toIntArrayValue(record.equipIds, EQUIP_SLOT_COUNT),
    equipRarities: toIntArrayValue(record.equipRarities, EQUIP_SLOT_COUNT),
    hotbar: toIntArrayValue(record.hotbar, HOTBAR_SLOT_COUNT, DEFAULT_HOTBAR_SPELLS),
    spellLevels: toIntArrayValue(record.spellLevels, SPELLBOOK_SPELLS.length),
    invRarities: toIntArrayValue(record.invRarities, MAX_INVENTORY_SLOTS),
    questStage: { integerValue: String(Math.trunc(record.questStage ?? 0)) },
    questProgress: { integerValue: String(Math.trunc(record.questProgress ?? 0)) },
    gold: { integerValue: String(Math.trunc(record.gold ?? 0)) },
    charCreated: { integerValue: String(Math.trunc(record.charCreated ?? 0)) },
    charClass: { integerValue: String(Math.trunc(record.charClass ?? 0)) },
    hairStyle: { integerValue: String(Math.trunc(record.hairStyle ?? 0)) },
    hairColor: { integerValue: String(Math.trunc(record.hairColor ?? 0)) },
    outfitPalette: { integerValue: String(Math.trunc(record.outfitPalette ?? 0)) },
    gender: { integerValue: String(Math.trunc(record.gender ?? 0)) },
    charName: { stringValue: record.charName ?? '' },
    difficulty: { integerValue: String(Math.trunc(record.difficulty ?? 0)) },
  };
}

export function fromFirestoreDocument(uid: string, doc: FirestoreDocument): PersistedCharacterRecord | null {
  const f = doc.fields;
  if (f === undefined) return null;
  const spellDefaults = new Array<number>(SPELLBOOK_SPELLS.length).fill(0);
  spellDefaults[0] = 1;
  spellDefaults[4] = 1;
  spellDefaults[6] = 1;
  return {
    uid: f.uid?.stringValue ?? uid,
    tx: readIntField(f, 'tx', 64),
    ty: readIntField(f, 'ty', 64),
    hp: readIntField(f, 'hp', 200),
    maxHp: readIntField(f, 'maxHp', 200),
    sp: readIntField(f, 'sp', 100),
    maxSp: readIntField(f, 'maxSp', 100),
    level: readIntField(f, 'level', 1),
    exp: readIntField(f, 'exp', 0),
    invSlots: readIntArray(f, 'invSlots', MAX_INVENTORY_SLOTS),
    updatedAtMs: readIntField(f, 'updatedAtMs', Date.now()),
    mapId: readIntField(f, 'mapId', MAP_ID.STARHAVEN_BASE),
    saveMapId: readIntField(f, 'saveMapId', MAP_ID.STARHAVEN_BASE),
    statPoints: readIntField(f, 'statPoints', 5),
    skillPoints: readIntField(f, 'skillPoints', 1),
    stats: readIntArray(f, 'stats', 6, [1, 1, 1, 1, 1, 1]),
    equipIds: readIntArray(f, 'equipIds', EQUIP_SLOT_COUNT),
    equipRarities: readIntArray(f, 'equipRarities', EQUIP_SLOT_COUNT),
    hotbar: readIntArray(f, 'hotbar', HOTBAR_SLOT_COUNT, DEFAULT_HOTBAR_SPELLS),
    spellLevels: readIntArray(f, 'spellLevels', SPELLBOOK_SPELLS.length, spellDefaults),
    invRarities: readIntArray(f, 'invRarities', MAX_INVENTORY_SLOTS),
    questStage: readIntField(f, 'questStage', 0),
    questProgress: readIntField(f, 'questProgress', 0),
    gold: readIntField(f, 'gold', 50),
    charCreated: readIntField(f, 'charCreated', 0),
    charClass: readIntField(f, 'charClass', 0),
    hairStyle: readIntField(f, 'hairStyle', 0),
    hairColor: readIntField(f, 'hairColor', 0),
    outfitPalette: readIntField(f, 'outfitPalette', 0),
    gender: readIntField(f, 'gender', 0),
    charName: f.charName?.stringValue ?? '',
    difficulty: readIntField(f, 'difficulty', 0),
  };
}
