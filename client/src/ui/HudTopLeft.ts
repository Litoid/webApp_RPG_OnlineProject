// made by alienGraphs | client/src/ui/HudTopLeft.ts
import { SESSION_STATE, getQuestStageSpec, type SessionStateCode } from '@rpg/shared';
import type { WorldStateStore } from '../net/WorldStateStore.js';
import {
  createBagIcon,
  createEmoteIcon,
  createSettingsIcon,
  createSpellbookIcon,
  createStatsIcon,
} from './HudIcons.js';

export type PortraitMood = 'normal' | 'combat' | 'hurt' | 'hit' | 'casting' | 'levelup' | 'dead';
export type PortraitReactionKind = 'crit' | 'levelup' | 'loot' | 'emote' | 'hurt';

export interface SparkArtProvider {
  getPortraitUrl?: (mood: PortraitMood) => string;
  getSpellIconUrl?: (spellId: number) => string;
  getItemIconUrl?: (itemId: number) => string;
}

export interface HudTopLeftActions {
  onToggleBag: () => void;
  onToggleStats: () => void;
  onToggleSpellbook: () => void;
  onToggleEmotes: () => void;
  onToggleSettings: () => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const XP_RADIUS = 32;
const XP_CIRC = 2 * Math.PI * XP_RADIUS;

function createFullscreenIcon(size: number): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', `${size}`);
  svg.setAttribute('height', `${size}`);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.1');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3');
  svg.appendChild(path);
  return svg;
}

function toggleFullscreen(): void {
  const doc = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => Promise<void> };
  const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
  if (document.fullscreenElement || doc.webkitFullscreenElement) {
    if (document.exitFullscreen) void document.exitFullscreen().catch(() => {});
    else if (doc.webkitExitFullscreen) void doc.webkitExitFullscreen();
  } else {
    if (root.requestFullscreen) void root.requestFullscreen().catch(() => {});
    else if (root.webkitRequestFullscreen) void root.webkitRequestFullscreen();
  }
}

// ===== TOP-LEFT REACTIVE PORTRAIT, VITALS & QUEST TRACKER =====
export class HudTopLeft {
  readonly root: HTMLDivElement;
  private readonly store: WorldStateStore;
  private readonly actions: HudTopLeftActions;
  private art: SparkArtProvider = {};

  private portraitWrapEl!: HTMLDivElement;
  private bubbleLayerEl!: HTMLDivElement;
  private portraitImg!: HTMLImageElement;
  private portraitFallback!: HTMLSpanElement;
  private xpArc!: SVGCircleElement;
  private lvBadgeEl!: HTMLDivElement;
  private nameEl!: HTMLSpanElement;
  private sessionBadgeEl!: HTMLSpanElement;
  private hpFillEl!: HTMLDivElement;
  private hpTextEl!: HTMLSpanElement;
  private mpFillEl!: HTMLDivElement;
  private mpTextEl!: HTMLSpanElement;
  private questTitleEl!: HTMLSpanElement;
  private questObjEl!: HTMLDivElement;
  private questProgEl!: HTMLDivElement;
  private questBodyEl!: HTMLDivElement;
  private questCollapsed = false;
  private lastMood: PortraitMood | '' = '';
  private playerName = 'Star Drifter';

  constructor(store: WorldStateStore, actions: HudTopLeftActions) {
    this.store = store;
    this.actions = actions;
    this.root = document.createElement('div');
    this.root.id = 'ro-basic-info';
    this.root.className = 'spark-tl';
    this.buildDom();
  }

  setArtProvider(art: SparkArtProvider): void {
    this.art = art;
    this.lastMood = '';
  }

  setPlayerName(name: string): void {
    this.playerName = name;
    this.nameEl.textContent = name;
  }

  showReaction(emoji: string, kind: PortraitReactionKind = 'emote', durationMs = 1350): void {
    if (!this.bubbleLayerEl) return;
    const b = document.createElement('div');
    b.className = `spark-portrait-bubble spark-bubble-${kind}`;
    b.textContent = emoji;
    this.bubbleLayerEl.appendChild(b);
    window.setTimeout(() => b.remove(), durationMs);
  }

  setSessionState(state: SessionStateCode): void {
    if (state === SESSION_STATE.ACTIVE) {
      this.sessionBadgeEl.className = 'ro-badge ro-badge-safe';
      this.sessionBadgeEl.textContent = 'ACTIVE';
    } else if (state === SESSION_STATE.GHOST_IDLE) {
      this.sessionBadgeEl.className = 'ro-badge ro-badge-ghost';
      this.sessionBadgeEl.textContent = 'GHOST IDLE · 0 COST';
    } else if (state === SESSION_STATE.RESYNCING) {
      this.sessionBadgeEl.className = 'ro-badge ro-badge-ghost';
      this.sessionBadgeEl.textContent = 'CHANNELING';
    } else {
      this.sessionBadgeEl.className = 'ro-badge';
      this.sessionBadgeEl.textContent = 'OFFLINE';
    }
  }

