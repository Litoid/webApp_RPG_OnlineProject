// made by alienGraphs | client/src/ui/HudTopLeft.ts
import { SESSION_STATE, getClassSpec, getQuestStageSpec, type SessionStateCode } from '@rpg/shared';
import type { WorldStateStore } from '../net/WorldStateStore.js';
import {
  createBagIcon,
  createEmoteIcon,
  createSettingsIcon,
  createSpellbookIcon,
  createStatsIcon,
} from './HudIcons.js';

export type PortraitMood = 'normal' | 'combat' | 'hurt' | 'hit' | 'levelup' | 'dead';

export interface SparkArtProvider {
  getPortraitUrl?: (mood: PortraitMood, classId?: number, gender?: number) => string;
  getSpellIconUrl?: (spellId: number) => string;
  getItemIconUrl?: (itemId: number) => string;
}

export interface HudTopLeftActions {
  onToggleBag: () => void;
  onToggleStats: () => void;
  onToggleSpellbook: () => void;
  onToggleEmotes: () => void;
  onToggleSettings: () => void;
  onToggleFullscreen?: () => void;
  onToggleBgm?: () => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const XP_RADIUS = 32;
const XP_CIRC = 2 * Math.PI * XP_RADIUS;

// ===== TOP-LEFT PORTRAIT, VITALS & QUEST TRACKER =====
export class HudTopLeft {
  readonly root: HTMLDivElement;
  private readonly store: WorldStateStore;
  private readonly actions: HudTopLeftActions;
  private art: SparkArtProvider = {};

  private portraitImg!: HTMLImageElement;
  private portraitFallback!: HTMLSpanElement;
  private xpArc!: SVGCircleElement;
  private lvBadgeEl!: HTMLDivElement;
  private nameEl!: HTMLSpanElement;
  private classEl!: HTMLSpanElement;
  private bgmBtn!: HTMLButtonElement;
  private fsBtn!: HTMLButtonElement;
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
  private lastClassId = -1;
  private lastGender = -1;
  private playerName = 'Starfarer';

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

  setBgmMuted(muted: boolean): void {
    this.bgmBtn?.classList.toggle('is-muted', muted);
    if (this.bgmBtn) this.bgmBtn.title = muted ? 'BGM Muted (Click to Enable)' : 'BGM Playing (Click to Mute)';
  }

