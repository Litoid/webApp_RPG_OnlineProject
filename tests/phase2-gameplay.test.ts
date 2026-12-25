// made by alienGraphs | tests/phase2-gameplay.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BASE_PLAYER_MAX_HP,
  BASE_PLAYER_MAX_SP,
  C2S_OP,
  COMBAT_EVENT_FLAG_BITS,
  CRIT_MULTIPLIER_DEN,
  CRIT_MULTIPLIER_NUM,
  PACKET_SIZE,
  S2C_OP,
  SKILL_RESULT_STATUS,
  SKILL_SLOTS,
  TOWN_SPAWN_TX,
  TOWN_SPAWN_TY,
  decodeC2SRespawn,
  decodeS2CVitalsSync,
  encodeC2SRespawn,
  encodeS2CVitalsSync,
} from '@rpg/shared';
import { resolveEightDirSpriteIndex } from '../client/dist/render/SpriteDirections.js';
import { CombatSystem } from '../server/dist/world/CombatSystem.js';
import type { CombatCallbacks } from '../server/src/world/CombatSystem.ts';
import { DropPool } from '../server/dist/world/DropPool.js';
import { MonsterPool } from '../server/dist/world/MonsterPool.js';
import { PlayerPool } from '../server/dist/world/PlayerPool.js';

function makeSlabView(size: number, offset: number): Uint8Array {
  const slab = new ArrayBuffer(1024);
  new Uint8Array(slab).fill(0xaa);
  return new Uint8Array(slab, offset, size);
}