  update(nowMs: number): void {
    const lv = this.store.selfLevel;
    this.lvBadgeEl.textContent = `${lv}`;

    const xpPct = Math.max(0, Math.min(1, this.store.selfExp / Math.max(1, this.store.selfNextExp)));
    this.xpArc.setAttribute('stroke-dashoffset', `${XP_CIRC * (1 - xpPct)}`);

    const hpRatio = this.store.selfHp / Math.max(1, this.store.selfMaxHp);
    const hpPct = Math.max(0, Math.min(100, hpRatio * 100));
    const mpPct = Math.max(0, Math.min(100, (this.store.selfSp / Math.max(1, this.store.selfMaxSp)) * 100));
    this.hpFillEl.style.width = `${hpPct}%`;
    this.hpTextEl.textContent = `HP ${this.store.selfHp} / ${this.store.selfMaxHp}`;
    this.mpFillEl.style.width = `${mpPct}%`;
    this.mpTextEl.textContent = `MP ${this.store.selfSp} / ${this.store.selfMaxSp}`;

    const isHit = !this.store.playerDead && this.store.lastHitAtMs > 0 && nowMs - this.store.lastHitAtMs < 340;
    const isCasting = !this.store.playerDead && this.store.lastCastAtMs > 0 && nowMs - this.store.lastCastAtMs < 600;
    const isLowHp = !this.store.playerDead && hpRatio < 0.3;
    this.portraitWrapEl.classList.toggle('is-dead', this.store.playerDead);
    this.portraitWrapEl.classList.toggle('is-hit', isHit);
    this.portraitWrapEl.classList.toggle('is-casting', isCasting);
    this.portraitWrapEl.classList.toggle('is-low-hp', isLowHp);

    const mood = this.pickMood(nowMs);
    if (mood !== this.lastMood) {
      this.lastMood = mood;
      const url = this.art.getPortraitUrl?.(mood);
      if (url) {
        this.portraitImg.src = url;
        this.portraitImg.classList.remove('ro-hidden');
        this.portraitFallback.classList.add('ro-hidden');
      } else {
        this.portraitImg.classList.add('ro-hidden');
        this.portraitFallback.classList.remove('ro-hidden');
        this.portraitFallback.textContent = mood === 'dead' ? '✕' : mood === 'levelup' ? '★' : '✦';
      }
    }

    const qSpec = getQuestStageSpec(this.store.questStage);
    this.questTitleEl.textContent = qSpec.title;
    this.questObjEl.textContent = qSpec.objective;
    const goal = this.store.questGoal > 0 ? this.store.questGoal : qSpec.goal;
    this.questProgEl.textContent = `${Math.min(this.store.questProgress, goal)} / ${goal}`;
  }

  private pickMood(nowMs: number): PortraitMood {
    if (this.store.playerDead) return 'dead';
    if (nowMs - this.store.lastLevelUpAtMs < 2500 && this.store.lastLevelUpAtMs > 0) return 'levelup';
    if (nowMs - this.store.lastHitAtMs < 650 && this.store.lastHitAtMs > 0) return 'hit';
    if (nowMs - this.store.lastCastAtMs < 600 && this.store.lastCastAtMs > 0) return 'casting';
    if (this.store.selfHp / Math.max(1, this.store.selfMaxHp) < 0.3) return 'hurt';
    if (nowMs - this.store.lastAttackAtMs < 2200 && this.store.lastAttackAtMs > 0) return 'combat';
    return 'normal';
  }

