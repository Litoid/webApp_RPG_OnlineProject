// made by alienGraphs | server/src/net/SnapshotBroadcaster.ts
import {
  MAP_ID,
  SESSION_STATE,
  encodeS2CSnapshotDelta,
  encodeS2CSnapshotFull,
  type EntityRecord,
} from '@rpg/shared';
import type { DropPool } from '../world/DropPool.js';
import type { MonsterPool } from '../world/MonsterPool.js';
import type { PlayerPool } from '../world/PlayerPool.js';
import type { SpatialHashGrid } from '../world/SpatialHashGrid.js';
import type { WorldZoneManager } from '../world/WorldZoneManager.js';
import type { SessionRegistry } from './SessionRegistry.js';

const HANDLE_KIND_PLAYER = 1;
const HANDLE_KIND_MONSTER = 2;
const HANDLE_KIND_DROP = 3;
const HANDLE_KIND_SHIFT = 16;
const HANDLE_INDEX_MASK = 0xffff;
const MAX_AOI_RESULTS = 256;

function packRecordSig(rec: Readonly<EntityRecord>): number {
  let h = 2166136261 >>> 0;
  h = Math.imul(h ^ (rec.tx & 0xff), 16777619) >>> 0;
  h = Math.imul(h ^ (rec.ty & 0xff), 16777619) >>> 0;
  h = Math.imul(h ^ (rec.facingAndFlags & 0xff), 16777619) >>> 0;
  h = Math.imul(h ^ (rec.animState & 0xff), 16777619) >>> 0;
  h = Math.imul(h ^ (rec.hpOrQty & 0xffff), 16777619) >>> 0;
  h = Math.imul(h ^ (rec.maxHpOrLockTicks & 0xffff), 16777619) >>> 0;
  h = Math.imul(h ^ (rec.archetypeOrItemId & 0xff), 16777619) >>> 0;
  return h;
}

export class SnapshotBroadcaster {
  private readonly players: PlayerPool;
  private readonly monsters: MonsterPool;
  private readonly drops: DropPool;
  private readonly spatialGrid: SpatialHashGrid;
  private readonly zones: WorldZoneManager;
  private readonly sessions: SessionRegistry;
  private readonly txBuf: Uint8Array;
  private readonly queryHandles: Int32Array;
  private readonly slotVisiblePrev: Uint16Array[];
  private readonly slotSigPrev: Uint32Array[];
  private readonly slotVisiblePrevCount: Uint16Array;
  private readonly slotVisibleNext: Uint16Array;
  private readonly recordPool: EntityRecord[];
  private readonly allScratch: EntityRecord[];
  private readonly upsertScratch: EntityRecord[];
  private readonly removeScratch: number[];

  constructor(
    players: PlayerPool,
    monsters: MonsterPool,
    drops: DropPool,
    spatialGrid: SpatialHashGrid,
    zones: WorldZoneManager,
    sessions: SessionRegistry,
    txBuf: Uint8Array,
  ) {
    this.players = players;
    this.monsters = monsters;
    this.drops = drops;
    this.spatialGrid = spatialGrid;
    this.zones = zones;
    this.sessions = sessions;
    this.txBuf = txBuf;
    this.queryHandles = new Int32Array(MAX_AOI_RESULTS);
    this.slotVisiblePrev = new Array<Uint16Array>(players.capacity);
    this.slotSigPrev = new Array<Uint32Array>(players.capacity);
    this.slotVisiblePrevCount = new Uint16Array(players.capacity);
    this.slotVisibleNext = new Uint16Array(MAX_AOI_RESULTS);
    this.recordPool = new Array<EntityRecord>(MAX_AOI_RESULTS);
    this.allScratch = [];
    this.upsertScratch = [];
    this.removeScratch = [];

    for (let i = 0; i < players.capacity; i++) {
      this.slotVisiblePrev[i] = new Uint16Array(MAX_AOI_RESULTS);
      this.slotSigPrev[i] = new Uint32Array(MAX_AOI_RESULTS);
    }
    for (let i = 0; i < MAX_AOI_RESULTS; i++) {
      this.recordPool[i] = {
        entityId: 0,
        kind: 0,
        archetypeOrItemId: 0,
        tx: 0,
        ty: 0,
        facingAndFlags: 0,
        animState: 0,
        hpOrQty: 0,
        maxHpOrLockTicks: 0,
      };
    }
  }

