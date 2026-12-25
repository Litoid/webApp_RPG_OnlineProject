// made by alienGraphs | tests/protocol.binary.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  PACKET_SIZE,
  decodeC2SAuth,
  decodeC2SGhostPark,
  decodeC2SMoveTarget,
  decodeC2SPickupDrop,
  decodeC2SPing,
  decodeC2SRenewAuth,
  decodeC2SUseSkill,
  decodeS2CCombatEvent,
  decodeS2CGhostParkAck,
  decodeS2CGhostParkDeferred,
  decodeS2CInventorySync,
  decodeS2CPong,
  decodeS2CRenewAck,
  decodeS2CSkillResult,
  decodeS2CSnapshotDelta,
  decodeS2CSnapshotFull,
  decodeS2CWelcome,
  encodeC2SAuth,
  encodeC2SGhostPark,
  encodeC2SMoveTarget,
  encodeC2SPickupDrop,
  encodeC2SPing,
  encodeC2SRenewAuth,
  encodeC2SUseSkill,
  encodeS2CCombatEvent,
  encodeS2CGhostParkAck,
  encodeS2CGhostParkDeferred,
  encodeS2CInventorySync,
  encodeS2CPong,
  encodeS2CRenewAck,
  encodeS2CSkillResult,
  encodeS2CSnapshotDelta,
  encodeS2CSnapshotFull,
  encodeS2CWelcome,
  type EntityRecord,
  type InventoryEntry,
} from '@rpg/shared';

function makeSlabView(size: number, offset: number): Uint8Array {
  const slab = new ArrayBuffer(1024);
  const filler = new Uint8Array(slab);
  filler.fill(0xaa);
  return new Uint8Array(slab, offset, size);
}

