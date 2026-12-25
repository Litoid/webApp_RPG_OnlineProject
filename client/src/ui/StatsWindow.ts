// made by alienGraphs | client/src/ui/StatsWindow.ts
import { computeDerivedStats, computeItemEffectiveStats, type PlayerBaseStats } from '@rpg/shared';
import type { WorldStateStore } from '../net/WorldStateStore.js';

type StatKey = keyof PlayerBaseStats;

const STAT_META: readonly { key: StatKey; label: string; tip: string }[] = [
  { key: 'str', label: 'STR', tip: 'Boosts physical Atk and Carry Weight capacity.' },
  { key: 'agi', label: 'AGI', tip: 'Boosts Evasion, Move Speed, and Lucky Dodge.' },
  { key: 'vit', label: 'VIT', tip: 'Boosts Max HP and physical Defense.' },
  { key: 'int', label: 'INT', tip: 'Boosts Max MP, Magic Atk, M.Def, and MP Regen.' },
  { key: 'dex', label: 'DEX', tip: 'Boosts Hit accuracy, Crit, and reduces Cooldowns.' },
  { key: 'luk', label: 'LUK', tip: 'Boosts Critical chance, Drop bonus, and Lucky Dodge.' },
];

// ===== STATS WINDOW (HEX RADAR + ALLOC + DERIVED) =====
export class StatsWindow {
  readonly root: HTMLDivElement;
  private readonly store: WorldStateStore;
  private readonly onAlloc: (dStr: number, dAgi: number, dVit: number, dInt: number, dDex: number, dLuk: number) => void;
  private pending: PlayerBaseStats = { str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 };

  private radarCanvas!: HTMLCanvasElement;
  private radarCtx!: CanvasRenderingContext2D | null;
  private tipBoxEl!: HTMLDivElement;
  private ptsEl!: HTMLDivElement;
  private baseEls: Record<StatKey, HTMLSpanElement> = {} as Record<StatKey, HTMLSpanElement>;
  private bonusEls: Record<StatKey, HTMLSpanElement> = {} as Record<StatKey, HTMLSpanElement>;
  private minusBtns: Record<StatKey, HTMLButtonElement> = {} as Record<StatKey, HTMLButtonElement>;
  private plusBtns: Record<StatKey, HTMLButtonElement> = {} as Record<StatKey, HTMLButtonElement>;
  private okBtn!: HTMLButtonElement;
  private derivedValEls: Map<string, HTMLSpanElement> = new Map();

  constructor(
    store: WorldStateStore,
    onAlloc: (dStr: number, dAgi: number, dVit: number, dInt: number, dDex: number, dLuk: number) => void,
  ) {
    this.store = store;
    this.onAlloc = onAlloc;
    this.root = document.createElement('div');
    this.root.id = 'ro-stats-win';
    this.root.className = 'spark-win spark-win-stats ro-hidden';
    this.buildDom();
  }

  toggle(): void {
    this.root.classList.toggle('ro-hidden');
    if (!this.root.classList.contains('ro-hidden')) this.update();
  }

  close(): void {
    this.root.classList.add('ro-hidden');
  }

