// made by alienGraphs | client/src/ui/HudHotbar.ts
import {
  ENTITY_KIND,
  ITEM_ID,
  getSpellById,
  remainingCooldownTicks,
} from '@rpg/shared';
import type { WorldStateStore } from '../net/WorldStateStore.js';
import { createDashIcon, createFallbackItemIcon, createInteractIcon } from './HudIcons.js';
import type { SparkArtProvider } from './HudTopLeft.js';

export interface HudHotbarActions {
  onTriggerDash: () => void;
  onTriggerSpellSlot: (hotbarSlot: number, spellId: number) => void;
  onDropSpellOnHotbar: (hotbarSlot: number, spellId: number) => void;
  onUsePotion: (itemId: number) => void;
  onInteract: (targetEntityId: number) => void;
}

const POTION_CD_MS = 3000;
const DASH_CD_TICKS = 30;

// ===== BOTTOM-RIGHT CIRCULAR HOTBAR =====
export class HudHotbar {
  readonly root: HTMLDivElement;
  private readonly store: WorldStateStore;
  private readonly actions: HudHotbarActions;
  private art: SparkArtProvider = {};

  private dashCdEl!: HTMLDivElement;
  private hpCdEl!: HTMLDivElement;
  private mpCdEl!: HTMLDivElement;
  private hpQtyEl!: HTMLSpanElement;
  private mpQtyEl!: HTMLSpanElement;
  private hpImgEl!: HTMLImageElement;
  private mpImgEl!: HTMLImageElement;
  private hpFallbackEl!: SVGSVGElement;
  private mpFallbackEl!: SVGSVGElement;
  private interactBtn!: HTMLButtonElement;
  private spellBtns: HTMLButtonElement[] = [];
  private spellImgs: HTMLImageElement[] = [];
  private spellCds: HTMLDivElement[] = [];
  private lastSpellIds: number[] = [0, 0, 0, 0];
  private nearbyInteractId = 0;

  constructor(store: WorldStateStore, actions: HudHotbarActions) {
    this.store = store;
    this.actions = actions;
    this.root = document.createElement('div');
    this.root.id = 'ro-skillbar';
    this.root.className = 'spark-hotbar';
    this.buildDom();
  }

  setArtProvider(art: SparkArtProvider): void {
    this.art = art;
    this.lastSpellIds = [-1, -1, -1, -1];
    this.syncPotionArt();
  }

  getNearbyInteractEntityId(): number {
    return this.nearbyInteractId;
  }

  private syncPotionArt(): void {
    const hpUrl = this.art.getItemIconUrl?.(ITEM_ID.RED_POTION);
    if (hpUrl) {
      this.hpImgEl.src = hpUrl;
      this.hpImgEl.classList.remove('ro-hidden');
      this.hpFallbackEl.style.display = 'none';
    } else {
      this.hpImgEl.classList.add('ro-hidden');
      this.hpFallbackEl.style.display = '';
    }
    const mpUrl = this.art.getItemIconUrl?.(ITEM_ID.MANA_CELL);
    if (mpUrl) {
      this.mpImgEl.src = mpUrl;
      this.mpImgEl.classList.remove('ro-hidden');
      this.mpFallbackEl.style.display = 'none';
    } else {
      this.mpImgEl.classList.add('ro-hidden');
      this.mpFallbackEl.style.display = '';
    }
  }

  update(nowMs: number): void {
    // Warp dash cooldown sweep
    const dashRemain = remainingCooldownTicks(this.store.lastServerTick, this.store.warpReadyAtTick);
    this.applySweep(this.dashCdEl, dashRemain / DASH_CD_TICKS);

    // 4 spell slots
    for (let i = 0; i < 4; i++) {
      const spellId = this.store.hotbarSpells[i] ?? 0;
      const btn = this.spellBtns[i]!;
      const img = this.spellImgs[i]!;
      if (spellId !== this.lastSpellIds[i]) {
        this.lastSpellIds[i] = spellId;
        const def = getSpellById(spellId);
        btn.title = def ? `${i + 1} ${def.name} (${def.spCost} MP)` : `Slot ${i + 1}`;
        const url = spellId > 0 ? this.art.getSpellIconUrl?.(spellId) : undefined;
        if (url) {
          img.src = url;
          img.classList.remove('ro-hidden');
        } else {
          img.classList.add('ro-hidden');
        }
      }
      btn.classList.toggle('spark-hb-aim', spellId > 0 && this.store.aimSpellId === spellId);
      const spec = getSpellById(spellId);
      const readyAt = this.store.skillReadyAtTicks[spellId] ?? this.store.skillReadyAtTicks[i] ?? 0;
      const rem = remainingCooldownTicks(this.store.lastServerTick, readyAt);
      this.applySweep(this.spellCds[i]!, spec ? rem / Math.max(1, spec.cooldownTicks) : 0);
    }

    // Potions Q & E
    const hpQty = this.store.getItemQty(ITEM_ID.RED_POTION);
    const mpQty = this.store.getItemQty(ITEM_ID.MANA_CELL);
    this.hpQtyEl.textContent = `${hpQty}`;
    this.mpQtyEl.textContent = `${mpQty}`;
    const potFrac = Math.max(0, (this.store.potionReadyAtMs - nowMs) / POTION_CD_MS);
    this.applySweep(this.hpCdEl, potFrac);
    this.applySweep(this.mpCdEl, potFrac);

    // Contextual F Interact button
    this.nearbyInteractId = this.findNearestInteractable();
    this.interactBtn.classList.toggle('ro-hidden', this.nearbyInteractId === 0);
  }

