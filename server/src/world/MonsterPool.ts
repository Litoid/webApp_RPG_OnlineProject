// made by alienGraphs | server/src/world/MonsterPool.ts
import {
  COMBAT_EVENT_FLAG_BITS,
  ENTITY_ANIM_STATE,
  ENTITY_FLAG_BITS,
  ENTITY_KIND,
  MAP_ID,
  MAX_MONSTERS,
  MONSTER_ARCHETYPE,
  MONSTER_VARIANT,
  SESSION_STATE,
  TELEGRAPH_COLOR,
  TELEGRAPH_SHAPE,
  chebyshevDistance,
  clampTile,
  computeFacingDirection,
  isSafeTileOnMap,
  isTickReached,
  type EntityRecord,
} from '@rpg/shared';
import { seedMonsterZones } from './MonsterZoneSeed.js';
import type { PlayerPool } from './PlayerPool.js';

export const MONSTER_ENTITY_ID_BASE = 1001;
const LEASH_RANGE_TILES = 14;
const ATTACK_RANGE_TILES = 1;
const GUNNER_RANGE_TILES = 6;
const ATTACK_COOLDOWN_TICKS = 15;
const ROAM_COOLDOWN_TICKS = 12;
const RESPAWN_TICKS = 80;
const BOSS_RESPAWN_TICKS = 300;
const DEATH_ANIM_TICKS = 8;
const HIT_ANIM_TICKS = 3;
const TELEGRAPH_WINDUP_TICKS = 10;

export type MonsterAttackEventCallback = (
  srcEntityId: number,
  dstEntityId: number,
  hpDelta: number,
  newHp: number,
  flags: number,
) => void;

export type MonsterTelegraphCallback = (
  mapId: number,
  shape: number,
  color: number,
  srcTx: number,
  srcTy: number,
  dstTx: number,
  dstTy: number,
  radius: number,
  durationTicks: number,
  casterId: number,
) => void;

export class MonsterPool {
  readonly capacity: number;
  readonly active: Uint8Array;
  readonly alive: Uint8Array;
  readonly entityId: Uint16Array;
  readonly archetype: Uint8Array;
  readonly variant: Uint8Array;
  readonly mapId: Uint8Array;
  readonly tx: Uint8Array;
  readonly ty: Uint8Array;
  readonly homeTx: Uint8Array;
  readonly homeTy: Uint8Array;
  readonly facing: Uint8Array;
  readonly animState: Uint8Array;
  readonly hp: Uint16Array;
  readonly maxHp: Uint16Array;
  readonly attackDamage: Uint16Array;
  readonly aggroPlayerSlot: Int16Array;
  readonly nextActionTick: Uint32Array;
  readonly respawnTick: Uint32Array;
  readonly hitAnimUntilTick: Uint32Array;
  readonly deathAnimUntilTick: Uint32Array;
  readonly teleShape: Uint8Array;
  readonly teleTx: Uint8Array;
  readonly teleTy: Uint8Array;
  readonly teleRadius: Uint8Array;
  readonly teleDmg: Uint16Array;
  readonly teleExecTick: Uint32Array;
  private rngState: number;

