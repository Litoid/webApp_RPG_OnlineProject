// made by alienGraphs | client/src/ui/InventoryWindow.ts
import {
  EQUIP_SLOT_COUNT,
  ITEM_KIND,
  canClassEquipItem,
  computeDerivedStats,
  getItemDef,
} from '@rpg/shared';
import type { WorldStateStore } from '../net/WorldStateStore.js';
import { formatEquipDeltaToast, renderGearComparePane } from './GearComparePane.js';
import { createFallbackItemIcon } from './HudIcons.js';
import type { SparkArtProvider } from './HudTopLeft.js';

const EQUIP_LABELS = ['Weapon', 'Armor', 'Headgear', 'Ring 1', 'Ring 2'] as const;
const BAG_SLOTS = 12;
const RARITY_NAMES = ['Common', 'Rare', 'Gold', 'Void'] as const;

export type EquipFeedbackHandler = (kind: 'equip' | 'unequip', summary: string) => void;

// ===== INVENTORY WINDOW (EQUIP + 6x2 BAG + SIDE-BY-SIDE COMPARE) =====
export class InventoryWindow {
  readonly root: HTMLDivElement;
  private readonly store: WorldStateStore;
  private readonly onUseItem: (invSlot: number, action: number) => void;
  private readonly onEquipFeedback?: EquipFeedbackHandler;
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
  private lastPulseSlot = -1;
  private pulseUntilMs = 0;
  private lastSig = '';

  constructor(
    store: WorldStateStore,
    onUseItem: (invSlot: number, action: number) => void,
    onEquipFeedback?: EquipFeedbackHandler,
  ) {
    this.store = store;
    this.onUseItem = onUseItem;
    this.onEquipFeedback = onEquipFeedback;
    this.root = document.createElement('div');
    this.root.id = 'ro-inventory-win';
    this.root.className = 'spark-win spark-win-inv ro-hidden';
    this.buildDom();
  }

  setArtProvider(art: SparkArtProvider): void {
    this.art = art;
  }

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

  private triggerSlotPulse(equipSlot: number): void {
    if (equipSlot < 0 || equipSlot >= EQUIP_SLOT_COUNT) return;
    this.lastPulseSlot = equipSlot;
    this.pulseUntilMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + 650;
    const btn = this.equipSlotEls[equipSlot];
    if (btn) {
      btn.classList.remove('spark-equip-pulse');
      void btn.offsetWidth;
      btn.classList.add('spark-equip-pulse');
    }
  }

  private computeRenderSig(): string {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const pulsing = nowMs < this.pulseUntilMs ? this.lastPulseSlot : -1;
    let s = `${this.store.gold}|${this.store.selfLevel}|${this.store.baseStats.str}|${this.selectedBagSlot}|${pulsing}|`;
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

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    for (let i = 0; i < EQUIP_SLOT_COUNT; i++) {
      const slotBtn = this.equipSlotEls[i]!;
      const itemId = this.store.equipIds[i] ?? 0;
      const rarity = this.store.equipRarities[i] ?? 0;
      slotBtn.textContent = '';
      slotBtn.className = 'spark-equip-slot';
      if (i === this.lastPulseSlot && nowMs < this.pulseUntilMs) {
        slotBtn.classList.add('spark-equip-pulse');
      }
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
      } else {
        btn.title = 'Empty slot';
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

    this.renderCompareSection();
  }

  private renderCompareSection(): void {
    const bag = this.selectedBagSlot >= 0 ? this.store.getBagItemAt(this.selectedBagSlot) : { itemId: 0, qty: 0, rarity: 0 };
    const def = bag.itemId > 0 && bag.qty > 0 ? getItemDef(bag.itemId) : undefined;
    this.dropBtn.disabled = !def;
    if (!def) {
      this.useBtn.disabled = true;
      this.useBtn.textContent = 'Use / Equip';
      renderGearComparePane(this.compareWrapEl, {
        selectedItemId: 0, selectedRarity: 0, equippedItemId: 0,
        equippedRarity: 0, charClass: this.store.charClass, equipSlot: -1,
      });
      return;
    }

    const isGear = def.equipSlot >= 0;
    const classAllowed = !isGear || canClassEquipItem(this.store.charClass, bag.itemId);
    this.useBtn.disabled = isGear && !classAllowed;
    this.useBtn.textContent = isGear
      ? (classAllowed ? 'Equip Gear' : 'Wrong Class')
      : (def.kind === ITEM_KIND.POTION_HP || def.kind === ITEM_KIND.POTION_MP ? 'Use' : 'Inspect');
    const eqId = isGear ? (this.store.equipIds[def.equipSlot] ?? 0) : 0;
    const eqRarity = isGear ? (this.store.equipRarities[def.equipSlot] ?? 0) : 0;

    renderGearComparePane(this.compareWrapEl, {
      selectedItemId: bag.itemId,
      selectedRarity: bag.rarity,
      equippedItemId: eqId,
      equippedRarity: eqRarity,
      charClass: this.store.charClass,
      equipSlot: def.equipSlot,
    });
  }

  private handleUseOrEquip(slotIdx: number): void {
    const bag = this.store.getBagItemAt(slotIdx);
    const def = bag.itemId > 0 && bag.qty > 0 ? getItemDef(bag.itemId) : undefined;
    if (!def) return;
    if (def.equipSlot >= 0) {
      if (!canClassEquipItem(this.store.charClass, bag.itemId)) return;
      const prevId = this.store.equipIds[def.equipSlot] ?? 0;
      const prevRarity = this.store.equipRarities[def.equipSlot] ?? 0;
      this.onUseItem(slotIdx, 0);
      this.triggerSlotPulse(def.equipSlot);
      this.onEquipFeedback?.('equip', formatEquipDeltaToast(bag.itemId, bag.rarity, prevId, prevRarity));
    } else {
      this.onUseItem(slotIdx, 0);
    }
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
        const eqId = this.store.equipIds[i] ?? 0;
        if (eqId > 0) {
          const def = getItemDef(eqId);
          this.onUseItem(i, 1);
          this.triggerSlotPulse(i);
          this.onEquipFeedback?.('unequip', `Unequipped ${def?.name ?? 'gear'}`);
        }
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
      btn.addEventListener('dblclick', () => this.handleUseOrEquip(i));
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
      if (this.selectedBagSlot >= 0) this.handleUseOrEquip(this.selectedBagSlot);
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
