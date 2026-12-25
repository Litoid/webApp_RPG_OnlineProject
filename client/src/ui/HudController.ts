import {
  ENTITY_KIND,
  ITEM_ID,
  MAP_SIZE,
  SAFE_ZONE_MAX,
  SAFE_ZONE_MIN,
  SESSION_STATE,
  SKILL_SLOTS,
  isInSafeZone,
  remainingCooldownTicks,
  type SessionStateCode,
  type SkillSlotId,
} from '@rpg/shared';
import type { SkillHotkeyBar } from '../input/SkillHotkeyBar.js';
import type { WorldStateStore } from '../net/WorldStateStore.js';
import type { AssetManifest } from '../render/AssetManifest.js';

export interface HudCallbacks {
  onTestGhostIdle: () => void;
  onRotateLeft: () => void;
  onRotateRight: () => void;
}

export class HudController {
  private readonly store: WorldStateStore;
  private readonly assets: AssetManifest;
  private readonly hotkeys: SkillHotkeyBar;
  private readonly callbacks: HudCallbacks;

  private nameEl!: HTMLSpanElement;
  private hpFillEl!: HTMLDivElement;
  private hpTextEl!: HTMLSpanElement;
  private spFillEl!: HTMLDivElement;
  private spTextEl!: HTMLSpanElement;
  private coordsEl!: HTMLSpanElement;
  private zoneBadgeEl!: HTMLSpanElement;
  private sessionBadgeEl!: HTMLSpanElement;
  private minimapWinEl!: HTMLDivElement;
  private minimapCanvas!: HTMLCanvasElement;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private inventoryWinEl!: HTMLDivElement;
  private jellopyQtyEl!: HTMLSpanElement;
  private potionQtyEl!: HTMLSpanElement;
  private cardQtyEl!: HTMLSpanElement;
  private logWinEl!: HTMLDivElement;
  private logBodyEl!: HTMLDivElement;
  private readonly cdOverlays: HTMLDivElement[] = [];
  private readonly logLines: string[] = [];

  private playerName = 'Novice';
  private sessionState: SessionStateCode = SESSION_STATE.OFFLINE;

  constructor(
    store: WorldStateStore,
    assets: AssetManifest,
    hotkeys: SkillHotkeyBar,
    callbacks: HudCallbacks,
  ) {
    this.store = store;
    this.assets = assets;
    this.hotkeys = hotkeys;
    this.callbacks = callbacks;
  }

