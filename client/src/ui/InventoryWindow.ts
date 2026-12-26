// made by alienGraphs | client/src/ui/InventoryWindow.ts
import {
  EQUIP_SLOT_COUNT,
  ITEM_KIND,
  canClassEquipItem,
  computeDerivedStats,
  computeItemEffectiveStats,
  getItemClassLabel,
  getItemDef,
} from '@rpg/shared';
import type { WorldStateStore } from '../net/WorldStateStore.js';
import { createFallbackItemIcon } from './HudIcons.js';
import type { SparkArtProvider } from './HudTopLeft.js';

const EQUIP_LABELS = ['Weapon', 'Armor', 'Headgear', 'Ring 1', 'Ring 2'] as const;
const BAG_SLOTS = 12;
const RARITY_NAMES = ['Common', 'Rare', 'Gold', 'Void'] as const;
const RARITY_COLORS = ['#d0d8ee', '#4aa8ff', '#f0be4a', '#c570ff'] as const;

// ===== INVENTORY WINDOW (EQUIP + 6x2 BAG + COMPARE) =====
export class InventoryWindow {
  readonly root: HTMLDivElement;
  private readonly store: WorldStateStore;
  private readonly onUseItem: (invSlot: number, action: number) => void;
  private art: SparkArtProvider = {};

  private goldEl!: HTMLSpanElement;
  private equipSlotEls: HTMLButtonElement[] = [];
  private bagSlotEls: HTMLButtonElement[] = [];
  private weightTextEl!: HTMLSpanElement;
  private weightFillEl!: HTMLDivElement;
  private compareWrapEl!: HTMLDivElement;
  private useBtn!: HTMLButtonElement;
  private dropBtn!: HTMLButtonElement;
  private selectedBagSlot = -1;

  constructor(store: WorldStateStore, onUseItem: (invSlot: number, action: number) => void) {
    this.store = store;
    this.onUseItem = onUseItem;
    this.root = document.createElement('div');
    this.root.id = 'ro-inventory-win';
    this.root.className = 'spark-win spark-win-inv ro-hidden';
    this.buildDom();
  }

  setArtProvider(art: SparkArtProvider): void {
    this.art = art;
  }

  private lastSig = '';

  toggle(): void {
    this.root.classList.toggle('ro-hidden');
    if (!this.root.classList.contains('ro-hidden')) {
      this.lastSig = '';
      this.update();
    }
  }

  close(): void {
    this.root.classList.add('ro-hidden');
  }

  private computeRenderSig(): string {
    let s = `${this.store.gold}|${this.store.selfLevel}|${this.store.baseStats.str}|${this.selectedBagSlot}|`;
    for (let i = 0; i < EQUIP_SLOT_COUNT; i++) {
      s += `${this.store.equipIds[i] ?? 0}:${this.store.equipRarities[i] ?? 0},`;
    }
    for (let i = 0; i < BAG_SLOTS; i++) {
      const b = this.store.getBagItemAt(i);
      s += `${b.itemId}:${b.qty}:${b.rarity},`;
    }
    return s;
  }

  update(): void {
    if (this.root.classList.contains('ro-hidden')) return;
    const sig = this.computeRenderSig();
    if (sig === this.lastSig) return;
    this.lastSig = sig;
    this.goldEl.textContent = `${this.store.gold} G`;

    // 5 Equipment slots
    for (let i = 0; i < EQUIP_SLOT_COUNT; i++) {
      const slotBtn = this.equipSlotEls[i]!;
      const itemId = this.store.equipIds[i] ?? 0;
      const rarity = this.store.equipRarities[i] ?? 0;
      slotBtn.textContent = '';
      slotBtn.className = 'spark-equip-slot';
      if (itemId > 0) {
        slotBtn.classList.add(`spark-rarity-${rarity}`);
        const badge = document.createElement('span');
        badge.className = 'spark-e-badge';
        badge.textContent = 'E';
        slotBtn.append(badge, this.renderIcon(itemId, 34));
        const def = getItemDef(itemId);
        slotBtn.title = def ? `${def.name} (tap to unequip)` : 'Equipped';
      } else {
        slotBtn.textContent = EQUIP_LABELS[i] ?? 'Slot';
        slotBtn.title = `${EQUIP_LABELS[i] ?? 'Slot'} (empty)`;
      }
    }

    // 6x2 Bag grid + weight sum
    let totalWeight = 0;
    for (let i = 0; i < BAG_SLOTS; i++) {
      const btn = this.bagSlotEls[i]!;
      const bag = this.store.getBagItemAt(i);
      btn.textContent = '';
      btn.className = 'spark-bag-slot';
      if (i === this.selectedBagSlot) btn.classList.add('spark-sel');
      if (bag.itemId > 0 && bag.qty > 0) {
        btn.classList.add(`spark-rarity-${bag.rarity}`);
        const def = getItemDef(bag.itemId);
        if (def) totalWeight += def.weight * bag.qty;
        btn.appendChild(this.renderIcon(bag.itemId, 32));
        if (bag.qty > 1) {
          const qtyEl = document.createElement('span');
          qtyEl.className = 'spark-bag-qty';
          qtyEl.textContent = `${bag.qty}`;
          btn.appendChild(qtyEl);
        }
        btn.title = def ? `${def.name} (${RARITY_NAMES[bag.rarity] ?? 'Common'})` : 'Item';
      }
    }

    const derived = computeDerivedStats(
      this.store.selfLevel,
      this.store.baseStats,
      Array.from(this.store.equipIds),
      Array.from(this.store.equipRarities),
    );
    this.weightTextEl.textContent = `Weight ${totalWeight} / ${derived.carryWeight}`;
    const wPct = Math.min(100, (totalWeight / Math.max(1, derived.carryWeight)) * 100);
    this.weightFillEl.style.width = `${wPct}%`;

    this.renderCompareCards();
  }

