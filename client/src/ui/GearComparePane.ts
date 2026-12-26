// made by alienGraphs | client/src/ui/GearComparePane.ts
import {
  canClassEquipItem,
  computeItemEffectiveStats,
  getItemClassLabel,
  getItemDef,
} from '@rpg/shared';

const RARITY_NAMES = ['Common', 'Rare', 'Gold', 'Void'] as const;
const RARITY_COLORS = ['#d0d8ee', '#4aa8ff', '#f0be4a', '#c570ff'] as const;
const EQUIP_LABELS = ['Weapon', 'Armor', 'Headgear', 'Ring 1', 'Ring 2'] as const;

export interface GearCompareInput {
  selectedItemId: number;
  selectedRarity: number;
  equippedItemId: number;
  equippedRarity: number;
  charClass: number;
  equipSlot: number;
}

// ===== STAT DELTA SUMMARY HELPER =====
export function formatEquipDeltaToast(
  itemId: number,
  rarity: number,
  prevItemId: number,
  prevRarity: number,
): string {
  const def = getItemDef(itemId);
  if (!def) return 'Equipped item';
  const cur = computeItemEffectiveStats(itemId, rarity);
  const prev = prevItemId > 0 ? computeItemEffectiveStats(prevItemId, prevRarity) : null;
  const parts: string[] = [];
  const dAtk = cur.atk - (prev?.atk ?? 0);
  const dMatk = cur.matk - (prev?.matk ?? 0);
  const dDef = cur.def - (prev?.def ?? 0);
  const dHp = cur.hp - (prev?.hp ?? 0);
  if (dAtk !== 0) parts.push(`ATK ${dAtk > 0 ? `▲+${dAtk}` : `▼${dAtk}`}`);
  if (dMatk !== 0) parts.push(`MATK ${dMatk > 0 ? `▲+${dMatk}` : `▼${dMatk}`}`);
  if (dDef !== 0) parts.push(`DEF ${dDef > 0 ? `▲+${dDef}` : `▼${dDef}`}`);
  if (dHp !== 0) parts.push(`HP ${dHp > 0 ? `▲+${dHp}` : `▼${dHp}`}`);
  return parts.length > 0 ? `Equipped ${def.name} (${parts.join(', ')})` : `Equipped ${def.name}`;
}

// ===== SIDE-BY-SIDE COMPARISON RENDERER =====
export function renderGearComparePane(container: HTMLElement, input: GearCompareInput): void {
  container.textContent = '';
  const def = getItemDef(input.selectedItemId);
  if (!def) {
    const empty = document.createElement('div');
    empty.className = 'spark-tip-card spark-cmp-full';
    empty.textContent = 'Select a bag item to inspect stats or compare with equipped gear.';
    container.appendChild(empty);
    return;
  }

  const isGear = def.equipSlot >= 0;
  if (!isGear) {
    container.appendChild(buildInfoCard(input.selectedItemId, input.selectedRarity, 'SELECTED ITEM', input.charClass));
    return;
  }

  const eqCard = buildEquippedSlotCard(input.equippedItemId, input.equippedRarity, input.equipSlot);
  const selCard = buildInfoCard(input.selectedItemId, input.selectedRarity, 'SELECTED ITEM', input.charClass);
  container.append(eqCard, selCard);

  const cur = computeItemEffectiveStats(input.selectedItemId, input.selectedRarity);
  const eq = input.equippedItemId > 0
    ? computeItemEffectiveStats(input.equippedItemId, input.equippedRarity)
    : computeItemEffectiveStats(0, 0);

  const deltaBox = document.createElement('div');
  deltaBox.className = 'spark-cmp-deltas spark-cmp-full';
  const rows: readonly [string, number, number][] = [
    ['ATK', eq.atk, cur.atk],
    ['DEF', eq.def, cur.def],
    ['MATK', eq.matk, cur.matk],
    ['HP', eq.hp, cur.hp],
    ['SPD', eq.agi, cur.agi],
  ];
  for (let i = 0; i < rows.length; i++) {
    const [label, eqVal, selVal] = rows[i]!;
    deltaBox.appendChild(buildDeltaRow(label, eqVal, selVal));
  }
  container.appendChild(deltaBox);
}