describe('Binary Protocol Non-Zero Slab ByteOffset Round-Trips', () => {
  it('round-trips C2S_USE_SKILL at byteOffset = 317 inside 1024B ArrayBuffer', () => {
    const slab = new ArrayBuffer(1024);
    new Uint8Array(slab).fill(0x55);
    const slice = new Uint8Array(slab, 317, PACKET_SIZE.C2S_USE_SKILL_BYTES);
    assert.equal(slice.byteOffset, 317);

    const written = encodeC2SUseSkill(slice, 2, 3, 41234, 91, 44, 173);
    assert.equal(written, PACKET_SIZE.C2S_USE_SKILL_BYTES);

    const decoded = decodeC2SUseSkill(slice);
    assert.ok(decoded !== null);
    assert.deepEqual(decoded, {
      slotId: 2,
      skillId: 3,
      targetEntityId: 41234,
      tx: 91,
      ty: 44,
      seq: 173,
    });
  });

  it('round-trips all C2S codecs (0x01..0x07) with non-zero byteOffset', () => {
    const authBuf = makeSlabView(128, 73);
    const authLen = encodeC2SAuth(authBuf, 1, 'guest:abc123def');
    assert.deepEqual(decodeC2SAuth(authBuf.subarray(0, authLen)), {
      flags: 1,
      idToken: 'guest:abc123def',
    });

    const renewBuf = makeSlabView(128, 129);
    const renewLen = encodeC2SRenewAuth(renewBuf, 0xdeadbeef, 'tok:9876', 7);
    assert.deepEqual(decodeC2SRenewAuth(renewBuf.subarray(0, renewLen)), {
      reserved: 7,
      handoverNonce: 0xdeadbeef,
      idToken: 'tok:9876',
    });

    const moveBuf = makeSlabView(PACKET_SIZE.C2S_MOVE_TARGET_BYTES, 211);
    assert.equal(encodeC2SMoveTarget(moveBuf, 64, 127, 55123), 5);
    assert.deepEqual(decodeC2SMoveTarget(moveBuf), {
      tx: 64,
      ty: 127,
      clientSeq: 55123,
    });

    const pickBuf = makeSlabView(PACKET_SIZE.C2S_PICKUP_DROP_BYTES, 333);
    assert.equal(encodeC2SPickupDrop(pickBuf, 19001), 3);
    assert.deepEqual(decodeC2SPickupDrop(pickBuf), { dropEntityId: 19001 });

    const parkBuf = makeSlabView(PACKET_SIZE.C2S_GHOST_PARK_BYTES, 405);
    assert.equal(encodeC2SGhostPark(parkBuf, 987654321), 5);
    assert.deepEqual(decodeC2SGhostPark(parkBuf), { lastSeenServerTick: 987654321 });

    const pingBuf = makeSlabView(PACKET_SIZE.C2S_PING_BYTES, 519);
    assert.equal(encodeC2SPing(pingBuf, 0x12345678), 5);
    assert.deepEqual(decodeC2SPing(pingBuf), { clientTimeLowMs: 0x12345678 });
  });

  it('round-trips all S2C codecs (0x81..0x8A) including EntityRecord and InventoryEntry', () => {
    const welcomeBuf = makeSlabView(PACKET_SIZE.S2C_WELCOME_BYTES, 55);
    const welcome = {
      selfId: 1007,
      tick: 5001,
      handoverNonce: 0x0badf00d,
      tx: 64,
      ty: 64,
      hp: 150,
      maxHp: 200,
      sp: 80,
      maxSp: 100,
      graceTicks: 30,
      slotMask: 0x07,
    };
    assert.equal(encodeS2CWelcome(welcomeBuf, welcome), 24);
    assert.deepEqual(decodeS2CWelcome(welcomeBuf), welcome);

    const renewAckBuf = makeSlabView(PACKET_SIZE.S2C_RENEW_ACK_BYTES, 91);
    assert.equal(encodeS2CRenewAck(renewAckBuf, 7777, 0xcafebabe), 9);
    assert.deepEqual(decodeS2CRenewAck(renewAckBuf), {
      tick: 7777,
      nextHandoverNonce: 0xcafebabe,
    });

    const entities: EntityRecord[] = [
      {
        entityId: 42,
        kind: 2,
        archetypeOrItemId: 1,
        tx: 90,
        ty: 91,
        facingAndFlags: 0x13,
        animState: 2,
        hpOrQty: 75,
        maxHpOrLockTicks: 100,
      },
      {
        entityId: 3005,
        kind: 3,
        archetypeOrItemId: 2,
        tx: 88,
        ty: 89,
        facingAndFlags: 0x20,
        animState: 0,
        hpOrQty: 3,
        maxHpOrLockTicks: 95,
      },
    ];

    const fullBuf = makeSlabView(128, 143);
    const fullLen = encodeS2CSnapshotFull(fullBuf, 5002, entities);
    assert.equal(fullLen, 7 + 12 * 2);
    assert.deepEqual(decodeS2CSnapshotFull(fullBuf.subarray(0, fullLen)), {
      tick: 5002,
      entities,
    });

    const deltaBuf = makeSlabView(128, 223);
    const deltaLen = encodeS2CSnapshotDelta(deltaBuf, 5003, [entities[0]!], [42, 999]);
    assert.equal(deltaLen, 9 + 12 + 4);
    assert.deepEqual(decodeS2CSnapshotDelta(deltaBuf.subarray(0, deltaLen)), {
      tick: 5003,
      upserts: [entities[0]!],
      removes: [42, 999],
    });

    const skillResBuf = makeSlabView(PACKET_SIZE.S2C_SKILL_RESULT_BYTES, 301);
    const skillRes = {
      status: 3,
      slotId: 0,
      skillId: 1,
      casterId: 1007,
      targetId: 42,
      tx: 64,
      ty: 64,
      readyAtTick: 5015,
    };
    assert.equal(encodeS2CSkillResult(skillResBuf, skillRes), 14);
    assert.deepEqual(decodeS2CSkillResult(skillResBuf), skillRes);

    const combatBuf = makeSlabView(PACKET_SIZE.S2C_COMBAT_EVENT_BYTES, 355);
    const combat = {
      srcId: 1007,
      dstId: 42,
      skillId: 1,
      hpDelta: -35,
      newHp: 65,
      flags: 2,
    };
    assert.equal(encodeS2CCombatEvent(combatBuf, combat), 12);
    assert.deepEqual(decodeS2CCombatEvent(combatBuf), combat);

    const inv: InventoryEntry[] = [
      { invSlot: 0, itemId: 1, qty: 12 },
      { invSlot: 1, itemId: 2, qty: 4 },
      { invSlot: 2, itemId: 3, qty: 1 },
    ];
    const invBuf = makeSlabView(64, 417);
    const invLen = encodeS2CInventorySync(invBuf, inv);
    assert.equal(invLen, 3 + 4 * 3);
    assert.deepEqual(decodeS2CInventorySync(invBuf.subarray(0, invLen)), { entries: inv });

    const defBuf = makeSlabView(PACKET_SIZE.S2C_GHOST_PARK_DEFERRED_BYTES, 509);
    assert.equal(encodeS2CGhostParkDeferred(defBuf, 540, 60), 7);
    assert.deepEqual(decodeS2CGhostParkDeferred(defBuf), { tick: 540, retryAfterTicks: 60 });

    const ackBuf = makeSlabView(PACKET_SIZE.S2C_GHOST_PARK_ACK_BYTES, 563);
    assert.equal(encodeS2CGhostParkAck(ackBuf, 600, 92, 93), 7);
    assert.deepEqual(decodeS2CGhostParkAck(ackBuf), {
      savedTick: 600,
      savedTx: 92,
      savedTy: 93,
    });

    const pongBuf = makeSlabView(PACKET_SIZE.S2C_PONG_BYTES, 617);
    assert.equal(encodeS2CPong(pongBuf, 445566, 601), 9);
    assert.deepEqual(decodeS2CPong(pongBuf), {
      clientTimeLowMs: 445566,
      serverTick: 601,
    });
  });
});
