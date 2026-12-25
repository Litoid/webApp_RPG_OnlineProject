import {
  ENTITY_KIND,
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
import type { NetTelemetry } from '../net/WsTransportTypes.js';
import type { AssetManifest } from '../render/AssetManifest.js';
import { DeathModal } from './DeathModal.js';
import { createAudioMutedIcon, createAudioOnIcon, createFallbackItemIcon } from './HudIcons.js';
import {
  BAG_ITEM_NAMES,
  BAG_SLOT_ITEMS,
  buildBasicInfoWindow,
  buildInventoryWindow,
  buildLogWindow,
  buildMinimapWindow,
  buildSkillAreaWindow,
  type BagRefs,
  type BasicInfoRefs,
  type LogRefs,
  type MinimapRefs,
  type SkillAreaRefs,
} from './HudWindows.js';

export interface HudCallbacks {
  onTriggerSkill: (slotId: SkillSlotId) => void;
  onTestGhostIdle: () => void;
  onToggleMute: () => boolean | void;
  onRequestRespawn: () => void;
}

export class HudController {
  private readonly store: WorldStateStore;
  private readonly assets: AssetManifest;
  private readonly hotkeys: SkillHotkeyBar;
  private readonly callbacks: HudCallbacks;
  private readonly deathModal: DeathModal;

  private basic!: BasicInfoRefs;
  private minimap!: MinimapRefs;
  private bag!: BagRefs;
  private skills!: SkillAreaRefs;
  private log!: LogRefs;
  private minimapCollapsed = false;
  private itemIcons: Record<number, string> = {};
  private muted = false;
  private readonly logLines: string[] = [];
  private playerName = 'Novice';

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
    this.deathModal = new DeathModal(() => this.callbacks.onRequestRespawn());
  }

  mount(rootEl: HTMLElement): void {
    rootEl.textContent = '';
    this.basic = buildBasicInfoWindow(this.playerName, this.store.selfLevel, () => {
      this.callbacks.onTestGhostIdle();
    });
    this.minimap = buildMinimapWindow(() => this.toggleMinimap());
    this.bag = buildInventoryWindow();
    this.skills = buildSkillAreaWindow(
      this.assets,
      this.muted ? createAudioMutedIcon(20) : createAudioOnIcon(20),
      () => this.toggleInventory(),
      () => this.toggleLog(),
      () => {
        const res = this.callbacks.onToggleMute();
        this.setMuted(typeof res === 'boolean' ? res : !this.muted);
      },
      (slotId) => {
        if (this.callbacks.onTriggerSkill) {
          this.callbacks.onTriggerSkill(slotId);
        } else {
          this.hotkeys.triggerSlot(slotId);
        }
      },
    );
    this.log = buildLogWindow();
    rootEl.append(this.basic.root, this.minimap.root, this.bag.root, this.skills.root, this.log.root);
    this.deathModal.mount(rootEl);
    this.refreshBagIcons();
  }

  setPlayerName(name: string): void {
    this.playerName = name;
    if (this.basic) {
      this.basic.nameEl.textContent = name;
    }
  }

  setItemIcons(icons: Record<number, string>): void {
    this.itemIcons = { ...icons };
    this.refreshBagIcons();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (!this.skills) return;
    this.skills.muteBtn.textContent = '';
    this.skills.muteBtn.appendChild(muted ? createAudioMutedIcon(20) : createAudioOnIcon(20));
    const label = muted ? 'Unmute Audio' : 'Mute Audio';
    this.skills.muteBtn.title = label;
    this.skills.muteBtn.setAttribute('aria-label', label);
  }

  setSessionState(state: SessionStateCode): void {
    if (!this.basic) return;
    const badge = this.basic.sessionBadgeEl;
    if (state === SESSION_STATE.ACTIVE) {
      badge.className = 'ro-badge ro-badge-safe';
      badge.textContent = 'ACTIVE';
    } else if (state === SESSION_STATE.GHOST_IDLE) {
      badge.className = 'ro-badge ro-badge-ghost';
      badge.textContent = 'GHOST IDLE · 0 COST';
    } else if (state === SESSION_STATE.RESYNCING) {
      badge.className = 'ro-badge ro-badge-ghost';
      badge.textContent = 'CHANNELING...';
    } else {
      badge.className = 'ro-badge';
      badge.textContent = 'OFFLINE';
    }
  }

  toggleInventory(): void {
    this.bag?.root.classList.toggle('ro-hidden');
  }

  toggleMinimap(): void {
    this.minimapCollapsed = !this.minimapCollapsed;
    this.minimap?.canvas.classList.toggle('ro-hidden', this.minimapCollapsed);
    this.minimap?.root.classList.toggle('ro-minimap-collapsed', this.minimapCollapsed);
  }

  toggleLog(): void {
    this.log?.bodyEl.classList.toggle('ro-hidden');
  }

  updateMonitor(fps: number, frameMs: number, telemetry: NetTelemetry): void {
    if (!this.log) return;
    const safeFps = Math.max(0, Math.round(fps));
    const safeFrameMs = Math.max(0, Math.round(frameMs));
    this.log.monitorDotEl.className = `ro-mon-dot ro-mon-${telemetry.stability.toLowerCase()}`;
    if (telemetry.stability === 'IDLE') {
      this.log.monitorTextEl.className = 'ro-mon-text ro-mon-text-idle';
      this.log.monitorTextEl.textContent = `${safeFps}fps ${safeFrameMs}ms | 0p/s 0B/s · IDLE`;
      return;
    }
    this.log.monitorTextEl.className = 'ro-mon-text';
    const pingLabel = telemetry.pingMs > 0 ? `${Math.round(telemetry.pingMs)}ms` : '--ms';
    this.log.monitorTextEl.textContent = `${safeFps}fps ${safeFrameMs}ms | ${pingLabel} | ${telemetry.packetsPerSec}p/s ${telemetry.bytesPerSec}B/s`;
  }

  appendLog(message: string): void {
    this.logLines.push(message);
    if (this.logLines.length > 40) this.logLines.shift();
    if (!this.log) return;
    const line = document.createElement('div');
    line.className = 'ro-log-line';
    line.textContent = message;
    this.log.bodyEl.appendChild(line);
    while (this.log.bodyEl.childNodes.length > 40) {
      this.log.bodyEl.firstChild?.remove();
    }
    this.log.bodyEl.scrollTop = this.log.bodyEl.scrollHeight;
  }

  update(): void {
    if (!this.basic) return;
    this.basic.jobEl.textContent = `Lv.${this.store.selfLevel} Novice`;
    const hpPct = Math.max(0, Math.min(100, (this.store.selfHp / Math.max(1, this.store.selfMaxHp)) * 100));
    const spPct = Math.max(0, Math.min(100, (this.store.selfSp / Math.max(1, this.store.selfMaxSp)) * 100));
    this.basic.hpFillEl.style.width = `${hpPct}%`;
    this.basic.hpTextEl.textContent = `${this.store.selfHp} / ${this.store.selfMaxHp}`;
    this.basic.spFillEl.style.width = `${spPct}%`;
    this.basic.spTextEl.textContent = `${this.store.selfSp} / ${this.store.selfMaxSp}`;

    const tx = this.store.selfTx;
    const ty = this.store.selfTy;
    this.basic.coordsEl.textContent = `(${tx}, ${ty})`;
    const safe = isInSafeZone(tx, ty);
    this.basic.zoneBadgeEl.textContent = safe ? 'Safe' : 'Field';
    this.basic.zoneBadgeEl.className = safe ? 'ro-badge ro-badge-safe' : 'ro-badge ro-badge-field';

    for (let i = 0; i < BAG_SLOT_ITEMS.length; i++) {
      const qty = this.store.getItemQty(BAG_SLOT_ITEMS[i]!);
      const qtyEl = this.bag.slotQtys[i];
      if (qtyEl) {
        qtyEl.textContent = `${qty}`;
        qtyEl.classList.toggle('ro-bag-qty-zero', qty <= 0);
      }
      this.bag.slotIcons[i]?.classList.toggle('ro-bag-icon-empty', qty <= 0);
    }

    for (let i = 0; i < SKILL_SLOTS.length; i++) {
      const cdEl = this.skills.cdOverlays[i];
      const spec = SKILL_SLOTS[i]!;
      const remain = remainingCooldownTicks(this.store.lastServerTick, this.store.skillReadyAtTicks[i] ?? 0);
      if (!cdEl) continue;
      if (remain > 0) {
        const deg = Math.round(Math.min(1, remain / spec.cooldownTicks) * 360);
        cdEl.style.display = 'block';
        cdEl.style.background = `conic-gradient(rgba(12, 18, 30, 0.72) ${deg}deg, transparent ${deg}deg)`;
      } else {
        cdEl.style.display = 'none';
      }
    }

    this.deathModal.sync(this.store.playerDead, this.store.deathAtMs);
    this.renderMinimap();
  }

  private refreshBagIcons(): void {
    if (!this.bag) return;
    for (let i = 0; i < BAG_SLOT_ITEMS.length; i++) {
      const iconWrap = this.bag.slotIcons[i];
      const itemId = BAG_SLOT_ITEMS[i]!;
      if (!iconWrap) continue;
      iconWrap.textContent = '';
      const url = this.itemIcons[itemId];
      if (url) {
        const img = document.createElement('img');
        img.src = url;
        img.alt = BAG_ITEM_NAMES[itemId] ?? 'Item';
        img.className = 'ro-bag-img';
        iconWrap.appendChild(img);
      } else {
        iconWrap.appendChild(createFallbackItemIcon(itemId, 26));
      }
    }
  }

  private renderMinimap(): void {
    const ctx = this.minimap.ctx;
    if (!ctx || this.minimapCollapsed || this.minimap.root.classList.contains('ro-hidden')) return;
    ctx.fillStyle = '#4e9e46';
    ctx.fillRect(0, 0, MAP_SIZE, MAP_SIZE);
    ctx.fillStyle = '#dfd0b0';
    ctx.fillRect(SAFE_ZONE_MIN, SAFE_ZONE_MIN, SAFE_ZONE_MAX - SAFE_ZONE_MIN + 1, SAFE_ZONE_MAX - SAFE_ZONE_MIN + 1);
    ctx.strokeStyle = '#fff0a8';
    ctx.lineWidth = 1;
    ctx.strokeRect(SAFE_ZONE_MIN + 0.5, SAFE_ZONE_MIN + 0.5, SAFE_ZONE_MAX - SAFE_ZONE_MIN, SAFE_ZONE_MAX - SAFE_ZONE_MIN);

    for (let i = 0; i < this.store.entities.length; i++) {
      const ent = this.store.entities[i];
      if (!ent || !ent.active) continue;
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
}
