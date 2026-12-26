// made by alienGraphs | tests/phase3-evolution.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  C2S_OP,
  EQUIP_SLOT,
  ITEM_ID,
  ITEM_RARITY,
  MAP_ID,
  MAP_TABLE,
  MONSTER_ARCHETYPE,
  NPC_KIND,
  PACKET_SIZE,
  S2C_OP,
  SPELLBOOK_SPELLS,
  TELEGRAPH_COLOR,
  TELEGRAPH_SHAPE,
  computeDerivedStats,
  computeItemEffectiveStats,
  decodeC2SAllocStats,
  decodeC2SBasicAttack,
  decodeC2SChatEmote,
  decodeC2SInteract,
  decodeC2SSpellbookOp,
  decodeC2SUseItem,
  decodeC2SWarpDash,
  decodeS2CChatEmote,
  decodeS2CChestOpen,
  decodeS2CMapChange,
  decodeS2CProgressionSync,
  decodeS2CTelegraph,
  encodeC2SAllocStats,
  encodeC2SBasicAttack,
  encodeC2SChatEmote,
  encodeC2SInteract,
  encodeC2SSpellbookOp,
  encodeC2SUseItem,
  encodeC2SWarpDash,
  encodeS2CChatEmote,
  encodeS2CChestOpen,
  encodeS2CMapChange,
  encodeS2CProgressionSync,
  encodeS2CTelegraph,
  expForNextLevel,
  isRangedWeaponItem,
  isSafeTileOnMap,
  tieredStat,
} from '@rpg/shared';
import { CombatSystem } from '../server/dist/world/CombatSystem.js';
import type { CombatCallbacks } from '../server/src/world/CombatSystem.ts';
import { DropPool } from '../server/dist/world/DropPool.js';
import { MonsterPool } from '../server/dist/world/MonsterPool.js';
import { PlayerPool } from '../server/dist/world/PlayerPool.js';
import {
  CHEST_ENTITY_ID_BASE,
  NPC_ENTITY_ID_BASE,
  WorldZoneManager,
} from '../server/dist/world/WorldZoneManager.js';

function copyIntoSlab(src: Uint8Array, offset: number): Uint8Array {
  const slab = new ArrayBuffer(1024);
  const full = new Uint8Array(slab);
  full.fill(0xcc);
  full.set(src, offset);
  return new Uint8Array(slab, offset, src.byteLength);
}

function makeNoopCombatCallbacks(): { cb: CombatCallbacks; events: number[] } {
  const events: number[] = [];
  const cb: CombatCallbacks = {
    emitSkillResult: () => {},
    emitCombatEvent: (_s, _d, _sk, hpDelta) => { events.push(hpDelta); },
    onRareDropSpawned: () => {},
    markPlayerDirty: () => {},
    onTelegraph: () => {},
    onProgressionChanged: () => {},
  };
  return { cb, events };
}