  private renderCompareCards(): void {
    this.compareWrapEl.textContent = '';
    const bag = this.selectedBagSlot >= 0 ? this.store.getBagItemAt(this.selectedBagSlot) : { itemId: 0, qty: 0, rarity: 0 };
    const def = bag.itemId > 0 && bag.qty > 0 ? getItemDef(bag.itemId) : undefined;
    this.useBtn.disabled = !def;
    this.dropBtn.disabled = !def;
    if (!def) {
      const card = document.createElement('div');
      card.className = 'spark-tip-card';
      card.style.gridColumn = '1 / -1';
      card.textContent = 'Select a bag item to inspect stats or compare with equipped gear.';
      this.compareWrapEl.appendChild(card);
      return;
    }

    const isGear = def.equipSlot >= 0;
    const classAllowed = !isGear || canClassEquipItem(this.store.charClass, bag.itemId);
    this.useBtn.disabled = isGear && !classAllowed;
    this.useBtn.textContent = isGear
      ? (classAllowed ? 'Equip' : 'Wrong Class')
      : (def.kind === ITEM_KIND.POTION_HP || def.kind === ITEM_KIND.POTION_MP ? 'Use' : 'Inspect');
    const eqId = isGear ? (this.store.equipIds[def.equipSlot] ?? 0) : 0;
    const eqRarity = isGear ? (this.store.equipRarities[def.equipSlot] ?? 0) : 0;

    this.compareWrapEl.appendChild(this.buildCard(bag.itemId, bag.rarity, false, eqId, eqRarity));
    if (isGear && eqId > 0) {
      this.compareWrapEl.appendChild(this.buildCard(eqId, eqRarity, true, bag.itemId, bag.rarity));
    }
  }

  private buildCard(itemId: number, rarity: number, isEquipped: boolean, otherId: number, otherRarity: number): HTMLDivElement {
    const card = document.createElement('div');
    card.className = 'spark-tip-card';
    const def = getItemDef(itemId)!;
    const stats = computeItemEffectiveStats(itemId, rarity);
    const other = otherId > 0 ? computeItemEffectiveStats(otherId, otherRarity) : null;

    const title = document.createElement('div');
    title.className = 'spark-tip-title';
    title.style.color = RARITY_COLORS[rarity] ?? '#eef2ff';
    title.textContent = `${isEquipped ? '[E] ' : ''}${def.name}`;
    card.appendChild(title);

    const sub = document.createElement('div');
    sub.style.color = '#9fb0e0';
    sub.textContent = `${RARITY_NAMES[rarity] ?? 'Common'} · ${def.affixLabel}`;
    card.appendChild(sub);

    if (def.equipSlot >= 0) {
      const clsLabel = getItemClassLabel(itemId);
      const allowed = canClassEquipItem(this.store.charClass, itemId);
      const clsTag = document.createElement('div');
      clsTag.className = allowed ? 'spark-cls-ok' : 'spark-cls-deny';
      clsTag.textContent = allowed ? `Class: ${clsLabel}` : `Wrong class for this weapon (${clsLabel} only)`;
      card.appendChild(clsTag);
    }

    if (stats.atk > 0 || stats.matk > 0) {
      const line = document.createElement('div');
      line.textContent = `⚔ Atk ${stats.atk} · M.Atk ${stats.matk}`;
      card.appendChild(line);
    }
    if (stats.def > 0 || stats.mdef > 0 || stats.hp > 0) {
      const line = document.createElement('div');
      line.textContent = `🛡 Def ${stats.def} · M.Def ${stats.mdef} · HP +${stats.hp}`;
      card.appendChild(line);
    }

    if (!isEquipped && other) {
      const delta = (stats.offenseScore + stats.defenseScore) - (other.offenseScore + other.defenseScore);
      const badge = document.createElement('div');
      badge.className = delta >= 0 ? 'spark-up' : 'spark-down';
      badge.textContent = delta > 0 ? `▲ Upgrade (+${delta})` : delta < 0 ? `▼ Downgrade (${delta})` : '— Equal power';
      const bar = document.createElement('div');
      bar.className = 'spark-diff-bar';
      const fill = document.createElement('div');
      fill.className = delta >= 0 ? 'spark-diff-fill-up' : 'spark-diff-fill-down';
      fill.style.width = `${Math.min(100, Math.max(12, Math.abs(delta) * 2.5))}%`;
      bar.appendChild(fill);
      card.append(badge, bar);
    }
    return card;
  }

