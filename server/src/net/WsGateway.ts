import {
  AUTH_FLAG_BITS,
  C2S_OP,
  WS_CLOSE_CODE,
  decodeC2SAuth,
  decodeC2SGhostPark,
  decodeC2SMoveTarget,
  decodeC2SPickupDrop,
  decodeC2SPing,
  decodeC2SRenewAuth,
  decodeC2SRespawn,
  decodeC2SUseSkill,
  isRareItem,
  peekOpcode,
  type IGhostServerParkCoordinator,
  type IGhostServerSlotAccess,
  type SessionStateCode,
} from '@rpg/shared';
import type { ITokenVerifier } from '../auth/FirebaseTokenVerifier.js';
import type {
  FirestoreWriteCoalescer,
  PersistedCharacterRecord,
} from '../persistence/FirestoreWriteCoalescer.js';
import { CombatSystem, type CombatCallbacks } from '../world/CombatSystem.js';
import type { DropPool } from '../world/DropPool.js';
import type { MonsterPool } from '../world/MonsterPool.js';
import type { PlayerPool } from '../world/PlayerPool.js';
import type { SpatialHashGrid } from '../world/SpatialHashGrid.js';
import { PacketSender } from './PacketSender.js';
import type { Rfc6455Server, WsConnection } from './Rfc6455Server.js';
import { SessionRegistry } from './SessionRegistry.js';
import { SnapshotBroadcaster } from './SnapshotBroadcaster.js';
import { WsCombatHandler } from './WsCombatHandler.js';

const TX_SCRATCH_BYTES = 8192;

export interface WsGatewayOptions {
  wsServer: Rfc6455Server;
  tokenVerifier: ITokenVerifier;
  players: PlayerPool;
  monsters: MonsterPool;
  drops: DropPool;
  spatialGrid: SpatialHashGrid;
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
  private readonly persistence: FirestoreWriteCoalescer;
  private readonly ghostCoordinator: IGhostServerParkCoordinator;
  private readonly getCurrentTick: () => number;
  private readonly sessions: SessionRegistry;
  private readonly sender: PacketSender;
  private readonly snapshots: SnapshotBroadcaster;
  private readonly combatHandler: WsCombatHandler;
  private readonly slotAccess: IGhostServerSlotAccess;

  constructor(opts: WsGatewayOptions) {
    this.wsServer = opts.wsServer;
    this.tokenVerifier = opts.tokenVerifier;
    this.players = opts.players;
    this.monsters = opts.monsters;
    this.drops = opts.drops;
    this.persistence = opts.persistence;
    this.ghostCoordinator = opts.ghostCoordinator;
    this.getCurrentTick = opts.getCurrentTick;
    this.sessions = new SessionRegistry(opts.players.capacity);
    const txBuf = new Uint8Array(TX_SCRATCH_BYTES);
    this.sender = new PacketSender(opts.players, this.sessions, txBuf);
    this.snapshots = new SnapshotBroadcaster(
      opts.players,
      opts.monsters,
      opts.drops,
      opts.spatialGrid,
      this.sessions,
      txBuf,
    );

    const combat = new CombatSystem(opts.players, opts.monsters, opts.drops);
    const combatCallbacks: CombatCallbacks = {
      emitSkillResult: (casterSlot, status, slotId, skillId, casterId, targetId, tx, ty, readyAtTick) => {
        this.sender.sendSkillResult(casterSlot, status, slotId, skillId, casterId, targetId, tx, ty, readyAtTick);
      },
      emitCombatEvent: (srcId, dstId, skillId, hpDelta, newHp, flags) => {
        this.sender.broadcastCombatEvent(srcId, dstId, skillId, hpDelta, newHp, flags);
      },
      onRareDropSpawned: () => {},
      markPlayerDirty: (slotIndex) => {
        this.persistence.markDirty(slotIndex);
      },
    };
    this.combatHandler = new WsCombatHandler(opts.players, opts.monsters, combat, this.sender, combatCallbacks);

    this.slotAccess = {
      getSlotState: (slotIndex: number): SessionStateCode => this.players.getState(slotIndex),
      setSlotState: (slotIndex: number, state: SessionStateCode): void => {
        this.players.setState(slotIndex, state);
      },
      getLastCombatTick: (slotIndex: number): number => this.players.lastCombatTick[slotIndex] ?? 0,
      getSlotCoords: (slotIndex: number): { tx: number; ty: number } => ({
        tx: this.players.tx[slotIndex] ?? 0,
        ty: this.players.ty[slotIndex] ?? 0,
      }),
      setWakeGraceUntilTick: (slotIndex: number, graceUntilTick: number): void => {
        this.players.wakeGraceUntilTick[slotIndex] = graceUntilTick >>> 0;
      },
      flushSlotToFirestoreImmediate: async (slotIndex: number): Promise<void> => {
        await this.flushSlot(slotIndex);
      },
      sendParkDeferred: (slotIndex: number, serverTick: number, retryAfterTicks: number): void => {
        this.sender.sendParkDeferred(slotIndex, serverTick, retryAfterTicks);
      },
      sendParkAckAndClose4000: (slotIndex: number, serverTick: number, tx: number, ty: number): void => {
        const sock = this.sender.sendParkAck(slotIndex, serverTick, tx, ty);
        if (sock !== null && sock.isOpen()) {
          sock.close(WS_CLOSE_CODE.GHOST_IDLE_PARKED, 'GHOST_IDLE_PARKED');
        }
        this.monsters.clearAggroForPlayer(slotIndex);
        this.sessions.unbindSlot(slotIndex);
        this.players.releaseSlot(slotIndex);
        this.snapshots.clearSlotVisibility(slotIndex);
      },
    };

    this.wsServer.onConnection((conn) => this.handleConnection(conn));
  }

