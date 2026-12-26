// made by alienGraphs | client/src/net/NetTelemetryTracker.ts
import type { NetStability, NetTelemetry } from './WsTransportTypes.js';

const TRAFFIC_WINDOW_MS = 1000;

interface TrafficSample {
  atMs: number;
  bytes: number;
}

export function getMonoNowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export class NetTelemetryTracker {
  private readonly samples: TrafficSample[] = [];
  private pingMs = 0;

  recordTraffic(byteLength: number): void {
    const atMs = getMonoNowMs();
    this.samples.push({ atMs, bytes: byteLength });
    this.prune(atMs);
  }

  recordPong(clientTimeLowMs: number): void {
    const rtt = ((getMonoNowMs() >>> 0) - (clientTimeLowMs >>> 0)) >>> 0;
    if (rtt < 10_000) {
      this.pingMs = rtt;
    }
  }

  resetPing(): void {
    this.pingMs = 0;
  }

  clearAll(): void {
    this.pingMs = 0;
    this.samples.length = 0;
  }

  snapshot(isOpen: boolean, isGhostIdle: boolean): NetTelemetry {
    this.prune(getMonoNowMs());
    if (isGhostIdle) {
      return { pingMs: 0, packetsPerSec: 0, bytesPerSec: 0, stability: 'IDLE' };
    }
    let bytes = 0;
    for (let i = 0; i < this.samples.length; i++) {
      bytes += this.samples[i]?.bytes ?? 0;
    }
    const stability = this.computeStability(isOpen);
    return { pingMs: this.pingMs, packetsPerSec: this.samples.length, bytesPerSec: bytes, stability };
  }

  private prune(currentMs: number): void {
    const cutoff = currentMs - TRAFFIC_WINDOW_MS;
    while (this.samples.length > 0 && (this.samples[0]?.atMs ?? 0) < cutoff) {
      this.samples.shift();
    }
  }

  private computeStability(isOpen: boolean): NetStability {
    if (!isOpen) {
      return 'OFFLINE';
    }
    if (this.pingMs <= 0 || this.pingMs < 100) {
      return 'GOOD';
    }
    if (this.pingMs < 220) {
      return 'FAIR';
    }
    return 'POOR';
  }
}