describe('Phase 2 Gameplay, Protocol & Sprite Direction Tests', () => {
  it('round-trips C2S_RESPAWN (0x08) and S2C_VITALS_SYNC (0x8B) at byteOffset = 213', () => {
    const respawnBuf = makeSlabView(PACKET_SIZE.C2S_RESPAWN, 213);
    assert.equal(respawnBuf.byteOffset, 213);
    assert.equal(encodeC2SRespawn(respawnBuf), PACKET_SIZE.C2S_RESPAWN);
    assert.equal(respawnBuf[0], C2S_OP.RESPAWN);
    assert.equal(decodeC2SRespawn(respawnBuf), true);
    assert.equal(decodeC2SRespawn(respawnBuf.subarray(0, 0)), false);

    const vitalsBuf = makeSlabView(PACKET_SIZE.S2C_VITALS_SYNC, 213);
    assert.equal(vitalsBuf.byteOffset, 213);
    const sample = {
      hp: 145,
      maxHp: 200,
      sp: 62,
      maxSp: 100,
      level: 7,
      exp: 987654,
    };
    assert.equal(encodeS2CVitalsSync(vitalsBuf, sample), PACKET_SIZE.S2C_VITALS_SYNC);
    assert.equal(vitalsBuf[0], S2C_OP.VITALS_SYNC);
    assert.deepEqual(decodeS2CVitalsSync(vitalsBuf), sample);
  });

  it('keeps monsters passive until struck and clears aggro on player death', () => {
    const players = new PlayerPool(4);
    const monsters = new MonsterPool(4);
    const drops = new DropPool();
    const combat = new CombatSystem(players, monsters, drops);

    const slot = players.allocateSlot();
    players.tx[slot] = 90;
    players.ty[slot] = 90;
    players.targetTx[slot] = 90;
    players.targetTy[slot] = 90;
    monsters.tx[0] = 91;
    monsters.ty[0] = 90;
    monsters.homeTx[0] = 91;
    monsters.homeTy[0] = 90;
    monsters.hp[0] = 200;
    monsters.maxHp[0] = 200;
    monsters.tx[1] = 90;
    monsters.ty[1] = 91;
    monsters.homeTx[1] = 90;
    monsters.homeTy[1] = 91;
    monsters.hp[1] = 200;
    monsters.maxHp[1] = 200;

    assert.equal(monsters.aggroPlayerSlot[0], -1);
    assert.equal(monsters.aggroPlayerSlot[1], -1);

    const attacks: Array<{ hpDelta: number; flags: number }> = [];
    monsters.stepMonsters(50, players, (_s, _d, hpDelta, _newHp, flags) => {
      attacks.push({ hpDelta, flags });
    });
    assert.equal(monsters.aggroPlayerSlot[0], -1);
    assert.equal(monsters.aggroPlayerSlot[1], -1);
    assert.equal(attacks.length, 0);

    const cb: CombatCallbacks = {
      emitSkillResult: () => {},
      emitCombatEvent: () => {},
      onRareDropSpawned: () => {},
      markPlayerDirty: () => {},
    };
    const m0Id = monsters.entityId[0]!;
    assert.equal(combat.executeSkill(slot, 0, 1, m0Id, 91, 90, 60, cb), true);
    assert.equal(monsters.aggroPlayerSlot[0], slot);
    assert.equal(monsters.aggroPlayerSlot[1], -1);

    monsters.tx[0] = 91;
    monsters.ty[0] = 90;
    players.hp[slot] = 5;
    monsters.nextActionTick[0] = 70;
    monsters.stepMonsters(70, players, (_s, _d, hpDelta, _newHp, flags) => {
      attacks.push({ hpDelta, flags });
    });
    assert.equal(attacks.length, 1);
    assert.equal((attacks[0]!.flags & COMBAT_EVENT_FLAG_BITS.PLAYER_DIED) !== 0, true);
    assert.equal(players.dead[slot], 1);
    assert.equal(monsters.aggroPlayerSlot[0], -1);
  });

  it('triggers 15% CRIT! roll with 1.6x damage, deducts SP, and restores 100% HP/SP on respawn', () => {
    const players = new PlayerPool(4);
    const monsters = new MonsterPool(2);
    const drops = new DropPool();
    const combat = new CombatSystem(players, monsters, drops);

    const slot = players.allocateSlot();
    players.tx[slot] = 90;
    players.ty[slot] = 90;
    players.targetTx[slot] = 90;
    players.targetTy[slot] = 90;
    const mId = monsters.entityId[0]!;
    monsters.tx[0] = 91;
    monsters.ty[0] = 90;
    monsters.homeTx[0] = 91;
    monsters.homeTy[0] = 90;
    monsters.maxHp[0] = 10000;
    monsters.hp[0] = 10000;

    const events: Array<{ hpDelta: number; flags: number }> = [];
    const results: number[] = [];
    const cb: CombatCallbacks = {
      emitSkillResult: (_cs, status) => {
        results.push(status);
      },
      emitCombatEvent: (_s, _d, _sk, hpDelta, _newHp, flags) => {
        events.push({ hpDelta, flags });
      },
      onRareDropSpawned: () => {},
      markPlayerDirty: () => {},
    };

    const baseDamage = SKILL_SLOTS[0].power;
    const expectedCritDamage = Math.floor((baseDamage * CRIT_MULTIPLIER_NUM) / CRIT_MULTIPLIER_DEN);
    const spBefore = players.sp[slot]!;
    assert.equal(combat.executeSkill(slot, 0, 1, mId, 91, 90, 100, cb), true);
    assert.equal(players.sp[slot], spBefore - SKILL_SLOTS[0].spCost);
    assert.equal(results.at(-1), SKILL_RESULT_STATUS.OK);

    let critCount = 0;
    let normalCount = 0;
    for (let i = 1; i < 120; i++) {
      players.sp[slot] = BASE_PLAYER_MAX_SP;
      monsters.hp[0] = 10000;
      const tick = 100 + i * 20;
      assert.equal(combat.executeSkill(slot, 0, 1, mId, 91, 90, tick, cb), true);
    }
    for (const ev of events) {
      const dmg = -ev.hpDelta;
      if ((ev.flags & COMBAT_EVENT_FLAG_BITS.CRITICAL_HIT) !== 0) {
        assert.equal(dmg, expectedCritDamage);
        critCount += 1;
      } else {
        assert.equal(dmg, baseDamage);
        normalCount += 1;
      }
    }
    assert.ok(critCount > 0, `expected crit hits in 120 casts, got ${critCount}`);
    assert.ok(normalCount > 0, `expected normal hits in 120 casts, got ${normalCount}`);

    players.hp[slot] = 0;
    players.sp[slot] = 0;
    players.tx[slot] = 95;
    players.ty[slot] = 96;
    players.dead[slot] = 1;
    players.respawnPlayerAtTown(slot, 3000);

    assert.equal(players.dead[slot], 0);
    assert.equal(players.hp[slot], BASE_PLAYER_MAX_HP);
    assert.equal(players.sp[slot], BASE_PLAYER_MAX_SP);
    assert.equal(players.tx[slot], TOWN_SPAWN_TX);
    assert.equal(players.ty[slot], TOWN_SPAWN_TY);
  });

  it('resolves all 8 sprite directions onto 5 unique base dirs with horizontal mirroring', () => {
    const expected = [
      { baseDir5: 0, mirrorX: false },
      { baseDir5: 1, mirrorX: false },
      { baseDir5: 2, mirrorX: false },
      { baseDir5: 3, mirrorX: false },
      { baseDir5: 4, mirrorX: false },
      { baseDir5: 3, mirrorX: true },
      { baseDir5: 2, mirrorX: true },
      { baseDir5: 1, mirrorX: true },
    ];
    for (let dir8 = 0; dir8 < 8; dir8++) {
      assert.deepEqual(resolveEightDirSpriteIndex(dir8), expected[dir8]);
    }
  });
});
