// made by alienGraphs | tests/phase4-endgame-art.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CHAR_CLASS,
  DIFFICULTY_MODE,
  MAP_ID,
  MONSTER_ARCHETYPE,
  NPC_KIND,
  PARTY_SUBOP,
  SESSION_STATE,
  SPELLBOOK_SPELLS,
  VAULT_DOOR_BIT,
  decodeC2SCreateCharacter,
  decodeC2SPartyOp,
  decodeC2SSetDifficulty,
  decodeS2CCharacterProfile,
  decodeS2CDungeonState,
  decodeS2CPartySync,
  encodeC2SCreateCharacter,
  encodeC2SPartyOp,
  encodeC2SSetDifficulty,
  encodeS2CCharacterProfile,
  encodeS2CDungeonState,
  encodeS2CPartySync,
  getMapSpec,
  isVaultBlockedTile,
  packPlayerAppearance,
  unpackPlayerAppearance,
} from '@rpg/shared';
import { fromFirestoreDocument, toFirestoreFields } from '../server/dist/persistence/FirestoreValueCodec.js';
import { createDefaultCharacterRecord } from '../server/dist/persistence/FirestoreWriteCoalescer.js';
import { CombatSystem } from '../server/dist/world/CombatSystem.js';
import { DropPool } from '../server/dist/world/DropPool.js';
import { DungeonController } from '../server/dist/world/DungeonController.js';
import { MonsterPool } from '../server/dist/world/MonsterPool.js';
import { PartyManager } from '../server/dist/world/PartyManager.js';
import { PlayerPool } from '../server/dist/world/PlayerPool.js';
import { applyCharacterCreation } from '../server/dist/world/PlayerProfileOps.js';

function copyIntoOffset(src: Uint8Array, byteOffset: number): Uint8Array {
  const slab = new ArrayBuffer(1024);
  const view = new Uint8Array(slab, byteOffset, src.byteLength);
  view.set(src);
  return view;
}

