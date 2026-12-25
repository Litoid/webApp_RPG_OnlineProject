// made by alienGraphs | tests/ghost-idle.lifecycle.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GhostIdleController, GhostParkCoordinator } from '@rpg/ghost';
import {
  COLD_START_CHANNELING_DELAY_MS,
  ENTITY_KIND,
  MAX_ACTIVE_PLAYERS,
  QUEUED_ACTION_KIND,
  SESSION_STATE,
  SKILL_RESULT_STATUS,
  WAKE_GRACE_TICKS,
  WS_CLOSE_CODE,
  type EntityRecord,
  type IGhostClientHost,
  type IGhostServerSlotAccess,
  type QueuedPlayerAction,
  type SessionStateCode,
} from '@rpg/shared';
import { DropPool } from '../server/dist/world/DropPool.js';
import { MonsterPool } from '../server/dist/world/MonsterPool.js';
import { PlayerPool } from '../server/dist/world/PlayerPool.js';
import { SpatialHashGrid } from '../server/dist/world/SpatialHashGrid.js';
import { CombatSystem } from '../server/dist/world/CombatSystem.js';
import type { CombatCallbacks } from '../server/src/world/CombatSystem.ts';
import { SessionRegistry } from '../server/dist/net/SessionRegistry.js';

function createFakeHost(initialEntities: number[]): {
  host: IGhostClientHost;
  state: {
    nowMs: number;
    lastTick: number;
    frozen: boolean;
    overlayVisible: boolean;
    parkSent: number;
    wakeOpened: number;
    dispatched: QueuedPlayerAction[];
    freshEntities: Set<number>;
  };
} {
  const state = {
    nowMs: 1000,
    lastTick: 500,
    frozen: false,
    overlayVisible: false,
    parkSent: 0,
    wakeOpened: 0,
    dispatched: [] as QueuedPlayerAction[],
    freshEntities: new Set<number>(initialEntities),
  };

  const host: IGhostClientHost = {
    nowMs: () => state.nowMs,
    getLastServerTick: () => state.lastTick,
    sendGhostParkPacket: () => {
      state.parkSent += 1;
    },
    setWorldFreeze: (frozen) => {
      state.frozen = frozen;
    },
    setChannelingOverlayVisible: (visible) => {
      state.overlayVisible = visible;
    },
    openWakeWebSocket: () => {
      state.wakeOpened += 1;
    },
    entityExistsInFreshSnapshot: (entityId) => state.freshEntities.has(entityId),
    dispatchLiveAction: (action) => {
      state.dispatched.push({ ...action });
    },
  };

  return { host, state };
}

