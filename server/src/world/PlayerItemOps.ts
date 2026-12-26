// made by alienGraphs | server/src/world/PlayerItemOps.ts
import {
  BASE_PLAYER_MAX_HP,
  BASE_PLAYER_MAX_SP,
  EQUIP_SLOT,
  EQUIP_SLOT_COUNT,
  HOTBAR_SLOT_COUNT,
  ITEM_KIND,
  MAX_INVENTORY_SLOTS,
  MAX_SPELL_LEVEL,
  SPELLBOOK_SPELLS,
  canClassEquipItem,
  getItemDef,
  packInventorySlot,
  unpackInventoryItemId,
  unpackInventoryQty,
} from '@rpg/shared';
import type { PlayerPool } from './PlayerPool.js';
import type { ItemActionResult, PlayerProgression } from './PlayerProgression.js';

const SPELL_COUNT = SPELLBOOK_SPELLS.length;
const POTION_COOLDOWN_TICKS = 30;
const NOOP: ItemActionResult = {
  ok: false,
  inventoryChanged: false,
  progressionChanged: false,
  vitalsChanged: false,
  hpDelta: 0,
};

export function useOrEquipPlayerItem(
  pool: PlayerPool,
  prog: PlayerProgression,
  slot: number,
  invSlot: number,
  action: number,
  currentTick: number,
  onDropItem?: (itemId: number, qty: number, rarity: number) => void,
): ItemActionResult {
  if (action === 2) return unequipPlayerSlot(pool, prog, slot, invSlot);
  if (invSlot < 0 || invSlot >= MAX_INVENTORY_SLOTS) return NOOP;
  const invIdx = slot * MAX_INVENTORY_SLOTS + invSlot;
  const packed = pool.invSlots[invIdx] ?? 0;
  if (packed === 0) return NOOP;
  const itemId = unpackInventoryItemId(packed);
  const qty = unpackInventoryQty(packed);
  const rarity = prog.invRarities[invIdx] ?? 0;
  const def = getItemDef(itemId);
  if (def === undefined) return NOOP;

  if (action === 3) {
    pool.invSlots[invIdx] = 0;
    prog.invRarities[invIdx] = 0;
    if (onDropItem !== undefined) onDropItem(itemId, qty, rarity);
    return { ok: true, inventoryChanged: true, progressionChanged: false, vitalsChanged: false, hpDelta: 0 };
  }
  if (action === 0 && (def.kind === ITEM_KIND.POTION_HP || def.kind === ITEM_KIND.POTION_MP)) {
    const readyAt = prog.potionReadyTick[slot] ?? 0;
    if (currentTick < readyAt) return NOOP;
    prog.potionReadyTick[slot] = (currentTick + POTION_COOLDOWN_TICKS) >>> 0;
    const nextQty = qty - 1;
    pool.invSlots[invIdx] = nextQty > 0 ? packInventorySlot(itemId, nextQty) : 0;
    if (nextQty <= 0) prog.invRarities[invIdx] = 0;
    let hpDelta = 0;
    if (def.kind === ITEM_KIND.POTION_HP) {
      const cur = pool.hp[slot] ?? 0;
      const max = pool.maxHp[slot] ?? BASE_PLAYER_MAX_HP;
      const next = Math.min(max, cur + (def.healAmount > 0 ? def.healAmount : 65));
      pool.hp[slot] = next;
      hpDelta = next - cur;
    } else {
      const cur = pool.sp[slot] ?? 0;
      const max = pool.maxSp[slot] ?? BASE_PLAYER_MAX_SP;
      pool.sp[slot] = Math.min(max, cur + (def.healAmount > 0 ? def.healAmount : 45));
    }
    pool.dirtyMask[slot] = 1;
    return { ok: true, inventoryChanged: true, progressionChanged: false, vitalsChanged: true, hpDelta };
  }
  if (def.equipSlot >= 0) {
    if (!canClassEquipItem(prog.charClass[slot] ?? 0, itemId)) return NOOP;
    return equipPlayerFromBag(pool, prog, slot, invSlot, itemId, rarity, def.kind, def.equipSlot);
  }
  return NOOP;
}

