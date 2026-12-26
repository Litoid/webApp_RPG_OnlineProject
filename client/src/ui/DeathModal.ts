// made by alienGraphs | client/src/ui/DeathModal.ts
import { createSkullIcon } from './HudIcons.js';

const RESPAWN_LOCK_MS = 3000;

export class DeathModal {
  private readonly onRequestRespawn: () => void;
  private overlayEl!: HTMLDivElement;
  private countdownEl!: HTMLDivElement;
  private respawnBtn!: HTMLButtonElement;

  constructor(onRequestRespawn: () => void) {
    this.onRequestRespawn = onRequestRespawn;
  }

  mount(rootEl: HTMLElement): void {
    this.overlayEl = document.createElement('div');
    this.overlayEl.id = 'ro-death-modal';
    this.overlayEl.className = 'ro-death-overlay ro-hidden';

    const win = document.createElement('div');
    win.className = 'ro-window ro-death-window';

    const title = document.createElement('div');
    title.className = 'ro-titlebar ro-death-title';
    title.textContent = 'Defeated';

    const body = document.createElement('div');
    body.className = 'ro-window-body ro-death-body';

    const iconWrap = document.createElement('div');
    iconWrap.className = 'ro-death-icon';
    iconWrap.appendChild(createSkullIcon(32));

    const msg = document.createElement('div');
    msg.className = 'ro-death-msg';
    msg.textContent = 'You have fallen in battle.';

    this.countdownEl = document.createElement('div');
    this.countdownEl.className = 'ro-death-countdown';
    this.countdownEl.textContent = 'Respawn in 3s...';

    this.respawnBtn = document.createElement('button');
    this.respawnBtn.id = 'btn-respawn-now';
    this.respawnBtn.type = 'button';
    this.respawnBtn.className = 'ro-btn ro-btn-primary ro-death-btn';
    this.respawnBtn.textContent = 'Return to Save Point';
    this.respawnBtn.disabled = true;
    this.respawnBtn.addEventListener('click', () => {
      if (!this.respawnBtn.disabled) {
        this.respawnBtn.disabled = true;
        this.onRequestRespawn();
      }
    });

    body.append(iconWrap, msg, this.countdownEl, this.respawnBtn);
    win.append(title, body);
    this.overlayEl.appendChild(win);
    rootEl.appendChild(this.overlayEl);
  }

  sync(isDead: boolean, deathAtMs: number): void {
    if (!this.overlayEl) {
      return;
    }
    if (!isDead) {
      this.overlayEl.classList.add('ro-hidden');
      this.respawnBtn.disabled = true;
      return;
    }
    this.overlayEl.classList.remove('ro-hidden');
    const now = typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
    const elapsed = Math.max(0, now - deathAtMs);
    const remainMs = Math.max(0, RESPAWN_LOCK_MS - elapsed);
    if (remainMs > 0) {
      const remainSec = Math.ceil(remainMs / 1000);
      this.countdownEl.textContent = `Respawn in ${remainSec}s...`;
      this.respawnBtn.disabled = true;
    } else {
      this.countdownEl.textContent = 'Ready to return to Starhaven Base.';
      this.respawnBtn.disabled = false;
    }
  }
}
