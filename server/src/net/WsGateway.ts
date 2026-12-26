// made by alienGraphs | server/src/net/WsGateway.ts
import {
  AUTH_FLAG_BITS,
  C2S_OP,
  MAP_ID,
  WS_CLOSE_CODE,
  clampTile,
  decodeC2SAuth,
  decodeC2SGhostPark,
  decodeC2SMoveTarget,
  decodeC2SPickupDrop,
  decodeC2SPing,
  decodeC2SRenewAuth,
  decodeC2SRespawn,
  decodeC2SUseSkill,
  getVaultRoomForTile,
  isRareItem,
  peekOpcode,
  type IGhostServerParkCoordinator,
  type IGhostServerSlotAccess,
  type SessionStateCode,
} from '@rpg/shared';
import type { ITokenVerifier } from '../auth/FirebaseTokenVerifier.js';
import type { FirestoreWriteCoalescer, PersistedCharacterRecord } from '../persistence/FirestoreWriteCoalescer.js';
import { CombatSystem, type CombatCallbacks } from '../world/CombatSystem.js';
import { DROP_ENTITY_ID_BASE, type DropPool } from '../world/DropPool.js';
import { DuelSocialManager } from '../world/DuelSocialManager.js';
import { DungeonController } from '../world/DungeonController.js';
import type { MonsterPool } from '../world/MonsterPool.js';
import { PartyManager } from '../world/PartyManager.js';
import { MAX_PICKUP_DISTANCE_TILES, isWithinInteractionRange } from '../world/PlayerMovementPhysics.js';
import type { PlayerPool } from '../world/PlayerPool.js';
import type { SpatialHashGrid } from '../world/SpatialHashGrid.js';
import { WorldZoneManager } from '../world/WorldZoneManager.js';
import { PacketSender } from './PacketSender.js';
import type { Rfc6455Server, WsConnection } from './Rfc6455Server.js';
import { SessionRegistry } from './SessionRegistry.js';
import { SnapshotBroadcaster } from './SnapshotBroadcaster.js';
import { WsActionHandler } from './WsActionHandler.js';
import { WsCombatHandler } from './WsCombatHandler.js';

const TX_SCRATCH_BYTES = 8192;

export interface WsGatewayOptions {
  wsServer: Rfc6455Server;
  tokenVerifier: ITokenVerifier;
  players: PlayerPool;
  monsters: MonsterPool;
  drops: DropPool;
  spatialGrid: SpatialHashGrid;
  zones?: WorldZoneManager;
  dungeon?: DungeonController;
  parties?: PartyManager;
  persistence: FirestoreWriteCoalescer;
  ghostCoordinator: IGhostServerParkCoordinator;
  getCurrentTick: () => number;
}

export class WsGateway {
  private readonly wsServer: Rfc6455Server;
  private readonly tokenVerifier: ITokenVerifier;
  private readonly players: PlayerPool;
  private readonly monsters: MonsterPool;
  private readonly drops: DropPool;
  private readonly zones: WorldZoneManager;
  private readonly dungeon: DungeonController;
  private readonly parties: PartyManager;
  private readonly duels: DuelSocialManager;
  private readonly persistence: FirestoreWriteCoalescer;
  private readonly ghostCoordinator: IGhostServerParkCoordinator;
  private readonly getCurrentTick: () => number;
  private readonly sessions: SessionRegistry;
  private readonly sender: PacketSender;
  private readonly snapshots: SnapshotBroadcaster;
  private readonly combatHandler: WsCombatHandler;
  private readonly actionHandler: WsActionHandler;
  private readonly slotAccess: IGhostServerSlotAccess;

