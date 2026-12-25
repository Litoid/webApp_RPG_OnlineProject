import {
  COMBAT_EVENT_FLAG_BITS,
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

export class CombatSystem {
  private readonly players: PlayerPool;
  private readonly monsters: MonsterPool;
  private readonly drops: DropPool;
  private dropRng: number;

  constructor(players: PlayerPool, monsters: MonsterPool, drops: DropPool) {
    this.players = players;
    this.monsters = monsters;
    this.drops = drops;
    this.dropRng = 0x243f6a88;
  }

  private nextRand(): number {
    let x = this.dropRng >>> 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.dropRng = x >>> 0;
    return this.dropRng;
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
  ): void {
    const casterEntityId = this.players.entityId[casterSlot] ?? 0;
    const cx = this.players.tx[casterSlot] ?? 0;
    const cy = this.players.ty[casterSlot] ?? 0;
    const spec = getSkillBySlot(slotId);

    if (spec === undefined || spec.skillId !== skillId) {
      cb.emitSkillResult(
        casterSlot,
        SKILL_RESULT_STATUS.INVALID_TARGET,
        slotId,
        skillId,
        casterEntityId,
        targetEntityId,
        targetTx,
        targetTy,
        0,
      );
      return;
    }

    const readyAt = this.players.getSkillReadyTick(casterSlot, slotId);
    if (!isSkillReady(currentTick, readyAt)) {
      cb.emitSkillResult(
        casterSlot,
        SKILL_RESULT_STATUS.COOLDOWN,
        slotId,
        skillId,
        casterEntityId,
        targetEntityId,
        targetTx,
        targetTy,
        readyAt,
      );
      return;
    }

    const curSp = this.players.sp[casterSlot] ?? 0;
    if (curSp < spec.spCost) {
      cb.emitSkillResult(
        casterSlot,
        SKILL_RESULT_STATUS.INSUFFICIENT_SP,
        slotId,
        skillId,
        casterEntityId,
        targetEntityId,
        targetTx,
        targetTy,
        readyAt,
      );
      return;
    }

    if (spec.targetMode === SKILL_TARGET_MODE.SELF) {
      this.players.sp[casterSlot] = curSp - spec.spCost;
      const curHp = this.players.hp[casterSlot] ?? 0;
      const maxHp = this.players.maxHp[casterSlot] ?? 100;
      const nextHp = Math.min(maxHp, curHp + spec.power);
      const healed = nextHp - curHp;
      this.players.hp[casterSlot] = nextHp;
      this.players.animState[casterSlot] = ENTITY_ANIM_STATE.CAST;
      this.players.dirtyMask[casterSlot] = 1;
      const nextReady = nextReadyTick(currentTick, spec.cooldownTicks);
      this.players.setSkillReadyTick(casterSlot, slotId, nextReady);
      cb.markPlayerDirty(casterSlot);
      cb.emitSkillResult(
        casterSlot,
        SKILL_RESULT_STATUS.OK,
        slotId,
        skillId,
        casterEntityId,
        casterEntityId,
        cx,
        cy,
        nextReady,
      );
      cb.emitCombatEvent(casterEntityId, casterEntityId, skillId, healed, nextHp, 0);
      return;
    }

    if (spec.offensive === 1 && isInSafeZone(cx, cy)) {
      cb.emitSkillResult(
        casterSlot,
        SKILL_RESULT_STATUS.SAFE_ZONE_BLOCKED,
        slotId,
        skillId,
        casterEntityId,
        targetEntityId,
        targetTx,
        targetTy,
        readyAt,
      );
      return;
    }

    if (spec.targetMode === SKILL_TARGET_MODE.ENTITY) {
      const mIdx = this.monsters.findIndexByEntityId(targetEntityId);
      if (mIdx < 0) {
        cb.emitSkillResult(
          casterSlot,
          SKILL_RESULT_STATUS.INVALID_TARGET,
          slotId,
          skillId,
          casterEntityId,
          targetEntityId,
          targetTx,
          targetTy,
          readyAt,
        );
        return;
      }
      const mx = this.monsters.tx[mIdx] ?? 0;
      const my = this.monsters.ty[mIdx] ?? 0;
      if (spec.offensive === 1 && isInSafeZone(mx, my)) {
        cb.emitSkillResult(
          casterSlot,
          SKILL_RESULT_STATUS.SAFE_ZONE_BLOCKED,
          slotId,
          skillId,
          casterEntityId,
          targetEntityId,
          mx,
          my,
          readyAt,
        );
        return;
      }
      if (chebyshevDistance(cx, cy, mx, my) > spec.rangeTiles) {
        cb.emitSkillResult(
          casterSlot,
          SKILL_RESULT_STATUS.OUT_OF_RANGE,
          slotId,
          skillId,
          casterEntityId,
          targetEntityId,
          mx,
          my,
          readyAt,
        );
        return;
      }

      this.players.sp[casterSlot] = curSp - spec.spCost;
      this.players.lastCombatTick[casterSlot] = currentTick >>> 0;
      this.players.animState[casterSlot] = ENTITY_ANIM_STATE.CAST;
      this.players.dirtyMask[casterSlot] = 1;
      const nextReady = nextReadyTick(currentTick, spec.cooldownTicks);
      this.players.setSkillReadyTick(casterSlot, slotId, nextReady);
      cb.markPlayerDirty(casterSlot);
      cb.emitSkillResult(
        casterSlot,
        SKILL_RESULT_STATUS.OK,
        slotId,
        skillId,
        casterEntityId,
        targetEntityId,
        mx,
        my,
        nextReady,
      );
      this.applyDamageToMonster(casterSlot, casterEntityId, mIdx, skillId, spec.power, currentTick, cb);
      return;
    }

    if (spec.offensive === 1 && isInSafeZone(targetTx, targetTy)) {
      cb.emitSkillResult(
        casterSlot,
        SKILL_RESULT_STATUS.SAFE_ZONE_BLOCKED,
        slotId,
        skillId,
        casterEntityId,
        0,
        targetTx,
        targetTy,
        readyAt,
      );
      return;
    }
    if (chebyshevDistance(cx, cy, targetTx, targetTy) > spec.rangeTiles) {
      cb.emitSkillResult(
        casterSlot,
        SKILL_RESULT_STATUS.OUT_OF_RANGE,
        slotId,
        skillId,
        casterEntityId,
        0,
        targetTx,
        targetTy,
        readyAt,
      );
      return;
    }

    this.players.sp[casterSlot] = curSp - spec.spCost;
    this.players.lastCombatTick[casterSlot] = currentTick >>> 0;
    this.players.animState[casterSlot] = ENTITY_ANIM_STATE.CAST;
    this.players.dirtyMask[casterSlot] = 1;
    const nextReady = nextReadyTick(currentTick, spec.cooldownTicks);
    this.players.setSkillReadyTick(casterSlot, slotId, nextReady);
    cb.markPlayerDirty(casterSlot);
    cb.emitSkillResult(
      casterSlot,
      SKILL_RESULT_STATUS.OK,
      slotId,
      skillId,
      casterEntityId,
      0,
      targetTx,
      targetTy,
      nextReady,
    );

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
        this.applyDamageToMonster(casterSlot, casterEntityId, mIdx, skillId, spec.power, currentTick, cb);
      }
    }
  }

  private applyDamageToMonster(
    casterSlot: number,
    casterEntityId: number,
    mIdx: number,
    skillId: number,
    damage: number,
    currentTick: number,
    cb: CombatCallbacks,
  ): void {
    const prevHp = this.monsters.hp[mIdx] ?? 0;
    const nextHp = prevHp > damage ? prevHp - damage : 0;
    const monsterEntityId = this.monsters.entityId[mIdx] ?? 0;
    const mx = this.monsters.tx[mIdx] ?? 0;
    const my = this.monsters.ty[mIdx] ?? 0;
    this.monsters.hp[mIdx] = nextHp;
    this.monsters.aggroPlayerSlot[mIdx] = casterSlot;
    this.monsters.animState[mIdx] = nextHp === 0 ? ENTITY_ANIM_STATE.DEAD : ENTITY_ANIM_STATE.HIT;
    cb.emitCombatEvent(
      casterEntityId,
      monsterEntityId,
      skillId,
      -damage,
      nextHp,
      COMBAT_EVENT_FLAG_BITS.COMBAT_TAGGED,
    );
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
