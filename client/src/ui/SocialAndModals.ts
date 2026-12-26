// made by alienGraphs | client/src/ui/SocialAndModals.ts
import { DIFFICULTY_MODE, EMOTE_ID, MAP_ID, MAP_TABLE, getDifficultySpec } from '@rpg/shared';

export interface SocialModalActions {
  onSendChatEmote: (emoteId: number, text: string) => void;
  onWarpSelect: (mapId: number) => void;
  onSetSavePoint: () => void;
  onSetVolume: (vol: number) => void;
  onToggleMute: () => boolean | void;
  onTestGhostIdle: () => void;
  onSetDifficulty?: (difficulty: number) => void;
  getDifficulty?: () => number;
  isInTown?: () => boolean;
}

const EMOTES = [
  { id: EMOTE_ID.WAVE, symbol: '👋', label: 'Wave' },
  { id: EMOTE_ID.HEART, symbol: '❤', label: 'Heart' },
  { id: EMOTE_ID.SWEAT, symbol: '💧', label: 'Sweat' },
  { id: EMOTE_ID.EXCLAMATION, symbol: '!', label: 'Alert' },
  { id: EMOTE_ID.STAR, symbol: '★', label: 'Star' },
  { id: EMOTE_ID.GG, symbol: '✨', label: 'GG!' },
] as const;

// ===== EMOTE WHEEL, STARGATE WARP, SETTINGS & TOAST =====
export class SocialAndModals {
  readonly emoteEl: HTMLDivElement;
  readonly warpEl: HTMLDivElement;
  readonly settingsEl: HTMLDivElement;
  readonly toastEl: HTMLDivElement;
  private readonly actions: SocialModalActions;
  private muteBtn!: HTMLButtonElement;
  private diffWrap!: HTMLDivElement;
  private diffHint!: HTMLDivElement;
  private diffBtns: HTMLButtonElement[] = [];
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private muted = false;

  constructor(actions: SocialModalActions) {
    this.actions = actions;
    this.emoteEl = this.buildEmotePop();
    this.warpEl = this.buildWarpModal();
    this.settingsEl = this.buildSettingsModal();
    this.toastEl = document.createElement('div');
    this.toastEl.className = 'spark-toast ro-hidden';
  }

  toggleEmotes(): void {
    this.emoteEl.classList.toggle('ro-hidden');
  }

  openWarpModal(): void {
    this.warpEl.classList.remove('ro-hidden');
  }

  toggleSettings(): void {
    const opening = this.settingsEl.classList.contains('ro-hidden');
    this.settingsEl.classList.toggle('ro-hidden');
    if (opening) this.syncDifficultyUi();
  }

  syncDifficultyUi(): void {
    if (!this.diffWrap) return;
    const inTown = this.actions.isInTown?.() ?? false;
    const curDiff = this.actions.getDifficulty?.() ?? 0;
    for (let i = 0; i < this.diffBtns.length; i++) {
      const btn = this.diffBtns[i]!;
      btn.disabled = !inTown;
      btn.className = i === curDiff ? `p4-diff-btn is-active-${i}` : 'p4-diff-btn';
    }
    this.diffHint.textContent = inTown
      ? 'Available in Starhaven Base'
      : 'Return to Starhaven Base to change difficulty';
  }

