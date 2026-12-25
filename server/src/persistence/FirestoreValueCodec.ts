import { MAX_INVENTORY_SLOTS } from '@rpg/shared';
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
  if (typeof raw !== 'string') {
    return fallback;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function readInvSlots(fields: Record<string, FirestoreValue> | undefined): number[] {
  const out = new Array<number>(MAX_INVENTORY_SLOTS);
  const values = fields?.invSlots?.arrayValue?.values;
  for (let i = 0; i < MAX_INVENTORY_SLOTS; i++) {
    const raw = values?.[i]?.integerValue;
    const parsed = typeof raw === 'string' ? Number.parseInt(raw, 10) : 0;
    out[i] = Number.isFinite(parsed) ? parsed >>> 0 : 0;
  }
  return out;
}

export function toFirestoreFields(
  record: Readonly<PersistedCharacterRecord>,
): Record<string, FirestoreValue> {
  const invValues: FirestoreValue[] = new Array<FirestoreValue>(MAX_INVENTORY_SLOTS);
  for (let i = 0; i < MAX_INVENTORY_SLOTS; i++) {
    invValues[i] = { integerValue: String((record.invSlots[i] ?? 0) >>> 0) };
  }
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
    invSlots: { arrayValue: { values: invValues } },
    updatedAtMs: { integerValue: String(Math.trunc(record.updatedAtMs)) },
  };
}

export function fromFirestoreDocument(
  uid: string,
  doc: FirestoreDocument,
): PersistedCharacterRecord | null {
  const f = doc.fields;
  if (f === undefined) {
    return null;
  }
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
    invSlots: readInvSlots(f),
    updatedAtMs: readIntField(f, 'updatedAtMs', Date.now()),
  };
}
