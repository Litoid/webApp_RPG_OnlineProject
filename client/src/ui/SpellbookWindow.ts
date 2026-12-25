// made by alienGraphs | client/src/ui/SpellbookWindow.ts
import {
  MAX_SPELL_LEVEL,
  SPELLBOOK_SPELLS,
  SPELL_ELEMENT,
  TICK_MS,
  getSpellById,
} from '@rpg/shared';
import type { WorldStateStore } from '../net/WorldStateStore.js';
import type { SparkArtProvider } from './HudTopLeft.js';

const ELEMENT_ROWS = [
  { element: SPELL_ELEMENT.FIRE, label: 'Fire' },
  { element: SPELL_ELEMENT.ICE, label: 'Ice' },
  { element: SPELL_ELEMENT.LIGHTNING, label: 'Bolt' },
  { element: SPELL_ELEMENT.VOID, label: 'Void' },
] as const;

// ===== SPELLBOOK WINDOW (4x3 ELEMENTS + BINDINGS) =====
export class SpellbookWindow {
  readonly root: HTMLDivElement;
  private readonly store: WorldStateStore;
  private readonly onSpellbookOp: (subOp: number, spellId: number, hotbarSlot: number) => void;
  private art: SparkArtProvider = {};

  private ptsEl!: HTMLSpanElement;
  private spellBtns: Map<number, HTMLButtonElement> = new Map();
  private spellImgs: Map<number, HTMLImageElement> = new Map();
  private spellLvEls: Map<number, HTMLSpanElement> = new Map();
  private detailTitleEl!: HTMLDivElement;
  private detailMetaEl!: HTMLDivElement;
  private detailDescEl!: HTMLDivElement;
  private lvUpBtn!: HTMLButtonElement;
  private selectedSpellId = 1;

  constructor(
    store: WorldStateStore,
    onSpellbookOp: (subOp: number, spellId: number, hotbarSlot: number) => void,
  ) {
    this.store = store;
    this.onSpellbookOp = onSpellbookOp;
    this.root = document.createElement('div');
    this.root.id = 'ro-spellbook-win';
    this.root.className = 'spark-win spark-win-spells ro-hidden';
    this.buildDom();
  }

  setArtProvider(art: SparkArtProvider): void {
    this.art = art;
    this.refreshIcons();
  }

  toggle(): void {
    this.root.classList.toggle('ro-hidden');
    if (!this.root.classList.contains('ro-hidden')) {
      this.refreshIcons();
      this.update();
    }
  }

  close(): void {
    this.root.classList.add('ro-hidden');
  }

  update(): void {
    if (this.root.classList.contains('ro-hidden')) return;
    this.ptsEl.textContent = `Points: ${this.store.skillPoints}`;

    for (let i = 0; i < SPELLBOOK_SPELLS.length; i++) {
      const s = SPELLBOOK_SPELLS[i]!;
      const lv = this.store.spellLevels[s.spellId] ?? 0;
      const btn = this.spellBtns.get(s.spellId);
      const lvEl = this.spellLvEls.get(s.spellId);
      if (btn) {
        btn.classList.toggle('spark-locked', lv <= 0);
        btn.classList.toggle('spark-sel', s.spellId === this.selectedSpellId);
      }
      if (lvEl) lvEl.textContent = `${lv}`;
    }

    const sel = getSpellById(this.selectedSpellId) ?? SPELLBOOK_SPELLS[0]!;
    const lv = this.store.spellLevels[sel.spellId] ?? 0;
    const cdSec = ((sel.cooldownTicks * TICK_MS) / 1000).toFixed(1);
    this.detailTitleEl.textContent = sel.name;
    this.detailMetaEl.textContent = `Lv ${lv} | ${sel.spCost} MP | ${cdSec}s`;
    this.detailDescEl.textContent = sel.description;
    this.lvUpBtn.disabled = this.store.skillPoints <= 0 || lv >= MAX_SPELL_LEVEL;
  }

  private refreshIcons(): void {
    for (let i = 0; i < SPELLBOOK_SPELLS.length; i++) {
      const s = SPELLBOOK_SPELLS[i]!;
      const img = this.spellImgs.get(s.spellId);
      const url = this.art.getSpellIconUrl?.(s.spellId);
      if (img && url) img.src = url;
    }
  }