  constructor(opts: WsGatewayOptions) {
    this.wsServer = opts.wsServer;
    this.tokenVerifier = opts.tokenVerifier;
    this.players = opts.players;
    this.monsters = opts.monsters;
    this.drops = opts.drops;
    this.zones = opts.zones ?? new WorldZoneManager();
    this.dungeon = opts.dungeon ?? new DungeonController(opts.monsters);
    this.parties = opts.parties ?? new PartyManager(opts.players.capacity);
    this.duels = new DuelSocialManager(opts.players.capacity);
    this.persistence = opts.persistence;
    this.ghostCoordinator = opts.ghostCoordinator;
    this.getCurrentTick = opts.getCurrentTick;
    this.sessions = new SessionRegistry(opts.players.capacity);
    const txBuf = new Uint8Array(TX_SCRATCH_BYTES);
    this.sender = new PacketSender(opts.players, this.sessions, txBuf);
    this.snapshots = new SnapshotBroadcaster(opts.players, opts.monsters, opts.drops, opts.spatialGrid, this.zones, this.sessions, txBuf);

    const combat = new CombatSystem(opts.players, opts.monsters, opts.drops, this.dungeon, this.parties, this.duels);
    const combatCallbacks: CombatCallbacks = {
      emitSkillResult: (casterSlot, status, slotId, skillId, casterId, targetId, tx, ty, readyAtTick) => {
        this.sender.sendSkillResult(casterSlot, status, slotId, skillId, casterId, targetId, tx, ty, readyAtTick);
      },
      emitCombatEvent: (srcId, dstId, skillId, hpDelta, newHp, flags) => {
        this.sender.broadcastCombatEvent(srcId, dstId, skillId, hpDelta, newHp, flags);
      },
      onRareDropSpawned: () => {},
      markPlayerDirty: (slotIndex) => this.persistence.markDirty(slotIndex),
      onTelegraph: (mapId, shape, color, srcTx, srcTy, dstTx, dstTy, radius, durationTicks, casterId) => {
        this.sender.broadcastTelegraph(mapId, shape, color, srcTx, srcTy, dstTx, dstTy, radius, durationTicks, casterId);
      },
      onProgressionChanged: (slotIndex) => this.sender.sendProgressionSync(slotIndex, this.getCurrentTick()),
      onDungeonChanged: () => this.sender.broadcastDungeonState(this.dungeon.buildPacket(MAP_ID.VOID_VAULT, 0)),
      onDuelEnded: (winnerSlot, loserSlot) => {
        this.duels.broadcastDuelVictory(winnerSlot, loserSlot, this.players, this.sender);
        this.sender.sendVitalsSyncForSlot(winnerSlot);
        this.sender.sendVitalsSyncForSlot(loserSlot);
      },
    };
    this.combatHandler = new WsCombatHandler(
      opts.players,
      opts.monsters,
      combat,
      this.sender,
      combatCallbacks,
      (slot, mapId, tx, ty, tick) => this.actionHandler.handleMapTransition(slot, mapId, tx, ty, tick),
    );
    this.actionHandler = new WsActionHandler(opts.players, opts.monsters, opts.drops, this.zones, combat, combatCallbacks, this.sender, this.snapshots, this.persistence, this.dungeon, this.parties, this.duels);

    this.slotAccess = {
      getSlotState: (slotIndex: number): SessionStateCode => this.players.getState(slotIndex),
      setSlotState: (slotIndex: number, state: SessionStateCode): void => this.players.setState(slotIndex, state),
      getLastCombatTick: (slotIndex: number): number => this.players.lastCombatTick[slotIndex] ?? 0,
      getSlotCoords: (slotIndex: number): { tx: number; ty: number } => ({ tx: this.players.tx[slotIndex] ?? 0, ty: this.players.ty[slotIndex] ?? 0 }),
      setWakeGraceUntilTick: (slotIndex: number, graceUntilTick: number): void => { this.players.wakeGraceUntilTick[slotIndex] = graceUntilTick >>> 0; },
      flushSlotToFirestoreImmediate: async (slotIndex: number): Promise<void> => { await this.flushSlot(slotIndex); },
      sendParkDeferred: (slotIndex: number, serverTick: number, retryAfterTicks: number): void => { this.sender.sendParkDeferred(slotIndex, serverTick, retryAfterTicks); },
      sendParkAckAndClose4000: (slotIndex: number, serverTick: number, tx: number, ty: number): void => {
        const sock = this.sender.sendParkAck(slotIndex, serverTick, tx, ty);
        if (sock !== null && sock.isOpen()) sock.close(WS_CLOSE_CODE.GHOST_IDLE_PARKED, 'GHOST_IDLE_PARKED');
        this.duels.clearPlayer(slotIndex);
        this.cleanupParty(slotIndex);
        this.monsters.clearAggroForPlayer(slotIndex);
        this.sessions.unbindSlot(slotIndex);
        this.players.releaseSlot(slotIndex);
        this.snapshots.clearSlotVisibility(slotIndex);
      },
    };
    this.wsServer.onConnection((conn) => this.handleConnection(conn));
  }