// ===== PHASE 3 EVOLUTION TESTS =====
describe('Phase 3 RO Progression, Combat & Multi-Zone Tests', () => {
  it('round-trips all Phase 3 C2S (0x09..0x0F) and S2C (0x8C..0x90) codecs at byteOffset = 179', () => {
    const off = 179;

    const atk = copyIntoSlab(encodeC2SBasicAttack(1042), off);
    assert.equal(atk.byteOffset, off);
    assert.equal(atk[0], C2S_OP.BASIC_ATTACK);
    assert.deepEqual(decodeC2SBasicAttack(atk), { targetEntityId: 1042 });

    const useItem = copyIntoSlab(encodeC2SUseItem(5, 1), off);
    assert.equal(useItem.byteOffset, off);
    assert.equal(useItem[0], C2S_OP.USE_ITEM);
    assert.deepEqual(decodeC2SUseItem(useItem), { invSlot: 5, action: 1 });

    const statsPkt = { dStr: 2, dAgi: 1, dVit: 3, dInt: 4, dDex: 0, dLuk: 5 };
    const alloc = copyIntoSlab(encodeC2SAllocStats(statsPkt), off);
    assert.equal(alloc.byteOffset, off);
    assert.equal(alloc[0], C2S_OP.ALLOC_STATS);
    assert.deepEqual(decodeC2SAllocStats(alloc), statsPkt);

    const spOp = copyIntoSlab(encodeC2SSpellbookOp(1, 7, 2), off);
    assert.equal(spOp.byteOffset, off);
    assert.equal(spOp[0], C2S_OP.SPELLBOOK_OP);
    assert.deepEqual(decodeC2SSpellbookOp(spOp), { subOp: 1, spellId: 7, hotbarSlot: 2 });

    const inter = copyIntoSlab(encodeC2SInteract(2002, 2), off);
    assert.equal(inter.byteOffset, off);
    assert.equal(inter[0], C2S_OP.INTERACT);
    assert.deepEqual(decodeC2SInteract(inter), { targetEntityId: 2002, option: 2 });

    const dash = copyIntoSlab(encodeC2SWarpDash(71, 88), off);
    assert.equal(dash.byteOffset, off);
    assert.equal(dash[0], C2S_OP.WARP_DASH);
    assert.deepEqual(decodeC2SWarpDash(dash), { tx: 71, ty: 88 });

    const chatC = copyIntoSlab(encodeC2SChatEmote(4, 'GG Starfields!'), off);
    assert.equal(chatC.byteOffset, off);
    assert.equal(chatC[0], C2S_OP.CHAT_EMOTE);
    assert.deepEqual(decodeC2SChatEmote(chatC), { emoteId: 4, text: 'GG Starfields!' });

    const progSample = {
      level: 14, exp: 42310, nextExp: 65000, statPoints: 9, skillPoints: 3,
      str: 12, agi: 8, vit: 10, int: 24, dex: 7, luk: 6,
      equipIds: [ITEM_ID.STARWOOD_STAFF, ITEM_ID.ASTRAL_COAT, ITEM_ID.COMET_HAT, ITEM_ID.STAR_RING, 0],
      equipRarities: [ITEM_RARITY.PURPLE, ITEM_RARITY.GOLD, ITEM_RARITY.BLUE, ITEM_RARITY.WHITE, 0],
      hotbar: [1, 5, 7, 10],
      spellLevels: [2, 1, 0, 1, 3, 0, 2, 1, 0, 1, 0, 1],
      questStage: 1, questProgress: 4, questGoal: 12,
      mapId: MAP_ID.VOID_VAULT, warpReadyInTicks: 6, gold: 12500,
    };
    const prog = copyIntoSlab(encodeS2CProgressionSync(progSample), off);
    assert.equal(prog.byteOffset, off);
    assert.equal(prog.byteLength, PACKET_SIZE.S2C_PROGRESSION_SYNC);
    assert.equal(PACKET_SIZE.S2C_PROGRESSION_SYNC, 54);
    assert.equal(prog[0], S2C_OP.PROGRESSION_SYNC);
    assert.deepEqual(decodeS2CProgressionSync(prog), progSample);

    const mapCh = copyIntoSlab(encodeS2CMapChange(MAP_ID.VOID_VAULT, 64, 108, 1), off);
    assert.equal(mapCh.byteOffset, off);
    assert.equal(mapCh[0], S2C_OP.MAP_CHANGE);
    assert.deepEqual(decodeS2CMapChange(mapCh), { mapId: MAP_ID.VOID_VAULT, tx: 64, ty: 108, flags: 1 });

    const teleSample = {
      shape: TELEGRAPH_SHAPE.CIRCLE, color: TELEGRAPH_COLOR.VOID,
      srcTx: 64, srcTy: 28, dstTx: 62, dstTy: 30, radius: 4, durationTicks: 10, casterId: 1088,
    };
    const tele = copyIntoSlab(encodeS2CTelegraph(teleSample), off);
    assert.equal(tele.byteOffset, off);
    assert.equal(tele[0], S2C_OP.TELEGRAPH);
    assert.deepEqual(decodeS2CTelegraph(tele), teleSample);

    const chatS = copyIntoSlab(encodeS2CChatEmote(3, 2, 'Watch out!'), off);
    assert.equal(chatS.byteOffset, off);
    assert.equal(chatS[0], S2C_OP.CHAT_EMOTE);
    assert.deepEqual(decodeS2CChatEmote(chatS), { entityId: 3, emoteId: 2, text: 'Watch out!' });

    const chest = copyIntoSlab(encodeS2CChestOpen(CHEST_ENTITY_ID_BASE + 1, ITEM_ID.HUNTER_BOW, ITEM_RARITY.GOLD, 1), off);
    assert.equal(chest.byteOffset, off);
    assert.equal(chest[0], S2C_OP.CHEST_OPEN);
    assert.deepEqual(decodeS2CChestOpen(chest), {
      chestEntityId: CHEST_ENTITY_ID_BASE + 1, itemId: ITEM_ID.HUNTER_BOW, rarity: ITEM_RARITY.GOLD, qty: 1,
    });
  });

  it('enforces direct-tap normal attack range for unarmed/knife vs staff/bow', () => {
    const players = new PlayerPool(2);
    const monsters = new MonsterPool(8);
    const drops = new DropPool(8);
    const combat = new CombatSystem(players, monsters, drops);
    const { cb, events } = makeNoopCombatCallbacks();

    const pSlot = players.allocateSlot();
    assert.ok(pSlot >= 0);
    players.tx[pSlot] = 20;
    players.ty[pSlot] = 20;
    players.prog.mapId[pSlot] = MAP_ID.NEBULA_OUTPOST;

    const mIdx = 0;
    monsters.mapId[mIdx] = MAP_ID.NEBULA_OUTPOST;
    monsters.active[mIdx] = 1;
    monsters.alive[mIdx] = 1;
    monsters.hp[mIdx] = 500;
    monsters.maxHp[mIdx] = 500;
    const mId = monsters.entityId[mIdx]!;

    // Unarmed at distance 2 -> hits
    monsters.tx[mIdx] = 22;
    monsters.ty[mIdx] = 20;
    assert.equal(isRangedWeaponItem(0), false);
    assert.equal(combat.executeBasicAttack(pSlot, mId, 10, cb), true);
    assert.equal(events.length, 1);

    // Unarmed at distance 5 -> blocked
    monsters.tx[mIdx] = 25;
    assert.equal(combat.executeBasicAttack(pSlot, mId, 20, cb), false);

    // Novice Knife at distance 5 -> still melee, blocked
    players.prog.equipIds[pSlot * 5 + EQUIP_SLOT.WEAPON] = ITEM_ID.NOVICE_KNIFE;
    assert.equal(isRangedWeaponItem(ITEM_ID.NOVICE_KNIFE), false);
    assert.equal(combat.executeBasicAttack(pSlot, mId, 30, cb), false);

    // Apprentice Staff at distance 7 -> ranged, hits!
    monsters.tx[mIdx] = 27;
    players.prog.equipIds[pSlot * 5 + EQUIP_SLOT.WEAPON] = ITEM_ID.APPRENTICE_STAFF;
    assert.equal(isRangedWeaponItem(ITEM_ID.APPRENTICE_STAFF), true);
    assert.equal(combat.executeBasicAttack(pSlot, mId, 40, cb), true);
    assert.equal(events.length, 2);

    // Hunter Bow at distance 7 -> ranged, hits!
    players.prog.equipIds[pSlot * 5 + EQUIP_SLOT.WEAPON] = ITEM_ID.HUNTER_BOW;
    assert.equal(isRangedWeaponItem(ITEM_ID.HUNTER_BOW), true);
    assert.equal(combat.executeBasicAttack(pSlot, mId, 50, cb), true);
    assert.equal(events.length, 3);
  });

  it('handles RO 6-stat allocation, tieredStat, EXP level-up, and 12-spell Spellbook ops', () => {
    assert.ok(SPELLBOOK_SPELLS.length >= 12);
    assert.ok(tieredStat(12) > tieredStat(1));

    const players = new PlayerPool(2);
    const slot = players.allocateSlot();
    players.tx[slot] = 64;
    players.ty[slot] = 64;
    const baseDerived = players.prog.getDerivedStats(slot);

    const needed = expForNextLevel(1);
    const leveled = players.prog.grantExp(slot, needed);
    assert.equal(leveled, true);
    assert.equal(players.level[slot], 2);
    assert.equal(players.prog.statPoints[slot], 5);
    assert.equal(players.prog.skillPoints[slot], 1);

    const postLevelDerived = players.prog.getDerivedStats(slot);
    assert.ok(postLevelDerived.maxHp > baseDerived.maxHp);
    assert.ok(postLevelDerived.maxSp > baseDerived.maxSp);

    // Allocate all 5 stat points into INT/VIT
    assert.equal(players.prog.allocateStats(slot, 0, 0, 2, 3, 0, 0), true);
    assert.equal(players.prog.statPoints[slot], 0);
    assert.equal(players.prog.vit[slot], 3);
    assert.equal(players.prog.int[slot], 4);
    // Reject over-allocation
    assert.equal(players.prog.allocateStats(slot, 1, 0, 0, 0, 0, 0), false);

    // Verify computeDerivedStats scales with stats & gear
    const boosted = computeDerivedStats(
      2,
      { str: 1, agi: 1, vit: 3, int: 4, dex: 1, luk: 1 },
      [ITEM_ID.STARWOOD_STAFF, 0, 0, 0, 0],
      [ITEM_RARITY.PURPLE, 0, 0, 0, 0],
    );
    assert.ok(boosted.matk > postLevelDerived.matk);

    // Spellbook: subOp 0 = level up spell #3 (Meteora), subOp 1 = assign to hotbar slot 3
    assert.equal(players.prog.handleSpellbookOp(slot, 0, 3, 0), true);
    assert.equal(players.prog.getSpellLevel(slot, 3), 1);
    assert.equal(players.prog.skillPoints[slot], 0);
    assert.equal(players.prog.handleSpellbookOp(slot, 1, 3, 3), true);
    assert.equal(players.prog.hotbar[slot * 4 + 3], 3);
  });

  it('supports Red Potion/Mana Cell healing with 3s cooldown, 5-slot equip/unequip, and rarity scaling', () => {
    const white = computeItemEffectiveStats(ITEM_ID.STARWOOD_STAFF, ITEM_RARITY.WHITE);
    const blue = computeItemEffectiveStats(ITEM_ID.STARWOOD_STAFF, ITEM_RARITY.BLUE);
    const gold = computeItemEffectiveStats(ITEM_ID.STARWOOD_STAFF, ITEM_RARITY.GOLD);
    const purple = computeItemEffectiveStats(ITEM_ID.STARWOOD_STAFF, ITEM_RARITY.PURPLE);
    assert.ok(blue.matk > white.matk);
    assert.ok(gold.matk > blue.matk);
    assert.ok(purple.matk > gold.matk);

    const players = new PlayerPool(2);
    const slot = players.allocateSlot();
    players.tx[slot] = 64;
    players.ty[slot] = 64;
    players.hp[slot] = 40;
    players.sp[slot] = 20;

    const hpSlot = players.addInventoryItem(slot, ITEM_ID.RED_POTION, 2);
    const mpSlot = players.addInventoryItem(slot, ITEM_ID.MANA_CELL, 2);
    const gearSlot = players.addInventoryItem(slot, ITEM_ID.COTTON_SHIRT, 1);
    assert.ok(hpSlot >= 0 && mpSlot >= 0 && gearSlot >= 0);

    // Use Red Potion -> heals, starts 3s (30 tick) cooldown
    const res1 = players.prog.useOrEquipItem(slot, hpSlot, 0, 100);
    assert.equal(res1.ok, true);
    assert.ok(res1.hpDelta > 0);
    assert.ok((players.hp[slot] ?? 0) > 40);

    // Immediate second potion use blocked by cooldown
    const resCd = players.prog.useOrEquipItem(slot, mpSlot, 0, 110);
    assert.equal(resCd.ok, false);

    // After 3s (30 ticks), Mana Cell succeeds
    const resMp = players.prog.useOrEquipItem(slot, mpSlot, 0, 131);
    assert.equal(resMp.ok, true);
    assert.ok((players.sp[slot] ?? 0) > 20);

    // Equip Cotton Shirt -> Armor slot populated
    const eqRes = players.prog.useOrEquipItem(slot, gearSlot, 0, 140);
    assert.equal(eqRes.ok, true);
    assert.equal(players.prog.getEquippedId(slot, EQUIP_SLOT.ARMOR), ITEM_ID.COTTON_SHIRT);
  });

  it('supports multi-zone maps, Kafra warp, Healer NPC, treasure chests (2 drops), and Void Weaver boss', () => {
    assert.equal(MAP_TABLE.length, 3);
    assert.equal(isSafeTileOnMap(MAP_ID.STARHAVEN_BASE, 10, 10), true);
    assert.equal(isSafeTileOnMap(MAP_ID.VOID_VAULT, 64, 64), false);

    const monsters = new MonsterPool();
    let foundVoidWeaver = false;
    for (let i = 0; i < monsters.capacity; i++) {
      if (monsters.active[i] === 1 && monsters.mapId[i] === MAP_ID.VOID_VAULT && monsters.archetype[i] === MONSTER_ARCHETYPE.VOID_WEAVER) {
        foundVoidWeaver = true;
        break;
      }
    }
    assert.equal(foundVoidWeaver, true, 'Void Weaver boss must spawn in Void Vault');

    const players = new PlayerPool(2);
    const drops = new DropPool(16);
    const zones = new WorldZoneManager();
    const slot = players.allocateSlot();
    players.tx[slot] = 64;
    players.ty[slot] = 62;
    players.prog.mapId[slot] = MAP_ID.STARHAVEN_BASE;
    players.hp[slot] = 10;
    players.sp[slot] = 5;

    let warpedTo = -1;
    let healedDelta = 0;
    let chestDrops = 0;
    const cb = {
      onMapChange: (_s: number, mapId: number) => { warpedTo = mapId; },
      onHealed: (_s: number, delta: number) => { healedDelta = delta; },
      onChestOpen: () => { chestDrops += 1; },
      onProgressionChanged: () => {},
      onVitalsChanged: () => {},
      markDirty: () => {},
    };

    // Healer NPC (id 1 in Starhaven Base) — reject from afar, succeed when walked close
    const healerNpc = MAP_TABLE[MAP_ID.STARHAVEN_BASE].npcs.find((n) => n.npcKind === NPC_KIND.HEALER)!;
    assert.equal(zones.interact(players, drops, slot, NPC_ENTITY_ID_BASE + healerNpc.id, 0, 48, cb), false);
    players.tx[slot] = healerNpc.tx + 1;
    players.ty[slot] = healerNpc.ty;
    assert.equal(zones.interact(players, drops, slot, NPC_ENTITY_ID_BASE + healerNpc.id, 0, 50, cb), true);
    assert.ok(healedDelta > 0);
    assert.equal(players.hp[slot], players.maxHp[slot]);

    // Gatekeeper Lyra (id 2) -> walk next to NPC, then warp to Void Vault (option = mapId 2)
    const gateNpc = MAP_TABLE[MAP_ID.STARHAVEN_BASE].npcs.find((n) => n.npcKind === NPC_KIND.STARGATE_OFFICER)!;
    players.tx[slot] = gateNpc.tx - 1;
    players.ty[slot] = gateNpc.ty;
    assert.equal(zones.interact(players, drops, slot, NPC_ENTITY_ID_BASE + gateNpc.id, MAP_ID.VOID_VAULT, 60, cb), true);
    assert.equal(warpedTo, MAP_ID.VOID_VAULT);
    assert.equal(players.prog.mapId[slot], MAP_ID.VOID_VAULT);

    // Treasure chest in Void Vault -> spawns 2 drops
    const vaultChest = MAP_TABLE[MAP_ID.VOID_VAULT].chests[0]!;
    players.tx[slot] = vaultChest.tx;
    players.ty[slot] = vaultChest.ty;
    assert.equal(zones.interact(players, drops, slot, CHEST_ENTITY_ID_BASE + vaultChest.id, 0, 70, cb), true);
    assert.equal(chestDrops, 2);
  });
});