  mount(rootEl: HTMLElement): void {
    rootEl.textContent = '';

    const basicWin = document.createElement('div');
    basicWin.id = 'ro-basic-info';
    basicWin.className = 'ro-window ro-basic-info';
    const basicTitle = document.createElement('div');
    basicTitle.className = 'ro-titlebar';
    basicTitle.textContent = 'Basic Info';
    const basicBody = document.createElement('div');
    basicBody.className = 'ro-window-body';

    const playerRow = document.createElement('div');
    playerRow.className = 'ro-player-row';
    this.nameEl = document.createElement('span');
    this.nameEl.textContent = this.playerName;
    const jobEl = document.createElement('span');
    jobEl.textContent = 'Lv.1 Novice';
    playerRow.append(this.nameEl, jobEl);

    const hpRow = this.createMeter('HP', 'ro-meter-fill-hp');
    this.hpFillEl = hpRow.fill;
    this.hpTextEl = hpRow.text;

    const spRow = this.createMeter('SP', 'ro-meter-fill-sp');
    this.spFillEl = spRow.fill;
    this.spTextEl = spRow.text;

    const metaRow = document.createElement('div');
    metaRow.className = 'ro-meta-row';
    this.coordsEl = document.createElement('span');
    this.coordsEl.textContent = '(64, 64)';
    this.zoneBadgeEl = document.createElement('span');
    this.zoneBadgeEl.className = 'ro-badge ro-badge-safe';
    this.zoneBadgeEl.textContent = 'Safe';
    this.sessionBadgeEl = document.createElement('span');
    this.sessionBadgeEl.className = 'ro-badge';
    this.sessionBadgeEl.textContent = 'OFFLINE';
    metaRow.append(this.coordsEl, this.zoneBadgeEl, this.sessionBadgeEl);

    const debugRow = document.createElement('div');
    debugRow.className = 'ro-debug-row';
    const ghostBtn = document.createElement('button');
    ghostBtn.id = 'btn-test-ghost';
    ghostBtn.type = 'button';
    ghostBtn.className = 'ro-btn ro-debug-btn';
    ghostBtn.textContent = 'Test Ghost-Idle Now';
    ghostBtn.addEventListener('click', () => this.callbacks.onTestGhostIdle());
    debugRow.appendChild(ghostBtn);

    basicBody.append(playerRow, hpRow.row, spRow.row, metaRow, debugRow);
    basicWin.append(basicTitle, basicBody);

    this.minimapWinEl = document.createElement('div');
    this.minimapWinEl.id = 'ro-minimap-win';
    this.minimapWinEl.className = 'ro-window ro-minimap-win';
    const mmTitle = document.createElement('div');
    mmTitle.className = 'ro-titlebar';
    mmTitle.textContent = 'Prontera Field';
    this.minimapCanvas = document.createElement('canvas');
    this.minimapCanvas.width = MAP_SIZE;
    this.minimapCanvas.height = MAP_SIZE;
    this.minimapCanvas.className = 'ro-minimap-canvas';
    this.minimapCtx = this.minimapCanvas.getContext('2d');
    this.minimapWinEl.append(mmTitle, this.minimapCanvas);

    this.inventoryWinEl = document.createElement('div');
    this.inventoryWinEl.id = 'ro-inventory-win';
    this.inventoryWinEl.className = 'ro-window ro-inventory-win ro-hidden';
    const invTitle = document.createElement('div');
    invTitle.className = 'ro-titlebar';
    invTitle.textContent = 'Inventory (Alt+E)';
    const invBody = document.createElement('div');
    invBody.className = 'ro-window-body ro-inv-grid';
    const rowJ = this.createInvRow('Jellopy');
    const rowP = this.createInvRow('Red Potion');
    const rowC = this.createInvRow('Golden Poring Card');
    this.jellopyQtyEl = rowJ.qty;
    this.potionQtyEl = rowP.qty;
    this.cardQtyEl = rowC.qty;
    invBody.append(rowJ.el, rowP.el, rowC.el);
    this.inventoryWinEl.append(invTitle, invBody);

    const skillWrap = document.createElement('div');
    skillWrap.className = 'ro-skillbar-wrap';

    const quickTools = document.createElement('div');
    quickTools.className = 'ro-quick-tools';
    quickTools.append(
      this.createToolBtn('btn-cam-left', '↺', () => this.callbacks.onRotateLeft()),
      this.createToolBtn('btn-cam-right', '↻', () => this.callbacks.onRotateRight()),
      this.createToolBtn('btn-toggle-inv', 'Bag', () => this.toggleInventory()),
      this.createToolBtn('btn-toggle-map', 'Map', () => this.toggleMinimap()),
      this.createToolBtn('btn-toggle-log', 'Log', () => this.toggleLog()),
    );

    const skillBar = document.createElement('div');
    skillBar.id = 'ro-skillbar';
    skillBar.className = 'ro-window ro-skillbar';
    const names = ['Soul Bolt', 'First Aid', 'Magnum Break'];
    for (let i = 0; i < SKILL_SLOTS.length; i++) {
      const spec = SKILL_SLOTS[i]!;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `btn-skill-f${i + 1}`;
      btn.className = 'ro-skill-slot';
      btn.title = `F${i + 1} ${names[i]} (${spec.spCost} SP)`;

      const img = document.createElement('img');
      img.src = this.assets.getSkillIconUrl(i);
      img.alt = names[i] ?? 'Skill';

      const keyTag = document.createElement('span');
      keyTag.className = 'ro-skill-key';
      keyTag.textContent = `F${i + 1}`;

      const spTag = document.createElement('span');
      spTag.className = 'ro-skill-sp';
      spTag.textContent = `${spec.spCost}`;

      const cdEl = document.createElement('div');
      cdEl.className = 'ro-skill-cd';
      this.cdOverlays.push(cdEl);

      btn.append(img, keyTag, spTag, cdEl);
      btn.addEventListener('click', () => this.hotkeys.triggerSlot(spec.slotId as SkillSlotId));
      skillBar.appendChild(btn);
    }

    skillWrap.append(quickTools, skillBar);

    this.logWinEl = document.createElement('div');
    this.logWinEl.id = 'ro-log-win';
    this.logWinEl.className = 'ro-log-win';
    this.logBodyEl = document.createElement('div');
    this.logBodyEl.className = 'ro-log-body';
    this.logWinEl.appendChild(this.logBodyEl);

    rootEl.append(basicWin, this.minimapWinEl, this.inventoryWinEl, skillWrap, this.logWinEl);
  }