  getSessions(): SessionRegistry { return this.sessions; }
  getDungeon(): DungeonController { return this.dungeon; }
  getParties(): PartyManager { return this.parties; }
  stepActiveCasts(currentTick: number): void { this.combatHandler.stepActiveCasts(currentTick); }
  stepPortals(currentTick: number): void {
    this.zones.stepPortals(this.players, (slot, mapId, tx, ty) => this.actionHandler.handleMapTransition(slot, mapId, tx, ty, currentTick));
  }
  sendVitalsSyncForSlot(slotIndex: number): void { this.sender.sendVitalsSyncForSlot(slotIndex); }
  broadcastTickSnapshots(currentTick: number): void { this.snapshots.broadcastTickSnapshots(currentTick); }
  broadcastCombatEvent(srcId: number, dstId: number, skillId: number, hpDelta: number, newHp: number, flags: number): void {
    this.sender.broadcastCombatEvent(srcId, dstId, skillId, hpDelta, newHp, flags);
  }
  broadcastTelegraph(mapId: number, shape: number, color: number, srcTx: number, srcTy: number, dstTx: number, dstTy: number, radius: number, durationTicks: number, casterId: number): void {
    this.sender.broadcastTelegraph(mapId, shape, color, srcTx, srcTy, dstTx, dstTy, radius, durationTicks, casterId);
  }

  async drainAndShutdown(): Promise<number> {
    const flushed = await this.persistence.flushAllDirtyBatch((slotIndex) => this.buildRecordForSlot(slotIndex));
    this.wsServer.closeAll(WS_CLOSE_CODE.SERVER_DRAINING, 'SERVER_DRAINING');
    return flushed;
  }

  private handleConnection(conn: WsConnection): void {
    conn.onMessage((data) => this.handleMessage(conn, data));
    conn.onClose(() => {
      const slotIndex = this.sessions.getSlotBySocketId(conn.id);
      if (slotIndex < 0 || !this.sessions.unbindIfCurrentSocket(slotIndex, conn.id)) return;
      this.monsters.clearAggroForPlayer(slotIndex);
      if ((this.players.active[slotIndex] ?? 0) === 1) void this.flushAndReleaseSlot(slotIndex);
    });
  }