  private buildDom(): void {
    const hdr = document.createElement('div');
    hdr.className = 'spark-win-hdr';
    const title = document.createElement('span');
    title.textContent = 'Spellbook (K)';
    const meta = document.createElement('div');
    meta.className = 'spark-hdr-meta';
    this.ptsEl = document.createElement('span');
    this.ptsEl.textContent = 'Points: 0';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'spark-close-btn';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => this.close());
    meta.append(this.ptsEl, closeBtn);
    hdr.append(title, meta);

    const body = document.createElement('div');
    body.className = 'spark-win-body';

    const grid = document.createElement('div');
    grid.className = 'spark-spell-grid';
    for (let r = 0; r < ELEMENT_ROWS.length; r++) {
      const rowSpec = ELEMENT_ROWS[r]!;
      const row = document.createElement('div');
      row.className = 'spark-spell-row';
      const lbl = document.createElement('span');
      lbl.className = `spark-elem-lbl spark-elem-${rowSpec.element}`;
      lbl.textContent = rowSpec.label;
      row.appendChild(lbl);

      const rowSpells = SPELLBOOK_SPELLS.filter((s) => s.element === rowSpec.element);
      for (let c = 0; c < rowSpells.length; c++) {
        const sp = rowSpells[c]!;
        const orb = document.createElement('button');
        orb.type = 'button';
        orb.className = 'spark-spell-orb';
        orb.draggable = true;
        orb.title = sp.name;
        const img = document.createElement('img');
        img.alt = sp.name;
        const lvEl = document.createElement('span');
        lvEl.className = 'spark-spell-lv';
        lvEl.textContent = '0';
        orb.append(img, lvEl);
        orb.addEventListener('click', () => {
          this.selectedSpellId = sp.spellId;
          this.update();
        });
        orb.addEventListener('dragstart', (ev) => {
          ev.dataTransfer?.setData('text/plain', `${sp.spellId}`);
        });
        this.spellBtns.set(sp.spellId, orb);
        this.spellImgs.set(sp.spellId, img);
        this.spellLvEls.set(sp.spellId, lvEl);
        row.appendChild(orb);
      }
      grid.appendChild(row);
    }

    const detail = document.createElement('div');
    detail.className = 'spark-spell-detail';
    const top = document.createElement('div');
    top.className = 'spark-spell-detail-top';
    const infoLeft = document.createElement('div');
    this.detailTitleEl = document.createElement('div');
    this.detailTitleEl.style.cssText = 'font-weight:800;font-size:13px;color:#fff;';
    this.detailMetaEl = document.createElement('div');
    this.detailMetaEl.style.cssText = 'font-size:11px;color:#ffe07d;font-variant-numeric:tabular-nums;';
    infoLeft.append(this.detailTitleEl, this.detailMetaEl);
    this.lvUpBtn = document.createElement('button');
    this.lvUpBtn.type = 'button';
    this.lvUpBtn.className = 'ro-btn spark-btn-ok';
    this.lvUpBtn.textContent = '+ Lv Up';
    this.lvUpBtn.addEventListener('click', () => {
      this.onSpellbookOp(0, this.selectedSpellId, 0);
    });
    top.append(infoLeft, this.lvUpBtn);

    this.detailDescEl = document.createElement('div');
    this.detailDescEl.style.cssText = 'font-size:11px;color:#cdd8f8;';

    const bindRow = document.createElement('div');
    bindRow.className = 'spark-bind-row';
    const bindLbl = document.createElement('span');
    bindLbl.textContent = 'Bind to Key:';
    bindRow.appendChild(bindLbl);
    for (let k = 0; k < 4; k++) {
      const kBtn = document.createElement('button');
      kBtn.type = 'button';
      kBtn.className = 'ro-btn';
      kBtn.textContent = `[${k + 1}]`;
      kBtn.addEventListener('click', () => {
        this.onSpellbookOp(1, this.selectedSpellId, k);
      });
      bindRow.appendChild(kBtn);
    }

    detail.append(top, this.detailDescEl, bindRow);
    body.append(grid, detail);
    this.root.append(hdr, body);
  }
}
