// made by alienGraphs | server/src/world/DungeonController.ts
import {
  DIFFICULTY_MODE,
  MAP_ID,
  MONSTER_ARCHETYPE,
  VAULT_DOOR_BIT,
  getDifficultySpec,
  getVaultRoomForTile,
  isVaultBlockedTile,
  type S2CDungeonStatePacket,
} from '@rpg/shared';
import type { MonsterPool } from './MonsterPool.js';

// ===== DUNGEON CONTROLLER =====
export class DungeonController {
  private readonly baseMaxHp: Uint16Array;
  private readonly baseDmg: Uint16Array;
  private difficulty: number;
  private unlockedDoorMask: number;
  private room0Alive: number;
  private room1Alive: number;
  private room2Alive: number;
  private eliteAlive: number;
  private bossesDefeated: number;

  constructor(monsters: MonsterPool) {
    this.baseMaxHp = new Uint16Array(monsters.capacity);
    this.baseDmg = new Uint16Array(monsters.capacity);
    this.difficulty = DIFFICULTY_MODE.NORMAL;
    this.unlockedDoorMask = 0;
    this.room0Alive = 0;
    this.room1Alive = 0;
    this.room2Alive = 0;
    this.eliteAlive = 0;
    this.bossesDefeated = 0;

    for (let i = 0; i < monsters.capacity; i++) {
      this.baseMaxHp[i] = monsters.maxHp[i] ?? 100;
      this.baseDmg[i] = monsters.attackDamage[i] ?? 12;
    }
    this.applyDifficulty(DIFFICULTY_MODE.NORMAL, monsters, true);
  }

  getDifficulty(): number {
    return this.difficulty;
  }

  getUnlockedDoorMask(): number {
    return this.unlockedDoorMask;
  }

  isBlocked(mapId: number, tx: number, ty: number): boolean {
    if (mapId !== MAP_ID.VOID_VAULT) return false;
    return isVaultBlockedTile(tx, ty, this.unlockedDoorMask);
  }

  getExpScale(mapId: number): { num: number; den: number } {
    if (mapId !== MAP_ID.VOID_VAULT) return { num: 10, den: 10 };
    const spec = getDifficultySpec(this.difficulty);
    return { num: spec.expNum, den: spec.expDen };
  }

  getRareBonusPct(mapId: number): number {
    if (mapId !== MAP_ID.VOID_VAULT) return 0;
    return getDifficultySpec(this.difficulty).rareBonusPct;
  }

  // ===== DIFFICULTY & WAVE SCALING =====
  applyDifficulty(rawMode: number, monsters: MonsterPool, resetWave: boolean): void {
    const mode =
      rawMode === DIFFICULTY_MODE.HELL
        ? DIFFICULTY_MODE.HELL
        : rawMode === DIFFICULTY_MODE.NIGHTMARE
          ? DIFFICULTY_MODE.NIGHTMARE
          : DIFFICULTY_MODE.NORMAL;
    this.difficulty = mode;
    const spec = getDifficultySpec(mode);
    const isHell = mode === DIFFICULTY_MODE.HELL;

    if (resetWave) {
      this.unlockedDoorMask = 0;
    }

    for (let i = 0; i < monsters.capacity; i++) {
      if ((monsters.mapId[i] ?? MAP_ID.NEBULA_OUTPOST) !== MAP_ID.VOID_VAULT) continue;
      const arch = monsters.archetype[i] ?? 0;
      const baseHp = this.baseMaxHp[i] ?? 120;
      const baseD = this.baseDmg[i] ?? 18;
      const scaledHp = Math.min(65000, Math.max(1, Math.round((baseHp * spec.hpNum) / spec.hpDen)));
      const scaledDmg = Math.min(5000, Math.max(1, Math.round((baseD * spec.dmgNum) / spec.dmgDen)));
      monsters.maxHp[i] = scaledHp;
      monsters.attackDamage[i] = scaledDmg;

      if (arch === MONSTER_ARCHETYPE.HELL_ELITE) {
        if (isHell) {
          monsters.active[i] = 1;
          if (resetWave || (monsters.alive[i] ?? 0) === 0) {
            monsters.alive[i] = 1;
            monsters.hp[i] = scaledHp;
            monsters.tx[i] = monsters.homeTx[i] ?? 64;
            monsters.ty[i] = monsters.homeTy[i] ?? 64;
            monsters.aggroPlayerSlot[i] = -1;
            monsters.respawnTick[i] = 0;
            monsters.teleExecTick[i] = 0;
          }
        } else {
          monsters.active[i] = 0;
          monsters.alive[i] = 0;
          monsters.hp[i] = 0;
          monsters.aggroPlayerSlot[i] = -1;
          monsters.teleExecTick[i] = 0;
        }
        continue;
      }

      if (resetWave) {
        monsters.active[i] = 1;
        monsters.alive[i] = 1;
        monsters.hp[i] = scaledHp;
        monsters.tx[i] = monsters.homeTx[i] ?? 64;
        monsters.ty[i] = monsters.homeTy[i] ?? 64;
        monsters.aggroPlayerSlot[i] = -1;
        monsters.respawnTick[i] = 0;
        monsters.teleExecTick[i] = 0;
      } else if ((monsters.alive[i] ?? 0) === 1) {
        monsters.hp[i] = Math.min(scaledHp, monsters.hp[i] ?? scaledHp);
      }
    }

    this.recountRooms(monsters);
  }