  private handleMessage(conn: WsConnection, data: Uint8Array): void {
    const opcode = peekOpcode(data);
    if (opcode === C2S_OP.AUTH) {
      const pkt = decodeC2SAuth(data);
      if (pkt === null) { conn.close(WS_CLOSE_CODE.AUTH_INVALID, 'BAD_AUTH_PACKET'); return; }
      void this.handleAuth(conn, pkt.flags, pkt.idToken);
      return;
    }
    if (opcode === C2S_OP.RENEW_AUTH) {
      const pkt = decodeC2SRenewAuth(data);
      if (pkt === null) { conn.close(WS_CLOSE_CODE.AUTH_INVALID, 'BAD_RENEW_PACKET'); return; }
      void this.handleRenewAuth(conn, pkt.handoverNonce, pkt.idToken);
      return;
    }
    const slotIndex = this.sessions.getSlotBySocketId(conn.id);
    if (slotIndex < 0 || (this.players.active[slotIndex] ?? 0) === 0) {
      conn.close(WS_CLOSE_CODE.AUTH_INVALID, 'UNAUTHENTICATED');
      return;
    }
    const tick = this.getCurrentTick();
    if (this.actionHandler.handleOpcode(opcode, slotIndex, data, tick)) return;
    if (opcode === C2S_OP.PING) {
      const pkt = decodeC2SPing(data);
      if (pkt !== null) this.sender.sendPong(conn, pkt.clientTimeLowMs, tick);
      return;
    }
    if (opcode === C2S_OP.MOVE_TARGET) {
      const pkt = decodeC2SMoveTarget(data);
      if (pkt !== null) this.players.setMoveTarget(slotIndex, pkt.tx, pkt.ty);
      return;
    }
    if (opcode === C2S_OP.USE_SKILL) {
      const pkt = decodeC2SUseSkill(data);
      if (pkt !== null) this.combatHandler.handleUseSkill(slotIndex, pkt.slotId, pkt.skillId, pkt.targetEntityId, pkt.tx, pkt.ty, tick);
      return;
    }
    if (opcode === C2S_OP.RESPAWN) {
      if (decodeC2SRespawn(data) !== null) this.combatHandler.handleRespawn(slotIndex, tick);
      return;
    }
    if (opcode === C2S_OP.PICKUP_DROP) {
      const pkt = decodeC2SPickupDrop(data);
      if (pkt !== null) {
        const dropIdx = pkt.dropEntityId - DROP_ENTITY_ID_BASE;
        const inBounds = dropIdx >= 0 && dropIdx < this.drops.capacity && (this.drops.active[dropIdx] ?? 0) === 1;
        const sameMap = inBounds && (this.drops.mapId[dropIdx] ?? MAP_ID.NEBULA_OUTPOST) === (this.players.prog.mapId[slotIndex] ?? MAP_ID.NEBULA_OUTPOST);
        const px = this.players.fx[slotIndex] ?? (this.players.tx[slotIndex] ?? 0);
        const py = this.players.fy[slotIndex] ?? (this.players.ty[slotIndex] ?? 0);
        if (sameMap && isWithinInteractionRange(px, py, this.drops.tx[dropIdx] ?? 0, this.drops.ty[dropIdx] ?? 0, MAX_PICKUP_DISTANCE_TILES)) {
          const result = this.drops.tryPickup(pkt.dropEntityId, this.players.entityId[slotIndex] ?? 0, tick);
          if (result.ok) {
            this.players.addInventoryItem(slotIndex, result.itemId, result.qty, result.rarity);
            this.persistence.markDirty(slotIndex);
            this.sender.sendInventorySync(slotIndex);
            if (isRareItem(result.itemId)) void this.flushSlot(slotIndex);
          }
        }
      }
      return;
    }
    if (opcode === C2S_OP.GHOST_PARK) {
      if (decodeC2SGhostPark(data) !== null) void this.ghostCoordinator.handleParkRequest(slotIndex, tick, this.slotAccess);
    }
  }