  private findNearestInteractable(): number {
    let bestId = 0;
    let bestDist = 4;
    for (let i = 0; i < this.store.entities.length; i++) {
      const ent = this.store.entities[i];
      if (!ent || !ent.active) continue;
      if (ent.kind !== ENTITY_KIND.NPC && ent.kind !== ENTITY_KIND.PORTAL && ent.kind !== ENTITY_KIND.CHEST) continue;
      if (ent.kind === ENTITY_KIND.CHEST && this.store.openedChests.has(ent.entityId)) continue;
      const d = Math.hypot(ent.tx - this.store.selfTx, ent.ty - this.store.selfTy);
      if (d <= bestDist) {
        bestDist = d;
        bestId = ent.entityId;
      }
    }
    return bestId;
  }

  private applySweep(el: HTMLDivElement, frac: number): void {
    const clamped = Math.max(0, Math.min(1, frac));
    if (clamped <= 0.005) {
      el.style.display = 'none';
      return;
    }
    const deg = Math.round(clamped * 360);
    el.style.display = 'block';
    el.style.background = `conic-gradient(rgba(6, 8, 22, 0.78) ${deg}deg, transparent ${deg}deg)`;
  }

  private buildDom(): void {
    // Shift Warp Dash
    const dashBtn = this.makeCircle('btn-warp-dash', 'spark-hb-slot spark-hb-dash', 'Shift: Warp Dash');
    dashBtn.appendChild(createDashIcon(22));
    this.dashCdEl = this.makeCd();
    dashBtn.append(this.dashCdEl, this.makeKey('Shift'));
    dashBtn.addEventListener('click', () => this.actions.onTriggerDash());
    this.root.appendChild(dashBtn);

    // 4 Spell Slots (1..4) with drag-over drop binding
    for (let i = 0; i < 4; i++) {
      const btn = this.makeCircle(`btn-skill-slot-${i + 1}`, 'spark-hb-slot', `Slot ${i + 1}`);
      const img = document.createElement('img');
      img.alt = `Spell ${i + 1}`;
      img.className = 'ro-hidden';
      const cd = this.makeCd();
      btn.append(img, cd, this.makeKey(`${i + 1}`));
      btn.addEventListener('click', () => {
        const spellId = this.store.hotbarSpells[i] ?? 0;
        if (spellId > 0) this.actions.onTriggerSpellSlot(i, spellId);
      });
      btn.addEventListener('dragover', (ev) => ev.preventDefault());
      btn.addEventListener('drop', (ev) => {
        ev.preventDefault();
        const raw = ev.dataTransfer?.getData('text/plain') ?? '';
        const spellId = Number(raw);
        if (spellId >= 1 && spellId <= 12) this.actions.onDropSpellOnHotbar(i, spellId);
      });
      this.spellBtns.push(btn);
      this.spellImgs.push(img);
      this.spellCds.push(cd);
      this.root.appendChild(btn);
    }

    // Q HP Potion
    const hpBtn = this.makeCircle('btn-potion-hp', 'spark-hb-slot spark-hb-hp', 'Q: Health Tonic');
    this.hpImgEl = document.createElement('img');
    this.hpImgEl.alt = 'Health Tonic';
    this.hpImgEl.className = 'ro-hidden';
    this.hpFallbackEl = createFallbackItemIcon(ITEM_ID.RED_POTION, 24);
    this.hpQtyEl = document.createElement('span');
    this.hpQtyEl.className = 'spark-hb-qty';
    this.hpQtyEl.textContent = '0';
    this.hpCdEl = this.makeCd();
    hpBtn.append(this.hpImgEl, this.hpFallbackEl, this.hpQtyEl, this.hpCdEl, this.makeKey('Q'));
    hpBtn.addEventListener('click', () => this.actions.onUsePotion(ITEM_ID.RED_POTION));
    this.root.appendChild(hpBtn);

    // E MP Potion
    const mpBtn = this.makeCircle('btn-potion-mp', 'spark-hb-slot spark-hb-mp', 'E: Mana Cell');
    this.mpImgEl = document.createElement('img');
    this.mpImgEl.alt = 'Mana Cell';
    this.mpImgEl.className = 'ro-hidden';
    this.mpFallbackEl = createFallbackItemIcon(ITEM_ID.MANA_CELL, 24);
    this.mpQtyEl = document.createElement('span');
    this.mpQtyEl.className = 'spark-hb-qty';
    this.mpQtyEl.textContent = '0';
    this.mpCdEl = this.makeCd();
    mpBtn.append(this.mpImgEl, this.mpFallbackEl, this.mpQtyEl, this.mpCdEl, this.makeKey('E'));
    mpBtn.addEventListener('click', () => this.actions.onUsePotion(ITEM_ID.MANA_CELL));
    this.root.appendChild(mpBtn);

    // Contextual F Interact button
    this.interactBtn = this.makeCircle('btn-interact-f', 'spark-hb-slot spark-hb-interact ro-hidden', 'F: Interact');
    this.interactBtn.append(createInteractIcon(22), this.makeKey('F'));
    this.interactBtn.addEventListener('click', () => {
      if (this.nearbyInteractId > 0) this.actions.onInteract(this.nearbyInteractId);
    });
    this.root.appendChild(this.interactBtn);
  }

  private makeCircle(id: string, cls: string, title: string): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.id = id;
    btn.type = 'button';
    btn.className = cls;
    btn.title = title;
    btn.setAttribute('aria-label', title);
    return btn;
  }

  private makeCd(): HTMLDivElement {
    const div = document.createElement('div');
    div.className = 'spark-hb-cd';
    return div;
  }

  private makeKey(label: string): HTMLSpanElement {
    const span = document.createElement('span');
    span.className = 'spark-hb-key';
    span.textContent = label;
    return span;
  }
}