  constructor(capacity: number = MAX_MONSTERS) {
    this.capacity = capacity;
    this.active = new Uint8Array(capacity);
    this.alive = new Uint8Array(capacity);
    this.entityId = new Uint16Array(capacity);
    this.archetype = new Uint8Array(capacity);
    this.variant = new Uint8Array(capacity);
    this.mapId = new Uint8Array(capacity);
    this.tx = new Uint8Array(capacity);
    this.ty = new Uint8Array(capacity);
    this.homeTx = new Uint8Array(capacity);
    this.homeTy = new Uint8Array(capacity);
    this.facing = new Uint8Array(capacity);
    this.animState = new Uint8Array(capacity);
    this.hp = new Uint16Array(capacity);
    this.maxHp = new Uint16Array(capacity);
    this.attackDamage = new Uint16Array(capacity);
    this.aggroPlayerSlot = new Int16Array(capacity);
    this.nextActionTick = new Uint32Array(capacity);
    this.respawnTick = new Uint32Array(capacity);
    this.hitAnimUntilTick = new Uint32Array(capacity);
    this.deathAnimUntilTick = new Uint32Array(capacity);
    this.teleShape = new Uint8Array(capacity);
    this.teleTx = new Uint8Array(capacity);
    this.teleTy = new Uint8Array(capacity);
    this.teleRadius = new Uint8Array(capacity);
    this.teleDmg = new Uint16Array(capacity);
    this.teleExecTick = new Uint32Array(capacity);
    this.rngState = 0x517cc1b7;

    for (let i = 0; i < capacity; i++) {
      this.entityId[i] = MONSTER_ENTITY_ID_BASE + i;
      this.aggroPlayerSlot[i] = -1;
      this.mapId[i] = MAP_ID.NEBULA_OUTPOST;
    }
    seedMonsterZones(this.capacity, (idx, mId, kind, sx, sy, maxHp, dmg, variant) => {
      this.initMonster(idx, mId, kind, sx, sy, maxHp, dmg, variant);
    });
  }

  private nextRand(): number {
    let x = this.rngState >>> 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x >>> 0;
    return this.rngState;
  }

  private initMonster(idx: number, mapId: number, kind: number, sx: number, sy: number, maxHp: number, dmg: number, variant: number): void {
    this.active[idx] = 1;
    this.alive[idx] = 1;
    this.mapId[idx] = mapId;
    this.archetype[idx] = kind;
    this.variant[idx] = variant;
    this.tx[idx] = sx;
    this.ty[idx] = sy;
    this.homeTx[idx] = sx;
    this.homeTy[idx] = sy;
    this.facing[idx] = idx & 7;
    this.animState[idx] = ENTITY_ANIM_STATE.IDLE;
    this.hp[idx] = maxHp;
    this.maxHp[idx] = maxHp;
    this.attackDamage[idx] = dmg;
    this.aggroPlayerSlot[idx] = -1;
    this.nextActionTick[idx] = (idx % 10) + 2;
    this.respawnTick[idx] = 0;
    this.hitAnimUntilTick[idx] = 0;
    this.deathAnimUntilTick[idx] = 0;
    this.teleExecTick[idx] = 0;
  }

  findIndexByEntityId(targetEntityId: number): number {
    const idx = targetEntityId - MONSTER_ENTITY_ID_BASE;
    if (idx < 0 || idx >= this.capacity || (this.active[idx] ?? 0) === 0 || (this.alive[idx] ?? 0) === 0) {
      return -1;
    }
    return idx;
  }

  setAggro(monsterIdx: number, attackerSlot: number): void {
    if (monsterIdx >= 0 && monsterIdx < this.capacity && (this.active[monsterIdx] ?? 0) === 1 && (this.alive[monsterIdx] ?? 0) === 1) {
      this.aggroPlayerSlot[monsterIdx] = attackerSlot;
    }
  }

  clearAggroForPlayer(playerSlot: number): void {
    for (let i = 0; i < this.capacity; i++) {
      if ((this.aggroPlayerSlot[i] ?? -1) === playerSlot) this.aggroPlayerSlot[i] = -1;
    }
  }

  markHit(idx: number, currentTick: number): void {
    if (idx >= 0 && idx < this.capacity && (this.alive[idx] ?? 0) === 1) {
      this.animState[idx] = ENTITY_ANIM_STATE.HIT;
      this.hitAnimUntilTick[idx] = (currentTick + HIT_ANIM_TICKS) >>> 0;
    }
  }

  killMonster(idx: number, currentTick: number): void {
    const arch = this.archetype[idx] ?? 0;
    const isBoss = arch === MONSTER_ARCHETYPE.VOID_WEAVER || arch === MONSTER_ARCHETYPE.HELL_ELITE;
    this.alive[idx] = 0;
    this.hp[idx] = 0;
    this.animState[idx] = ENTITY_ANIM_STATE.DEAD;
    this.aggroPlayerSlot[idx] = -1;
    this.teleExecTick[idx] = 0;
    this.hitAnimUntilTick[idx] = 0;
    this.deathAnimUntilTick[idx] = (currentTick + DEATH_ANIM_TICKS) >>> 0;
    this.respawnTick[idx] = (currentTick + (isBoss ? BOSS_RESPAWN_TICKS : RESPAWN_TICKS)) >>> 0;
  }