  private async handleAuth(conn: WsConnection, flags: number, idToken: string): Promise<void> {
    const identity = await this.tokenVerifier.verifyIdToken(idToken);
    if (identity === null) { conn.close(WS_CLOSE_CODE.AUTH_INVALID, 'AUTH_INVALID'); return; }
    const existingSlot = this.sessions.getSlotByUid(identity.uid);
    if (existingSlot >= 0) {
      const oldSocket = this.sessions.getSocketBySlot(existingSlot);
      await this.flushSlot(existingSlot);
      this.duels.clearPlayer(existingSlot);
      this.cleanupParty(existingSlot);
      this.monsters.clearAggroForPlayer(existingSlot);
      this.sessions.unbindSlot(existingSlot);
      this.players.releaseSlot(existingSlot);
      this.snapshots.clearSlotVisibility(existingSlot);
      if (oldSocket !== null && oldSocket.isOpen()) oldSocket.close(WS_CLOSE_CODE.DUPLICATE_SESSION, 'DUPLICATE_SESSION');
    }
    const slotIndex = this.players.allocateSlot();
    if (slotIndex < 0) { conn.close(WS_CLOSE_CODE.CHANNEL_FULL, 'CHANNEL_FULL'); return; }
    const loaded = await this.persistence.loadCharacter(identity.uid);
    const safeTx = clampTile(loaded.tx);
    const safeTy = clampTile(loaded.ty);
    this.players.setPosition(slotIndex, safeTx, safeTy);
    this.players.running[slotIndex] = 1;
    this.players.level[slotIndex] = loaded.level;
    this.players.exp[slotIndex] = loaded.exp;
    this.players.applyLoadedInventory(slotIndex, loaded.invSlots);
    this.players.prog.applyLoaded(slotIndex, loaded);
    this.players.prog.mapId[slotIndex] = Math.max(0, Math.min(2, loaded.mapId ?? MAP_ID.STARHAVEN_BASE));
    this.players.prog.recalcDerivedStats(slotIndex);
    const maxHp = this.players.maxHp[slotIndex] ?? 200;
    this.players.hp[slotIndex] = loaded.hp <= 0 ? maxHp : Math.min(maxHp, loaded.hp);
    this.players.dead[slotIndex] = 0;
    this.players.sp[slotIndex] = Math.min(this.players.maxSp[slotIndex] ?? 100, loaded.sp);

    this.sessions.bind(slotIndex, identity.uid, conn);
    this.persistence.clearDirty(slotIndex);
    const tick = this.getCurrentTick();
    const graceTicks = this.ghostCoordinator.applyWakeProtection(slotIndex, (flags & AUTH_FLAG_BITS.GHOST_WAKE) !== 0, tick, this.slotAccess);
    this.sender.sendWelcome(conn, {
      selfId: this.players.entityId[slotIndex] ?? 0,
      tick,
      handoverNonce: this.players.handoverNonce[slotIndex] ?? 0,
      tx: this.players.tx[slotIndex] ?? 0,
      ty: this.players.ty[slotIndex] ?? 0,
      hp: this.players.hp[slotIndex] ?? 0,
      maxHp: this.players.maxHp[slotIndex] ?? 0,
      sp: this.players.sp[slotIndex] ?? 0,
      maxSp: this.players.maxSp[slotIndex] ?? 0,
      graceTicks,
      slotMask: 0x07,
    });
    const mapId = this.players.prog.mapId[slotIndex] ?? 0;
    this.sender.sendMapChange(slotIndex, mapId, this.players.tx[slotIndex] ?? 64, this.players.ty[slotIndex] ?? 64, 0);
    this.snapshots.rebuildSpatialGrid(tick);
    this.snapshots.sendFullSnapshot(slotIndex, tick);
    this.sender.sendInventorySync(slotIndex);
    this.sender.sendVitalsSyncForSlot(slotIndex);
    this.sender.sendProgressionSync(slotIndex, tick);
    this.sender.sendCharacterProfile(slotIndex);
    const room = mapId === MAP_ID.VOID_VAULT ? getVaultRoomForTile(this.players.tx[slotIndex] ?? 64, this.players.ty[slotIndex] ?? 108) : 0;
    this.sender.sendDungeonState(slotIndex, this.dungeon.buildPacket(mapId, room));
    this.sender.sendPartySync(slotIndex, this.parties.buildSyncPacket(slotIndex, this.players));
  }

  private async handleRenewAuth(conn: WsConnection, handoverNonce: number, idToken: string): Promise<void> {
    const identity = await this.tokenVerifier.verifyIdToken(idToken);
    if (identity === null) { conn.close(WS_CLOSE_CODE.AUTH_INVALID, 'AUTH_INVALID'); return; }
    const slotIndex = this.sessions.getSlotByUid(identity.uid);
    if (slotIndex < 0 || (this.players.active[slotIndex] ?? 0) === 0) { conn.close(WS_CLOSE_CODE.AUTH_INVALID, 'NO_ACTIVE_SESSION'); return; }
    const expectedNonce = this.players.handoverNonce[slotIndex] ?? 0;
    if (expectedNonce === 0 || (handoverNonce >>> 0) !== expectedNonce) { conn.close(WS_CLOSE_CODE.AUTH_INVALID, 'NONCE_MISMATCH'); return; }
    const oldSocket = this.sessions.swapSocket(slotIndex, conn);
    this.sender.sendRenewAck(conn, this.getCurrentTick(), this.players.rotateNonce(slotIndex));
    if (oldSocket !== null && oldSocket.isOpen()) oldSocket.close(WS_CLOSE_CODE.RENEWAL_SUPERSEDED, 'RENEWAL_SUPERSEDED');
  }

