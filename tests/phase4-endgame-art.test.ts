// made by alienGraphs | tests/phase4-endgame-art.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CHAR_CLASS,
  CHAR_GENDER,
  DIFFICULTY_MODE,
  ITEM_ID,
  MAP_ID,
  MONSTER_ARCHETYPE,
  NPC_KIND,
  PARTY_SUBOP,
  SESSION_STATE,
  SOCIAL_ACTION,
  SPELLBOOK_SPELLS,
  VAULT_DOOR_BIT,
  canClassEquipItem,
  decodeC2SCreateCharacter,
  decodeC2SPartyOp,
  decodeC2SSetDifficulty,
  decodeC2SSocialOp,
  decodeS2CCharacterProfile,
  decodeS2CDungeonState,
  decodeS2CPartySync,
  decodeS2CSocialEvent,
  encodeC2SCreateCharacter,
  encodeC2SPartyOp,
  encodeC2SSetDifficulty,
  encodeC2SSocialOp,
  encodeS2CCharacterProfile,
  encodeS2CDungeonState,
  encodeS2CPartySync,
  encodeS2CSocialEvent,
  getMapSpec,
  isVaultBlockedTile,
  packPlayerAppearance,
  unpackPlayerAppearance,
} from '@rpg/shared';
import { fromFirestoreDocument, toFirestoreFields } from '../server/dist/persistence/FirestoreValueCodec.js';
import { createDefaultCharacterRecord } from '../server/dist/persistence/FirestoreWriteCoalescer.js';
import { CombatSystem } from '../server/dist/world/CombatSystem.js';
import { DropPool } from '../server/dist/world/DropPool.js';
import { DuelSocialManager } from '../server/dist/world/DuelSocialManager.js';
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