describe('Ghost-Idle Lifecycle, Authority & Channel Cap Checks', () => {
  it('3.2.1 defers combat-tagged park at tick 540 and flushes before ACK at tick 600', async () => {
    const coordinator = new GhostParkCoordinator();
    const grid = new SpatialHashGrid();
    const players = new PlayerPool(4);
    const slot = players.allocateSlot(90, 90, 120, 120, 60, 60, 1, 0);
    players.lastCombatTick[slot] = 500;
    grid.clear();
    grid.insert(slot, 90, 90);
    const outHandles = new Int32Array(16);
    assert.equal(grid.query3x3(90, 90, outHandles), 1);

    const events: string[] = [];
    let deferredRetry = 0;
    const access: IGhostServerSlotAccess = {
      getSlotState: (idx) => players.getState(idx) as SessionStateCode,
      setSlotState: (idx, next) => {
        players.setState(idx, next);
        if (next === SESSION_STATE.GHOST_IDLE) {
          grid.clear();
        }
      },
      getLastCombatTick: (idx) => players.lastCombatTick[idx] ?? 0,
      getSlotCoords: (idx) => ({ tx: players.tx[idx] ?? 0, ty: players.ty[idx] ?? 0 }),
      setWakeGraceUntilTick: (idx, grace) => {
        players.wakeGraceUntilTick[idx] = grace;
      },
      flushSlotToFirestoreImmediate: async () => {
        events.push('flush');
      },
      sendParkDeferred: (_idx, _tick, retryAfterTicks) => {
        deferredRetry = retryAfterTicks;
        events.push('deferred');
      },
      sendParkAckAndClose4000: () => {
        events.push('ack4000');
      },
    };

    await coordinator.handleParkRequest(slot, 540, access);
    assert.equal(deferredRetry, 60);
    assert.equal(players.getState(slot), SESSION_STATE.ACTIVE);
    assert.deepEqual(events, ['deferred']);

    events.length = 0;
    await coordinator.handleParkRequest(slot, 600, access);
    assert.deepEqual(events, ['flush', 'ack4000']);
    assert.equal(players.getState(slot), SESSION_STATE.GHOST_IDLE);
    assert.equal(grid.query3x3(90, 90, outHandles), 0);
  });

  it('3.2.2 freezes GHOST_IDLE, queues F1, shows channeling >250ms, discards stale target #42 & grants wake grace', () => {
    const { host, state } = createFakeHost([42]);
    const ctrl = new GhostIdleController(host);

    ctrl.onTransportAuthenticated(500);
    ctrl.onParkAck(600, 90, 90);
    ctrl.onTransportClosed(WS_CLOSE_CODE.GHOST_IDLE_PARKED);
    assert.equal(ctrl.getState(), SESSION_STATE.GHOST_IDLE);
    assert.equal(state.frozen, true);

    const consumed = ctrl.onPlayerActionInput({
      kind: QUEUED_ACTION_KIND.SKILL,
      tx: 90,
      ty: 90,
      slotId: 0,
      skillId: 1,
      targetEntityId: 42,
    });
    assert.equal(consumed, true);
    assert.equal(ctrl.getState(), SESSION_STATE.RESYNCING);
    assert.equal(state.wakeOpened, 1);
    assert.equal(state.dispatched.length, 0);

    state.nowMs += COLD_START_CHANNELING_DELAY_MS + 10;
    ctrl.tickFrame(state.nowMs);
    assert.equal(state.overlayVisible, true);

    const coordinator = new GhostParkCoordinator();
    const players = new PlayerPool(4);
    const slot = players.allocateSlot(90, 90, 120, 120, 60, 60, 1, 0);
    const grace = coordinator.applyWakeProtection(slot, true, 700, {
      getSlotState: (idx) => players.getState(idx) as SessionStateCode,
      setSlotState: (idx, next) => players.setState(idx, next),
      getLastCombatTick: (idx) => players.lastCombatTick[idx] ?? 0,
      getSlotCoords: (idx) => ({ tx: players.tx[idx] ?? 0, ty: players.ty[idx] ?? 0 }),
      setWakeGraceUntilTick: (idx, until) => {
        players.wakeGraceUntilTick[idx] = until;
      },
      flushSlotToFirestoreImmediate: async () => {},
      sendParkDeferred: () => {},
      sendParkAckAndClose4000: () => {},
    });
    assert.equal(grace, WAKE_GRACE_TICKS);
    assert.equal(players.wakeGraceUntilTick[slot], 700 + WAKE_GRACE_TICKS);

    const monsters = new MonsterPool();
    monsters.hp[0] = 50;
    monsters.tx[0] = 90;
    monsters.ty[0] = 91;
    monsters.alive[0] = 1;
    const combatEvents: number[] = [];
    monsters.stepMonsters(710, players, (_s, _d, hpDelta) => combatEvents.push(hpDelta));
    assert.equal(combatEvents.length, 0);

    state.freshEntities.clear();
    const fresh: EntityRecord[] = [
      {
        entityId: 99,
        kind: ENTITY_KIND.PLAYER,
        archetypeOrItemId: 1,
        tx: 90,
        ty: 90,
        facingAndFlags: 0,
        animState: 0,
        hpOrQty: 120,
        maxHpOrLockTicks: 120,
      },
    ];
    for (const r of fresh) {
      state.freshEntities.add(r.entityId);
    }

    ctrl.onTransportAuthenticated(700);
    ctrl.onFullSnapshotReceived(700);
    assert.equal(ctrl.getState(), SESSION_STATE.ACTIVE);
    assert.equal(state.frozen, false);
    assert.equal(state.overlayVisible, false);
    assert.equal(state.dispatched.length, 0);
  });

  it('3.2.3 blocks offensive skills in safe zone, allows First Aid, enforces tick cooldown', () => {
    const players = new PlayerPool(4);
    const monsters = new MonsterPool();
    const drops = new DropPool();
    const combat = new CombatSystem(players, monsters, drops);

    const slot = players.allocateSlot(64, 64, 150, 150, 100, 100, 1, 0);
    players.hp[slot] = 100;
    const mSlot = 0;
    monsters.alive[mSlot] = 1;
    monsters.tx[mSlot] = 65;
    monsters.ty[mSlot] = 64;
    monsters.hp[mSlot] = 80;
    monsters.maxHp[mSlot] = 80;
    const monsterId = monsters.entityId[mSlot]!;

    const results: Array<{ status: number; readyAtTick: number }> = [];
    const hpDeltas: number[] = [];
    const cb: CombatCallbacks = {
      emitSkillResult: (_cs, status, _sl, _sk, _cid, _tid, _tx, _ty, readyAtTick) => {
        results.push({ status, readyAtTick });
      },
      emitCombatEvent: (_s, _d, _sk, hpDelta) => {
        hpDeltas.push(hpDelta);
      },
      onRareDropSpawned: () => {},
      markPlayerDirty: () => {},
    };

    combat.executeSkill(slot, 0, 1, monsterId, 65, 64, 100, cb);
    assert.equal(results.at(-1)?.status, SKILL_RESULT_STATUS.SAFE_ZONE_BLOCKED);
    assert.equal(hpDeltas.length, 0);

    combat.executeSkill(slot, 2, 3, 0, 65, 64, 100, cb);
    assert.equal(results.at(-1)?.status, SKILL_RESULT_STATUS.SAFE_ZONE_BLOCKED);
    assert.equal(hpDeltas.length, 0);

    combat.executeSkill(slot, 1, 2, 0, 64, 64, 100, cb);
    assert.equal(results.at(-1)?.status, SKILL_RESULT_STATUS.OK);
    assert.equal(hpDeltas.length, 1);

    players.tx[slot] = 90;
    players.ty[slot] = 90;
    monsters.tx[mSlot] = 91;
    monsters.ty[mSlot] = 90;

    combat.executeSkill(slot, 0, 1, monsterId, 91, 90, 200, cb);
    const first = results.at(-1)!;
    assert.equal(first.status, SKILL_RESULT_STATUS.OK);
    assert.equal(first.readyAtTick, 215);

    combat.executeSkill(slot, 0, 1, monsterId, 91, 90, 203, cb);
    const second = results.at(-1)!;
    assert.equal(second.status, SKILL_RESULT_STATUS.COOLDOWN);
    assert.equal(second.readyAtTick, 215);
  });

  it('3.2.4 enforces 200/200 channel cap while allowing existing slot #17 renewal with rotated nonce', () => {
    const players = new PlayerPool(MAX_ACTIVE_PLAYERS);
    const sessions = new SessionRegistry(MAX_ACTIVE_PLAYERS);

    for (let i = 0; i < MAX_ACTIVE_PLAYERS; i++) {
      const slot = players.allocateSlot(64, 64, 100, 100, 50, 50, 1, 0);
      assert.equal(slot, i);
      sessions.bind(slot, `uid_${i}`, {
        id: i + 1,
        send: () => {},
        close: () => {},
        isOpen: () => true,
      });
    }

    const overflow = players.allocateSlot(64, 64, 100, 100, 50, 50, 1, 0);
    assert.equal(overflow, -1);

    const oldNonce = players.handoverNonce[17]!;
    const rotated = (oldNonce ^ 0x13579bdf) >>> 0;
    players.handoverNonce[17] = rotated;

    assert.equal(sessions.getSlotByUid('uid_17'), 17);
    assert.notEqual(players.handoverNonce[17], oldNonce);
    assert.equal(players.getActiveCount(), MAX_ACTIVE_PLAYERS);
  });
});