  update(): void {
    if (this.root.classList.contains('ro-hidden')) return;
    const spent = this.pendingSum();
    const remain = Math.max(0, this.store.statPoints - spent);
    this.ptsEl.textContent = `Points to spend: ${remain}`;
    this.okBtn.disabled = spent === 0;

    const gear = this.sumGearBonuses();
    const preview: PlayerBaseStats = {
      str: this.store.baseStats.str + this.pending.str,
      agi: this.store.baseStats.agi + this.pending.agi,
      vit: this.store.baseStats.vit + this.pending.vit,
      int: this.store.baseStats.int + this.pending.int,
      dex: this.store.baseStats.dex + this.pending.dex,
      luk: this.store.baseStats.luk + this.pending.luk,
    };

    for (let i = 0; i < STAT_META.length; i++) {
      const k = STAT_META[i]!.key;
      this.baseEls[k].textContent = `${preview[k]}`;
      this.bonusEls[k].textContent = gear[k] > 0 ? `+${gear[k]}` : '+0';
      this.minusBtns[k].disabled = this.pending[k] <= 0;
      this.plusBtns[k].disabled = remain <= 0;
    }

    const equipIds = Array.from(this.store.equipIds);
    const equipRarities = Array.from(this.store.equipRarities);
    const d = computeDerivedStats(this.store.selfLevel, preview, equipIds, equipRarities);
    this.setDerived('HP', `${d.maxHp}`);
    this.setDerived('MP', `${d.maxSp}`);
    this.setDerived('Atk', `${d.atk}`);
    this.setDerived('Def', `${d.def}`);
    this.setDerived('M.Atk', `${d.matk}`);
    this.setDerived('M.Def', `${d.mdef}`);
    this.setDerived('Hit', `${d.hit}`);
    this.setDerived('Evasion', `${d.evasion}`);
    this.setDerived('Critical', `${d.critPct}%`);
    this.setDerived('Move Spd', `${d.moveSpeedPct}%`);
    this.setDerived('Cooldown', `${d.cooldownMultPct}%`);
    this.setDerived('Carry', `${d.carryWeight}`);
    this.setDerived('Drop bonus', `+${d.dropBonusPct}%`);
    this.setDerived('Lucky dodge', `${d.luckyDodgePct}%`);

    this.drawRadar(preview, gear);
  }

  private drawRadar(base: PlayerBaseStats, gear: PlayerBaseStats): void {
    const ctx = this.radarCtx;
    if (!ctx) return;
    const w = this.radarCanvas.width;
    const h = this.radarCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const maxR = 68;
    ctx.clearRect(0, 0, w, h);

    // Concentric hexagon rings
    for (let ring = 1; ring <= 4; ring++) {
      const r = (maxR * ring) / 4;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 2;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(121, 184, 255, 0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Spokes & gold labels
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const values = STAT_META.map((m) => base[m.key] + gear[m.key]);
    const scaleMax = Math.max(12, ...values);

    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR);
      ctx.strokeStyle = 'rgba(121, 184, 255, 0.24)';
      ctx.stroke();
      ctx.fillStyle = '#ffe07d';
      ctx.fillText(STAT_META[i]!.label, cx + Math.cos(a) * (maxR + 17), cy + Math.sin(a) * (maxR + 17));
    }

    // Pink-red value polygon
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      const frac = Math.min(1, Math.max(0.12, (values[i] ?? 1) / scaleMax));
      const x = cx + Math.cos(a) * (maxR * frac);
      const y = cy + Math.sin(a) * (maxR * frac);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 86, 130, 0.42)';
    ctx.fill();
    ctx.strokeStyle = '#ff6b98';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Glowing vertex dots
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      const frac = Math.min(1, Math.max(0.12, (values[i] ?? 1) / scaleMax));
      const x = cx + Math.cos(a) * (maxR * frac);
      const y = cy + Math.sin(a) * (maxR * frac);
      ctx.fillStyle = '#ffe0ee';
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private sumGearBonuses(): PlayerBaseStats {
    const out: PlayerBaseStats = { str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 };
    for (let i = 0; i < this.store.equipIds.length; i++) {
      const id = this.store.equipIds[i] ?? 0;
      if (id <= 0) continue;
      const eff = computeItemEffectiveStats(id, this.store.equipRarities[i] ?? 0);
      out.str += eff.str; out.agi += eff.agi; out.vit += eff.vit;
      out.int += eff.int; out.dex += eff.dex; out.luk += eff.luk;
    }
    return out;
  }

  private pendingSum(): number {
    return this.pending.str + this.pending.agi + this.pending.vit + this.pending.int + this.pending.dex + this.pending.luk;
  }

  private resetPending(): void {
    this.pending = { str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 };
    this.update();
  }

  private setDerived(key: string, val: string): void {
    const el = this.derivedValEls.get(key);
    if (el) el.textContent = val;
  }

  private buildDom(): void {
    const hdr = document.createElement('div');
    hdr.className = 'spark-win-hdr';
    const title = document.createElement('span');
    title.textContent = 'Character Stats (C)';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'spark-close-btn';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => this.close());
    hdr.append(title, closeBtn);

    const body = document.createElement('div');
    body.className = 'spark-win-body spark-stats-grid';

