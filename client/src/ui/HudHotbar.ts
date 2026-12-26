// made by alienGraphs | client/src/ui/HudHotbar.ts
import {
  ENTITY_KIND,
  ITEM_ID,
  TICK_MS,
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
  onAimScreenPos?: (clientX: number, clientY: number, spellId: number) => void;
  onAimReleaseCast?: (hotbarSlot: number, spellId: number, clientX: number, clientY: number) => void;
  onAimCancel?: () => void;
}

const POTION_CD_MS = 3000;
const DASH_CD_TICKS = 30;
const DRAG_THRESHOLD_PX = 12;

// ===== BOTTOM-RIGHT CIRCULAR HOTBAR (COOLDOWNS + 2-TAP & HOLD-DRAG AIMING) =====
export class HudHotbar {
  readonly root: HTMLDivElement;
  readonly cancelEl: HTMLDivElement;
  private readonly store: WorldStateStore;
  private readonly actions: HudHotbarActions;
  private art: SparkArtProvider = {};

  private dashCdEl!: HTMLDivElement;
  private dashNumEl!: HTMLSpanElement;
  private hpCdEl!: HTMLDivElement;
  private mpCdEl!: HTMLDivElement;
  private hpQtyEl!: HTMLSpanElement;
  private mpQtyEl!: HTMLSpanElement;
  private interactBtn!: HTMLButtonElement;
  private spellBtns: HTMLButtonElement[] = [];
  private spellImgs: HTMLImageElement[] = [];
  private spellCds: HTMLDivElement[] = [];
  private spellNums: HTMLSpanElement[] = [];
  private lastSpellIds: number[] = [0, 0, 0, 0];
  private nearbyInteractId = 0;

  private activeDragSlot = -1;
  private activeDragPointerId = -1;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragMoved = false;

  constructor(store: WorldStateStore, actions: HudHotbarActions) {
    this.store = store;
    this.actions = actions;
    this.root = document.createElement('div');
    this.root.id = 'ro-skillbar';
    this.root.className = 'spark-hotbar';
    this.cancelEl = document.createElement('div');
    this.cancelEl.id = 'spark-aim-cancel';
    this.cancelEl.className = 'spark-aim-cancel ro-hidden';
    this.cancelEl.textContent = '✕ Cancel';
    this.buildDom();
  }

  setArtProvider(art: SparkArtProvider): void {
    this.art = art;
    this.lastSpellIds = [-1, -1, -1, -1];
  }

  getNearbyInteractEntityId(): number {
    return this.nearbyInteractId;
  }