  clearSlotVisibility(slotIndex: number): void {
    this.slotVisiblePrevCount[slotIndex] = 0;
  }

  rebuildSpatialGrid(currentTick: number = 0): void {
    this.spatialGrid.clear();
    for (let i = 0; i < this.players.capacity; i++) {
      if ((this.players.active[i] ?? 0) === 1 && (this.players.state[i] ?? 0) === SESSION_STATE.ACTIVE) {
        this.spatialGrid.insert(
          (HANDLE_KIND_PLAYER << HANDLE_KIND_SHIFT) | i,
          this.players.tx[i] ?? 0,
          this.players.ty[i] ?? 0,
        );
      }
    }
    for (let i = 0; i < this.monsters.capacity; i++) {
      if ((this.monsters.active[i] ?? 0) === 0) continue;
      const isAlive = (this.monsters.alive[i] ?? 0) === 1;
      const animUntil = this.monsters.deathAnimUntilTick[i] ?? 0;
      if (isAlive || (animUntil > 0 && currentTick < animUntil)) {
        this.spatialGrid.insert(
          (HANDLE_KIND_MONSTER << HANDLE_KIND_SHIFT) | i,
          this.monsters.tx[i] ?? 0,
          this.monsters.ty[i] ?? 0,
        );
      }
    }
    for (let i = 0; i < this.drops.capacity; i++) {
      if ((this.drops.active[i] ?? 0) === 1) {
        this.spatialGrid.insert(
          (HANDLE_KIND_DROP << HANDLE_KIND_SHIFT) | i,
          this.drops.tx[i] ?? 0,
          this.drops.ty[i] ?? 0,
        );
      }
    }
  }

  sendFullSnapshot(slotIndex: number, tick: number): void {
    const sock = this.sessions.getSocketBySlot(slotIndex);
    if (sock === null || !sock.isOpen()) return;
    const viewerId = this.players.entityId[slotIndex] ?? 0;
    const count = this.queryAndFillRecords(slotIndex, viewerId, tick);
    const prevIds = this.slotVisiblePrev[slotIndex];
    const prevSigs = this.slotSigPrev[slotIndex];
    if (prevIds !== undefined && prevSigs !== undefined) {
      for (let i = 0; i < count; i++) {
        prevIds[i] = this.slotVisibleNext[i] ?? 0;
        const rec = this.allScratch[i];
        prevSigs[i] = rec !== undefined ? packRecordSig(rec) : 0;
      }
    }
    this.slotVisiblePrevCount[slotIndex] = count;
    const len = encodeS2CSnapshotFull(this.txBuf, tick, this.allScratch, this.allScratch.length);
    sock.sendBinary(this.txBuf.subarray(0, len));
  }