  recountRooms(monsters: MonsterPool): void {
    let r0 = 0;
    let r1 = 0;
    let r2 = 0;
    let elites = 0;
    for (let i = 0; i < monsters.capacity; i++) {
      if ((monsters.mapId[i] ?? MAP_ID.NEBULA_OUTPOST) !== MAP_ID.VOID_VAULT) continue;
      if ((monsters.active[i] ?? 0) === 0 || (monsters.alive[i] ?? 0) === 0) continue;
      const room = getVaultRoomForTile(monsters.homeTx[i] ?? 0, monsters.homeTy[i] ?? 0);
      if (room === 0) r0 += 1;
      else if (room === 1) r1 += 1;
      else if (room === 2) r2 += 1;
      if ((monsters.archetype[i] ?? 0) === MONSTER_ARCHETYPE.HELL_ELITE) {
        elites += 1;
      }
    }
    this.room0Alive = r0;
    this.room1Alive = r1;
    this.room2Alive = r2;
    this.eliteAlive = elites;
  }

  onMonsterKilled(mIdx: number, monsters: MonsterPool): boolean {
    if ((monsters.mapId[mIdx] ?? MAP_ID.NEBULA_OUTPOST) !== MAP_ID.VOID_VAULT) return false;
    const arch = monsters.archetype[mIdx] ?? 0;
    if (arch === MONSTER_ARCHETYPE.VOID_WEAVER || arch === MONSTER_ARCHETYPE.HELL_ELITE) {
      this.bossesDefeated = Math.min(255, this.bossesDefeated + 1);
    }
    this.recountRooms(monsters);
    if (this.room0Alive === 0 && (this.unlockedDoorMask & VAULT_DOOR_BIT.SOUTH_DOOR) === 0) {
      this.unlockedDoorMask |= VAULT_DOOR_BIT.SOUTH_DOOR;
    }
    if (this.room1Alive === 0 && (this.unlockedDoorMask & VAULT_DOOR_BIT.SANCTUM_DOOR) === 0) {
      this.unlockedDoorMask |= VAULT_DOOR_BIT.SANCTUM_DOOR;
    }
    return true;
  }

  buildPacket(mapId: number, roomIndex: number): S2CDungeonStatePacket {
    const remaining =
      roomIndex === 0
        ? this.room0Alive
        : roomIndex === 1
          ? this.room1Alive
          : roomIndex === 2
            ? this.room2Alive
            : this.room0Alive + this.room1Alive + this.room2Alive;
    return {
      mapId,
      difficulty: this.difficulty,
      roomIndex: roomIndex < 0 ? 0 : roomIndex,
      unlockedDoorMask: this.unlockedDoorMask,
      enemiesRemaining: Math.min(255, remaining),
      bossesDefeated: this.bossesDefeated,
      flags: this.eliteAlive > 0 ? 1 : 0,
    };
  }
}