    // Left: radar + tip
    const radarCol = document.createElement('div');
    radarCol.className = 'spark-radar-col';
    this.radarCanvas = document.createElement('canvas');
    this.radarCanvas.width = 196;
    this.radarCanvas.height = 196;
    this.radarCanvas.className = 'spark-radar-canvas';
    this.radarCtx = this.radarCanvas.getContext('2d');
    this.tipBoxEl = document.createElement('div');
    this.tipBoxEl.className = 'spark-tip-box';
    this.tipBoxEl.textContent = 'Hover or tap a stat row to see its combat effect.';
    radarCol.append(this.radarCanvas, this.tipBoxEl);

    // Middle: point allocation
    const allocCol = document.createElement('div');
    this.ptsEl = document.createElement('div');
    this.ptsEl.className = 'spark-pts-hdr';
    this.ptsEl.textContent = 'Points to spend: 0';
    allocCol.appendChild(this.ptsEl);

    for (let i = 0; i < STAT_META.length; i++) {
      const m = STAT_META[i]!;
      const row = document.createElement('div');
      row.className = 'spark-stat-row';
      row.addEventListener('mouseenter', () => { this.tipBoxEl.textContent = `${m.label}: ${m.tip}`; });
      row.addEventListener('click', () => { this.tipBoxEl.textContent = `${m.label}: ${m.tip}`; });
      const lbl = document.createElement('span');
      lbl.className = 'spark-stat-lbl';
      lbl.textContent = m.label;
      const baseEl = document.createElement('span');
      baseEl.className = 'spark-stat-base';
      const bonusEl = document.createElement('span');
      bonusEl.className = 'spark-stat-bonus';
      const minusBtn = document.createElement('button');
      minusBtn.type = 'button';
      minusBtn.className = 'spark-pm-btn spark-pm-minus';
      minusBtn.textContent = '−';
      minusBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (this.pending[m.key] > 0) { this.pending[m.key] -= 1; this.update(); }
      });
      const plusBtn = document.createElement('button');
      plusBtn.type = 'button';
      plusBtn.className = 'spark-pm-btn spark-pm-plus';
      plusBtn.textContent = '+';
      plusBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (this.store.statPoints - this.pendingSum() > 0) { this.pending[m.key] += 1; this.update(); }
      });
      this.baseEls[m.key] = baseEl;
      this.bonusEls[m.key] = bonusEl;
      this.minusBtns[m.key] = minusBtn;
      this.plusBtns[m.key] = plusBtn;
      row.append(lbl, baseEl, bonusEl, minusBtn, plusBtn);
      allocCol.appendChild(row);
    }

    const actions = document.createElement('div');
    actions.className = 'spark-stat-actions';
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'ro-btn spark-btn-reset';
    resetBtn.textContent = 'Reset';
    resetBtn.addEventListener('click', () => this.resetPending());
    this.okBtn = document.createElement('button');
    this.okBtn.type = 'button';
    this.okBtn.className = 'ro-btn spark-btn-ok';
    this.okBtn.textContent = 'OK';
    this.okBtn.addEventListener('click', () => {
      if (this.pendingSum() <= 0) return;
      const p = this.pending;
      this.onAlloc(p.str, p.agi, p.vit, p.int, p.dex, p.luk);
      this.resetPending();
    });
    actions.append(resetBtn, this.okBtn);
    allocCol.appendChild(actions);

    // Right: derived totals
    const derivedCol = document.createElement('div');
    derivedCol.className = 'spark-derived-list';
    const keys = [
      'HP', 'MP', 'Atk', 'Def', 'M.Atk', 'M.Def', 'Hit', 'Evasion',
      'Critical', 'Move Spd', 'Cooldown', 'Carry', 'Drop bonus', 'Lucky dodge',
    ];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i]!;
      const item = document.createElement('div');
      item.className = 'spark-derived-item';
      const kEl = document.createElement('span');
      kEl.className = 'spark-derived-k';
      kEl.textContent = k;
      const vEl = document.createElement('span');
      vEl.className = 'spark-derived-v';
      vEl.textContent = '0';
      this.derivedValEls.set(k, vEl);
      item.append(kEl, vEl);
      derivedCol.appendChild(item);
    }

    body.append(radarCol, allocCol, derivedCol);
    this.root.append(hdr, body);
  }
}