  getSessions(): SessionRegistry {
    return this.sessions;
  }

  stepActiveCasts(currentTick: number): void {
    this.combatHandler.stepActiveCasts(currentTick);
  }

  sendVitalsSyncForSlot(slotIndex: number): void {
    this.sender.sendVitalsSyncForSlot(slotIndex);
  }

  broadcastTickSnapshots(currentTick: number): void {
    this.snapshots.broadcastTickSnapshots(currentTick);
  }

  broadcastCombatEvent(
    srcId: number,
    dstId: number,
    skillId: number,
    hpDelta: number,
    newHp: number,
    flags: number,
  ): void {
    this.sender.broadcastCombatEvent(srcId, dstId, skillId, hpDelta, newHp, flags);
  }

  async drainAndShutdown(): Promise<number> {
    const flushed = await this.persistence.flushAllDirtyBatch((slotIndex) =>
      this.buildRecordForSlot(slotIndex),
    );
    this.wsServer.closeAll(WS_CLOSE_CODE.SERVER_DRAINING, 'SERVER_DRAINING');
    return flushed;
  }

  private handleConnection(conn: WsConnection): void {
    conn.onMessage((data) => {
      this.handleMessage(conn, data);
    });
    conn.onClose(() => {
      const slotIndex = this.sessions.getSlotBySocketId(conn.id);
      if (slotIndex < 0 || !this.sessions.unbindIfCurrentSocket(slotIndex, conn.id)) {
        return;
      }
      this.monsters.clearAggroForPlayer(slotIndex);
      if ((this.players.active[slotIndex] ?? 0) === 1) {
        void this.flushAndReleaseSlot(slotIndex);
      }
    });
  }