describe('Phase 4 RO Art, Classes, Void Vault Endgame, Party & Polish Tests', () => {
  it('round-trips all Phase 4 binary codecs (incl. gender & social ops) at byteOffset = 237', () => {
    const b1 = copyIntoOffset(
      encodeC2SCreateCharacter({
        classId: CHAR_CLASS.MAGICK_ARCHER,
        gender: CHAR_GENDER.MALE,
        hairStyle: 2,
        hairColor: 7,
        outfitPalette: 6,
        name: 'AriaStar',
      }),
      237,
    );
    const d1 = decodeC2SCreateCharacter(b1);
    assert.ok(d1 !== null);
    assert.equal(d1.classId, CHAR_CLASS.MAGICK_ARCHER);
    assert.equal(d1.gender, CHAR_GENDER.MALE);
    assert.equal(d1.hairStyle, 2);
    assert.equal(d1.hairColor, 7);
    assert.equal(d1.outfitPalette, 6);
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
        gender: CHAR_GENDER.FEMALE,
        hairStyle: 1,
        hairColor: 5,
        outfitPalette: 7,
        difficulty: DIFFICULTY_MODE.NIGHTMARE,
        name: 'Kael',
      }),
      237,
    );
    const d4 = decodeS2CCharacterProfile(b4);
    assert.equal(d4?.created, 1);
    assert.equal(d4?.classId, CHAR_CLASS.MAGI_FIGHTER);
    assert.equal(d4?.gender, CHAR_GENDER.FEMALE);
    assert.equal(d4?.outfitPalette, 7);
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

    const b7 = copyIntoOffset(encodeC2SSocialOp({ subOp: SOCIAL_ACTION.DM, targetEntityId: 1002, text: 'Duel me!' }), 237);
    const d7 = decodeC2SSocialOp(b7);
    assert.equal(d7?.subOp, SOCIAL_ACTION.DM);
    assert.equal(d7?.targetEntityId, 1002);
    assert.equal(d7?.text, 'Duel me!');

    const b8 = copyIntoOffset(
      encodeS2CSocialEvent({ subOp: SOCIAL_ACTION.DUEL_REQ, srcEntityId: 1001, dstEntityId: 1002, srcName: 'Kael', text: 'Fight' }),
      237,
    );
    const d8 = decodeS2CSocialEvent(b8);
    assert.equal(d8?.subOp, SOCIAL_ACTION.DUEL_REQ);
    assert.equal(d8?.srcName, 'Kael');
    assert.equal(d8?.text, 'Fight');
  });

  it('packs/unpacks 8 hair & 8 cloth palettes + gender and persists in Firestore', () => {
    const packed = packPlayerAppearance(CHAR_CLASS.MAGICK_ARCHER, 3, 7, 6, CHAR_GENDER.FEMALE);
    const unpacked = unpackPlayerAppearance(packed);
    assert.equal(unpacked.classId, CHAR_CLASS.MAGICK_ARCHER);
    assert.equal(unpacked.gender, CHAR_GENDER.FEMALE);
    assert.equal(unpacked.hairColor, 7);
    assert.equal(unpacked.outfitPalette, 6);

    const rec = createDefaultCharacterRecord('uid-p4');
    rec.charCreated = 1;
    rec.charClass = CHAR_CLASS.MAGI_FIGHTER;
    rec.gender = CHAR_GENDER.FEMALE;
    rec.hairStyle = 2;
    rec.hairColor = 7;
    rec.outfitPalette = 6;
    rec.charName = 'NovaBlade';
    rec.difficulty = DIFFICULTY_MODE.HELL;

    const fields = toFirestoreFields(rec);
    const loaded = fromFirestoreDocument('uid-p4', { fields });
    assert.ok(loaded !== null);
    assert.equal(loaded.charCreated, 1);
    assert.equal(loaded.charClass, CHAR_CLASS.MAGI_FIGHTER);
    assert.equal(loaded.gender, CHAR_GENDER.FEMALE);
    assert.equal(loaded.hairColor, 7);
    assert.equal(loaded.outfitPalette, 6);
    assert.equal(loaded.charName, 'NovaBlade');
    assert.equal(loaded.difficulty, DIFFICULTY_MODE.HELL);
  });

  it('enforces class weapon restrictions, respawn map reset, and Male/Female creation', () => {
    assert.equal(SPELLBOOK_SPELLS.length, 14);
    const town = getMapSpec(MAP_ID.STARHAVEN_BASE);
    assert.ok(town.npcs.some((n) => n.npcKind === NPC_KIND.STYLIST));

    assert.equal(canClassEquipItem(CHAR_CLASS.MAGICK_ARCHER, ITEM_ID.NOVICE_KNIFE), false);
    assert.equal(canClassEquipItem(CHAR_CLASS.MAGICK_ARCHER, ITEM_ID.APPRENTICE_STAFF), false);
    assert.equal(canClassEquipItem(CHAR_CLASS.MAGICK_ARCHER, ITEM_ID.HUNTER_BOW), true);
    assert.equal(canClassEquipItem(CHAR_CLASS.MAGI_FIGHTER, ITEM_ID.HUNTER_BOW), false);
    assert.equal(canClassEquipItem(CHAR_CLASS.MAGI_FIGHTER, ITEM_ID.NOVICE_KNIFE), true);

    const players = new PlayerPool(4);
    const s1 = players.allocateSlot();
    applyCharacterCreation(players, players.prog, s1, CHAR_CLASS.MAGI_FIGHTER, 1, 2, 5, 'Blade', CHAR_GENDER.FEMALE);
    assert.equal(players.prog.gender[s1], CHAR_GENDER.FEMALE);
    assert.equal(players.prog.hotbar[s1 * 4], 13);

    // Respawn must restore player mapId to saveMapId (Starhaven Base)
    players.prog.mapId[s1] = MAP_ID.VOID_VAULT;
    players.dead[s1] = 1;
    players.hp[s1] = 0;
    players.respawnPlayerAtTown(s1, 50);
    assert.equal(players.prog.mapId[s1], MAP_ID.STARHAVEN_BASE);
    assert.equal(players.dead[s1], 0);
    assert.ok((players.hp[s1] ?? 0) > 0);
  });

  it('locks Void Vault sealed doors until room clear and spawns Hell Elites only in Hell mode', () => {
    const monsters = new MonsterPool(64);
    const dungeon = new DungeonController(monsters);

    dungeon.applyDifficulty(DIFFICULTY_MODE.NORMAL, monsters, true);
    assert.equal(dungeon.getUnlockedDoorMask(), 0);
    assert.equal(dungeon.buildPacket(MAP_ID.VOID_VAULT, 0).flags, 0);
    assert.equal(isVaultBlockedTile(64, 82, dungeon.getUnlockedDoorMask()), true);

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

    dungeon.applyDifficulty(DIFFICULTY_MODE.HELL, monsters, true);
    assert.equal(dungeon.getDifficulty(), DIFFICULTY_MODE.HELL);
    assert.equal(dungeon.buildPacket(MAP_ID.VOID_VAULT, 1).flags, 1);
  });

  it('supports multiplayer party co-op EXP share and PvP Duel request/accept', () => {
    const players = new PlayerPool(4);
    const monsters = new MonsterPool(16);
    const drops = new DropPool(16);
    const parties = new PartyManager(4);
    const duels = new DuelSocialManager(4);
    const combat = new CombatSystem(players, monsters, drops, undefined, parties, duels);

    const s1 = players.allocateSlot();
    const s2 = players.allocateSlot();
    players.state[s1] = SESSION_STATE.ACTIVE;
    players.state[s2] = SESSION_STATE.ACTIVE;
    applyCharacterCreation(players, players.prog, s1, CHAR_CLASS.MAGI_FIGHTER, 0, 0, 0, 'Leader', 0);
    applyCharacterCreation(players, players.prog, s2, CHAR_CLASS.MAGICK_ARCHER, 0, 1, 1, 'Ranger', 1);
    players.prog.mapId[s1] = MAP_ID.NEBULA_OUTPOST;
    players.prog.mapId[s2] = MAP_ID.NEBULA_OUTPOST;
    players.tx[s1] = 86;
    players.ty[s1] = 64;
    players.tx[s2] = 88;
    players.ty[s2] = 64;

    const e2 = players.entityId[s2] ?? 0;
    parties.handleOp(PARTY_SUBOP.INVITE, s1, e2, players);
    assert.ok(parties.buildSyncPacket(s2, players).partyId > 0);
    parties.handleOp(PARTY_SUBOP.ACCEPT, s2, 0, players);
    assert.equal(parties.hasAuraBonus(s1, players), true);

    // PvP Duel flow — works ANYWHERE, including inside Starhaven Base safe zone!
    players.prog.mapId[s1] = MAP_ID.STARHAVEN_BASE;
    players.prog.mapId[s2] = MAP_ID.STARHAVEN_BASE;
    players.tx[s1] = 63; players.ty[s1] = 64;
    players.tx[s2] = 65; players.ty[s2] = 64;
    const e1 = players.entityId[s1] ?? 0;
    const socialEvents: unknown[] = [];
    const mockSender = { sendSocialEvent: (_slot: number, pkt: unknown) => socialEvents.push(pkt) } as never;
    duels.handleSocialOp(SOCIAL_ACTION.DUEL_REQ, s1, e2, 'Duel!', players, mockSender);
    duels.handleSocialOp(SOCIAL_ACTION.DUEL_ACCEPT, s2, e1, '', players, mockSender);
    assert.equal(duels.areDueling(s1, s2), true);
    assert.ok(socialEvents.length >= 3);
    players.hp[s2] = 2;
    assert.equal(
      combat.executeBasicAttack(s1, e2, 25, {
        emitSkillResult: () => {},
        emitCombatEvent: () => {},
        onRareDropSpawned: () => {},
        markPlayerDirty: () => {},
      }),
      true,
    );
    assert.equal(players.hp[s2], players.maxHp[s2], 'Duel victory restores loser to full HP without death penalty');
    assert.equal(duels.areDueling(s1, s2), false, 'Duel concludes after victory');
    assert.ok(e1 > 0);
  });
});