describe('Phase 4 RO Art, Classes, Void Vault Endgame & Party Tests', () => {
  it('round-trips all Phase 4 binary codecs at non-zero byteOffset = 237', () => {
    const b1 = copyIntoOffset(
      encodeC2SCreateCharacter({
        classId: CHAR_CLASS.MAGICK_ARCHER,
        hairStyle: 2,
        hairColor: 4,
        outfitPalette: 3,
        name: 'AriaStar',
      }),
      237,
    );
    const d1 = decodeC2SCreateCharacter(b1);
    assert.ok(d1 !== null);
    assert.equal(d1.classId, CHAR_CLASS.MAGICK_ARCHER);
    assert.equal(d1.hairStyle, 2);
    assert.equal(d1.hairColor, 4);
    assert.equal(d1.outfitPalette, 3);
    assert.equal(d1.name, 'AriaStar');

    const d2 = decodeC2SSetDifficulty(copyIntoOffset(encodeC2SSetDifficulty(DIFFICULTY_MODE.HELL), 237));
    assert.equal(d2?.difficulty, DIFFICULTY_MODE.HELL);

    const d3 = decodeC2SPartyOp(copyIntoOffset(encodeC2SPartyOp(PARTY_SUBOP.INVITE, 42), 237));
    assert.equal(d3?.subOp, PARTY_SUBOP.INVITE);
    assert.equal(d3?.targetEntityId, 42);

    const b4 = copyIntoOffset(
      encodeS2CCharacterProfile({
        created: 1,
        classId: CHAR_CLASS.MAGI_FIGHTER,
        hairStyle: 1,
        hairColor: 5,
        outfitPalette: 2,
        difficulty: DIFFICULTY_MODE.NIGHTMARE,
        name: 'Kael',
      }),
      237,
    );
    const d4 = decodeS2CCharacterProfile(b4);
    assert.equal(d4?.created, 1);
    assert.equal(d4?.classId, CHAR_CLASS.MAGI_FIGHTER);
    assert.equal(d4?.difficulty, DIFFICULTY_MODE.NIGHTMARE);
    assert.equal(d4?.name, 'Kael');

    const b5 = copyIntoOffset(
      encodeS2CDungeonState({
        mapId: MAP_ID.VOID_VAULT,
        difficulty: DIFFICULTY_MODE.HELL,
        roomIndex: 1,
        unlockedDoorMask: VAULT_DOOR_BIT.SOUTH_DOOR,
        enemiesRemaining: 3,
        bossesDefeated: 1,
        flags: 1,
      }),
      237,
    );
    const d5 = decodeS2CDungeonState(b5);
    assert.equal(d5?.unlockedDoorMask, VAULT_DOOR_BIT.SOUTH_DOOR);
    assert.equal(d5?.enemiesRemaining, 3);
    assert.equal(d5?.flags, 1);

    const b6 = copyIntoOffset(
      encodeS2CPartySync({
        partyId: 7,
        leaderEntityId: 101,
        members: [
          { entityId: 101, classId: 1, level: 5, hp: 220, maxHp: 260, mapId: 2, name: 'Kael' },
          { entityId: 102, classId: 2, level: 4, hp: 180, maxHp: 210, mapId: 2, name: 'Lyra' },
        ],
      }),
      237,
    );
    const d6 = decodeS2CPartySync(b6);
    assert.equal(d6?.partyId, 7);
    assert.equal(d6?.members.length, 2);
    assert.equal(d6?.members[1]?.name, 'Lyra');
    assert.equal(d6?.members[1]?.classId, 2);
  });

  it('packs/unpacks player appearance and persists Phase 4 profile fields in Firestore', () => {
    const packed = packPlayerAppearance(CHAR_CLASS.MAGICK_ARCHER, 3, 5, 2);
    const unpacked = unpackPlayerAppearance(packed);
    assert.equal(unpacked.classId, CHAR_CLASS.MAGICK_ARCHER);
    assert.equal(unpacked.hairStyle, 3);
    assert.equal(unpacked.hairColor, 5);
    assert.equal(unpacked.outfitPalette, 2);

    const rec = createDefaultCharacterRecord('uid-p4');
    rec.charCreated = 1;
    rec.charClass = CHAR_CLASS.MAGI_FIGHTER;
    rec.hairStyle = 2;
    rec.hairColor = 3;
    rec.outfitPalette = 1;
    rec.charName = 'NovaBlade';
    rec.difficulty = DIFFICULTY_MODE.HELL;

    const fields = toFirestoreFields(rec);
    const loaded = fromFirestoreDocument('uid-p4', { fields });
    assert.ok(loaded !== null);
    assert.equal(loaded.charCreated, 1);
    assert.equal(loaded.charClass, CHAR_CLASS.MAGI_FIGHTER);
    assert.equal(loaded.hairStyle, 2);
    assert.equal(loaded.hairColor, 3);
    assert.equal(loaded.outfitPalette, 1);
    assert.equal(loaded.charName, 'NovaBlade');
    assert.equal(loaded.difficulty, DIFFICULTY_MODE.HELL);
  });

  it('applies Magi Fighter & Magick Archer starter kits, signature spells, and Stylist NPC', () => {
    assert.equal(SPELLBOOK_SPELLS.length, 14);
    const town = getMapSpec(MAP_ID.STARHAVEN_BASE);
    assert.ok(town.npcs.some((n) => n.npcKind === NPC_KIND.STYLIST));

    const players = new PlayerPool(4);
    const s1 = players.allocateSlot();
    applyCharacterCreation(players, players.prog, s1, CHAR_CLASS.MAGI_FIGHTER, 1, 2, 3, 'Blade');
    assert.equal(players.prog.charCreated[s1], 1);
    assert.equal(players.prog.charClass[s1], CHAR_CLASS.MAGI_FIGHTER);
    assert.equal(players.prog.hotbar[s1 * 4], 13);

    const s2 = players.allocateSlot();
    applyCharacterCreation(players, players.prog, s2, CHAR_CLASS.MAGICK_ARCHER, 0, 4, 1, 'Bow');
    assert.equal(players.prog.charClass[s2], CHAR_CLASS.MAGICK_ARCHER);
    assert.equal(players.prog.hotbar[s2 * 4], 14);
    assert.ok((players.maxHp[s1] ?? 0) > (players.maxHp[s2] ?? 0));
  });

  it('locks Void Vault sealed doors until room clear and spawns Hell Elites only in Hell mode', () => {
    const monsters = new MonsterPool(64);
    const dungeon = new DungeonController(monsters);

    dungeon.applyDifficulty(DIFFICULTY_MODE.NORMAL, monsters, true);
    assert.equal(dungeon.getUnlockedDoorMask(), 0);
    assert.equal(dungeon.buildPacket(MAP_ID.VOID_VAULT, 0).flags, 0);
    assert.equal(isVaultBlockedTile(64, 82, dungeon.getUnlockedDoorMask()), true);
    assert.equal(isVaultBlockedTile(64, 48, dungeon.getUnlockedDoorMask()), true);

    let lastRoom0 = -1;
    for (let i = 0; i < monsters.capacity; i++) {
      if (monsters.active[i] === 1 && monsters.mapId[i] === MAP_ID.VOID_VAULT && (monsters.homeTy[i] ?? 0) > 82) {
        monsters.alive[i] = 0;
        monsters.hp[i] = 0;
        lastRoom0 = i;
      }
    }
    assert.ok(lastRoom0 >= 0);
    dungeon.onMonsterKilled(lastRoom0, monsters);
    assert.notEqual(dungeon.getUnlockedDoorMask() & VAULT_DOOR_BIT.SOUTH_DOOR, 0);
    assert.equal(isVaultBlockedTile(64, 82, dungeon.getUnlockedDoorMask()), false);
    assert.equal(isVaultBlockedTile(64, 48, dungeon.getUnlockedDoorMask()), true);

    dungeon.applyDifficulty(DIFFICULTY_MODE.HELL, monsters, true);
    assert.equal(dungeon.getDifficulty(), DIFFICULTY_MODE.HELL);
    assert.equal(dungeon.buildPacket(MAP_ID.VOID_VAULT, 1).flags, 1);
    let eliteCount = 0;
    for (let i = 0; i < monsters.capacity; i++) {
      if (monsters.active[i] === 1 && monsters.alive[i] === 1 && monsters.archetype[i] === MONSTER_ARCHETYPE.HELL_ELITE) {
        eliteCount += 1;
      }
    }
    assert.equal(eliteCount, 2);
  });

  it('supports multiplayer party invite/pending sync/accept/leave and +20% co-op EXP share', () => {
    const players = new PlayerPool(4);
    const monsters = new MonsterPool(16);
    const drops = new DropPool(16);
    const parties = new PartyManager(4);
    const combat = new CombatSystem(players, monsters, drops, undefined, parties);

    const s1 = players.allocateSlot();
    const s2 = players.allocateSlot();
    players.state[s1] = SESSION_STATE.ACTIVE;
    players.state[s2] = SESSION_STATE.ACTIVE;
    applyCharacterCreation(players, players.prog, s1, CHAR_CLASS.MAGI_FIGHTER, 0, 0, 0, 'Leader');
    applyCharacterCreation(players, players.prog, s2, CHAR_CLASS.MAGICK_ARCHER, 0, 1, 1, 'Ranger');
    players.prog.mapId[s1] = MAP_ID.NEBULA_OUTPOST;
    players.prog.mapId[s2] = MAP_ID.NEBULA_OUTPOST;
    players.tx[s1] = 86;
    players.ty[s1] = 64;
    players.tx[s2] = 88;
    players.ty[s2] = 64;

    const e2 = players.entityId[s2] ?? 0;
    const invAffected = parties.handleOp(PARTY_SUBOP.INVITE, s1, e2, players);
    assert.ok(invAffected.includes(s2));
    const pendingPkt = parties.buildSyncPacket(s2, players);
    assert.ok(pendingPkt.partyId > 0 && pendingPkt.members.length === 0);

    const accAffected = parties.handleOp(PARTY_SUBOP.ACCEPT, s2, 0, players);
    assert.ok(accAffected.includes(s1) && accAffected.includes(s2));
    assert.equal(parties.hasAuraBonus(s1, players), true);

    let targetMonsterIdx = -1;
    for (let i = 0; i < monsters.capacity; i++) {
      if (monsters.active[i] === 1 && monsters.alive[i] === 1 && monsters.mapId[i] === MAP_ID.NEBULA_OUTPOST) {
        targetMonsterIdx = i;
        break;
      }
    }
    assert.ok(targetMonsterIdx >= 0);
    monsters.tx[targetMonsterIdx] = 87;
    monsters.ty[targetMonsterIdx] = 64;
    monsters.hp[targetMonsterIdx] = 1;
    const mId = monsters.entityId[targetMonsterIdx] ?? 0;

    const expBefore2 = players.exp[s2] ?? 0;
    const ok = combat.executeBasicAttack(s1, mId, 20, {
      emitSkillResult: () => {},
      emitCombatEvent: () => {},
      onRareDropSpawned: () => {},
      markPlayerDirty: () => {},
    });
    assert.equal(ok, true);
    assert.ok((players.exp[s2] ?? 0) > expBefore2, 'Nearby party member must receive shared co-op EXP');

    parties.handleOp(PARTY_SUBOP.LEAVE, s2, 0, players);
    assert.equal(parties.isInParty(s2), false);
  });
});
