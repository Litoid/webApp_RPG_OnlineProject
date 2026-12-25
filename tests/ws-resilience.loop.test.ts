// made by alienGraphs | tests/ws-resilience.loop.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  RECONNECT_JITTER_MAX_MS,
  RECONNECT_JITTER_MIN_MS,
  WS_CLOSE_CODE,
  encodeS2CRenewAck,
  encodeS2CWelcome,
} from '@rpg/shared';
import { WsTransport } from '../client/dist/net/WsTransport.js';
import type { TimerApi, WebSocketLike } from '../client/src/net/WsTransportTypes.ts';

interface ScheduledTimer {
  id: number;
  atMs: number;
  cb: () => void;
  cancelled: boolean;
}

class FakeTimers implements TimerApi {
  nowMs = 0;
  nextId = 1;
  timers: ScheduledTimer[] = [];
  rngVal = 0.5;
  lastDelays: number[] = [];

  setTimeout(cb: () => void, ms: number): unknown {
    const t: ScheduledTimer = {
      id: this.nextId++,
      atMs: this.nowMs + ms,
      cb,
      cancelled: false,
    };
    this.timers.push(t);
    this.lastDelays.push(ms);
    return t.id;
  }

  clearTimeout(handle: unknown): void {
    const id = Number(handle);
    for (const t of this.timers) {
      if (t.id === id) {
        t.cancelled = true;
      }
    }
  }

  random(): number {
    return this.rngVal;
  }

  advanceBy(ms: number): void {
    const target = this.nowMs + ms;
    while (true) {
      let earliest: ScheduledTimer | null = null;
      for (const t of this.timers) {
        if (!t.cancelled && t.atMs <= target) {
          if (earliest === null || t.atMs < earliest.atMs) {
            earliest = t;
          }
        }
      }
      if (!earliest) {
        break;
      }
      earliest.cancelled = true;
      this.nowMs = earliest.atMs;
      earliest.cb();
    }
    this.nowMs = target;
  }
}

class FakeSocket implements WebSocketLike {
  static instances: FakeSocket[] = [];
  binaryType = 'arraybuffer';
  readyState = 1;
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: ((ev: { code?: number; reason?: string }) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  sent: Uint8Array[] = [];
  closedCodes: number[] = [];

  constructor(_url: string) {
    FakeSocket.instances.push(this);
  }

  send(data: ArrayBuffer | Uint8Array): void {
    this.sent.push(data instanceof Uint8Array ? data : new Uint8Array(data));
  }

  close(code?: number): void {
    this.readyState = 3;
    this.closedCodes.push(code ?? 1000);
    this.onclose?.({ code: code ?? 1000 });
  }

  emitOpen(): void {
    this.readyState = 1;
    this.onopen?.({});
  }

  emitWelcome(nonce: number): void {
    const buf = new Uint8Array(24);
    encodeS2CWelcome(buf, {
      selfId: 10,
      tick: 100,
      handoverNonce: nonce,
      tx: 64,
      ty: 64,
      hp: 100,
      maxHp: 100,
      sp: 50,
      maxSp: 50,
      graceTicks: 0,
      slotMask: 7,
    });
    this.onmessage?.({ data: buf.buffer });
  }

  emitRenewAck(tick: number, nextNonce: number): void {
    const buf = new Uint8Array(9);
    encodeS2CRenewAck(buf, tick, nextNonce);
    this.onmessage?.({ data: buf.buffer });
  }
}

describe('WebSocket Resilience & 45-Minute Renewal Tests', () => {
  it('3.3.1 suppresses reconnect for terminal close codes 4000, 4001, 4002, 4004, 4005', () => {
    const codes = [
      WS_CLOSE_CODE.GHOST_IDLE_PARKED,
      WS_CLOSE_CODE.RENEWAL_SUPERSEDED,
      WS_CLOSE_CODE.CHANNEL_FULL,
      WS_CLOSE_CODE.DUPLICATE_SESSION,
      WS_CLOSE_CODE.AUTH_INVALID,
    ];

    for (const code of codes) {
      FakeSocket.instances = [];
      const timers = new FakeTimers();
      const transport = new WsTransport({
        url: 'ws://localhost:8080/ws',
        getIdToken: async () => 'guest:test',
        WebSocketCtor: FakeSocket,
        timers,
      });

      transport.connect(false);
      assert.equal(FakeSocket.instances.length, 1);
      const sock = FakeSocket.instances[0]!;
      sock.emitOpen();
      sock.emitWelcome(1111);
      sock.close(code);

      timers.advanceBy(60_000);
      assert.equal(FakeSocket.instances.length, 1, `unexpected reconnect on code ${code}`);

      if (code === WS_CLOSE_CODE.GHOST_IDLE_PARKED) {
        transport.connect(true);
        assert.equal(FakeSocket.instances.length, 2);
      }
    }
  });

  it('3.3.1 reconnects with 1-5s jitter on 4003 and 1006 with single-socket connectingLock', () => {
    for (const code of [WS_CLOSE_CODE.SERVER_DRAINING, 1006]) {
      FakeSocket.instances = [];
      const timers = new FakeTimers();
      timers.rngVal = 0.5;
      const transport = new WsTransport({
        url: 'ws://localhost:8080/ws',
        getIdToken: async () => 'guest:test',
        WebSocketCtor: FakeSocket,
        timers,
      });

      transport.connect(false);
      const first = FakeSocket.instances[0]!;
      first.emitOpen();
      first.emitWelcome(2222);

      timers.lastDelays = [];
      first.close(code);
      assert.equal(timers.lastDelays.length, 1);
      const delay = timers.lastDelays[0]!;
      assert.ok(delay >= RECONNECT_JITTER_MIN_MS && delay <= RECONNECT_JITTER_MAX_MS);

      timers.advanceBy(delay);
      assert.equal(FakeSocket.instances.length, 2);
      transport.connect(false);
      assert.equal(FakeSocket.instances.length, 2);
    }
  });

  it('3.3.2 performs 3 consecutive 45m renewals with strictly 1 active renewal timer and 4001 retire', () => {
    FakeSocket.instances = [];
    const timers = new FakeTimers();
    const renewMs = 2_700_000;
    const transport = new WsTransport({
      url: 'ws://localhost:8080/ws',
      getIdToken: async () => 'guest:renew',
      WebSocketCtor: FakeSocket,
      timers,
      renewIntervalMs: renewMs,
    });

    transport.connect(false);
    let current = FakeSocket.instances[0]!;
    current.emitOpen();
    current.emitWelcome(1001);
    assert.equal(transport.getActiveRenewalTimerCount(), 1);

    for (let cycle = 1; cycle <= 3; cycle++) {
      const prev = current;
      timers.advanceBy(renewMs);
      assert.equal(FakeSocket.instances.length, cycle + 1);
      const next = FakeSocket.instances[cycle]!;
      next.emitOpen();
      next.emitRenewAck(100 + cycle * 27000, 1001 + cycle);

      assert.equal(transport.getActiveRenewalTimerCount(), 1);
      assert.equal(prev.closedCodes.includes(WS_CLOSE_CODE.RENEWAL_SUPERSEDED), true);
      current = next;
    }
  });
});