  private handleMessage(conn: WsConnection, data: Uint8Array): void {
    const opcode = peekOpcode(data);
    if (opcode === C2S_OP.AUTH) {
      const pkt = decodeC2SAuth(data);
      if (pkt === null) {
        conn.close(WS_CLOSE_CODE.AUTH_INVALID, 'BAD_AUTH_PACKET');
        return;
      }
      void this.handleAuth(conn, pkt.flags, pkt.idToken);
      return;
    }
    if (opcode === C2S_OP.RENEW_AUTH) {
      const pkt = decodeC2SRenewAuth(data);
      if (pkt === null) {
        conn.close(WS_CLOSE_CODE.AUTH_INVALID, 'BAD_RENEW_PACKET');
        return;
      }
      void this.handleRenewAuth(conn, pkt.handoverNonce, pkt.idToken);
      return;
    }

    const slotIndex = this.sessions.getSlotBySocketId(conn.id);
    if (slotIndex < 0 || (this.players.active[slotIndex] ?? 0) === 0) {
      conn.close(WS_CLOSE_CODE.AUTH_INVALID, 'UNAUTHENTICATED');
      return;
    }

    const tick = this.getCurrentTick();
    if (opcode === C2S_OP.PING) {
      const pkt = decodeC2SPing(data);
      if (pkt !== null) {
        this.sender.sendPong(conn, pkt.clientTimeLowMs, tick);
      }
      return;
    }
    if (opcode === C2S_OP.MOVE_TARGET) {
      const pkt = decodeC2SMoveTarget(data);
      if (pkt !== null) {
        this.players.setMoveTarget(slotIndex, pkt.tx, pkt.ty);
      }
      return;
    }
    if (opcode === C2S_OP.USE_SKILL) {
      const pkt = decodeC2SUseSkill(data);
      if (pkt !== null) {
        this.combatHandler.handleUseSkill(slotIndex, pkt.slotId, pkt.skillId, pkt.targetEntityId, pkt.tx, pkt.ty, tick);
      }
      return;
    }
    if (opcode === C2S_OP.RESPAWN) {
      if (decodeC2SRespawn(data) !== null) {
        this.combatHandler.handleRespawn(slotIndex, tick);
      }
      return;
    }
    if (opcode === C2S_OP.PICKUP_DROP) {
      const pkt = decodeC2SPickupDrop(data);
      if (pkt !== null) {
        const casterId = this.players.entityId[slotIndex] ?? 0;
        const result = this.drops.tryPickup(pkt.dropEntityId, casterId, tick);
        if (result.ok) {
          this.players.addInventoryItem(slotIndex, result.itemId, result.qty);
          this.persistence.markDirty(slotIndex);
          this.sender.sendInventorySync(slotIndex);
          if (isRareItem(result.itemId)) {
            void this.flushSlot(slotIndex);
          }
        }
      }
      return;
    }
    if (opcode === C2S_OP.GHOST_PARK) {
      const pkt = decodeC2SGhostPark(data);
      if (pkt !== null) {
        void this.ghostCoordinator.handleParkRequest(slotIndex, tick, this.slotAccess);
      }
    }
  }

  private async handleAuth(conn: WsConnection, flags: number, idToken: string): Promise<void> {
    const identity = await this.tokenVerifier.verifyIdToken(idToken);
    if (identity === null) {
      conn.close(WS_CLOSE_CODE.AUTH_INVALID, 'AUTH_INVALID');
      return;
    }

    const existingSlot = this.sessions.getSlotByUid(identity.uid);
    if (existingSlot >= 0) {
      const oldSocket = this.sessions.getSocketBySlot(existingSlot);
      await this.flushSlot(existingSlot);
      this.monsters.clearAggroForPlayer(existingSlot);
      this.sessions.unbindSlot(existingSlot);
      this.players.releaseSlot(existingSlot);
      this.snapshots.clearSlotVisibility(existingSlot);
      if (oldSocket !== null && oldSocket.isOpen()) {
        oldSocket.close(WS_CLOSE_CODE.DUPLICATE_SESSION, 'DUPLICATE_SESSION');
      }
    }

    const slotIndex = this.players.allocateSlot();
    if (slotIndex < 0) {
      conn.close(WS_CLOSE_CODE.CHANNEL_FULL, 'CHANNEL_FULL');
      return;
    }

    const loaded = await this.persistence.loadCharacter(identity.uid);
    this.players.tx[slotIndex] = loaded.tx;
    this.players.ty[slotIndex] = loaded.ty;
    this.players.targetTx[slotIndex] = loaded.tx;
    this.players.targetTy[slotIndex] = loaded.ty;
    this.players.hp[slotIndex] = loaded.hp;
    this.players.maxHp[slotIndex] = loaded.maxHp;
    this.players.sp[slotIndex] = loaded.sp;
    this.players.maxSp[slotIndex] = loaded.maxSp;
    this.players.level[slotIndex] = loaded.level;
    this.players.exp[slotIndex] = loaded.exp;
    this.players.applyLoadedInventory(slotIndex, loaded.invSlots);

    this.sessions.bind(slotIndex, identity.uid, conn);
    this.persistence.clearDirty(slotIndex);

    const tick = this.getCurrentTick();
    const isGhostWake = (flags & AUTH_FLAG_BITS.GHOST_WAKE) !== 0;
    const graceTicks = this.ghostCoordinator.applyWakeProtection(
      slotIndex,
      isGhostWake,
      tick,
      this.slotAccess,
    );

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

    this.snapshots.rebuildSpatialGrid(tick);
    this.snapshots.sendFullSnapshot(slotIndex, tick);
    this.sender.sendInventorySync(slotIndex);
    this.sender.sendVitalsSyncForSlot(slotIndex);
  }

