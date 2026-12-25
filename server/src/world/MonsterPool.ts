import {
  COMBAT_EVENT_FLAG_BITS,
  ENTITY_ANIM_STATE,
  ENTITY_FLAG_BITS,
  ENTITY_KIND,
  MAX_MONSTERS,
  MONSTER_ARCHETYPE,
  SAFE_ZONE_MAX,
  SAFE_ZONE_MIN,
  SESSION_STATE,
  TOWN_SPAWN_TX,
  TOWN_SPAWN_TY,
  chebyshevDistance,
  clampTile,
  computeFacingDirection,
  isInSafeZone,
  isTickReached,
  type EntityRecord,
} from '@rpg/shared';
import type { PlayerPool } from './PlayerPool.js';

export const MONSTER_ENTITY_ID_BASE = 1001;
const AGGRO_RANGE_TILES = 5;
const LEASH_RANGE_TILES = 12;
const ATTACK_RANGE_TILES = 1;
const ATTACK_COOLDOWN_TICKS = 15;
const ROAM_COOLDOWN_TICKS = 12;
const RESPAWN_TICKS = 80;

export type MonsterAttackEventCallback = (
  srcEntityId: number,
  dstEntityId: number,
  hpDelta: number,
  newHp: number,
  flags: number,
) => void;

export class MonsterPool {
  readonly capacity: number;
  readonly active: Uint8Array;
  readonly alive: Uint8Array;
  readonly entityId: Uint16Array;
  readonly archetype: Uint8Array;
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
  private rngState: number;

  constructor(capacity: number = MAX_MONSTERS) {
    this.capacity = capacity;
    this.active = new Uint8Array(capacity);
    this.alive = new Uint8Array(capacity);
    this.entityId = new Uint16Array(capacity);
    this.archetype = new Uint8Array(capacity);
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
    this.rngState = 0x517cc1b7;

    for (let i = 0; i < capacity; i++) {
      this.entityId[i] = MONSTER_ENTITY_ID_BASE + i;
      this.aggroPlayerSlot[i] = -1;
    }
    this.seedRingAroundTown();
  }

  private nextRand(): number {
    let x = this.rngState >>> 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x >>> 0;
    return this.rngState;
  }

  private seedRingAroundTown(): void {
    const innerMin = SAFE_ZONE_MIN - 14;
    const innerMax = SAFE_ZONE_MAX + 14;
    for (let i = 0; i < this.capacity; i++) {
      const side = i & 3;
      const offset = (i >>> 2) % 28;
      let sx = 64;
      let sy = 64;
      if (side === 0) {
        sx = SAFE_ZONE_MIN - 3 - (offset % 10);
        sy = clampTile(innerMin + ((i * 7) % (innerMax - innerMin)));
      } else if (side === 1) {
        sx = SAFE_ZONE_MAX + 3 + (offset % 10);
        sy = clampTile(innerMin + ((i * 5) % (innerMax - innerMin)));
      } else if (side === 2) {
        sx = clampTile(innerMin + ((i * 11) % (innerMax - innerMin)));
        sy = SAFE_ZONE_MIN - 3 - (offset % 10);
      } else {
        sx = clampTile(innerMin + ((i * 13) % (innerMax - innerMin)));
        sy = SAFE_ZONE_MAX + 3 + (offset % 10);
      }
      if (isInSafeZone(sx, sy)) {
        sx = SAFE_ZONE_MAX + 5;
      }
      const mod = i % 10;
      let kind: number = MONSTER_ARCHETYPE.PORING;
      let maxHp = 60;
      let dmg = 10;
      if (mod >= 7 && mod < 9) {
        kind = MONSTER_ARCHETYPE.DROPS;
        maxHp = 85;
        dmg = 14;
      } else if (mod === 9) {
        kind = MONSTER_ARCHETYPE.POPORING;
        maxHp = 120;
        dmg = 18;
      }

      this.active[i] = 1;
      this.alive[i] = 1;
      this.archetype[i] = kind;
      this.tx[i] = sx;
      this.ty[i] = sy;
      this.homeTx[i] = sx;
      this.homeTy[i] = sy;
      this.facing[i] = i & 7;
      this.animState[i] = ENTITY_ANIM_STATE.IDLE;
      this.hp[i] = maxHp;
      this.maxHp[i] = maxHp;
      this.attackDamage[i] = dmg;
      this.aggroPlayerSlot[i] = -1;
      this.nextActionTick[i] = (i % 10) + 2;
      this.respawnTick[i] = 0;
    }
  }

  findIndexByEntityId(targetEntityId: number): number {
    const idx = targetEntityId - MONSTER_ENTITY_ID_BASE;
    if (idx < 0 || idx >= this.capacity) {
      return -1;
    }
    if ((this.active[idx] ?? 0) === 0 || (this.alive[idx] ?? 0) === 0) {
      return -1;
    }
    return idx;
  }

  killMonster(idx: number, currentTick: number): void {
    this.alive[idx] = 0;
    this.hp[idx] = 0;
    this.animState[idx] = ENTITY_ANIM_STATE.DEAD;
    this.aggroPlayerSlot[idx] = -1;
    this.respawnTick[idx] = (currentTick + RESPAWN_TICKS) >>> 0;
  }