  setPlayerName(name: string): void {
    this.playerName = name;
    if (this.nameEl) {
      this.nameEl.textContent = name;
    }
  }

  setSessionState(state: SessionStateCode): void {
    this.sessionState = state;
    if (!this.sessionBadgeEl) {
      return;
    }
    if (state === SESSION_STATE.ACTIVE) {
      this.sessionBadgeEl.className = 'ro-badge ro-badge-safe';
      this.sessionBadgeEl.textContent = 'ACTIVE';
    } else if (state === SESSION_STATE.GHOST_IDLE) {
      this.sessionBadgeEl.className = 'ro-badge ro-badge-ghost';
      this.sessionBadgeEl.textContent = 'GHOST IDLE · 0 COST';
    } else if (state === SESSION_STATE.RESYNCING) {
      this.sessionBadgeEl.className = 'ro-badge ro-badge-ghost';
      this.sessionBadgeEl.textContent = 'CHANNELING...';
    } else {
      this.sessionBadgeEl.className = 'ro-badge';
      this.sessionBadgeEl.textContent = 'OFFLINE';
    }
  }

  toggleInventory(): void {
    this.inventoryWinEl?.classList.toggle('ro-hidden');
  }

  toggleMinimap(): void {
    this.minimapWinEl?.classList.toggle('ro-hidden');
  }

  toggleLog(): void {
    this.logWinEl?.classList.toggle('ro-hidden');
  }

  appendLog(message: string): void {
    this.logLines.push(message);
    if (this.logLines.length > 40) {
      this.logLines.shift();
    }
    if (!this.logBodyEl) {
      return;
    }
    const line = document.createElement('div');
    line.className = 'ro-log-line';
    line.textContent = message;
    this.logBodyEl.appendChild(line);
    while (this.logBodyEl.childNodes.length > 40) {
      this.logBodyEl.firstChild?.remove();
    }
    this.logBodyEl.scrollTop = this.logBodyEl.scrollHeight;
  }

  update(): void {
    if (!this.hpFillEl) {
      return;
    }
    const hpPct = Math.max(0, Math.min(100, (this.store.selfHp / Math.max(1, this.store.selfMaxHp)) * 100));
    const spPct = Math.max(0, Math.min(100, (this.store.selfSp / Math.max(1, this.store.selfMaxSp)) * 100));
    this.hpFillEl.style.width = `${hpPct}%`;
    this.hpTextEl.textContent = `${this.store.selfHp} / ${this.store.selfMaxHp}`;
    this.spFillEl.style.width = `${spPct}%`;
    this.spTextEl.textContent = `${this.store.selfSp} / ${this.store.selfMaxSp}`;

    const tx = this.store.selfTx;
    const ty = this.store.selfTy;
    this.coordsEl.textContent = `(${tx}, ${ty})`;
    const safe = isInSafeZone(tx, ty);
    this.zoneBadgeEl.textContent = safe ? 'Safe' : 'Field';
    this.zoneBadgeEl.className = safe ? 'ro-badge ro-badge-safe' : 'ro-badge ro-badge-field';

    this.jellopyQtyEl.textContent = `${this.store.getItemQty(ITEM_ID.JELLOPY)}`;
    this.potionQtyEl.textContent = `${this.store.getItemQty(ITEM_ID.RED_POTION)}`;
    this.cardQtyEl.textContent = `${this.store.getItemQty(ITEM_ID.GOLDEN_PORING_CARD)}`;

    for (let i = 0; i < SKILL_SLOTS.length; i++) {
      const cdEl = this.cdOverlays[i];
      const spec = SKILL_SLOTS[i]!;
      const readyAt = this.store.skillReadyAtTicks[i] ?? 0;
      const remain = remainingCooldownTicks(this.store.lastServerTick, readyAt);
      if (!cdEl) {
        continue;
      }
      if (remain > 0) {
        const frac = Math.min(1, remain / spec.cooldownTicks);
        const deg = Math.round(frac * 360);
        cdEl.style.display = 'block';
        cdEl.style.background = `conic-gradient(rgba(12, 18, 30, 0.72) ${deg}deg, transparent ${deg}deg)`;
      } else {
        cdEl.style.display = 'none';
      }
    }

    this.renderMinimap();
  }