  private buildRecordForSlot(slotIndex: number): PersistedCharacterRecord | null {
    const uid = this.sessions.getUidBySlot(slotIndex);
    if (uid === null || (this.players.active[slotIndex] ?? 0) === 0) return null;
    const p = this.players.prog;
    return {
      uid,
      tx: this.players.tx[slotIndex] ?? 0,
      ty: this.players.ty[slotIndex] ?? 0,
      hp: this.players.hp[slotIndex] ?? 0,
      maxHp: this.players.maxHp[slotIndex] ?? 200,
      sp: this.players.sp[slotIndex] ?? 0,
      maxSp: this.players.maxSp[slotIndex] ?? 100,
      level: this.players.level[slotIndex] ?? 1,
      exp: this.players.exp[slotIndex] ?? 0,
      invSlots: this.players.copyInventoryPacked(slotIndex),
      updatedAtMs: Date.now(),
      mapId: p.mapId[slotIndex] ?? 0,
      saveMapId: p.saveMapId[slotIndex] ?? 0,
      statPoints: p.statPoints[slotIndex] ?? 0,
      skillPoints: p.skillPoints[slotIndex] ?? 0,
      stats: [p.str[slotIndex] ?? 1, p.agi[slotIndex] ?? 1, p.vit[slotIndex] ?? 1, p.int[slotIndex] ?? 1, p.dex[slotIndex] ?? 1, p.luk[slotIndex] ?? 1],
      equipIds: p.copyEquipIds(slotIndex),
      equipRarities: p.copyEquipRarities(slotIndex),
      hotbar: p.copyHotbar(slotIndex),
      spellLevels: p.copySpellLevels(slotIndex),
      invRarities: p.copyInvRarities(slotIndex),
      questStage: p.questStage[slotIndex] ?? 0,
      questProgress: p.questProgress[slotIndex] ?? 0,
      gold: p.gold[slotIndex] ?? 0,
      charCreated: p.charCreated[slotIndex] ?? 0,
      charClass: p.charClass[slotIndex] ?? 0,
      hairStyle: p.hairStyle[slotIndex] ?? 0,
      hairColor: p.hairColor[slotIndex] ?? 0,
      outfitPalette: p.outfitPalette[slotIndex] ?? 0,
      gender: p.gender[slotIndex] ?? 0,
      charName: p.charNames[slotIndex] ?? '',
      difficulty: p.difficulty[slotIndex] ?? 0,
    };
  }

  private cleanupParty(slotIndex: number): void {
    const affected = this.parties.removePlayer(slotIndex);
    for (let i = 0; i < affected.length; i++) {
      const s = affected[i]!;
      if (s !== slotIndex) {
        this.sender.sendPartySync(s, this.parties.buildSyncPacket(s, this.players));
      }
    }
  }

  private async flushSlot(slotIndex: number): Promise<void> {
    const rec = this.buildRecordForSlot(slotIndex);
    if (rec !== null) await this.persistence.flushSlotImmediate(slotIndex, rec.uid, rec);
  }

  private async flushAndReleaseSlot(slotIndex: number): Promise<void> {
    await this.flushSlot(slotIndex);
    this.duels.clearPlayer(slotIndex);
    this.cleanupParty(slotIndex);
    this.monsters.clearAggroForPlayer(slotIndex);
    this.players.releaseSlot(slotIndex);
    this.snapshots.clearSlotVisibility(slotIndex);
  }
}