  private renderIcon(itemId: number, size: number): HTMLElement {
    const url = this.art.getItemIconUrl?.(itemId);
    if (url) {
      const img = document.createElement('img');
      img.src = url;
      img.alt = getItemDef(itemId)?.name ?? 'Item';
      return img;
    }
    const wrap = document.createElement('div');
    wrap.appendChild(createFallbackItemIcon(itemId, size));
    return wrap;
  }

  private buildDom(): void {
    const hdr = document.createElement('div');
    hdr.className = 'spark-win-hdr';
    const title = document.createElement('span');
    title.textContent = 'Inventory (I)';
    const meta = document.createElement('div');
    meta.className = 'spark-hdr-meta';
    this.goldEl = document.createElement('span');
    this.goldEl.textContent = '0 G';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'spark-close-btn';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => this.close());
    meta.append(this.goldEl, closeBtn);
    hdr.append(title, meta);

    const body = document.createElement('div');
    body.className = 'spark-win-body';

    const equipRow = document.createElement('div');
    equipRow.className = 'spark-equip-row';
    for (let i = 0; i < EQUIP_SLOT_COUNT; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'spark-equip-slot';
      btn.addEventListener('click', () => {
        if ((this.store.equipIds[i] ?? 0) > 0) this.onUseItem(i, 1);
      });
      this.equipSlotEls.push(btn);
      equipRow.appendChild(btn);
    }

    const bagGrid = document.createElement('div');
    bagGrid.className = 'spark-bag-grid';
    for (let i = 0; i < BAG_SLOTS; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'spark-bag-slot';
      btn.addEventListener('click', () => {
        this.selectedBagSlot = i;
        this.update();
      });
      btn.addEventListener('dblclick', () => {
        const bag = this.store.getBagItemAt(i);
        if (bag.itemId > 0 && bag.qty > 0) this.onUseItem(i, 0);
      });
      this.bagSlotEls.push(btn);
      bagGrid.appendChild(btn);
    }

    const wRow = document.createElement('div');
    wRow.className = 'spark-weight-row';
    this.weightTextEl = document.createElement('span');
    this.weightTextEl.textContent = 'Weight 0 / 58';
    wRow.appendChild(this.weightTextEl);
    const wTrack = document.createElement('div');
    wTrack.className = 'spark-weight-track';
    this.weightFillEl = document.createElement('div');
    this.weightFillEl.className = 'spark-weight-fill';
    this.weightFillEl.style.width = '0%';
    wTrack.appendChild(this.weightFillEl);

    this.compareWrapEl = document.createElement('div');
    this.compareWrapEl.className = 'spark-compare-wrap';

    const actRow = document.createElement('div');
    actRow.className = 'spark-inv-actions';
    this.useBtn = document.createElement('button');
    this.useBtn.type = 'button';
    this.useBtn.className = 'ro-btn ro-btn-primary';
    this.useBtn.textContent = 'Use / Equip';
    this.useBtn.addEventListener('click', () => {
      if (this.selectedBagSlot >= 0) this.onUseItem(this.selectedBagSlot, 0);
    });
    this.dropBtn = document.createElement('button');
    this.dropBtn.type = 'button';
    this.dropBtn.className = 'ro-btn';
    this.dropBtn.textContent = 'Drop';
    this.dropBtn.addEventListener('click', () => {
      if (this.selectedBagSlot >= 0) this.onUseItem(this.selectedBagSlot, 2);
    });
    actRow.append(this.useBtn, this.dropBtn);

    body.append(equipRow, bagGrid, wRow, wTrack, this.compareWrapEl, actRow);
    this.root.append(hdr, body);
  }
}