  private renderMinimap(): void {
    const ctx = this.minimapCtx;
    if (!ctx || this.minimapWinEl.classList.contains('ro-hidden')) {
      return;
    }
    ctx.fillStyle = '#4e9e46';
    ctx.fillRect(0, 0, MAP_SIZE, MAP_SIZE);
    ctx.fillStyle = '#dfd0b0';
    ctx.fillRect(
      SAFE_ZONE_MIN,
      SAFE_ZONE_MIN,
      SAFE_ZONE_MAX - SAFE_ZONE_MIN + 1,
      SAFE_ZONE_MAX - SAFE_ZONE_MIN + 1,
    );
    ctx.strokeStyle = '#fff0a8';
    ctx.lineWidth = 1;
    ctx.strokeRect(
      SAFE_ZONE_MIN + 0.5,
      SAFE_ZONE_MIN + 0.5,
      SAFE_ZONE_MAX - SAFE_ZONE_MIN,
      SAFE_ZONE_MAX - SAFE_ZONE_MIN,
    );

    for (let i = 0; i < this.store.entities.length; i++) {
      const ent = this.store.entities[i];
      if (!ent || !ent.active) {
        continue;
      }
      if (ent.kind === ENTITY_KIND.MONSTER) {
        ctx.fillStyle = '#ff4f6d';
        ctx.fillRect(ent.tx - 1, ent.ty - 1, 3, 3);
      } else if (ent.kind === ENTITY_KIND.GROUND_DROP) {
        ctx.fillStyle = '#ffe052';
        ctx.fillRect(ent.tx, ent.ty, 2, 2);
      } else if (ent.entityId !== this.store.selfId) {
        ctx.fillStyle = '#73d0ff';
        ctx.fillRect(ent.tx - 1, ent.ty - 1, 3, 3);
      }
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(this.store.selfTx - 2, this.store.selfTy - 2, 4, 4);
  }

  private createMeter(label: string, fillClass: string): { row: HTMLDivElement; fill: HTMLDivElement; text: HTMLSpanElement } {
    const row = document.createElement('div');
    row.className = 'ro-meter-row';
    const lbl = document.createElement('span');
    lbl.className = 'ro-meter-label';
    lbl.textContent = label;
    const track = document.createElement('div');
    track.className = 'ro-meter-track';
    const fill = document.createElement('div');
    fill.className = fillClass;
    const text = document.createElement('span');
    text.className = 'ro-meter-text';
    track.append(fill, text);
    row.append(lbl, track);
    return { row, fill, text };
  }

  private createInvRow(name: string): { el: HTMLDivElement; qty: HTMLSpanElement } {
    const el = document.createElement('div');
    el.className = 'ro-inv-item';
    const lbl = document.createElement('span');
    lbl.textContent = name;
    const qty = document.createElement('span');
    qty.textContent = '0';
    el.append(lbl, qty);
    return { el, qty };
  }

  private createToolBtn(id: string, label: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.id = id;
    btn.type = 'button';
    btn.className = 'ro-btn';
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    return btn;
  }
}