function equipPlayerFromBag(
  pool: PlayerPool,
  prog: PlayerProgression,
  slot: number,
  invSlot: number,
  itemId: number,
  rarity: number,
  kind: number,
  baseEqSlot: number,
): ItemActionResult {
  let targetEq = baseEqSlot;
  const eqBase = slot * EQUIP_SLOT_COUNT;
  if (kind === ITEM_KIND.RING) {
    if ((prog.equipIds[eqBase + EQUIP_SLOT.RING_1] ?? 0) === 0) targetEq = EQUIP_SLOT.RING_1;
    else if ((prog.equipIds[eqBase + EQUIP_SLOT.RING_2] ?? 0) === 0) targetEq = EQUIP_SLOT.RING_2;
    else targetEq = EQUIP_SLOT.RING_1;
  }
  const oldId = prog.equipIds[eqBase + targetEq] ?? 0;
  const oldRarity = prog.equipRarities[eqBase + targetEq] ?? 0;
  const invIdx = slot * MAX_INVENTORY_SLOTS + invSlot;
  prog.equipIds[eqBase + targetEq] = itemId;
  prog.equipRarities[eqBase + targetEq] = rarity;
  pool.invSlots[invIdx] = oldId > 0 ? packInventorySlot(oldId, 1) : 0;
  prog.invRarities[invIdx] = oldId > 0 ? oldRarity : 0;
  prog.recalcDerivedStats(slot);
  return { ok: true, inventoryChanged: true, progressionChanged: true, vitalsChanged: true, hpDelta: 0 };
}

function unequipPlayerSlot(pool: PlayerPool, prog: PlayerProgression, slot: number, eqSlot: number): ItemActionResult {
  if (eqSlot < 0 || eqSlot >= EQUIP_SLOT_COUNT) return NOOP;
  const eqIdx = slot * EQUIP_SLOT_COUNT + eqSlot;
  const itemId = prog.equipIds[eqIdx] ?? 0;
  if (itemId === 0) return NOOP;
  const invBase = slot * MAX_INVENTORY_SLOTS;
  for (let s = 0; s < MAX_INVENTORY_SLOTS; s++) {
    if ((pool.invSlots[invBase + s] ?? 0) === 0) {
      pool.invSlots[invBase + s] = packInventorySlot(itemId, 1);
      prog.invRarities[invBase + s] = prog.equipRarities[eqIdx] ?? 0;
      prog.equipIds[eqIdx] = 0;
      prog.equipRarities[eqIdx] = 0;
      prog.recalcDerivedStats(slot);
      return { ok: true, inventoryChanged: true, progressionChanged: true, vitalsChanged: true, hpDelta: 0 };
    }
  }
  return NOOP;
}

export function applySpellbookOp(
  prog: PlayerProgression,
  slot: number,
  subOp: number,
  spellId: number,
  hotbarSlot: number,
): boolean {
  const idx = (spellId | 0) - 1;
  if (idx < 0 || idx >= SPELL_COUNT) return false;
  const spIdx = slot * SPELL_COUNT + idx;
  if (subOp === 0) {
    const avail = prog.skillPoints[slot] ?? 0;
    const curLv = prog.spellLevels[spIdx] ?? 0;
    if (avail <= 0 || curLv >= MAX_SPELL_LEVEL) return false;
    prog.skillPoints[slot] = avail - 1;
    prog.spellLevels[spIdx] = curLv + 1;
    return true;
  }
  if (subOp === 1) {
    if (hotbarSlot < 0 || hotbarSlot >= HOTBAR_SLOT_COUNT || (prog.spellLevels[spIdx] ?? 0) <= 0) return false;
    const hbBase = slot * HOTBAR_SLOT_COUNT;
    const displaced = prog.hotbar[hbBase + hotbarSlot] ?? 0;
    for (let i = 0; i < HOTBAR_SLOT_COUNT; i++) {
      if ((prog.hotbar[hbBase + i] ?? 0) === spellId && i !== hotbarSlot) {
        prog.hotbar[hbBase + i] = displaced;
      }
    }
    prog.hotbar[hbBase + hotbarSlot] = spellId;
    return true;
  }
  return false;
}