  stepMonsters(
    currentTick: number,
    players: PlayerPool,
    onAttackEvent: MonsterAttackEventCallback,
    onTelegraph?: MonsterTelegraphCallback,
  ): void {
    for (let i = 0; i < this.capacity; i++) {
      if ((this.active[i] ?? 0) === 0) continue;
      if ((this.alive[i] ?? 0) === 0) {
        if (isTickReached(currentTick, this.respawnTick[i] ?? 0)) {
          this.alive[i] = 1;
          this.tx[i] = this.homeTx[i] ?? 0;
          this.ty[i] = this.homeTy[i] ?? 0;
          this.hp[i] = this.maxHp[i] ?? 60;
          this.animState[i] = ENTITY_ANIM_STATE.IDLE;
          this.aggroPlayerSlot[i] = -1;
          this.hitAnimUntilTick[i] = 0;
          this.deathAnimUntilTick[i] = 0;
          this.teleExecTick[i] = 0;
          this.nextActionTick[i] = (currentTick + 10) >>> 0;
        }
        continue;
      }

      const hitUntil = this.hitAnimUntilTick[i] ?? 0;
      if (hitUntil > 0) {
        if (!isTickReached(currentTick, hitUntil)) {
          this.animState[i] = ENTITY_ANIM_STATE.HIT;
          continue;
        }
        this.hitAnimUntilTick[i] = 0;
        if ((this.animState[i] ?? 0) === ENTITY_ANIM_STATE.HIT) {
          this.animState[i] = ENTITY_ANIM_STATE.IDLE;
        }
      }

      const variant = this.variant[i] ?? MONSTER_VARIANT.NORMAL;
      const moveCd = variant === MONSTER_VARIANT.SWIFT_MINI ? 4 : variant === MONSTER_VARIANT.ALPHA_GIANT ? 7 : 5;
      const atkCd = variant === MONSTER_VARIANT.SWIFT_MINI ? 11 : variant === MONSTER_VARIANT.ALPHA_GIANT ? 20 : ATTACK_COOLDOWN_TICKS;
      const roamCd = variant === MONSTER_VARIANT.SWIFT_MINI ? 9 : variant === MONSTER_VARIANT.ALPHA_GIANT ? 16 : ROAM_COOLDOWN_TICKS;

      const teleTick = this.teleExecTick[i] ?? 0;
      if (teleTick > 0 && isTickReached(currentTick, teleTick)) {
        this.teleExecTick[i] = 0;
        this.resolveTelegraph(i, currentTick, players, onAttackEvent);
        this.nextActionTick[i] = (currentTick + atkCd) >>> 0;
        continue;
      }
      if (teleTick > 0 || !isTickReached(currentTick, this.nextActionTick[i] ?? 0)) continue;

      const mMap = this.mapId[i] ?? MAP_ID.NEBULA_OUTPOST;
      const mx = this.tx[i] ?? 0;
      const my = this.ty[i] ?? 0;
      const hx = this.homeTx[i] ?? mx;
      const hy = this.homeTy[i] ?? my;
      let targetSlot = this.aggroPlayerSlot[i] ?? -1;

      if (targetSlot >= 0) {
        const graceUntil = players.wakeGraceUntilTick[targetSlot] ?? 0;
        const valid =
          (players.active[targetSlot] ?? 0) === 1 &&
          (players.state[targetSlot] ?? 0) === SESSION_STATE.ACTIVE &&
          (players.dead[targetSlot] ?? 0) === 0 &&
          (players.prog.mapId[targetSlot] ?? MAP_ID.NEBULA_OUTPOST) === mMap &&
          !isSafeTileOnMap(mMap, players.tx[targetSlot] ?? 0, players.ty[targetSlot] ?? 0) &&
          !(graceUntil > 0 && !isTickReached(currentTick, graceUntil)) &&
          chebyshevDistance(mx, my, hx, hy) <= LEASH_RANGE_TILES;
        if (!valid) {
          targetSlot = -1;
          this.aggroPlayerSlot[i] = -1;
        }
      }

      if (targetSlot >= 0) {
        const px = players.tx[targetSlot] ?? 0;
        const py = players.ty[targetSlot] ?? 0;
        const dist = chebyshevDistance(mx, my, px, py);
        const arch = this.archetype[i] ?? MONSTER_ARCHETYPE.PORING;
        const useTelegraph =
          onTelegraph !== undefined &&
          (arch === MONSTER_ARCHETYPE.GUNNER ||
            arch === MONSTER_ARCHETYPE.VOID_WEAVER ||
            arch === MONSTER_ARCHETYPE.HELL_ELITE ||
            arch === MONSTER_ARCHETYPE.HIVE_POD ||
            (arch === MONSTER_ARCHETYPE.CRAWLER && dist >= 2 && dist <= 4 && (currentTick % 3) === 0));
        if (useTelegraph && dist <= (arch === MONSTER_ARCHETYPE.GUNNER || arch === MONSTER_ARCHETYPE.VOID_WEAVER || arch === MONSTER_ARCHETYPE.HELL_ELITE ? GUNNER_RANGE_TILES : 4)) {
          const shape = arch === MONSTER_ARCHETYPE.GUNNER ? TELEGRAPH_SHAPE.LINE : TELEGRAPH_SHAPE.CIRCLE;
          const radius = arch === MONSTER_ARCHETYPE.VOID_WEAVER ? 3 : arch === MONSTER_ARCHETYPE.HELL_ELITE || arch === MONSTER_ARCHETYPE.HIVE_POD ? 2 : 1;
          this.teleShape[i] = shape;
          this.teleTx[i] = px;
          this.teleTy[i] = py;
          this.teleRadius[i] = radius;
          this.teleDmg[i] = this.attackDamage[i] ?? 12;
          this.teleExecTick[i] = (currentTick + TELEGRAPH_WINDUP_TICKS) >>> 0;
          this.animState[i] = ENTITY_ANIM_STATE.CAST;
          onTelegraph(mMap, shape, TELEGRAPH_COLOR.ENEMY_RED, mx, my, px, py, radius, TELEGRAPH_WINDUP_TICKS, this.entityId[i] ?? 0);
          continue;
        }
        if (dist <= ATTACK_RANGE_TILES) {
          this.applyHitToPlayer(i, targetSlot, players, this.attackDamage[i] ?? 10, currentTick, onAttackEvent);
          this.animState[i] = ENTITY_ANIM_STATE.ATTACK;
          this.nextActionTick[i] = (currentTick + atkCd) >>> 0;
        } else if (arch !== MONSTER_ARCHETYPE.HIVE_POD) {
          this.moveStep(i, px > mx ? 1 : px < mx ? -1 : 0, py > my ? 1 : py < my ? -1 : 0);
          this.nextActionTick[i] = (currentTick + moveCd) >>> 0;
        }
        continue;
      }

      if ((this.archetype[i] ?? 0) !== MONSTER_ARCHETYPE.HIVE_POD) {
        if (chebyshevDistance(mx, my, hx, hy) > 4) {
          this.moveStep(i, hx > mx ? 1 : hx < mx ? -1 : 0, hy > my ? 1 : hy < my ? -1 : 0);
        } else {
          const r = this.nextRand();
          this.moveStep(i, (r % 3) - 1, ((r >>> 2) % 3) - 1);
        }
      }
      this.nextActionTick[i] = (currentTick + roamCd) >>> 0;
    }
  }