  private buildDom(): void {
    const heroRow = document.createElement('div');
    heroRow.className = 'spark-hero-row';

    this.portraitWrapEl = document.createElement('div');
    this.portraitWrapEl.className = 'spark-portrait-wrap';
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 72 72');
    svg.setAttribute('class', 'spark-xp-svg');
    const bgRing = document.createElementNS(SVG_NS, 'circle');
    bgRing.setAttribute('cx', '36');
    bgRing.setAttribute('cy', '36');
    bgRing.setAttribute('r', `${XP_RADIUS}`);
    bgRing.setAttribute('fill', 'none');
    bgRing.setAttribute('stroke', 'rgba(255,255,255,0.16)');
    bgRing.setAttribute('stroke-width', '4.5');
    this.xpArc = document.createElementNS(SVG_NS, 'circle');
    this.xpArc.setAttribute('cx', '36');
    this.xpArc.setAttribute('cy', '36');
    this.xpArc.setAttribute('r', `${XP_RADIUS}`);
    this.xpArc.setAttribute('fill', 'none');
    this.xpArc.setAttribute('stroke', '#f5c542');
    this.xpArc.setAttribute('stroke-width', '4.5');
    this.xpArc.setAttribute('stroke-linecap', 'round');
    this.xpArc.setAttribute('stroke-dasharray', `${XP_CIRC}`);
    this.xpArc.setAttribute('stroke-dashoffset', `${XP_CIRC}`);
    svg.append(bgRing, this.xpArc);

    const inner = document.createElement('div');
    inner.className = 'spark-portrait-inner';
    this.portraitImg = document.createElement('img');
    this.portraitImg.className = 'spark-portrait-img ro-hidden';
    this.portraitImg.alt = 'Hero Portrait';
    this.portraitFallback = document.createElement('span');
    this.portraitFallback.style.cssText = 'font-size:24px;color:#ffe07d;font-weight:800;';
    this.portraitFallback.textContent = '✦';
    inner.append(this.portraitImg, this.portraitFallback);

    this.lvBadgeEl = document.createElement('div');
    this.lvBadgeEl.className = 'spark-lv-badge';
    this.lvBadgeEl.textContent = '1';
    this.bubbleLayerEl = document.createElement('div');
    this.bubbleLayerEl.className = 'spark-portrait-bubbles';
    this.portraitWrapEl.append(svg, inner, this.lvBadgeEl, this.bubbleLayerEl);

    const vitals = document.createElement('div');
    vitals.className = 'spark-vitals-col';
    const nameRow = document.createElement('div');
    nameRow.className = 'spark-name-row';
    this.nameEl = document.createElement('span');
    this.nameEl.className = 'spark-hero-name';
    this.nameEl.textContent = this.playerName;
    this.sessionBadgeEl = document.createElement('span');
    this.sessionBadgeEl.className = 'ro-badge';
    this.sessionBadgeEl.textContent = 'OFFLINE';
    nameRow.append(this.nameEl, this.sessionBadgeEl);

    const hpBar = this.makeBar('spark-bar-hp');
    this.hpFillEl = hpBar.fill;
    this.hpTextEl = hpBar.text;
    const mpBar = this.makeBar('spark-bar-mp');
    this.mpFillEl = mpBar.fill;
    this.mpTextEl = mpBar.text;

    const toggles = document.createElement('div');
    toggles.className = 'spark-toggle-row';
    toggles.append(
      this.makeToggleBtn('btn-toggle-inv', 'Bag (I)', 'spark-btn-bag', createBagIcon(16), this.actions.onToggleBag),
      this.makeToggleBtn('btn-toggle-stats', 'Stats (C)', 'spark-btn-stats', createStatsIcon(16), this.actions.onToggleStats),
      this.makeToggleBtn('btn-toggle-spells', 'Spellbook (K)', 'spark-btn-spells', createSpellbookIcon(16), this.actions.onToggleSpellbook),
      this.makeToggleBtn('btn-toggle-emote', 'Emotes (Enter)', 'spark-btn-emote', createEmoteIcon(16), this.actions.onToggleEmotes),
      this.makeToggleBtn('btn-toggle-settings', 'Settings (Esc)', 'spark-btn-settings', createSettingsIcon(16), this.actions.onToggleSettings),
      this.makeToggleBtn('btn-toggle-fullscreen', 'Fullscreen', 'spark-btn-fs', createFullscreenIcon(15), toggleFullscreen),
    );

    vitals.append(nameRow, hpBar.bar, mpBar.bar, toggles);
    heroRow.append(this.portraitWrapEl, vitals);

    const questBox = document.createElement('div');
    questBox.className = 'spark-quest-box';
    const qHdr = document.createElement('button');
    qHdr.type = 'button';
    qHdr.className = 'spark-quest-hdr';
    this.questTitleEl = document.createElement('span');
    this.questTitleEl.textContent = 'Purge the Outpost';
    const qChev = document.createElement('span');
    qChev.textContent = '▾';
    qHdr.append(this.questTitleEl, qChev);
    qHdr.addEventListener('click', () => {
      this.questCollapsed = !this.questCollapsed;
      this.questBodyEl.classList.toggle('ro-hidden', this.questCollapsed);
      qChev.textContent = this.questCollapsed ? '▸' : '▾';
    });
    this.questBodyEl = document.createElement('div');
    this.questBodyEl.className = 'spark-quest-body';
    this.questObjEl = document.createElement('div');
    this.questObjEl.className = 'spark-quest-obj';
    this.questProgEl = document.createElement('div');
    this.questProgEl.className = 'spark-quest-prog';
    this.questBodyEl.append(this.questObjEl, this.questProgEl);
    questBox.append(qHdr, this.questBodyEl);

    this.root.append(heroRow, questBox);
  }

  private makeBar(fillCls: string): { bar: HTMLDivElement; fill: HTMLDivElement; text: HTMLSpanElement } {
    const bar = document.createElement('div');
    bar.className = 'spark-bar';
    const fill = document.createElement('div');
    fill.className = `spark-bar-fill ${fillCls}`;
    fill.style.width = '100%';
    const text = document.createElement('span');
    text.className = 'spark-bar-text';
    bar.append(fill, text);
    return { bar, fill, text };
  }

  private makeToggleBtn(id: string, title: string, cls: string, icon: SVGSVGElement, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.id = id;
    btn.type = 'button';
    btn.className = `spark-round-btn ${cls}`;
    btn.title = title;
    btn.setAttribute('aria-label', title);
    btn.appendChild(icon);
    btn.addEventListener('click', onClick);
    return btn;
  }
}
