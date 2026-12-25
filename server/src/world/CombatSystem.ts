import {
  COMBAT_EVENT_FLAG_BITS,
  CRIT_CHANCE_PERCENT,
  CRIT_MULTIPLIER_DEN,
  CRIT_MULTIPLIER_NUM,
  ENTITY_ANIM_STATE,
  ITEM_ID,
  SKILL_RESULT_STATUS,
  SKILL_TARGET_MODE,
  chebyshevDistance,
  getSkillBySlot,
  isInSafeZone,
  isRareItem,
  isSkillReady,
  nextReadyTick,
} from '@rpg/shared';
import type { DropPool } from './DropPool.js';
import type { MonsterPool } from './MonsterPool.js';
import type { PlayerPool } from './PlayerPool.js';

export interface CombatCallbacks {
  emitSkillResult(
    casterSlot: number,
    status: number,
    slotId: number,
    skillId: number,
    casterId: number,
    targetId: number,
    tx: number,
    ty: number,
    readyAtTick: number,
  ): void;
  emitCombatEvent(
    srcId: number,
    dstId: number,
    skillId: number,
    hpDelta: number,
    newHp: number,
    flags: number,
  ): void;
  onRareDropSpawned(itemId: number, tx: number, ty: number): void;
  markPlayerDirty(slotIndex: number): void;
}

export interface SkillValidationResult {
  readonly status: number;
  readonly casterEntityId: number;
  readonly targetEntityId: number;
  readonly tx: number;
  readonly ty: number;
  readonly readyAtTick: number;
}

export class CombatSystem {
  private readonly players: PlayerPool;
  private readonly monsters: MonsterPool;
  private readonly drops: DropPool;
  private dropRng: number;
  private critRng: number;

  constructor(players: PlayerPool, monsters: MonsterPool, drops: DropPool) {
    this.players = players;
    this.monsters = monsters;
    this.drops = drops;
    this.dropRng = 0x243f6a88;
    this.critRng = 0x9e3779b9;
  }

  private nextRand(): number {
    let x = this.dropRng >>> 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.dropRng = x >>> 0;
    return this.dropRng;
  }

  private rollCrit(): boolean {
    this.critRng = (Math.imul(this.critRng, 1664525) + 1013904223) >>> 0;
    return (this.critRng % 100) < CRIT_CHANCE_PERCENT;
  }

