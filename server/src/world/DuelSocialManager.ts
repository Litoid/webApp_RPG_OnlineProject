// made by alienGraphs | server/src/world/DuelSocialManager.ts
import {
  CHAR_CLASS,
  COMBAT_EVENT_FLAG_BITS,
  CRIT_MULTIPLIER_DEN,
  CRIT_MULTIPLIER_NUM,
  ENTITY_ANIM_STATE,
  SOCIAL_ACTION,
  chebyshevDistance,
  getClassSpec,
  isRangedWeaponItem,
  nextReadyTick,
} from '@rpg/shared';
import type { PacketSender } from '../net/PacketSender.js';
import type { CombatCallbacks } from './CombatSystem.js';
import type { PlayerPool } from './PlayerPool.js';
import { BASIC_ATTACK_COOLDOWN_TICKS } from './PlayerProgression.js';

// ===== SOCIAL & PVP DUEL MANAGER (FIXED-CAPACITY SoA) =====
export class DuelSocialManager {
  readonly capacity: number;
  readonly duelPendingFrom: Int16Array;
  readonly duelOpponent: Int16Array;

  constructor(capacity: number) {
    this.capacity = capacity;
    this.duelPendingFrom = new Int16Array(capacity);
    this.duelOpponent = new Int16Array(capacity);
    this.duelPendingFrom.fill(-1);
    this.duelOpponent.fill(-1);
  }

  areDueling(slotA: number, slotB: number): boolean {
    if (slotA < 0 || slotA >= this.capacity || slotB < 0 || slotB >= this.capacity) {
      return false;
    }
    return (this.duelOpponent[slotA] ?? -1) === slotB && (this.duelOpponent[slotB] ?? -1) === slotA;
  }

  clearPlayer(slot: number): number {
    if (slot < 0 || slot >= this.capacity) return -1;
    this.duelPendingFrom[slot] = -1;
    for (let i = 0; i < this.capacity; i++) {
      if ((this.duelPendingFrom[i] ?? -1) === slot) {
        this.duelPendingFrom[i] = -1;
      }
    }
    const opponent = this.duelOpponent[slot] ?? -1;
    this.duelOpponent[slot] = -1;
    if (opponent >= 0 && opponent < this.capacity && (this.duelOpponent[opponent] ?? -1) === slot) {
      this.duelOpponent[opponent] = -1;
      return opponent;
    }
    return -1;
  }

  handleSocialOp(
    subOp: number,
    callerSlot: number,
    targetEntityId: number,
    rawText: string,
    players: PlayerPool,
    sender: PacketSender,
  ): void {
    const targetSlot = players.findSlotByEntityId(targetEntityId);
    if (targetSlot < 0 || targetSlot === callerSlot) return;
    if ((players.active[targetSlot] ?? 0) === 0) return;

    const callerId = players.entityId[callerSlot] ?? 0;
    const targetId = players.entityId[targetSlot] ?? 0;
    const callerName = players.prog.charNames[callerSlot] || 'Adventurer';
    const safeText = rawText.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80);

    if (subOp === SOCIAL_ACTION.DUEL_REQ) {
      if (this.areDueling(callerSlot, targetSlot)) return;
      this.duelPendingFrom[targetSlot] = callerSlot;
      sender.sendSocialEvent(targetSlot, {
        subOp: SOCIAL_ACTION.DUEL_REQ,
        srcEntityId: callerId,
        dstEntityId: targetId,
        srcName: callerName,
        text: safeText.length > 0 ? safeText : 'Duel challenge!',
      });
      return;
    }

    if (subOp === SOCIAL_ACTION.DUEL_ACCEPT) {
      if ((this.duelPendingFrom[callerSlot] ?? -1) !== targetSlot) return;
      this.duelPendingFrom[callerSlot] = -1;
      this.clearPlayer(callerSlot);
      this.clearPlayer(targetSlot);
      this.duelOpponent[callerSlot] = targetSlot;
      this.duelOpponent[targetSlot] = callerSlot;
      const pkt = {
        subOp: SOCIAL_ACTION.DUEL_ACCEPT,
        srcEntityId: callerId,
        dstEntityId: targetId,
        srcName: callerName,
        text: 'Duel started!',
      };
      sender.sendSocialEvent(callerSlot, pkt);
      sender.sendSocialEvent(targetSlot, pkt);
      return;
    }

    if (subOp === SOCIAL_ACTION.DUEL_DECLINE) {
      const hadPending = (this.duelPendingFrom[callerSlot] ?? -1) === targetSlot;
      const wasDueling = this.areDueling(callerSlot, targetSlot);
      if (hadPending) this.duelPendingFrom[callerSlot] = -1;
      if (wasDueling) {
        this.duelOpponent[callerSlot] = -1;
        this.duelOpponent[targetSlot] = -1;
      }
      if (hadPending || wasDueling) {
        sender.sendSocialEvent(targetSlot, {
          subOp: SOCIAL_ACTION.DUEL_DECLINE,
          srcEntityId: callerId,
          dstEntityId: targetId,
          srcName: callerName,
          text: wasDueling ? 'Duel ended.' : 'Duel declined.',
        });
      }
      return;
    }