  private async handleRenewAuth(
    conn: WsConnection,
    handoverNonce: number,
    idToken: string,
  ): Promise<void> {
    const identity = await this.tokenVerifier.verifyIdToken(idToken);
    if (identity === null) {
      conn.close(WS_CLOSE_CODE.AUTH_INVALID, 'AUTH_INVALID');
      return;
    }
    const slotIndex = this.sessions.getSlotByUid(identity.uid);
    if (slotIndex < 0 || (this.players.active[slotIndex] ?? 0) === 0) {
      conn.close(WS_CLOSE_CODE.AUTH_INVALID, 'NO_ACTIVE_SESSION');
      return;
    }
    const expectedNonce = this.players.handoverNonce[slotIndex] ?? 0;
    if (expectedNonce === 0 || (handoverNonce >>> 0) !== expectedNonce) {
      conn.close(WS_CLOSE_CODE.AUTH_INVALID, 'NONCE_MISMATCH');
      return;
    }

    const oldSocket = this.sessions.swapSocket(slotIndex, conn);
    const nextNonce = this.players.rotateNonce(slotIndex);
    this.sender.sendRenewAck(conn, this.getCurrentTick(), nextNonce);

    if (oldSocket !== null && oldSocket.isOpen()) {
      oldSocket.close(WS_CLOSE_CODE.RENEWAL_SUPERSEDED, 'RENEWAL_SUPERSEDED');
    }
  }

  private buildRecordForSlot(slotIndex: number): PersistedCharacterRecord | null {
    const uid = this.sessions.getUidBySlot(slotIndex);
    if (uid === null || (this.players.active[slotIndex] ?? 0) === 0) {
      return null;
    }
    return {
      uid,
      tx: this.players.tx[slotIndex] ?? 0,
      ty: this.players.ty[slotIndex] ?? 0,
      hp: this.players.hp[slotIndex] ?? 0,
      maxHp: this.players.maxHp[slotIndex] ?? 100,
      sp: this.players.sp[slotIndex] ?? 0,
      maxSp: this.players.maxSp[slotIndex] ?? 100,
      level: this.players.level[slotIndex] ?? 1,
      exp: this.players.exp[slotIndex] ?? 0,
      invSlots: this.players.copyInventoryPacked(slotIndex),
      updatedAtMs: Date.now(),
    };
  }

  private async flushSlot(slotIndex: number): Promise<void> {
    const rec = this.buildRecordForSlot(slotIndex);
    if (rec !== null) {
      await this.persistence.flushSlotImmediate(slotIndex, rec.uid, rec);
    }
  }

  private async flushAndReleaseSlot(slotIndex: number): Promise<void> {
    await this.flushSlot(slotIndex);
    this.monsters.clearAggroForPlayer(slotIndex);
    this.players.releaseSlot(slotIndex);
    this.snapshots.clearSlotVisibility(slotIndex);
  }
}