  validateSkillCast(
    casterSlot: number,
    slotId: number,
    skillId: number,
    targetEntityId: number,
    targetTx: number,
    targetTy: number,
    currentTick: number,
  ): SkillValidationResult {
    const casterEntityId = this.players.entityId[casterSlot] ?? 0;
    const cx = this.players.tx[casterSlot] ?? 0;
    const cy = this.players.ty[casterSlot] ?? 0;
    const spec = getSkillBySlot(slotId);

    if ((this.players.dead[casterSlot] ?? 0) === 1 || spec === undefined || spec.skillId !== skillId) {
      return { status: SKILL_RESULT_STATUS.INVALID_TARGET, casterEntityId, targetEntityId, tx: targetTx, ty: targetTy, readyAtTick: 0 };
    }

    const readyAt = this.players.getSkillReadyTick(casterSlot, slotId);
    if (!isSkillReady(currentTick, readyAt)) {
      return { status: SKILL_RESULT_STATUS.COOLDOWN, casterEntityId, targetEntityId, tx: targetTx, ty: targetTy, readyAtTick: readyAt };
    }

    const curSp = this.players.sp[casterSlot] ?? 0;
    if (curSp < spec.spCost) {
      return { status: SKILL_RESULT_STATUS.INSUFFICIENT_SP, casterEntityId, targetEntityId, tx: targetTx, ty: targetTy, readyAtTick: readyAt };
    }

    if (spec.targetMode === SKILL_TARGET_MODE.SELF) {
      return { status: SKILL_RESULT_STATUS.OK, casterEntityId, targetEntityId: casterEntityId, tx: cx, ty: cy, readyAtTick: nextReadyTick(currentTick, spec.cooldownTicks) };
    }

    if (spec.offensive === 1 && isInSafeZone(cx, cy)) {
      return { status: SKILL_RESULT_STATUS.SAFE_ZONE_BLOCKED, casterEntityId, targetEntityId, tx: targetTx, ty: targetTy, readyAtTick: readyAt };
    }

    if (spec.targetMode === SKILL_TARGET_MODE.ENTITY) {
      const mIdx = this.monsters.findIndexByEntityId(targetEntityId);
      if (mIdx < 0) {
        return { status: SKILL_RESULT_STATUS.INVALID_TARGET, casterEntityId, targetEntityId, tx: targetTx, ty: targetTy, readyAtTick: readyAt };
      }
      const mx = this.monsters.tx[mIdx] ?? 0;
      const my = this.monsters.ty[mIdx] ?? 0;
      if (spec.offensive === 1 && isInSafeZone(mx, my)) {
        return { status: SKILL_RESULT_STATUS.SAFE_ZONE_BLOCKED, casterEntityId, targetEntityId, tx: mx, ty: my, readyAtTick: readyAt };
      }
      if (chebyshevDistance(cx, cy, mx, my) > spec.rangeTiles) {
        return { status: SKILL_RESULT_STATUS.OUT_OF_RANGE, casterEntityId, targetEntityId, tx: mx, ty: my, readyAtTick: readyAt };
      }
      return { status: SKILL_RESULT_STATUS.OK, casterEntityId, targetEntityId, tx: mx, ty: my, readyAtTick: nextReadyTick(currentTick, spec.cooldownTicks) };
    }

    if (spec.offensive === 1 && isInSafeZone(targetTx, targetTy)) {
      return { status: SKILL_RESULT_STATUS.SAFE_ZONE_BLOCKED, casterEntityId, targetEntityId: 0, tx: targetTx, ty: targetTy, readyAtTick: readyAt };
    }
    if (chebyshevDistance(cx, cy, targetTx, targetTy) > spec.rangeTiles) {
      return { status: SKILL_RESULT_STATUS.OUT_OF_RANGE, casterEntityId, targetEntityId: 0, tx: targetTx, ty: targetTy, readyAtTick: readyAt };
    }
    return { status: SKILL_RESULT_STATUS.OK, casterEntityId, targetEntityId: 0, tx: targetTx, ty: targetTy, readyAtTick: nextReadyTick(currentTick, spec.cooldownTicks) };
  }