  setFullscreenActive(active: boolean): void {
    if (!this.fsBtn) return;
    this.fsBtn.classList.toggle('is-active', active);
    this.fsBtn.textContent = active ? '⤢' : '⛶';
    this.fsBtn.title = active ? 'Exit Fullscreen' : 'Enter Fullscreen';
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

    if (this.store.charName && this.store.charName !== this.playerName) {
      this.playerName = this.store.charName;
      this.nameEl.textContent = this.playerName;
    }

    const clsId = this.store.charClass > 0 ? this.store.charClass : 1;
    const gender = this.store.gender & 1;
    this.classEl.textContent = getClassSpec(clsId).name;

    const xpPct = Math.max(0, Math.min(1, this.store.selfExp / Math.max(1, this.store.selfNextExp)));
    this.xpArc.setAttribute('stroke-dashoffset', `${XP_CIRC * (1 - xpPct)}`);

    const hpPct = Math.max(0, Math.min(100, (this.store.selfHp / Math.max(1, this.store.selfMaxHp)) * 100));
    const mpPct = Math.max(0, Math.min(100, (this.store.selfSp / Math.max(1, this.store.selfMaxSp)) * 100));
    this.hpFillEl.style.width = `${hpPct}%`;
    this.hpTextEl.textContent = `HP ${this.store.selfHp}/${this.store.selfMaxHp}`;
    this.mpFillEl.style.width = `${mpPct}%`;
    this.mpTextEl.textContent = `MP ${this.store.selfSp}/${this.store.selfMaxSp}`;

    const mood = this.pickMood(nowMs);
    if (mood !== this.lastMood || clsId !== this.lastClassId || gender !== this.lastGender) {
      this.lastMood = mood;
      this.lastClassId = clsId;
      this.lastGender = gender;
      const url = this.art.getPortraitUrl?.(mood, clsId, gender);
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
    if (this.store.selfHp / Math.max(1, this.store.selfMaxHp) < 0.3) return 'hurt';
    if (nowMs - this.store.lastAttackAtMs < 2200 && this.store.lastAttackAtMs > 0) return 'combat';
    return 'normal';
  }

  private buildDom(): void {
    const heroRow = document.createElement('div');
    heroRow.className = 'spark-hero-row';

    const portraitWrap = document.createElement('div');
    portraitWrap.className = 'spark-portrait-wrap';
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
    portraitWrap.append(svg, inner, this.lvBadgeEl);

    const vitals = document.createElement('div');
    vitals.className = 'spark-vitals-col';
    const nameRow = document.createElement('div');
    nameRow.className = 'spark-name-row';
    const nameStack = document.createElement('div');
    nameStack.style.cssText = 'display:flex;flex-direction:column;min-width:0;';
    this.nameEl = document.createElement('span');
    this.nameEl.className = 'spark-hero-name';
    this.nameEl.textContent = this.playerName;
    this.classEl = document.createElement('span');
    this.classEl.className = 'spark-class-sub';
    this.classEl.textContent = 'Magi Fighter';
    nameStack.append(this.nameEl, this.classEl);
    this.sessionBadgeEl = document.createElement('span');
    this.sessionBadgeEl.className = 'ro-badge';
    this.sessionBadgeEl.textContent = 'OFFLINE';
    nameRow.append(nameStack, this.sessionBadgeEl);

    const hpBar = this.makeBar('spark-bar-hp');
    this.hpFillEl = hpBar.fill;
    this.hpTextEl = hpBar.text;
    const mpBar = this.makeBar('spark-bar-mp');
    this.mpFillEl = mpBar.fill;
    this.mpTextEl = mpBar.text;

    const toggles = document.createElement('div');
    toggles.className = 'spark-toggle-row';
    this.fsBtn = document.createElement('button');
    this.fsBtn.id = 'btn-toggle-fullscreen';
    this.fsBtn.type = 'button';
    this.fsBtn.className = 'spark-round-btn spark-btn-fs';
    this.fsBtn.title = 'Enter Fullscreen';
    this.fsBtn.setAttribute('aria-label', 'Toggle Fullscreen');
    this.fsBtn.textContent = '⛶';
    this.fsBtn.addEventListener('click', () => this.actions.onToggleFullscreen?.());
    this.bgmBtn = document.createElement('button');
    this.bgmBtn.id = 'btn-toggle-bgm';
    this.bgmBtn.type = 'button';
    this.bgmBtn.className = 'spark-round-btn spark-btn-bgm';
    this.bgmBtn.title = 'BGM Playing (Click to Mute)';
    this.bgmBtn.setAttribute('aria-label', 'Toggle Background Music');
    this.bgmBtn.textContent = '♪';
    this.bgmBtn.style.fontSize = '15px';
    this.bgmBtn.style.fontWeight = '900';
    this.bgmBtn.addEventListener('click', () => this.actions.onToggleBgm?.());
    toggles.append(
      this.makeToggleBtn('btn-toggle-inv', 'Bag (I)', 'spark-btn-bag', createBagIcon(15), this.actions.onToggleBag),
      this.makeToggleBtn('btn-toggle-stats', 'Stats (C)', 'spark-btn-stats', createStatsIcon(15), this.actions.onToggleStats),
      this.makeToggleBtn('btn-toggle-spells', 'Spellbook (K)', 'spark-btn-spells', createSpellbookIcon(15), this.actions.onToggleSpellbook),
      this.makeToggleBtn('btn-toggle-emote', 'Emotes (Enter)', 'spark-btn-emote', createEmoteIcon(15), this.actions.onToggleEmotes),
      this.makeToggleBtn('btn-toggle-settings', 'Settings (Esc)', 'spark-btn-settings', createSettingsIcon(15), this.actions.onToggleSettings),
      this.fsBtn,
      this.bgmBtn,
    );

    vitals.append(nameRow, hpBar.bar, mpBar.bar, toggles);
    heroRow.append(portraitWrap, vitals);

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