  broadcastTickSnapshots(currentTick: number): void {
    this.rebuildSpatialGrid(currentTick);
    const isKeepaliveTick = currentTick % 10 === 0;
    for (let slot = 0; slot < this.players.capacity; slot++) {
      if ((this.players.active[slot] ?? 0) === 0 || (this.players.state[slot] ?? 0) !== SESSION_STATE.ACTIVE) {
        continue;
      }
      const sock = this.sessions.getSocketBySlot(slot);
      if (sock === null || !sock.isOpen()) continue;
      const viewerId = this.players.entityId[slot] ?? 0;
      const count = this.queryAndFillRecords(slot, viewerId, currentTick);
      const prevIds = this.slotVisiblePrev[slot];
      const prevSigs = this.slotSigPrev[slot];
      const prevCount = this.slotVisiblePrevCount[slot] ?? 0;
      this.upsertScratch.length = 0;
      this.removeScratch.length = 0;

      if (prevIds !== undefined && prevSigs !== undefined) {
        for (let p = 0; p < prevCount; p++) {
          const id = prevIds[p] ?? 0;
          let stillVisible = false;
          for (let n = 0; n < count; n++) {
            if ((this.slotVisibleNext[n] ?? 0) === id) {
              stillVisible = true;
              break;
            }
          }
          if (!stillVisible) this.removeScratch.push(id);
        }
        for (let n = 0; n < count; n++) {
          const rec = this.allScratch[n];
          if (rec === undefined) continue;
          const sig = packRecordSig(rec);
          let unchanged = false;
          for (let p = 0; p < prevCount; p++) {
            if ((prevIds[p] ?? 0) === rec.entityId) {
              unchanged = (prevSigs[p] ?? 0) === sig;
              break;
            }
          }
          if (!unchanged) {
            this.upsertScratch.push(rec);
          }
        }
        for (let n = 0; n < count; n++) {
          prevIds[n] = this.slotVisibleNext[n] ?? 0;
          const rec = this.allScratch[n];
          prevSigs[n] = rec !== undefined ? packRecordSig(rec) : 0;
        }
      } else {
        for (let n = 0; n < count; n++) {
          const rec = this.allScratch[n];
          if (rec !== undefined) this.upsertScratch.push(rec);
        }
      }
      this.slotVisiblePrevCount[slot] = count;

      if (this.upsertScratch.length === 0 && this.removeScratch.length === 0 && !isKeepaliveTick) {
        continue;
      }
      const len = encodeS2CSnapshotDelta(
        this.txBuf,
        currentTick,
        this.upsertScratch,
        this.removeScratch,
        this.upsertScratch.length,
        this.removeScratch.length,
      );
      sock.sendBinary(this.txBuf.subarray(0, len));
    }
  }

  private queryAndFillRecords(slotIndex: number, viewerId: number, currentTick: number): number {
    const viewerMap = this.players.prog.mapId[slotIndex] ?? MAP_ID.NEBULA_OUTPOST;
    const count = this.spatialGrid.query3x3(
      this.players.tx[slotIndex] ?? 0,
      this.players.ty[slotIndex] ?? 0,
      this.queryHandles,
    );
    this.allScratch.length = 0;
    let writeIdx = 0;
    let viewerIncluded = false;
    for (let i = 0; i < count; i++) {
      const handle = this.queryHandles[i] ?? 0;
      const kind = handle >>> HANDLE_KIND_SHIFT;
      const idx = handle & HANDLE_INDEX_MASK;
      const rec = this.recordPool[writeIdx];
      if (rec === undefined) break;
      if (kind === HANDLE_KIND_PLAYER) {
        if ((this.players.prog.mapId[idx] ?? MAP_ID.NEBULA_OUTPOST) !== viewerMap) continue;
        this.players.fillEntityRecord(idx, currentTick, rec);
        if (idx === slotIndex) viewerIncluded = true;
      } else if (kind === HANDLE_KIND_MONSTER) {
        if ((this.monsters.mapId[idx] ?? MAP_ID.NEBULA_OUTPOST) !== viewerMap) continue;
        this.monsters.fillEntityRecord(idx, rec);
      } else {
        if ((this.drops.mapId[idx] ?? MAP_ID.NEBULA_OUTPOST) !== viewerMap) continue;
        this.drops.fillEntityRecord(idx, viewerId, currentTick, rec);
      }
      this.slotVisibleNext[writeIdx] = rec.entityId;
      this.allScratch.push(rec);
      writeIdx += 1;
    }
    if (
      !viewerIncluded &&
      (this.players.active[slotIndex] ?? 0) === 1 &&
      (this.players.state[slotIndex] ?? 0) === SESSION_STATE.ACTIVE
    ) {
      const targetIdx = writeIdx < MAX_AOI_RESULTS ? writeIdx : MAX_AOI_RESULTS - 1;
      const rec = this.recordPool[targetIdx];
      if (rec !== undefined) {
        this.players.fillEntityRecord(slotIndex, currentTick, rec);
        this.slotVisibleNext[targetIdx] = rec.entityId;
        if (targetIdx === writeIdx) {
          this.allScratch.push(rec);
          writeIdx += 1;
        } else {
          this.allScratch[targetIdx] = rec;
        }
      }
    }
    return this.zones.fillZoneEntities(viewerMap, this.recordPool, this.allScratch, this.slotVisibleNext, writeIdx, currentTick);
  }
}
