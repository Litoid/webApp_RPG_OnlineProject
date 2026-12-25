// made by alienGraphs | server/src/net/WsActionHandler.ts
import {
  C2S_OP,
  ENTITY_ANIM_STATE,
  MAP_ID,
  clampTile,
  computeFacingDirection,
  decodeC2SAllocStats,
  decodeC2SBasicAttack,
  decodeC2SChatEmote,
  decodeC2SInteract,
  decodeC2SSpellbookOp,
  decodeC2SUseItem,
  decodeC2SWarpDash,
  isTickReached,
} from '@rpg/shared';
import type { FirestoreWriteCoalescer } from '../persistence/FirestoreWriteCoalescer.js';
import type { CombatCallbacks, CombatSystem } from '../world/CombatSystem.js';
import type { DropPool } from '../world/DropPool.js';
import type { PlayerPool } from '../world/PlayerPool.js';
import { CHAT_COOLDOWN_TICKS, WARP_DASH_COOLDOWN_TICKS } from '../world/PlayerProgression.js';
import type { WorldZoneManager } from '../world/WorldZoneManager.js';
import type { PacketSender } from './PacketSender.js';
import type { SnapshotBroadcaster } from './SnapshotBroadcaster.js';

export class WsActionHandler {
  private readonly players: PlayerPool;
  private readonly drops: DropPool;
  private readonly zones: WorldZoneManager;
  private readonly combat: CombatSystem;
  private readonly combatCallbacks: CombatCallbacks;
  private readonly sender: PacketSender;
  private readonly snapshots: SnapshotBroadcaster;
  private readonly persistence: FirestoreWriteCoalescer;

  constructor(
    players: PlayerPool,
    drops: DropPool,
    zones: WorldZoneManager,
    combat: CombatSystem,
    combatCallbacks: CombatCallbacks,
    sender: PacketSender,
    snapshots: SnapshotBroadcaster,
    persistence: FirestoreWriteCoalescer,
  ) {
    this.players = players;
    this.drops = drops;
    this.zones = zones;
    this.combat = combat;
    this.combatCallbacks = combatCallbacks;
    this.sender = sender;
    this.snapshots = snapshots;
    this.persistence = persistence;
  }

