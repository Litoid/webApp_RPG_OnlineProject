// made by alienGraphs | server/src/world/TickLoop.ts
import { TICK_MS } from '@rpg/shared';
import { performance } from 'node:perf_hooks';

export type TickHandler = (tickNumber: number) => void;

export class TickLoop {
  private readonly onTick: TickHandler;
  private readonly tickMs: number;
  private currentTick: number;
  private running: boolean;
  private nextTickAtMs: number;
  private timer: ReturnType<typeof setTimeout> | null;

  constructor(onTick: TickHandler, tickMs: number = TICK_MS) {
    this.onTick = onTick;
    this.tickMs = tickMs;
    this.currentTick = 0;
    this.running = false;
    this.nextTickAtMs = 0;
    this.timer = null;
  }

  getCurrentTick(): number {
    return this.currentTick;
  }

  isRunning(): boolean {
    return this.running;
  }

  start(): void {
    if (this.running) {
      return;
    }
    this.running = true;
    this.nextTickAtMs = performance.now() + this.tickMs;
    this.scheduleNext();
  }

  stop(): void {
    this.running = false;
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  stepManualForTest(steps: number = 1): number {
    for (let i = 0; i < steps; i++) {
      this.currentTick = (this.currentTick + 1) >>> 0;
      this.onTick(this.currentTick);
    }
    return this.currentTick;
  }

  private scheduleNext(): void {
    if (!this.running) {
      return;
    }
    const now = performance.now();
    const delay = Math.max(0, Math.floor(this.nextTickAtMs - now));
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this.running) {
        return;
      }
      this.currentTick = (this.currentTick + 1) >>> 0;
      this.onTick(this.currentTick);
      this.nextTickAtMs += this.tickMs;
      const after = performance.now();
      if (this.nextTickAtMs < after - this.tickMs * 5) {
        this.nextTickAtMs = after + this.tickMs;
      }
      this.scheduleNext();
    }, delay);
  }
}
