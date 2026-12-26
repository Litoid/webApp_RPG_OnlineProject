// made by alienGraphs | server/src/net/WsCombatHandler.ts
import {
  COMBAT_EVENT_FLAG_BITS,
  DEATH_RESPAWN_DELAY_TICKS,
  ENTITY_ANIM_STATE,
  SKILL_CAST_TICKS,
  SKILL_RESULT_STATUS,
  isTickReached,
} from '@rpg/shared';
import type { CombatCallbacks, CombatSystem } from '../world/CombatSystem.js';
import type { MonsterPool } from '../world/MonsterPool.js';
import type { PlayerPool } from '../world/PlayerPool.js';
import type { PacketSender } from './PacketSender.js';

const ATTACK_ANIM_TICKS = 4;

export class WsCombatHandler {
  private readonly players: PlayerPool;
  private readonly monsters: MonsterPool;
  private readonly combat: CombatSystem;
  private readonly sender: PacketSender;
  private readonly combatCallbacks: CombatCallbacks;
  private readonly onRespawnTransition:
    | ((slotIndex: number, mapId: number, tx: number, ty: number, tick: number) => void)
    | undefined;

  constructor(
    players: PlayerPool,
    monsters: MonsterPool,
    combat: CombatSystem,
    sender: PacketSender,
    combatCallbacks: CombatCallbacks,
    onRespawnTransition?: (slotIndex: number, mapId: number, tx: number, ty: number, tick: number) => void,
  ) {
    this.players = players;
    this.monsters = monsters;
    this.combat = combat;
    this.sender = sender;
    this.combatCallbacks = combatCallbacks;
    this.onRespawnTransition = onRespawnTransition;
  }

  handleUseSkill(
    slotIndex: number,
    slotId: number,
    skillId: number,
    targetEntityId: number,
    tx: number,
    ty: number,
    currentTick: number,
  ): void {
    const check = this.combat.validateSkillCast(
      slotIndex,
      slotId,
      skillId,
      targetEntityId,
      tx,
      ty,
      currentTick,
    );
    this.sender.sendSkillResult(
      slotIndex,
      check.status,
      slotId,
      skillId,
      check.casterEntityId,
      check.targetEntityId,
      check.tx,
      check.ty,
      check.readyAtTick,
    );
    if (check.status !== SKILL_RESULT_STATUS.OK) {
      return;
    }
    this.players.castSkillSlot[slotIndex] = slotId;
    this.players.castSkillId[slotIndex] = skillId;
    this.players.castTargetEntityId[slotIndex] = check.targetEntityId;
    this.players.castTargetTx[slotIndex] = check.tx;
    this.players.castTargetTy[slotIndex] = check.ty;
    this.players.castCompleteTick[slotIndex] = (currentTick + SKILL_CAST_TICKS) >>> 0;
    this.players.animState[slotIndex] = ENTITY_ANIM_STATE.CAST;
    this.players.dirtyMask[slotIndex] = 1;
  }

  stepActiveCasts(currentTick: number): void {
    for (let slot = 0; slot < this.players.capacity; slot++) {
      if ((this.players.active[slot] ?? 0) === 0) {
        continue;
      }
      const completeTick = this.players.castCompleteTick[slot] ?? 0;
      if (completeTick === 0 || !isTickReached(currentTick, completeTick)) {
        continue;
      }
      this.players.castCompleteTick[slot] = 0;
      if ((this.players.dead[slot] ?? 0) === 1) {
        continue;
      }
      const executed = this.combat.executeSkill(
        slot,
        this.players.castSkillSlot[slot] ?? 0,
        this.players.castSkillId[slot] ?? 0,
        this.players.castTargetEntityId[slot] ?? 0,
        this.players.castTargetTx[slot] ?? 0,
        this.players.castTargetTy[slot] ?? 0,
        currentTick,
        this.combatCallbacks,
        false,
      );
      if (executed) {
        this.players.animState[slot] = ENTITY_ANIM_STATE.ATTACK;
        this.players.animUntilTick[slot] = (currentTick + ATTACK_ANIM_TICKS) >>> 0;
        this.players.dirtyMask[slot] = 1;
        this.sender.sendVitalsSyncForSlot(slot);
      } else {
        this.players.animState[slot] = ENTITY_ANIM_STATE.IDLE;
        this.players.dirtyMask[slot] = 1;
      }
    }
  }

  handleRespawn(slotIndex: number, currentTick: number): void {
    if ((this.players.dead[slotIndex] ?? 0) !== 1) {
      return;
    }
    const readyTick = ((this.players.deathTick[slotIndex] ?? 0) + DEATH_RESPAWN_DELAY_TICKS) >>> 0;
    if (!isTickReached(currentTick, readyTick)) {
      return;
    }
    this.players.respawnPlayerAtTown(slotIndex, currentTick);
    this.monsters.clearAggroForPlayer(slotIndex);
    if (this.onRespawnTransition !== undefined) {
      this.onRespawnTransition(
        slotIndex,
        this.players.prog.mapId[slotIndex] ?? 0,
        this.players.tx[slotIndex] ?? 64,
        this.players.ty[slotIndex] ?? 64,
        currentTick,
      );
    }
    this.sender.sendVitalsSyncForSlot(slotIndex);
    const entityId = this.players.entityId[slotIndex] ?? 0;
    const maxHp = this.players.maxHp[slotIndex] ?? 0;
    this.sender.broadcastCombatEvent(
      entityId,
      entityId,
      0,
      maxHp,
      maxHp,
      COMBAT_EVENT_FLAG_BITS.RESPAWNED_TOWN,
    );
  }
}