  handleOpcode(opcode: number, slotIndex: number, data: Uint8Array, currentTick: number): boolean {
    if (opcode === C2S_OP.BASIC_ATTACK) {
      const pkt = decodeC2SBasicAttack(data);
      if (pkt !== null) {
        this.combat.executeBasicAttack(slotIndex, pkt.targetEntityId, currentTick, this.combatCallbacks);
        this.sender.sendVitalsSyncForSlot(slotIndex);
      }
      return true;
    }
    if (opcode === C2S_OP.USE_ITEM) {
      const pkt = decodeC2SUseItem(data);
      if (pkt !== null) {
        const res = this.players.prog.useOrEquipItem(slotIndex, pkt.invSlot, pkt.action, currentTick, (itemId, qty, rarity) => {
          this.drops.spawnDrop(
            itemId,
            qty,
            this.players.tx[slotIndex] ?? 64,
            this.players.ty[slotIndex] ?? 64,
            0,
            currentTick,
            this.players.prog.mapId[slotIndex] ?? MAP_ID.STARHAVEN_BASE,
            rarity,
          );
        });
        if (res.ok) {
          this.persistence.markDirty(slotIndex);
          if (res.inventoryChanged) this.sender.sendInventorySync(slotIndex);
          if (res.progressionChanged) this.sender.sendProgressionSync(slotIndex, currentTick);
          if (res.vitalsChanged) this.sender.sendVitalsSyncForSlot(slotIndex);
          if (res.hpDelta > 0) {
            const eid = this.players.entityId[slotIndex] ?? 0;
            this.sender.broadcastCombatEvent(eid, eid, 0, res.hpDelta, this.players.hp[slotIndex] ?? 0, 0);
          }
        }
      }
      return true;
    }
    if (opcode === C2S_OP.ALLOC_STATS) {
      const pkt = decodeC2SAllocStats(data);
      if (pkt !== null && this.players.prog.allocateStats(slotIndex, pkt.dStr, pkt.dAgi, pkt.dVit, pkt.dInt, pkt.dDex, pkt.dLuk)) {
        this.persistence.markDirty(slotIndex);
        this.sender.sendProgressionSync(slotIndex, currentTick);
        this.sender.sendVitalsSyncForSlot(slotIndex);
      }
      return true;
    }
    if (opcode === C2S_OP.SPELLBOOK_OP) {
      const pkt = decodeC2SSpellbookOp(data);
      if (pkt !== null && this.players.prog.handleSpellbookOp(slotIndex, pkt.subOp, pkt.spellId, pkt.hotbarSlot)) {
        this.persistence.markDirty(slotIndex);
        this.sender.sendProgressionSync(slotIndex, currentTick);
      }
      return true;
    }
    if (opcode === C2S_OP.INTERACT) {
      const pkt = decodeC2SInteract(data);
      if (pkt !== null) {
        const mapId = this.players.prog.mapId[slotIndex] ?? MAP_ID.STARHAVEN_BASE;
        this.zones.interact(this.players, this.drops, slotIndex, pkt.targetEntityId, pkt.option, currentTick, {
          onMapChange: (slot, nextMap, tx, ty) => this.handleMapTransition(slot, nextMap, tx, ty, currentTick),
          onHealed: (slot, hpDelta, newHp) => {
            const eid = this.players.entityId[slot] ?? 0;
            this.sender.broadcastCombatEvent(eid, eid, 0, hpDelta, newHp, 0);
          },
          onChestOpen: (chestId, itemId, rarity, qty) => {
            this.sender.broadcastChestOpen(mapId, chestId, itemId, rarity, qty);
          },
          onProgressionChanged: (slot) => this.sender.sendProgressionSync(slot, currentTick),
          onVitalsChanged: (slot) => this.sender.sendVitalsSyncForSlot(slot),
          markDirty: (slot) => this.persistence.markDirty(slot),
        });
      }
      return true;
    }
    if (opcode === C2S_OP.WARP_DASH) {
      const pkt = decodeC2SWarpDash(data);
      if (pkt !== null) this.handleWarpDash(slotIndex, pkt.tx, pkt.ty, currentTick);
      return true;
    }
    if (opcode === C2S_OP.CHAT_EMOTE) {
      const pkt = decodeC2SChatEmote(data);
      if (pkt !== null) {
        const readyAt = this.players.prog.chatReadyTick[slotIndex] ?? 0;
        if (isTickReached(currentTick, readyAt)) {
          this.players.prog.chatReadyTick[slotIndex] = (currentTick + CHAT_COOLDOWN_TICKS) >>> 0;
          const mapId = this.players.prog.mapId[slotIndex] ?? MAP_ID.STARHAVEN_BASE;
          const eid = this.players.entityId[slotIndex] ?? 0;
          const safeText = pkt.text.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 60);
          this.sender.broadcastChatEmote(mapId, eid, pkt.emoteId, safeText);
        }
      }
      return true;
    }
    return false;
  }

  handleMapTransition(slot: number, mapId: number, tx: number, ty: number, currentTick: number): void {
    this.snapshots.clearSlotVisibility(slot);
    this.sender.sendMapChange(slot, mapId, tx, ty, 0);
    this.snapshots.rebuildSpatialGrid(currentTick);
    this.snapshots.sendFullSnapshot(slot, currentTick);
    this.sender.sendProgressionSync(slot, currentTick);
  }

  private handleWarpDash(slot: number, targetTx: number, targetTy: number, currentTick: number): void {
    if ((this.players.dead[slot] ?? 0) === 1) return;
    const readyAt = this.players.prog.warpReadyTick[slot] ?? 0;
    if (!isTickReached(currentTick, readyAt)) return;
    const cx = this.players.tx[slot] ?? 64;
    const cy = this.players.ty[slot] ?? 64;
    const dx = targetTx - cx;
    const dy = targetTy - cy;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.5) return;
    const step = dist > 4 ? 4 / dist : 1;
    const nx = clampTile(Math.round(cx + dx * step));
    const ny = clampTile(Math.round(cy + dy * step));
    this.players.tx[slot] = nx;
    this.players.ty[slot] = ny;
    this.players.targetTx[slot] = nx;
    this.players.targetTy[slot] = ny;
    this.players.facing[slot] = computeFacingDirection(nx - cx, ny - cy);
    this.players.castCompleteTick[slot] = 0;
    this.players.animState[slot] = ENTITY_ANIM_STATE.IDLE;
    this.players.wakeGraceUntilTick[slot] = (currentTick + 5) >>> 0;
    this.players.prog.warpReadyTick[slot] = (currentTick + WARP_DASH_COOLDOWN_TICKS) >>> 0;
    this.players.dirtyMask[slot] = 1;
    this.persistence.markDirty(slot);
    this.sender.sendProgressionSync(slot, currentTick);
  }
}