  closeAll(): boolean {
    let closedAny = false;
    for (const el of [this.emoteEl, this.warpEl, this.settingsEl]) {
      if (!el.classList.contains('ro-hidden')) {
        el.classList.add('ro-hidden');
        closedAny = true;
      }
    }
    return closedAny;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.muteBtn) {
      this.muteBtn.textContent = muted ? '🔇 Unmute Audio' : '🔊 Mute Audio';
    }
  }

  showToast(message: string, durationMs = 2400): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.remove('ro-hidden');
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastEl.classList.add('ro-hidden');
      this.toastTimer = null;
    }, durationMs);
  }

  private buildEmotePop(): HTMLDivElement {
    const pop = document.createElement('div');
    pop.id = 'ro-emote-pop';
    pop.className = 'spark-emote-pop ro-hidden';
    const grid = document.createElement('div');
    grid.className = 'spark-emote-grid';
    for (let i = 0; i < EMOTES.length; i++) {
      const e = EMOTES[i]!;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ro-btn spark-emote-btn';
      btn.textContent = `${e.symbol} ${e.label}`;
      btn.addEventListener('click', () => {
        this.actions.onSendChatEmote(e.id, '');
        pop.classList.add('ro-hidden');
      });
      grid.appendChild(btn);
    }

    const form = document.createElement('form');
    form.className = 'spark-chat-form';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'ro-input';
    input.maxLength = 60;
    input.placeholder = 'Quick chat...';
    const sendBtn = document.createElement('button');
    sendBtn.type = 'submit';
    sendBtn.className = 'ro-btn ro-btn-primary';
    sendBtn.textContent = 'Send';
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const text = input.value.trim();
      if (text.length > 0) {
        this.actions.onSendChatEmote(0, text);
        input.value = '';
        pop.classList.add('ro-hidden');
      }
    });
    form.append(input, sendBtn);
    pop.append(grid, form);
    return pop;
  }

  private buildWarpModal(): HTMLDivElement {
    const win = document.createElement('div');
    win.id = 'ro-warp-modal';
    win.className = 'spark-win spark-win-settings ro-hidden';
    const hdr = this.makeHdr('Gatekeeper Lyra — Star-Gate', () => win.classList.add('ro-hidden'));
    const body = document.createElement('div');
    body.className = 'spark-win-body spark-warp-list';
    for (let i = 0; i < MAP_TABLE.length; i++) {
      const map = MAP_TABLE[i]!;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = map.id === MAP_ID.VOID_VAULT ? 'ro-btn ro-btn-primary' : 'ro-btn';
      btn.textContent = `Warp to ${map.name}`;
      btn.addEventListener('click', () => {
        this.actions.onWarpSelect(map.id);
        win.classList.add('ro-hidden');
      });
      body.appendChild(btn);
    }
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'ro-btn spark-btn-ok';
    saveBtn.textContent = 'Set Save Point';
    saveBtn.addEventListener('click', () => {
      this.actions.onSetSavePoint();
      win.classList.add('ro-hidden');
    });
    body.appendChild(saveBtn);
    win.append(hdr, body);
    return win;
  }

  private buildSettingsModal(): HTMLDivElement {
    const win = document.createElement('div');
    win.id = 'ro-settings-modal';
    win.className = 'spark-win spark-win-settings ro-hidden';
    const hdr = this.makeHdr('Settings (Esc)', () => win.classList.add('ro-hidden'));
    const body = document.createElement('div');
    body.className = 'spark-win-body spark-settings-body';

    const volLbl = document.createElement('label');
    volLbl.style.cssText = 'display:flex;justify-content:space-between;font-size:11px;font-weight:700;';
    volLbl.textContent = 'Master Volume';
    const volVal = document.createElement('span');
    volVal.textContent = '70%';
    volLbl.appendChild(volVal);
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.value = '70';
    slider.addEventListener('input', () => {
      const v = Number(slider.value);
      volVal.textContent = `${v}%`;
      this.actions.onSetVolume(v / 100);
    });

    this.muteBtn = document.createElement('button');
    this.muteBtn.type = 'button';
    this.muteBtn.className = 'ro-btn';
    this.muteBtn.textContent = '🔊 Mute Audio';
    this.muteBtn.addEventListener('click', () => {
      const res = this.actions.onToggleMute();
      this.setMuted(typeof res === 'boolean' ? res : !this.muted);
    });

    // Difficulty selector (enabled only in Starhaven Base)
    this.diffWrap = document.createElement('div');
    this.diffWrap.className = 'spark-settings-diff';
    const dTitle = document.createElement('div');
    dTitle.className = 'p4-field-lbl';
    dTitle.textContent = 'World Difficulty';
    const dBar = document.createElement('div');
    dBar.className = 'p4-diff-bar';
    const modes = [DIFFICULTY_MODE.NORMAL, DIFFICULTY_MODE.NIGHTMARE, DIFFICULTY_MODE.HELL];
    for (let i = 0; i < modes.length; i++) {
      const m = modes[i]!;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'p4-diff-btn';
      btn.textContent = getDifficultySpec(m).label;
      btn.addEventListener('click', () => {
        if (!this.actions.isInTown?.()) return;
        this.actions.onSetDifficulty?.(m);
        this.syncDifficultyUi();
      });
      this.diffBtns.push(btn);
      dBar.appendChild(btn);
    }
    this.diffHint = document.createElement('div');
    this.diffHint.className = 'spark-diff-hint';
    this.diffWrap.append(dTitle, dBar, this.diffHint);

    const ghostBtn = document.createElement('button');
    ghostBtn.id = 'btn-test-ghost';
    ghostBtn.type = 'button';
    ghostBtn.className = 'ro-btn ro-btn-primary';
    ghostBtn.textContent = 'Enter Ghost-Idle Park';
    ghostBtn.addEventListener('click', () => {
      win.classList.add('ro-hidden');
      this.actions.onTestGhostIdle();
    });

    body.append(volLbl, slider, this.muteBtn, this.diffWrap, ghostBtn);
    win.append(hdr, body);
    return win;
  }

  private makeHdr(label: string, onClose: () => void): HTMLDivElement {
    const hdr = document.createElement('div');
    hdr.className = 'spark-win-hdr';
    const span = document.createElement('span');
    span.textContent = label;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'spark-close-btn';
    close.textContent = '×';
    close.addEventListener('click', onClose);
    hdr.append(span, close);
    return hdr;
  }
}