function buildEquippedSlotCard(itemId: number, rarity: number, equipSlot: number): HTMLDivElement {
  const card = document.createElement('div');
  card.className = 'spark-tip-card spark-cmp-card';
  const tag = document.createElement('div');
  tag.className = 'spark-cmp-tag';
  tag.textContent = 'CURRENTLY EQUIPPED';
  card.appendChild(tag);

  const def = itemId > 0 ? getItemDef(itemId) : undefined;
  if (!def) {
    const title = document.createElement('div');
    title.className = 'spark-tip-title';
    title.style.color = '#8e9bc4';
    title.textContent = `Empty ${EQUIP_LABELS[equipSlot] ?? 'Slot'}`;
    const sub = document.createElement('div');
    sub.className = 'spark-cmp-sub';
    sub.textContent = 'No item equipped';
    card.append(title, sub);
    return card;
  }

  const stats = computeItemEffectiveStats(itemId, rarity);
  const title = document.createElement('div');
  title.className = 'spark-tip-title';
  title.style.color = RARITY_COLORS[rarity] ?? '#eef2ff';
  title.textContent = def.name;
  const sub = document.createElement('div');
  sub.className = 'spark-cmp-sub';
  sub.textContent = `${RARITY_NAMES[rarity] ?? 'Common'} · ${def.affixLabel}`;
  const line = document.createElement('div');
  line.className = 'spark-cmp-stats';
  line.textContent = stats.agi > 0
    ? `ATK ${stats.atk} · MATK ${stats.matk} · DEF ${stats.def} · SPD ${stats.agi}`
    : `ATK ${stats.atk} · MATK ${stats.matk} · DEF ${stats.def}`;
  card.append(title, sub, line);
  return card;
}

function buildInfoCard(itemId: number, rarity: number, heading: string, charClass: number): HTMLDivElement {
  const card = document.createElement('div');
  card.className = 'spark-tip-card spark-cmp-card spark-cmp-sel';
  const tag = document.createElement('div');
  tag.className = 'spark-cmp-tag spark-cmp-tag-sel';
  tag.textContent = heading;
  card.appendChild(tag);

  const def = getItemDef(itemId)!;
  const stats = computeItemEffectiveStats(itemId, rarity);

  const title = document.createElement('div');
  title.className = 'spark-tip-title';
  title.style.color = RARITY_COLORS[rarity] ?? '#eef2ff';
  title.textContent = def.name;
  card.appendChild(title);

  const sub = document.createElement('div');
  sub.className = 'spark-cmp-sub';
  sub.textContent = `${RARITY_NAMES[rarity] ?? 'Common'} · ${def.affixLabel}`;
  card.appendChild(sub);

  if (def.equipSlot >= 0) {
    const clsLabel = getItemClassLabel(itemId);
    const allowed = canClassEquipItem(charClass, itemId);
    const clsTag = document.createElement('div');
    clsTag.className = allowed ? 'spark-cls-ok' : 'spark-cls-deny';
    clsTag.textContent = allowed ? `Class: ${clsLabel}` : `Restricted: ${clsLabel}`;
    card.appendChild(clsTag);

    const line = document.createElement('div');
    line.className = 'spark-cmp-stats';
    line.textContent = stats.agi > 0
      ? `ATK ${stats.atk} · MATK ${stats.matk} · DEF ${stats.def} · SPD ${stats.agi}`
      : `ATK ${stats.atk} · MATK ${stats.matk} · DEF ${stats.def}`;
    card.appendChild(line);
  }
  return card;
}

function buildDeltaRow(label: string, eqVal: number, selVal: number): HTMLDivElement {
  const row = document.createElement('div');
  row.className = 'spark-cmp-row';
  const diff = selVal - eqVal;

  const leftEl = document.createElement('span');
  leftEl.className = 'spark-cmp-val';
  leftEl.textContent = `${eqVal}`;

  const lblEl = document.createElement('span');
  lblEl.className = 'spark-cmp-lbl';
  lblEl.textContent = label;

  const rightEl = document.createElement('span');
  rightEl.className = 'spark-cmp-val';
  rightEl.textContent = `${selVal}`;

  const badge = document.createElement('span');
  if (diff > 0) {
    badge.className = 'spark-delta-up';
    badge.textContent = `▲ +${diff}`;
  } else if (diff < 0) {
    badge.className = 'spark-delta-down';
    badge.textContent = `▼ ${diff}`;
  } else {
    badge.className = 'spark-delta-eq';
    badge.textContent = '—';
  }
  row.append(lblEl, leftEl, badge, rightEl);
  return row;
}
