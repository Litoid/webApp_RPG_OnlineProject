// made by alienGraphs | client/src/input/WasdController.ts

// ===== CALLBACK CONTRACT =====
export interface WasdCallbacks {
  onMoveVector: (dx: number, dy: number) => void;
  onWarpDash: () => void;
  onSpellSlot: (slotIndex: number) => void;
  onUseHpPotion: () => void;
  onUseMpPotion: () => void;
  onInteract: () => void;
  onToggleBag: () => void;
  onToggleStats: () => void;
  onToggleSpellbook: () => void;
  onEscape: () => void;
  onToggleMoveMode?: () => void;
}

// ===== WASD & ACTION KEY CONTROLLER =====
export class WasdController {
  private readonly callbacks: WasdCallbacks;
  private readonly pressed = new Set<string>();
  private joyDx = 0;
  private joyDy = 0;
  private moveTimer = 0;
  private boundDown: ((ev: KeyboardEvent) => void) | null = null;
  private boundUp: ((ev: KeyboardEvent) => void) | null = null;
  private boundBlur: (() => void) | null = null;

  constructor(callbacks: WasdCallbacks) {
    this.callbacks = callbacks;
  }

  setJoystickVector(dx: number, dy: number): void {
    this.joyDx = Math.max(-1, Math.min(1, dx));
    this.joyDy = Math.max(-1, Math.min(1, dy));
  }

  getMoveVector(): { dx: number; dy: number } {
    let dx = this.joyDx;
    let dy = this.joyDy;
    if (this.pressed.has('KeyA') || this.pressed.has('ArrowLeft')) dx -= 1;
    if (this.pressed.has('KeyD') || this.pressed.has('ArrowRight')) dx += 1;
    if (this.pressed.has('KeyW') || this.pressed.has('ArrowUp')) dy -= 1;
    if (this.pressed.has('KeyS') || this.pressed.has('ArrowDown')) dy += 1;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    return { dx, dy };
  }

  attach(): void {
    if (this.boundDown) {
      return;
    }
    this.boundDown = (ev: KeyboardEvent): void => {
      const target = ev.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      const code = ev.code;
      this.pressed.add(code);

      if (ev.repeat) {
        return;
      }
      if (code === 'ShiftLeft' || code === 'ShiftRight') {
        ev.preventDefault();
        this.callbacks.onWarpDash();
      } else if (code === 'Digit1') {
        this.callbacks.onSpellSlot(0);
      } else if (code === 'Digit2') {
        this.callbacks.onSpellSlot(1);
      } else if (code === 'Digit3') {
        this.callbacks.onSpellSlot(2);
      } else if (code === 'Digit4') {
        this.callbacks.onSpellSlot(3);
      } else if (code === 'KeyQ') {
        this.callbacks.onUseHpPotion();
      } else if (code === 'KeyE') {
        this.callbacks.onUseMpPotion();
      } else if (code === 'KeyF') {
        this.callbacks.onInteract();
      } else if (code === 'Tab' || code === 'KeyI') {
        ev.preventDefault();
        this.callbacks.onToggleBag();
      } else if (code === 'KeyC') {
        this.callbacks.onToggleStats();
      } else if (code === 'KeyK') {
        this.callbacks.onToggleSpellbook();
      } else if (code === 'KeyR') {
        this.callbacks.onToggleMoveMode?.();
      } else if (code === 'Escape') {
        this.callbacks.onEscape();
      }
    };

    this.boundUp = (ev: KeyboardEvent): void => {
      this.pressed.delete(ev.code);
    };

    this.boundBlur = (): void => {
      this.pressed.clear();
      this.joyDx = 0;
      this.joyDy = 0;
    };

    window.addEventListener('keydown', this.boundDown);
    window.addEventListener('keyup', this.boundUp);
    window.addEventListener('blur', this.boundBlur);

    this.moveTimer = window.setInterval(() => {
      const vec = this.getMoveVector();
      if (Math.hypot(vec.dx, vec.dy) > 0.08) {
        this.callbacks.onMoveVector(vec.dx, vec.dy);
      }
    }, 75);
  }

  detach(): void {
    if (this.boundDown) {
      window.removeEventListener('keydown', this.boundDown);
      this.boundDown = null;
    }
    if (this.boundUp) {
      window.removeEventListener('keyup', this.boundUp);
      this.boundUp = null;
    }
    if (this.boundBlur) {
      window.removeEventListener('blur', this.boundBlur);
      this.boundBlur = null;
    }
    if (this.moveTimer !== 0) {
      window.clearInterval(this.moveTimer);
      this.moveTimer = 0;
    }
    this.pressed.clear();
  }
}