  executeSkill(
    casterSlot: number,
    slotId: number,
    skillId: number,
    targetEntityId: number,
    targetTx: number,
    targetTy: number,
    currentTick: number,
    cb: CombatCallbacks,
    emitResult: boolean = true,
  ): boolean {
    const check = this.validateSkillCast(casterSlot, slotId, skillId, targetEntityId, targetTx, targetTy, currentTick);
    if (check.status !== SKILL_RESULT_STATUS.OK) {
      if (emitResult) {
        cb.emitSkillResult(casterSlot, check.status, slotId, skillId, check.casterEntityId, check.targetEntityId, check.tx, check.ty, check.readyAtTick);
      }
      return false;
    }

    const spec = getSkillBySlot(slotId);
    if (spec === undefined) {
      return false;
    }
    const curSp = this.players.sp[casterSlot] ?? 0;
    this.players.sp[casterSlot] = curSp - spec.spCost;
    this.players.setSkillReadyTick(casterSlot, slotId, check.readyAtTick);
    this.players.animState[casterSlot] = ENTITY_ANIM_STATE.ATTACK;
    this.players.dirtyMask[casterSlot] = 1;
    cb.markPlayerDirty(casterSlot);

    if (emitResult) {
      cb.emitSkillResult(casterSlot, SKILL_RESULT_STATUS.OK, slotId, skillId, check.casterEntityId, check.targetEntityId, check.tx, check.ty, check.readyAtTick);
    }

    if (spec.targetMode === SKILL_TARGET_MODE.SELF) {
      const curHp = this.players.hp[casterSlot] ?? 0;
      const maxHp = this.players.maxHp[casterSlot] ?? 100;
      const nextHp = Math.min(maxHp, curHp + spec.power);
      this.players.hp[casterSlot] = nextHp;
      cb.emitCombatEvent(check.casterEntityId, check.casterEntityId, skillId, nextHp - curHp, nextHp, 0);
      return true;
    }

    this.players.lastCombatTick[casterSlot] = currentTick >>> 0;

    if (spec.targetMode === SKILL_TARGET_MODE.ENTITY) {
      const mIdx = this.monsters.findIndexByEntityId(targetEntityId);
      if (mIdx >= 0) {
        this.applyDamageToMonster(casterSlot, check.casterEntityId, mIdx, skillId, spec.power, currentTick, cb);
      }
      return true;
    }

    for (let mIdx = 0; mIdx < this.monsters.capacity; mIdx++) {
      if ((this.monsters.active[mIdx] ?? 0) === 0 || (this.monsters.alive[mIdx] ?? 0) === 0) {
        continue;
      }
      const mx = this.monsters.tx[mIdx] ?? 0;
      const my = this.monsters.ty[mIdx] ?? 0;
      if (isInSafeZone(mx, my)) {
        continue;
      }
      if (chebyshevDistance(targetTx, targetTy, mx, my) <= spec.aoeRadiusTiles) {
        this.applyDamageToMonster(casterSlot, check.casterEntityId, mIdx, skillId, spec.power, currentTick, cb);
      }
    }
    return true;
  }

  private applyDamageToMonster(
    casterSlot: number,
    casterEntityId: number,
    mIdx: number,
    skillId: number,
    baseDamage: number,
    currentTick: number,
    cb: CombatCallbacks,
  ): void {
    const isCrit = this.rollCrit();
    const damage = isCrit ? Math.floor((baseDamage * CRIT_MULTIPLIER_NUM) / CRIT_MULTIPLIER_DEN) : baseDamage;
    const prevHp = this.monsters.hp[mIdx] ?? 0;
    const nextHp = prevHp > damage ? prevHp - damage : 0;
    const monsterEntityId = this.monsters.entityId[mIdx] ?? 0;
    const mx = this.monsters.tx[mIdx] ?? 0;
    const my = this.monsters.ty[mIdx] ?? 0;
    this.monsters.hp[mIdx] = nextHp;
    this.monsters.setAggro(mIdx, casterSlot);
    this.monsters.animState[mIdx] = nextHp === 0 ? ENTITY_ANIM_STATE.DEAD : ENTITY_ANIM_STATE.HIT;
    let flags: number = COMBAT_EVENT_FLAG_BITS.COMBAT_TAGGED;
    if (isCrit) {
      flags |= COMBAT_EVENT_FLAG_BITS.CRITICAL_HIT;
    }
    cb.emitCombatEvent(casterEntityId, monsterEntityId, skillId, -damage, nextHp, flags);
    if (nextHp === 0) {
      this.monsters.killMonster(mIdx, currentTick);
      this.players.exp[casterSlot] = (this.players.exp[casterSlot] ?? 0) + 15;
      const roll = this.nextRand() % 100;
      const itemId =
        roll < 5
          ? ITEM_ID.GOLDEN_PORING_CARD
          : roll < 35
            ? ITEM_ID.RED_POTION
            : ITEM_ID.JELLOPY;
      this.drops.spawnDrop(itemId, 1, mx, my, casterEntityId, currentTick);
      if (isRareItem(itemId)) {
        cb.onRareDropSpawned(itemId, mx, my);
      }
    }
  }
}