  private resolveTelegraph(idx: number, currentTick: number, players: PlayerPool, onAttackEvent: MonsterAttackEventCallback): void {
    const mMap = this.mapId[idx] ?? MAP_ID.NEBULA_OUTPOST;
    const dstX = this.teleTx[idx] ?? 0;
    const dstY = this.teleTy[idx] ?? 0;
    const radius = this.teleRadius[idx] ?? 1;
    const dmg = this.teleDmg[idx] ?? 12;
    for (let slot = 0; slot < players.capacity; slot++) {
      if ((players.active[slot] ?? 0) === 0 || (players.dead[slot] ?? 0) === 1) continue;
      if ((players.prog.mapId[slot] ?? MAP_ID.NEBULA_OUTPOST) !== mMap) continue;
      const px = players.tx[slot] ?? 0;
      const py = players.ty[slot] ?? 0;
      if (isSafeTileOnMap(mMap, px, py)) continue;
      if (chebyshevDistance(px, py, dstX, dstY) <= radius) {
        this.applyHitToPlayer(idx, slot, players, dmg, currentTick, onAttackEvent);
      }
    }
    this.animState[idx] = ENTITY_ANIM_STATE.IDLE;
  }

  private applyHitToPlayer(
    idx: number,
    slot: number,
    players: PlayerPool,
    dmg: number,
    currentTick: number,
    onAttackEvent: MonsterAttackEventCallback,
  ): void {
    const graceUntil = players.wakeGraceUntilTick[slot] ?? 0;
    if (graceUntil > 0 && !isTickReached(currentTick, graceUntil)) {
      return;
    }
    const prevHp = players.hp[slot] ?? 0;
    let nextHp = prevHp - dmg;
    let flags: number = COMBAT_EVENT_FLAG_BITS.COMBAT_TAGGED;
    players.lastCombatTick[slot] = currentTick >>> 0;
    if (nextHp <= 0) {
      nextHp = 0;
      players.dead[slot] = 1;
      players.deathTick[slot] = currentTick >>> 0;
      players.castCompleteTick[slot] = 0;
      players.animState[slot] = ENTITY_ANIM_STATE.DEAD;
      flags |= COMBAT_EVENT_FLAG_BITS.PLAYER_DIED;
      this.clearAggroForPlayer(slot);
    }
    players.hp[slot] = nextHp;
    players.dirtyMask[slot] = 1;
    onAttackEvent(this.entityId[idx] ?? 0, players.entityId[slot] ?? 0, -dmg, nextHp, flags);
  }

