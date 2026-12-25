// made by alienGraphs | server/src/world/PlayerInventory.ts
import {
  MAX_INVENTORY_SLOTS,
  packInventorySlot,
  unpackInventoryItemId,
  unpackInventoryQty,
  type InventoryEntry,
} from '@rpg/shared';

export function addInventoryItemToBuffer(
  invSlots: Uint32Array,
  slotIndex: number,
  itemId: number,
  qty: number,
): number {
  if (qty <= 0 || itemId <= 0) {
    return -1;
  }
  const base = slotIndex * MAX_INVENTORY_SLOTS;
  for (let s = 0; s < MAX_INVENTORY_SLOTS; s++) {
    const packed = invSlots[base + s] ?? 0;
    if (packed !== 0 && unpackInventoryItemId(packed) === itemId) {
      const nextQty = Math.min(65535, unpackInventoryQty(packed) + qty);
      invSlots[base + s] = packInventorySlot(itemId, nextQty);
      return s;
    }
  }
  for (let s = 0; s < MAX_INVENTORY_SLOTS; s++) {
    if ((invSlots[base + s] ?? 0) === 0) {
      invSlots[base + s] = packInventorySlot(itemId, Math.min(65535, qty));
      return s;
    }
  }
  return -1;
}

export function collectInventoryEntriesFromBuffer(
  invSlots: Uint32Array,
  slotIndex: number,
): InventoryEntry[] {
  const entries: InventoryEntry[] = [];
  const base = slotIndex * MAX_INVENTORY_SLOTS;
  for (let s = 0; s < MAX_INVENTORY_SLOTS; s++) {
    const packed = invSlots[base + s] ?? 0;
    if (packed !== 0) {
      entries.push({
        invSlot: s,
        itemId: unpackInventoryItemId(packed),
        qty: unpackInventoryQty(packed),
      });
    }
  }
  return entries;
}

export function copyInventoryPackedFromBuffer(
  invSlots: Uint32Array,
  slotIndex: number,
): number[] {
  const out = new Array<number>(MAX_INVENTORY_SLOTS);
  const base = slotIndex * MAX_INVENTORY_SLOTS;
  for (let s = 0; s < MAX_INVENTORY_SLOTS; s++) {
    out[s] = invSlots[base + s] ?? 0;
  }
  return out;
}

export function applyLoadedInventoryToBuffer(
  invSlots: Uint32Array,
  slotIndex: number,
  loadedSlots: readonly number[],
): void {
  const base = slotIndex * MAX_INVENTORY_SLOTS;
  for (let s = 0; s < MAX_INVENTORY_SLOTS; s++) {
    invSlots[base + s] = (loadedSlots[s] ?? 0) >>> 0;
  }
}
