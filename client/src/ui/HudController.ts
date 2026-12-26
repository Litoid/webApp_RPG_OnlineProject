// made by alienGraphs | client/src/ui/HudController.ts
import { MAP_ID, type SessionStateCode, type SkillSlotId } from '@rpg/shared';
import type { SkillHotkeyBar } from '../input/SkillHotkeyBar.js';
import type { WorldStateStore } from '../net/WorldStateStore.js';
import type { NetTelemetry } from '../net/WsTransportTypes.js';
import type { AssetManifest } from '../render/AssetManifest.js';
import { DeathModal } from './DeathModal.js';
import { HudHotbar } from './HudHotbar.js';
import { HudMinimap } from './HudMinimap.js';
import { HudTopLeft, type PortraitMood, type SparkArtProvider } from './HudTopLeft.js';
import { buildLogWindow, type LogRefs } from './HudWindows.js';
import { InventoryWindow } from './InventoryWindow.js';
import { SocialAndModals } from './SocialAndModals.js';
import { SpellbookWindow } from './SpellbookWindow.js';
import { StatsWindow } from './StatsWindow.js';

export type { PortraitMood, SparkArtProvider };

export interface HudCallbacks {
  onTriggerSkill: (slotId: SkillSlotId) => void;
  onTestGhostIdle: () => void;
  onToggleMute: () => boolean | void;
  onRequestRespawn: () => void;
  onTriggerDash?: () => void;
  onTriggerSpellSlot?: (hotbarSlot: number, spellId: number) => void;
  onAimScreenPos?: (clientX: number, clientY: number, spellId: number) => void;
  onAimReleaseCast?: (hotbarSlot: number, spellId: number, clientX: number, clientY: number) => void;
  onAimCancel?: () => void;
  onUseItem?: (invSlot: number, action: number) => void;
  onUsePotion?: (itemId: number) => void;
  onAllocStats?: (dStr: number, dAgi: number, dVit: number, dInt: number, dDex: number, dLuk: number) => void;
  onSpellbookOp?: (subOp: number, spellId: number, hotbarSlot: number) => void;
  onInteract?: (targetEntityId: number) => void;
  onWarpSelect?: (mapId: number) => void;
  onSetSavePoint?: () => void;
  onSendChatEmote?: (emoteId: number, text: string) => void;
  onSetVolume?: (vol: number) => void;
  onSetDifficulty?: (difficulty: number) => void;
  onToggleFullscreen?: () => void;
  onToggleBgm?: () => boolean | void;
  onToggleMoveMode?: () => void;
  onCameraTilt?: () => void;
  onCameraRotate?: (deltaRad: number) => void;
  onEquipFeedback?: (kind: 'equip' | 'unequip', summary: string) => void;
}

// ===== HUD CONTROLLER (SPARK COORDINATOR) =====
export class HudController {
  private readonly store: WorldStateStore;
  private readonly hotkeys: SkillHotkeyBar;
  private readonly callbacks: HudCallbacks;
  private readonly deathModal: DeathModal;

  private topLeft!: HudTopLeft;
  private minimap!: HudMinimap;
  private hotbar!: HudHotbar;
  private statsWin!: StatsWindow;
  private invWin!: InventoryWindow;
  private spellWin!: SpellbookWindow;
  private social!: SocialAndModals;
  private log!: LogRefs;
  private art: SparkArtProvider = {};
  private itemIcons: Record<number, string> = {};
  private muted = false;
  private readonly logLines: string[] = [];
  private mounted = false;

  constructor(
    store: WorldStateStore,
    _assets: AssetManifest,
    hotkeys: SkillHotkeyBar,
    callbacks: HudCallbacks,
  ) {
    this.store = store;
    this.hotkeys = hotkeys;
    this.callbacks = callbacks;
    this.deathModal = new DeathModal(() => this.callbacks.onRequestRespawn());
  }

