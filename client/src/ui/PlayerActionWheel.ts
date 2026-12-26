// made by alienGraphs | client/src/ui/PlayerActionWheel.ts
import { PARTY_SUBOP, SOCIAL_ACTION } from '@rpg/shared';

export interface PlayerWheelCallbacks {
  onDuel: (targetEntityId: number) => void;
  onPartyInvite: (subOp: number, targetEntityId: number) => void;
  onTrade: (targetEntityId: number) => void;
  onFriend: (targetEntityId: number) => void;
  onSendDm: (targetEntityId: number, text: string) => void;
}

interface WheelItem {
  readonly label: string;
  readonly icon: string;
  readonly angleDeg: number;
  readonly cls: string;
  readonly action: (targetId: number) => void;
}

// ===== HOLD-TAP RADIAL PLAYER ACTION WHEEL =====
export class PlayerActionWheel {
  readonly root: HTMLDivElement;
  readonly dmModal: HTMLDivElement;
  private readonly callbacks: PlayerWheelCallbacks;
  private readonly headerEl: HTMLDivElement;
  private readonly dmTitleEl: HTMLSpanElement;
  private readonly dmInputEl: HTMLInputElement;
  private readonly items: WheelItem[];
  private targetEntityId = 0;
  private targetName = '';
  private outsideHandler: ((ev: PointerEvent) => void) | null = null;

  constructor(callbacks: PlayerWheelCallbacks) {
    this.callbacks = callbacks;
    this.root = document.createElement('div');
    this.root.id = 'p4-action-wheel';
    this.root.className = 'p4-wheel-root ro-hidden';

    this.headerEl = document.createElement('div');
    this.headerEl.className = 'p4-wheel-center';
    this.headerEl.textContent = 'Hero';
    this.headerEl.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.close();
    });
    this.root.appendChild(this.headerEl);

    this.items = [
      { label: 'Duel', icon: '⚔', angleDeg: -90, cls: 'is-duel', action: (id) => this.callbacks.onDuel(id) },
      { label: 'Party', icon: '🤝', angleDeg: -18, cls: 'is-party', action: (id) => this.callbacks.onPartyInvite(PARTY_SUBOP.INVITE, id) },
      { label: 'Trade', icon: '💱', angleDeg: 54, cls: 'is-trade', action: (id) => this.callbacks.onTrade(id) },
      { label: 'Friend', icon: '★', angleDeg: 126, cls: 'is-friend', action: (id) => this.callbacks.onFriend(id) },
      { label: 'DM', icon: '✉', angleDeg: 198, cls: 'is-dm', action: () => this.openDmPrompt() },
    ];

    this.buildWheelButtons();
    const dmBuilt = this.buildDmModal();
    this.dmModal = dmBuilt.modal;
    this.dmTitleEl = dmBuilt.title;
    this.dmInputEl = dmBuilt.input;
  }

  mount(parent: HTMLElement): void {
    parent.append(this.root, this.dmModal);
  }

  open(sx: number, sy: number, targetEntityId: number, targetName = ''): void {
    this.targetEntityId = targetEntityId;
    this.targetName = targetName || `Hero #${targetEntityId}`;
    this.headerEl.textContent = this.targetName.slice(0, 12);

    const pad = 88;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
    const cx = Math.max(pad, Math.min(vw - pad, sx));
    const cy = Math.max(pad, Math.min(vh - pad, sy));
    this.root.style.left = `${cx}px`;
    this.root.style.top = `${cy}px`;
    this.root.classList.remove('ro-hidden');

    this.detachOutside();
    this.outsideHandler = (ev: PointerEvent) => {
      if (!this.root.contains(ev.target as Node)) this.close();
    };
    window.setTimeout(() => {
      if (this.outsideHandler) window.addEventListener('pointerdown', this.outsideHandler);
    }, 30);
  }

  openDmFor(targetEntityId: number, targetName = ''): void {
    this.targetEntityId = targetEntityId;
    this.targetName = targetName || `Hero #${targetEntityId}`;
    this.openDmPrompt();
  }

  close(): void {
    this.root.classList.add('ro-hidden');
    this.detachOutside();
  }

  getSubOpForAction(kind: 'duel' | 'trade' | 'friend' | 'dm'): number {
    if (kind === 'duel') return SOCIAL_ACTION.DUEL_REQ;
    if (kind === 'trade') return SOCIAL_ACTION.TRADE_REQ;
    if (kind === 'friend') return SOCIAL_ACTION.FRIEND_REQ;
    return SOCIAL_ACTION.DM;
  }

  private detachOutside(): void {
    if (this.outsideHandler) {
      window.removeEventListener('pointerdown', this.outsideHandler);
      this.outsideHandler = null;
    }
  }

  private openDmPrompt(): void {
    if (this.targetEntityId <= 0) return;
    this.dmTitleEl.textContent = `DM → ${this.targetName}`;
    this.dmInputEl.value = '';
    this.dmModal.classList.remove('ro-hidden');
    window.setTimeout(() => this.dmInputEl.focus(), 20);
  }

  private buildWheelButtons(): void {
    const radius = 64;
    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i]!;
      const rad = (item.angleDeg * Math.PI) / 180;
      const x = Math.round(Math.cos(rad) * radius);
      const y = Math.round(Math.sin(rad) * radius);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `p4-wheel-btn ${item.cls}`;
      btn.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
      btn.setAttribute('aria-label', item.label);
      const ico = document.createElement('span');
      ico.className = 'p4-wheel-ico';
      ico.textContent = item.icon;
      const lbl = document.createElement('span');
      lbl.className = 'p4-wheel-lbl';
      lbl.textContent = item.label;
      btn.append(ico, lbl);
      btn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const tid = this.targetEntityId;
        this.close();
        if (tid > 0) item.action(tid);
      });
      this.root.appendChild(btn);
    }
  }

  private buildDmModal(): { modal: HTMLDivElement; title: HTMLSpanElement; input: HTMLInputElement } {
    const modal = document.createElement('div');
    modal.id = 'p4-dm-modal';
    modal.className = 'spark-win spark-win-settings p4-dm-modal ro-hidden';

    const hdr = document.createElement('div');
    hdr.className = 'spark-win-hdr';
    const title = document.createElement('span');
    title.textContent = 'Private Message';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'spark-close-btn';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => modal.classList.add('ro-hidden'));
    hdr.append(title, closeBtn);

    const form = document.createElement('form');
    form.className = 'spark-win-body spark-chat-form';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'ro-input';
    input.maxLength = 72;
    input.placeholder = 'Write a private message...';
    const sendBtn = document.createElement('button');
    sendBtn.type = 'submit';
    sendBtn.className = 'ro-btn ro-btn-primary';
    sendBtn.textContent = 'Send';
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const text = input.value.trim();
      if (text.length > 0 && this.targetEntityId > 0) {
        this.callbacks.onSendDm(this.targetEntityId, text);
        input.value = '';
        modal.classList.add('ro-hidden');
      }
    });
    form.append(input, sendBtn);
    modal.append(hdr, form);
    return { modal, title, input };
  }
}