  stepMonsters(
    currentTick: number,
    players: PlayerPool,
    onAttackEvent: MonsterAttackEventCallback,
  ): void {
    for (let i = 0; i < this.capacity; i++) {
      if ((this.active[i] ?? 0) === 0) {
        continue;
      }
      if ((this.alive[i] ?? 0) === 0) {
        if (isTickReached(currentTick, this.respawnTick[i] ?? 0)) {
          this.alive[i] = 1;
          this.tx[i] = this.homeTx[i] ?? 0;
          this.ty[i] = this.homeTy[i] ?? 0;
          this.hp[i] = this.maxHp[i] ?? 60;
          this.animState[i] = ENTITY_ANIM_STATE.IDLE;
          this.aggroPlayerSlot[i] = -1;
          this.nextActionTick[i] = (currentTick + 10) >>> 0;
        }
        continue;
      }

      if (!isTickReached(currentTick, this.nextActionTick[i] ?? 0)) {
        continue;
      }

      const mx = this.tx[i] ?? 0;
      const my = this.ty[i] ?? 0;
      const hx = this.homeTx[i] ?? mx;
      const hy = this.homeTy[i] ?? my;
      let targetSlot = this.aggroPlayerSlot[i] ?? -1;

      if (targetSlot >= 0) {
        const valid =
          (players.active[targetSlot] ?? 0) === 1 &&
          (players.state[targetSlot] ?? 0) === SESSION_STATE.ACTIVE &&
          !isInSafeZone(players.tx[targetSlot] ?? 0, players.ty[targetSlot] ?? 0) &&
          !((players.wakeGraceUntilTick[targetSlot] ?? 0) > currentTick) &&
          chebyshevDistance(mx, my, hx, hy) <= LEASH_RANGE_TILES;
        if (!valid) {
          targetSlot = -1;
          this.aggroPlayerSlot[i] = -1;
        }
      }

      if (targetSlot < 0) {
        targetSlot = this.findAggroTarget(mx, my, currentTick, players);
        this.aggroPlayerSlot[i] = targetSlot;
      }

      if (targetSlot >= 0) {
        const px = players.tx[targetSlot] ?? 0;
        const py = players.ty[targetSlot] ?? 0;
        const dist = chebyshevDistance(mx, my, px, py);
        if (dist <= ATTACK_RANGE_TILES) {
          const dmg = this.attackDamage[i] ?? 10;
          const prevHp = players.hp[targetSlot] ?? 0;
          let nextHp = prevHp - dmg;
          let flags: number = COMBAT_EVENT_FLAG_BITS.COMBAT_TAGGED;
          players.lastCombatTick[targetSlot] = currentTick >>> 0;
          if (nextHp <= 0) {
            nextHp = Math.max(1, Math.floor((players.maxHp[targetSlot] ?? 100) / 2));
            players.tx[targetSlot] = TOWN_SPAWN_TX;
            players.ty[targetSlot] = TOWN_SPAWN_TY;
            players.targetTx[targetSlot] = TOWN_SPAWN_TX;
            players.targetTy[targetSlot] = TOWN_SPAWN_TY;
            flags |= COMBAT_EVENT_FLAG_BITS.RESPAWNED_TOWN;
          }
          players.hp[targetSlot] = nextHp;
          players.dirtyMask[targetSlot] = 1;
          this.animState[i] = ENTITY_ANIM_STATE.CAST;
          this.nextActionTick[i] = (currentTick + ATTACK_COOLDOWN_TICKS) >>> 0;
          onAttackEvent(
            this.entityId[i] ?? 0,
            players.entityId[targetSlot] ?? 0,
            -dmg,
            nextHp,
            flags,
          );
        } else {
          this.moveStep(i, px > mx ? 1 : px < mx ? -1 : 0, py > my ? 1 : py < my ? -1 : 0);
          this.nextActionTick[i] = (currentTick + 5) >>> 0;
        }
        continue;
      }

      if (chebyshevDistance(mx, my, hx, hy) > 4) {
        this.moveStep(i, hx > mx ? 1 : hx < mx ? -1 : 0, hy > my ? 1 : hy < my ? -1 : 0);
      } else {
        const r = this.nextRand();
        const dx = (r % 3) - 1;
        const dy = ((r >>> 2) % 3) - 1;
        this.moveStep(i, dx, dy);
      }
      this.nextActionTick[i] = (currentTick + ROAM_COOLDOWN_TICKS) >>> 0;
    }
  }

  private findAggroTarget(
    mx: number,
    my: number,
    currentTick: number,
    players: PlayerPool,
  ): number {
    for (let p = 0; p < players.capacity; p++) {
      if ((players.active[p] ?? 0) === 0 || (players.state[p] ?? 0) !== SESSION_STATE.ACTIVE) {
        continue;
      }
      const px = players.tx[p] ?? 0;
      const py = players.ty[p] ?? 0;
      if (isInSafeZone(px, py)) {
        continue;
      }
      const graceUntil = players.wakeGraceUntilTick[p] ?? 0;
      if (graceUntil > 0 && !isTickReached(currentTick, graceUntil)) {
        continue;
      }
      if (chebyshevDistance(mx, my, px, py) <= AGGRO_RANGE_TILES) {
        return p;
      }
    }
    return -1;
  }

  private moveStep(idx: number, dx: number, dy: number): void {
    const nx = clampTile((this.tx[idx] ?? 0) + dx);
    const ny = clampTile((this.ty[idx] ?? 0) + dy);
    if (isInSafeZone(nx, ny)) {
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
    out.facingAndFlags = (this.facing[idx] ?? 0) & ENTITY_FLAG_BITS.DIR_MASK;
    out.animState = this.animState[idx] ?? ENTITY_ANIM_STATE.IDLE;
    out.hpOrQty = this.hp[idx] ?? 0;
    out.maxHpOrLockTicks = this.maxHp[idx] ?? 60;
  }
}