  private moveStep(idx: number, dx: number, dy: number): void {
    const nx = clampTile((this.tx[idx] ?? 0) + dx);
    const ny = clampTile((this.ty[idx] ?? 0) + dy);
    if (isSafeTileOnMap(this.mapId[idx] ?? MAP_ID.NEBULA_OUTPOST, nx, ny)) {
      this.animState[idx] = ENTITY_ANIM_STATE.IDLE;
      return;
    }
    this.tx[idx] = nx;
    this.ty[idx] = ny;
    if (dx !== 0 || dy !== 0) {
      this.facing[idx] = computeFacingDirection(dx, dy);
      this.animState[idx] = ENTITY_ANIM_STATE.WALK;
    } else {
      this.animState[idx] = ENTITY_ANIM_STATE.IDLE;
    }
  }

  fillEntityRecord(idx: number, out: EntityRecord): void {
    out.entityId = this.entityId[idx] ?? 0;
    out.kind = ENTITY_KIND.MONSTER;
    out.archetypeOrItemId = this.archetype[idx] ?? MONSTER_ARCHETYPE.PORING;
    out.tx = this.tx[idx] ?? 0;
    out.ty = this.ty[idx] ?? 0;
    out.facingAndFlags =
      ((this.facing[idx] ?? 0) & ENTITY_FLAG_BITS.DIR_MASK) |
      (((this.variant[idx] ?? 0) & 0x03) << ENTITY_FLAG_BITS.VARIANT_SHIFT);
    out.animState = this.animState[idx] ?? ENTITY_ANIM_STATE.IDLE;
    out.hpOrQty = this.hp[idx] ?? 0;
    out.maxHpOrLockTicks = this.maxHp[idx] ?? 60;
  }
}
