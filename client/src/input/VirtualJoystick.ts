// made by alienGraphs | client/src/input/VirtualJoystick.ts

// ===== MOBILE VIRTUAL THUMBSTICK =====
export class VirtualJoystick {
  readonly element: HTMLDivElement;
  private readonly knob: HTMLDivElement;
  private readonly onChange: (dx: number, dy: number) => void;
  private activePointerId: number | null = null;
  private centerX = 0;
  private centerY = 0;
  private readonly maxRadius = 38;

  constructor(onChange: (dx: number, dy: number) => void) {
    this.onChange = onChange;

    this.element = document.createElement('div');
    this.element.className = 'spark-joystick';
    this.element.setAttribute('aria-hidden', 'true');
    Object.assign(this.element.style, {
      borderRadius: '50%',
      background: 'radial-gradient(circle, rgba(20, 30, 52, 0.35) 0%, rgba(10, 14, 28, 0.58) 100%)',
      border: '2px solid rgba(94, 232, 255, 0.38)',
      boxShadow: '0 0 18px rgba(0, 0, 0, 0.45)',
      touchAction: 'none',
      zIndex: '28',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      userSelect: 'none',
      pointerEvents: 'auto',
    });

    this.knob = document.createElement('div');
    Object.assign(this.knob.style, {
      width: '44px',
      height: '44px',
      borderRadius: '50%',
      background: 'radial-gradient(circle at 35% 30%, #9df6ff 0%, #2c8ab8 65%, #19385a 100%)',
      border: '2px solid rgba(255, 255, 255, 0.65)',
      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.5)',
      transition: 'transform 110ms ease-out',
      pointerEvents: 'none',
    });
    this.element.appendChild(this.knob);

    this.bindEvents();
  }

  mount(parent: HTMLElement): void {
    parent.appendChild(this.element);
  }

  unmount(): void {
    this.reset();
    this.element.remove();
  }

  private bindEvents(): void {
    this.element.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      if (this.activePointerId !== null) {
        return;
      }
      this.activePointerId = ev.pointerId;
      this.element.setPointerCapture(ev.pointerId);
      const rect = this.element.getBoundingClientRect();
      this.centerX = rect.left + rect.width * 0.5;
      this.centerY = rect.top + rect.height * 0.5;
      this.knob.style.transition = 'none';
      this.updateFromClient(ev.clientX, ev.clientY);
    });

    this.element.addEventListener('pointermove', (ev) => {
      if (ev.pointerId !== this.activePointerId) {
        return;
      }
      ev.stopPropagation();
      ev.preventDefault();
      this.updateFromClient(ev.clientX, ev.clientY);
    });

    const release = (ev: PointerEvent): void => {
      if (ev.pointerId !== this.activePointerId) {
        return;
      }
      ev.stopPropagation();
      this.reset();
    };
    this.element.addEventListener('pointerup', release);
    this.element.addEventListener('pointercancel', release);
  }

  private updateFromClient(clientX: number, clientY: number): void {
    const rawX = clientX - this.centerX;
    const rawY = clientY - this.centerY;
    const dist = Math.hypot(rawX, rawY);
    const clamped = Math.min(this.maxRadius, dist);
    const nx = dist > 0.01 ? rawX / dist : 0;
    const ny = dist > 0.01 ? rawY / dist : 0;
    const tx = nx * clamped;
    const ty = ny * clamped;
    this.knob.style.transform = `translate(${tx}px, ${ty}px)`;
    this.onChange(nx * (clamped / this.maxRadius), ny * (clamped / this.maxRadius));
  }

  private reset(): void {
    this.activePointerId = null;
    this.knob.style.transition = 'transform 110ms ease-out';
    this.knob.style.transform = 'translate(0px, 0px)';
    this.onChange(0, 0);
  }
}
