// made by alienGraphs | server/src/net/WorldRuntime.ts
import http from 'node:http';
import type { IGhostServerParkCoordinator } from '@rpg/shared';
import { FirebaseTokenVerifier } from '../auth/FirebaseTokenVerifier.js';
import { loadServerConfig, type ServerConfig } from '../config/ServerConfig.js';
import { createDefaultPersistenceStore } from '../persistence/FirestoreRestStore.js';
import {
  FirestoreWriteCoalescer,
  type ICharacterPersistenceStore,
} from '../persistence/FirestoreWriteCoalescer.js';
import { DropPool } from '../world/DropPool.js';
import { DungeonController } from '../world/DungeonController.js';
import { MonsterPool } from '../world/MonsterPool.js';
import { PartyManager } from '../world/PartyManager.js';
import { PlayerPool } from '../world/PlayerPool.js';
import { SpatialHashGrid } from '../world/SpatialHashGrid.js';
import { TickLoop } from '../world/TickLoop.js';
import { WorldZoneManager } from '../world/WorldZoneManager.js';
import { Rfc6455Server } from './Rfc6455Server.js';
import { StaticFileHandler } from './StaticFileHandler.js';
import { WsGateway } from './WsGateway.js';

export interface WorldRuntime {
  readonly config: ServerConfig;
  readonly httpServer: http.Server;
  readonly wsServer: Rfc6455Server;
  readonly gateway: WsGateway;
  readonly players: PlayerPool;
  readonly monsters: MonsterPool;
  readonly drops: DropPool;
  readonly spatialGrid: SpatialHashGrid;
  readonly zones: WorldZoneManager;
  readonly dungeon: DungeonController;
  readonly parties: PartyManager;
  readonly persistence: FirestoreWriteCoalescer;
  readonly tickLoop: TickLoop;
  start(): Promise<number>;
  shutdown(): Promise<void>;
}

export function createWorldRuntime(
  ghostCoordinator: IGhostServerParkCoordinator,
  overrides?: {
    config?: Partial<ServerConfig>;
    persistenceStore?: ICharacterPersistenceStore;
  },
): WorldRuntime {
  const baseConfig = loadServerConfig();
  const config: ServerConfig = {
    ...baseConfig,
    ...overrides?.config,
  };

  const staticHandler = new StaticFileHandler(config.clientDistDir);
  const httpServer = http.createServer((req, res) => {
    staticHandler.handleRequest(req, res);
  });
  const wsServer = new Rfc6455Server(config.wsMaxPayload, config.wsPath);
  wsServer.attach(httpServer);

  const players = new PlayerPool(config.maxActivePlayers);
  const monsters = new MonsterPool();
  const drops = new DropPool();
  const spatialGrid = new SpatialHashGrid();
  const zones = new WorldZoneManager();
  const dungeon = new DungeonController(monsters);
  const parties = new PartyManager(config.maxActivePlayers);
  const persistence = new FirestoreWriteCoalescer(
    overrides?.persistenceStore ?? createDefaultPersistenceStore(),
    config.maxActivePlayers,
  );
  const tokenVerifier = new FirebaseTokenVerifier(config.allowMockAuth);

  let gatewayRef: WsGateway | null = null;
  const tickLoop = new TickLoop((tickNumber) => {
    players.stepMovementAndRegen(
      tickNumber,
      (slot) => persistence.markDirty(slot),
      (slot) => gatewayRef?.sendVitalsSyncForSlot(slot),
      (slot) => monsters.clearAggroForPlayer(slot),
      (mapId, tx, ty) => dungeon.isBlocked(mapId, tx, ty),
      monsters,
      dungeon.getUnlockedDoorMask(),
    );
    gatewayRef?.stepPortals(tickNumber);
    gatewayRef?.stepActiveCasts(tickNumber);
    monsters.stepMonsters(
      tickNumber,
      players,
      (srcId, dstId, hpDelta, newHp, flags) => {
        gatewayRef?.broadcastCombatEvent(srcId, dstId, 0, hpDelta, newHp, flags);
        const dstSlot = players.findSlotByEntityId(dstId);
        if (dstSlot >= 0) {
          gatewayRef?.sendVitalsSyncForSlot(dstSlot);
        }
      },
      (mapId, shape, color, srcTx, srcTy, dstTx, dstTy, radius, durationTicks, casterId) => {
        gatewayRef?.broadcastTelegraph(mapId, shape, color, srcTx, srcTy, dstTx, dstTy, radius, durationTicks, casterId);
      },
    );
    drops.stepDrops(tickNumber);
    gatewayRef?.broadcastTickSnapshots(tickNumber);
  });

  const gateway = new WsGateway({
    wsServer,
    tokenVerifier,
    players,
    monsters,
    drops,
    spatialGrid,
    zones,
    dungeon,
    parties,
    persistence,
    ghostCoordinator,
    getCurrentTick: () => tickLoop.getCurrentTick(),
  });
  gatewayRef = gateway;

  return {
    config,
    httpServer,
    wsServer,
    gateway,
    players,
    monsters,
    drops,
    spatialGrid,
    zones,
    dungeon,
    parties,
    persistence,
    tickLoop,
    start(): Promise<number> {
      return new Promise((resolve) => {
        httpServer.listen(config.port, config.host, () => {
          tickLoop.start();
          const addr = httpServer.address();
          const actualPort = typeof addr === 'object' && addr !== null ? addr.port : config.port;
          resolve(actualPort);
        });
      });
    },
    async shutdown(): Promise<void> {
      tickLoop.stop();
      await gateway.drainAndShutdown();
      await new Promise<void>((resolve) => {
        httpServer.close(() => resolve());
      });
    },
  };
}