  mount(rootEl: HTMLElement): void {
    rootEl.textContent = '';

    this.topLeft = new HudTopLeft(this.store, {
      onToggleBag: () => this.toggleInventory(),
      onToggleStats: () => this.toggleStats(),
      onToggleSpellbook: () => this.toggleSpellbook(),
      onToggleEmotes: () => this.toggleEmotes(),
      onToggleSettings: () => this.toggleSettings(),
      onToggleFullscreen: () => this.callbacks.onToggleFullscreen?.(),
      onToggleBgm: () => {
        const res = this.callbacks.onToggleBgm?.();
        if (typeof res === 'boolean') this.setBgmMuted(res);
      },
    });
    this.minimap = new HudMinimap(this.store, {
      onToggleMoveMode: () => {
        if (this.callbacks.onToggleMoveMode) {
          this.callbacks.onToggleMoveMode();
        } else {
          this.store.running = !this.store.running;
          this.showToast(this.store.running ? 'Sprint Mode: RUN' : 'Walk Mode: WALK', 1400);
        }
      },
      onToggleFullscreen: () => this.callbacks.onToggleFullscreen?.(),
      onCameraTilt: () => this.callbacks.onCameraTilt?.(),
      onCameraRotate: (deltaRad) => this.callbacks.onCameraRotate?.(deltaRad),
    });
    this.hotbar = new HudHotbar(this.store, {
      onTriggerDash: () => this.callbacks.onTriggerDash?.(),
      onTriggerSpellSlot: (slot, spellId) => {
        if (this.callbacks.onTriggerSpellSlot) {
          this.callbacks.onTriggerSpellSlot(slot, spellId);
        } else {
          const fallbackSlot = Math.min(2, slot) as SkillSlotId;
          this.callbacks.onTriggerSkill ? this.callbacks.onTriggerSkill(fallbackSlot) : this.hotkeys.triggerSlot(fallbackSlot);
        }
      },
      onAimScreenPos: (cx, cy, spellId) => this.callbacks.onAimScreenPos?.(cx, cy, spellId),
      onAimReleaseCast: (slot, spellId, cx, cy) => this.callbacks.onAimReleaseCast?.(slot, spellId, cx, cy),
      onAimCancel: () => this.callbacks.onAimCancel?.(),
      onDropSpellOnHotbar: (slot, spellId) => this.callbacks.onSpellbookOp?.(1, spellId, slot),
      onUsePotion: (itemId) => {
        if (this.callbacks.onUsePotion) {
          this.callbacks.onUsePotion(itemId);
        } else {
          const slot = this.store.findBagSlotByItemId(itemId);
          if (slot >= 0) this.callbacks.onUseItem?.(slot, 0);
        }
      },
      onInteract: (entityId) => this.callbacks.onInteract?.(entityId),
    });
    this.statsWin = new StatsWindow(this.store, (dStr, dAgi, dVit, dInt, dDex, dLuk) => {
      this.callbacks.onAllocStats?.(dStr, dAgi, dVit, dInt, dDex, dLuk);
    });
    this.invWin = new InventoryWindow(
      this.store,
      (invSlot, action) => { this.callbacks.onUseItem?.(invSlot, action); },
      (kind, summary) => {
        this.showToast(summary, 2400);
        this.callbacks.onEquipFeedback?.(kind, summary);
      },
    );
    this.spellWin = new SpellbookWindow(this.store, (subOp, spellId, hotbarSlot) => {
      this.callbacks.onSpellbookOp?.(subOp, spellId, hotbarSlot);
    });
    this.social = new SocialAndModals({
      onSendChatEmote: (emoteId, text) => this.callbacks.onSendChatEmote?.(emoteId, text),
      onWarpSelect: (mapId) => this.callbacks.onWarpSelect?.(mapId),
      onSetSavePoint: () => this.callbacks.onSetSavePoint?.(),
      onSetVolume: (vol) => this.callbacks.onSetVolume?.(vol),
      onSetDifficulty: (difficulty) => this.callbacks.onSetDifficulty?.(difficulty),
      getDifficulty: () => this.store.difficulty,
      isInTown: () => this.store.currentMapId === MAP_ID.STARHAVEN_BASE,
      onToggleMute: () => {
        const res = this.callbacks.onToggleMute();
        this.setMuted(typeof res === 'boolean' ? res : !this.muted);
        return res;
      },
      onTestGhostIdle: () => this.callbacks.onTestGhostIdle(),
    });
    this.log = buildLogWindow();
    const monRow = this.log.root.querySelector('.ro-monitor-row');
    if (monRow) {
      const chatBtn = document.createElement('button');
      chatBtn.type = 'button';
      chatBtn.className = 'ro-log-toggle-btn';
      chatBtn.textContent = '💬';
      chatBtn.title = 'Toggle Chat / Log';
      chatBtn.setAttribute('aria-label', 'Toggle Chat Log');
      chatBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.toggleLog();
      });
      monRow.appendChild(chatBtn);
      monRow.addEventListener('click', () => this.toggleLog());
    }
    // Start chat log collapsed on compact mobile viewports so it never overlaps joystick/hotbar
    const isCompact = typeof window !== 'undefined' && (window.innerWidth <= 720 || window.innerHeight <= 520);
    if (isCompact) this.log.bodyEl.classList.add('ro-hidden');

    rootEl.append(
      this.topLeft.root,
      this.minimap.root,
      this.hotbar.cancelEl,
      this.hotbar.root,
      this.log.root,
      this.statsWin.root,
      this.invWin.root,
      this.spellWin.root,
      this.social.emoteEl,
      this.social.warpEl,
      this.social.settingsEl,
      this.social.toastEl,
    );
    this.deathModal.mount(rootEl);
    this.social.setMuted(this.muted);
    this.applyArtProvider();
    this.mounted = true;
  }

  handleEscapeKey(): void {
    if (!this.mounted) return;
    let closedAny = false;
    for (const win of [this.statsWin.root, this.invWin.root, this.spellWin.root]) {
      if (!win.classList.contains('ro-hidden')) {
        win.classList.add('ro-hidden');
        closedAny = true;
      }
    }
    if (this.social.closeAll()) closedAny = true;
    if (!closedAny) this.toggleSettings();
  }

  setArtProvider(art: SparkArtProvider): void { this.art = art; this.applyArtProvider(); }
  setPlayerName(name: string): void { this.topLeft?.setPlayerName(name); }
  setItemIcons(icons: Record<number, string>): void { this.itemIcons = { ...icons }; this.applyArtProvider(); }
  setMuted(muted: boolean): void { this.muted = muted; this.social?.setMuted(muted); }
  setBgmMuted(muted: boolean): void { this.topLeft?.setBgmMuted(muted); }
  setFullscreenActive(active: boolean): void { this.topLeft?.setFullscreenActive(active); }
  setSessionState(state: SessionStateCode): void { this.topLeft?.setSessionState(state); }

  private closeOtherCenterModals(except: HTMLElement | undefined): void {
    const wins = [this.invWin?.root, this.statsWin?.root, this.spellWin?.root, this.social?.settingsEl, this.social?.warpEl];
    for (let i = 0; i < wins.length; i++) {
      const el = wins[i];
      if (el && el !== except) el.classList.add('ro-hidden');
    }
  }

  toggleInventory(): void {
    if (this.invWin?.root.classList.contains('ro-hidden')) this.closeOtherCenterModals(this.invWin?.root);
    this.invWin?.toggle();
  }
  toggleStats(): void {
    if (this.statsWin?.root.classList.contains('ro-hidden')) this.closeOtherCenterModals(this.statsWin?.root);
    this.statsWin?.toggle();
  }
  toggleSpellbook(): void {
    if (this.spellWin?.root.classList.contains('ro-hidden')) this.closeOtherCenterModals(this.spellWin?.root);
    this.spellWin?.toggle();
  }
  toggleEmotes(): void { this.social?.toggleEmotes(); }
  toggleSettings(): void {
    if (this.social?.settingsEl.classList.contains('ro-hidden')) this.closeOtherCenterModals(this.social?.settingsEl);
    this.social?.toggleSettings();
  }
  toggleMinimap(): void { this.minimap?.toggleCollapse(); }
  toggleLog(): void { this.log?.bodyEl.classList.toggle('ro-hidden'); }
  openWarpModal(): void {
    this.closeOtherCenterModals(this.social?.warpEl);
    this.social?.openWarpModal();
  }
  showToast(message: string, durationMs = 2400): void { this.social?.showToast(message, durationMs); }
  getNearbyInteractEntityId(): number { return this.hotbar?.getNearbyInteractEntityId() ?? 0; }

  updateMonitor(fps: number, frameMs: number, telemetry: NetTelemetry): void {
    if (!this.log) return;
    const safeFps = Math.max(0, Math.round(fps));
    const safeFrameMs = Math.max(0, Math.round(frameMs));
    this.log.monitorDotEl.className = `ro-mon-dot ro-mon-${telemetry.stability.toLowerCase()}`;
    if (telemetry.stability === 'IDLE') {
      this.log.monitorTextEl.className = 'ro-mon-text ro-mon-text-idle';
      this.log.monitorTextEl.textContent = `${safeFps}fps · IDLE`;
      return;
    }
    this.log.monitorTextEl.className = 'ro-mon-text';
    const pingLabel = telemetry.pingMs > 0 ? `${Math.round(telemetry.pingMs)}ms` : '--ms';
    this.log.monitorTextEl.textContent = `${safeFps}fps ${safeFrameMs}ms | ${pingLabel} | ${telemetry.packetsPerSec}p/s`;
  }

  appendLog(message: string): void {
    this.logLines.push(message);
    if (this.logLines.length > 40) this.logLines.shift();
    if (!this.log) return;
    const line = document.createElement('div');
    line.className = 'ro-log-line';
    line.textContent = message;
    this.log.bodyEl.appendChild(line);
    while (this.log.bodyEl.childNodes.length > 40) this.log.bodyEl.firstChild?.remove();
    this.log.bodyEl.scrollTop = this.log.bodyEl.scrollHeight;
  }

  update(): void {
    if (!this.mounted) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.topLeft.update(nowMs);
    this.minimap.update();
    this.hotbar.update(nowMs);
    this.statsWin.update();
    this.invWin.update();
    this.spellWin.update();
    this.deathModal.sync(this.store.playerDead, this.store.deathAtMs);
  }

  private applyArtProvider(): void {
    const merged: SparkArtProvider = {
      getPortraitUrl: this.art.getPortraitUrl,
      getSpellIconUrl: this.art.getSpellIconUrl,
      getItemIconUrl: (itemId) => this.art.getItemIconUrl?.(itemId) ?? this.itemIcons[itemId] ?? '',
    };
    this.topLeft?.setArtProvider(merged);
    this.hotbar?.setArtProvider(merged);
    this.invWin?.setArtProvider(merged);
    this.spellWin?.setArtProvider(merged);
  }
}