    if (subOp === SOCIAL_ACTION.TRADE_REQ || subOp === SOCIAL_ACTION.FRIEND_REQ) {
      sender.sendSocialEvent(targetSlot, {
        subOp,
        srcEntityId: callerId,
        dstEntityId: targetId,
        srcName: callerName,
        text: safeText,
      });
      return;
    }

    if (subOp === SOCIAL_ACTION.DM) {
      const dmPkt = {
        subOp: SOCIAL_ACTION.DM,
        srcEntityId: callerId,
        dstEntityId: targetId,
        srcName: callerName,
        text: safeText,
      };
      sender.sendSocialEvent(targetSlot, dmPkt);
      sender.sendSocialEvent(callerSlot, dmPkt);
    }
  }

  broadcastDuelVictory(winnerSlot: number, loserSlot: number, players: PlayerPool, sender: PacketSender): void {
    const winnerId = players.entityId[winnerSlot] ?? 0;
    const loserId = players.entityId[loserSlot] ?? 0;
    const winnerName = players.prog.charNames[winnerSlot] || 'Adventurer';
    const pkt = {
      subOp: SOCIAL_ACTION.DUEL_DECLINE,
      srcEntityId: winnerId,
      dstEntityId: loserId,
      srcName: winnerName,
      text: 'Won the Duel!',
    };
    sender.sendSocialEvent(winnerSlot, pkt);
    sender.sendSocialEvent(loserSlot, pkt);
  }

  executeDuelAttack(
    casterSlot: number,
    targetSlot: number,
    players: PlayerPool,
    mapId: number,
    cx: number,
    cy: number,
    currentTick: number,
    rollCrit: (pct: number) => boolean,
    cb: CombatCallbacks,
  ): boolean {
    if ((players.prog.mapId[targetSlot] ?? 0) !== mapId) return false;
    const cls = players.prog.charClass[casterSlot] ?? CHAR_CLASS.UNCREATED;
    const bonusRange = cls === CHAR_CLASS.UNCREATED ? 0 : getClassSpec(cls).bonusRangeTiles;
    const maxRange = (isRangedWeaponItem(players.prog.getEquippedWeapon(casterSlot)) ? 8 : 2) + bonusRange;
    if (chebyshevDistance(cx, cy, players.tx[targetSlot] ?? 0, players.ty[targetSlot] ?? 0) > maxRange) return false;
    players.prog.basicAttackReadyTick[casterSlot] = nextReadyTick(currentTick, BASIC_ATTACK_COOLDOWN_TICKS);
    players.animState[casterSlot] = ENTITY_ANIM_STATE.ATTACK;
    players.animUntilTick[casterSlot] = (currentTick + 4) >>> 0;
    players.dirtyMask[casterSlot] = 1;
    const derived = players.prog.getDerivedStats(casterSlot);
    return this.applyDuelDamage(
      casterSlot,
      targetSlot,
      players,
      0,
      Math.max(5, derived.atk),
      derived.critPct,
      rollCrit,
      cb,
    );
  }

  executeDuelSkillDamage(
    casterSlot: number,
    targetSlot: number,
    players: PlayerPool,
    mapId: number,
    skillId: number,
    baseDamage: number,
    critPct: number,
    rollCrit: (pct: number) => boolean,
    cb: CombatCallbacks,
  ): boolean {
    if ((players.prog.mapId[targetSlot] ?? 0) !== mapId) return false;
    return this.applyDuelDamage(
      casterSlot,
      targetSlot,
      players,
      skillId,
      Math.max(5, baseDamage),
      critPct,
      rollCrit,
      cb,
    );
  }

  private applyDuelDamage(
    casterSlot: number,
    targetSlot: number,
    players: PlayerPool,
    skillId: number,
    baseDamage: number,
    critPct: number,
    rollCrit: (pct: number) => boolean,
    cb: CombatCallbacks,
  ): boolean {
    const isCrit = rollCrit(critPct);
    const dmg = Math.max(
      5,
      isCrit ? Math.floor((baseDamage * CRIT_MULTIPLIER_NUM) / CRIT_MULTIPLIER_DEN) : baseDamage,
    );
    const prevHp = players.hp[targetSlot] ?? 1;
    const lethal = prevHp - dmg <= 1;
    const nextHp = lethal ? 1 : prevHp - dmg;
    players.hp[targetSlot] = nextHp;
    players.dirtyMask[targetSlot] = 1;
    cb.emitCombatEvent(
      players.entityId[casterSlot] ?? 0,
      players.entityId[targetSlot] ?? 0,
      skillId,
      -(prevHp - nextHp),
      nextHp,
      isCrit ? COMBAT_EVENT_FLAG_BITS.CRITICAL_HIT : 0,
    );
    if (lethal) {
      this.clearPlayer(targetSlot);
      // Restore both players to full HP without death penalty or disappearing
      players.hp[casterSlot] = players.maxHp[casterSlot] ?? 200;
      players.hp[targetSlot] = players.maxHp[targetSlot] ?? 200;
      players.dead[casterSlot] = 0;
      players.dead[targetSlot] = 0;
      players.animState[casterSlot] = ENTITY_ANIM_STATE.IDLE;
      players.animState[targetSlot] = ENTITY_ANIM_STATE.IDLE;
      players.dirtyMask[casterSlot] = 1;
      players.dirtyMask[targetSlot] = 1;
      if (cb.onDuelEnded !== undefined) cb.onDuelEnded(casterSlot, targetSlot);
    }
    return true;
  }
}