  update(nowMs: number): void {
    const dashRemain = remainingCooldownTicks(this.store.lastServerTick, this.store.warpReadyAtTick);
    this.applySweep(this.dashCdEl, this.dashNumEl, dashRemain / DASH_CD_TICKS, dashRemain * TICK_MS);

    for (let i = 0; i < 4; i++) {
      const spellId = this.store.hotbarSpells[i] ?? 0;
      const btn = this.spellBtns[i]!;
      const img = this.spellImgs[i]!;
      const url = spellId > 0 ? this.art.getSpellIconUrl?.(spellId) : undefined;
      if (spellId !== this.lastSpellIds[i]) {
        this.lastSpellIds[i] = spellId;
        const def = getSpellById(spellId);
        btn.title = def ? `${i + 1} ${def.name} (${def.spCost} MP)` : `Slot ${i + 1}`;
        if (url) { img.src = url; img.classList.remove('ro-hidden'); }
        else { img.classList.add('ro-hidden'); }
      } else if (url && img.getAttribute('src') !== url) {
        img.src = url;
        img.classList.remove('ro-hidden');
      }
      btn.classList.toggle('spark-hb-aim', spellId > 0 && this.store.aimSpellId === spellId);
      const spec = getSpellById(spellId);
      const slotReady = this.store.skillReadyAtTicks[i] ?? 0;
      const spellReady = spellId > 0 ? (this.store.spellReadyAtTicks[spellId] ?? 0) : 0;
      const readyAt = Math.max(slotReady, spellReady);
      const rem = remainingCooldownTicks(this.store.lastServerTick, readyAt);
      const totalTicks = spec ? Math.max(1, spec.cooldownTicks) : 1;
      this.applySweep(this.spellCds[i]!, this.spellNums[i]!, rem / totalTicks, rem * TICK_MS);
    }

    const hpQty = this.store.getItemQty(ITEM_ID.RED_POTION);
    const mpQty = this.store.getItemQty(ITEM_ID.MANA_CELL);
    this.hpQtyEl.textContent = `${hpQty}`;
    this.mpQtyEl.textContent = `${mpQty}`;
    const potRemMs = Math.max(0, this.store.potionReadyAtMs - nowMs);
    this.applySweep(this.hpCdEl, null, potRemMs / POTION_CD_MS, potRemMs);
    this.applySweep(this.mpCdEl, null, potRemMs / POTION_CD_MS, potRemMs);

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
      if (d <= bestDist) { bestDist = d; bestId = ent.entityId; }
    }
    return bestId;
  }

  private applySweep(el: HTMLDivElement, numEl: HTMLSpanElement | null, frac: number, remMs: number): void {
    const clamped = Math.max(0, Math.min(1, frac));
    if (clamped <= 0.005 || remMs <= 30) {
      el.style.display = 'none';
      if (numEl) numEl.style.display = 'none';
      return;
    }
    const deg = Math.round(clamped * 360);
    el.style.display = 'block';
    el.style.background = `conic-gradient(rgba(6, 8, 22, 0.82) ${deg}deg, transparent ${deg}deg)`;
    if (numEl) {
      numEl.style.display = 'flex';
      numEl.textContent = remMs >= 1000 ? `${(remMs / 1000).toFixed(1)}s` : `${(remMs / 1000).toFixed(1)}`;
    }
  }

  private isOverCancel(clientX: number, clientY: number): boolean {
    const r = this.cancelEl.getBoundingClientRect();
    const pad = 16;
    return clientX >= r.left - pad && clientX <= r.right + pad && clientY >= r.top - pad && clientY <= r.bottom + pad;
  }

  private finishDrag(ev: PointerEvent, slotIdx: number, btn: HTMLButtonElement): void {
    if (this.activeDragSlot !== slotIdx || ev.pointerId !== this.activeDragPointerId) return;
    ev.stopPropagation();
    const wasMoved = this.dragMoved;
    const spellId = this.store.hotbarSpells[slotIdx] ?? 0;
    this.activeDragSlot = -1;
    this.activeDragPointerId = -1;
    this.dragMoved = false;
    try { btn.releasePointerCapture(ev.pointerId); } catch { /* ignore */ }

    if (wasMoved) {
      const overCancel = this.isOverCancel(ev.clientX, ev.clientY);
      this.store.skillAimDragActive = false;
      this.store.skillAimCancelHover = false;
      this.cancelEl.classList.add('ro-hidden');
      this.cancelEl.classList.remove('is-hover');
      if (overCancel) {
        this.store.aimSpellId = 0;
        this.actions.onAimCancel?.();
      } else if (spellId > 0) {
        this.actions.onAimReleaseCast?.(slotIdx, spellId, ev.clientX, ev.clientY);
      }
      return;
    }

    // Plain tap (2-tap aim flow handled in Phase3Wiring)
    if (spellId > 0) this.actions.onTriggerSpellSlot(slotIdx, spellId);
  }

  private buildDom(): void {
    const dashBtn = this.makeCircle('btn-warp-dash', 'spark-hb-slot spark-hb-dash', 'Shift: Warp Dash');
    dashBtn.appendChild(createDashIcon(22));
    this.dashCdEl = this.makeCd();
    this.dashNumEl = this.makeCdNum();
    dashBtn.append(this.dashCdEl, this.dashNumEl, this.makeKey('Shift'));
    dashBtn.addEventListener('click', () => this.actions.onTriggerDash());
    this.root.appendChild(dashBtn);

    for (let i = 0; i < 4; i++) {
      const btn = this.makeCircle(`btn-skill-slot-${i + 1}`, 'spark-hb-slot', `Slot ${i + 1}`);
      btn.style.touchAction = 'none';
      const img = document.createElement('img');
      img.alt = `Spell ${i + 1}`;
      img.className = 'ro-hidden';
      const cd = this.makeCd();
      const num = this.makeCdNum();
      btn.append(img, cd, num, this.makeKey(`${i + 1}`));

      btn.addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0 && ev.pointerType === 'mouse') return;
        const spellId = this.store.hotbarSpells[i] ?? 0;
        if (spellId <= 0) return;
        ev.stopPropagation();
        this.activeDragSlot = i;
        this.activeDragPointerId = ev.pointerId;
        this.dragStartX = ev.clientX;
        this.dragStartY = ev.clientY;
        this.dragMoved = false;
        try { btn.setPointerCapture(ev.pointerId); } catch { /* ignore */ }
      });

      btn.addEventListener('pointermove', (ev) => {
        if (this.activeDragSlot !== i || ev.pointerId !== this.activeDragPointerId) return;
        ev.stopPropagation();
        const dist = Math.hypot(ev.clientX - this.dragStartX, ev.clientY - this.dragStartY);
        const spellId = this.store.hotbarSpells[i] ?? 0;
        if (!this.dragMoved && dist > DRAG_THRESHOLD_PX) {
          this.dragMoved = true;
          this.store.skillAimDragActive = true;
          this.store.aimSpellId = spellId;
          this.cancelEl.classList.remove('ro-hidden');
        }
        if (this.dragMoved) {
          const over = this.isOverCancel(ev.clientX, ev.clientY);
          this.store.skillAimCancelHover = over;
          this.cancelEl.classList.toggle('is-hover', over);
          if (!over && spellId > 0) this.actions.onAimScreenPos?.(ev.clientX, ev.clientY, spellId);
        }
      });

      btn.addEventListener('pointerup', (ev) => this.finishDrag(ev, i, btn));
      btn.addEventListener('pointercancel', (ev) => this.finishDrag(ev, i, btn));
      btn.addEventListener('dragover', (ev) => ev.preventDefault());
      btn.addEventListener('drop', (ev) => {
        ev.preventDefault();
        const raw = ev.dataTransfer?.getData('text/plain') ?? '';
        const spellId = Number(raw);
        if (spellId >= 1 && spellId <= 14) this.actions.onDropSpellOnHotbar(i, spellId);
      });

      this.spellBtns.push(btn);
      this.spellImgs.push(img);
      this.spellCds.push(cd);
      this.spellNums.push(num);
      this.root.appendChild(btn);
    }

    const hpBtn = this.makeCircle('btn-potion-hp', 'spark-hb-slot spark-hb-hp', 'Q: Health Tonic');
    hpBtn.appendChild(createFallbackItemIcon(ITEM_ID.RED_POTION, 24));
    this.hpQtyEl = document.createElement('span');
    this.hpQtyEl.className = 'spark-hb-qty';
    this.hpQtyEl.textContent = '0';
    this.hpCdEl = this.makeCd();
    hpBtn.append(this.hpQtyEl, this.hpCdEl, this.makeKey('Q'));
    hpBtn.addEventListener('click', () => this.actions.onUsePotion(ITEM_ID.RED_POTION));
    this.root.appendChild(hpBtn);

    const mpBtn = this.makeCircle('btn-potion-mp', 'spark-hb-slot spark-hb-mp', 'E: Mana Cell');
    mpBtn.appendChild(createFallbackItemIcon(ITEM_ID.MANA_CELL, 24));
    this.mpQtyEl = document.createElement('span');
    this.mpQtyEl.className = 'spark-hb-qty';
    this.mpQtyEl.textContent = '0';
    this.mpCdEl = this.makeCd();
    mpBtn.append(this.mpQtyEl, this.mpCdEl, this.makeKey('E'));
    mpBtn.addEventListener('click', () => this.actions.onUsePotion(ITEM_ID.MANA_CELL));
    this.root.appendChild(mpBtn);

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

  private makeCdNum(): HTMLSpanElement {
    const span = document.createElement('span');
    span.className = 'spark-hb-cd-num';
    span.style.display = 'none';
    return span;
  }

  private makeKey(label: string): HTMLSpanElement {
    const span = document.createElement('span');
    span.className = 'spark-hb-key';
    span.textContent = label;
    return span;
  }
}
