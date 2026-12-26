// made by alienGraphs | server/src/world/PartyManager.ts
import {
  MAP_ID,
  PARTY_SUBOP,
  SESSION_STATE,
  chebyshevDistance,
  type PartyMemberEntry,
  type S2CPartySyncPacket,
} from '@rpg/shared';
import type { PlayerPool } from './PlayerPool.js';

export const MAX_PARTIES = 64;
export const MAX_PARTY_MEMBERS = 4;
const PARTY_EXP_SHARE_RANGE = 20;

// ===== FIXED-CAPACITY PARTY MANAGER =====
export class PartyManager {
  private readonly partyActive: Uint8Array;
  private readonly partyPublicId: Uint32Array;
  private readonly partyLeaderSlot: Int16Array;
  private readonly partyMemberCount: Uint8Array;
  private readonly partyMembers: Int16Array;
  private readonly partyIndexBySlot: Int16Array;
  private readonly pendingInviteBySlot: Int16Array;
  private nextPartyId: number;

  constructor(capacity: number) {
    this.partyActive = new Uint8Array(MAX_PARTIES);
    this.partyPublicId = new Uint32Array(MAX_PARTIES);
    this.partyLeaderSlot = new Int16Array(MAX_PARTIES);
    this.partyMemberCount = new Uint8Array(MAX_PARTIES);
    this.partyMembers = new Int16Array(MAX_PARTIES * MAX_PARTY_MEMBERS);
    this.partyIndexBySlot = new Int16Array(capacity);
    this.pendingInviteBySlot = new Int16Array(capacity);
    this.nextPartyId = 1;

    this.partyLeaderSlot.fill(-1);
    this.partyMembers.fill(-1);
    this.partyIndexBySlot.fill(-1);
    this.pendingInviteBySlot.fill(-1);
  }

  // ===== PARTY OPS =====
  handleOp(
    subOp: number,
    callerSlot: number,
    targetEntityId: number,
    players: PlayerPool,
  ): number[] {
    if (subOp === PARTY_SUBOP.CREATE) {
      if ((this.partyIndexBySlot[callerSlot] ?? -1) >= 0) {
        return this.collectMembersForSlot(callerSlot);
      }
      const pIdx = this.allocateParty(callerSlot);
      return pIdx >= 0 ? [callerSlot] : [];
    }

    if (subOp === PARTY_SUBOP.INVITE) {
      const targetSlot = players.findSlotByEntityId(targetEntityId);
      if (targetSlot < 0 || targetSlot === callerSlot) return [];
      if ((this.partyIndexBySlot[targetSlot] ?? -1) >= 0) return [];
      let pIdx = this.partyIndexBySlot[callerSlot] ?? -1;
      const syncSlots: number[] = [];
      if (pIdx < 0) {
        pIdx = this.allocateParty(callerSlot);
        if (pIdx < 0) return [];
        syncSlots.push(callerSlot);
      }
      if ((this.partyMemberCount[pIdx] ?? 0) >= MAX_PARTY_MEMBERS) return syncSlots;
      this.pendingInviteBySlot[targetSlot] = pIdx;
      syncSlots.push(targetSlot);
      return syncSlots;
    }

    if (subOp === PARTY_SUBOP.ACCEPT) {
      const invitedIdx = this.pendingInviteBySlot[callerSlot] ?? -1;
      this.pendingInviteBySlot[callerSlot] = -1;
      if (invitedIdx < 0 || (this.partyActive[invitedIdx] ?? 0) === 0) return [];
      if ((this.partyIndexBySlot[callerSlot] ?? -1) >= 0) return [];
      const count = this.partyMemberCount[invitedIdx] ?? 0;
      if (count >= MAX_PARTY_MEMBERS) return [];
      this.partyMembers[invitedIdx * MAX_PARTY_MEMBERS + count] = callerSlot;
      this.partyMemberCount[invitedIdx] = count + 1;
      this.partyIndexBySlot[callerSlot] = invitedIdx;
      return this.collectPartyMembers(invitedIdx);
    }

    if (subOp === PARTY_SUBOP.LEAVE) {
      return this.removePlayer(callerSlot);
    }

    if (subOp === PARTY_SUBOP.KICK) {
      const pIdx = this.partyIndexBySlot[callerSlot] ?? -1;
      if (pIdx < 0 || (this.partyLeaderSlot[pIdx] ?? -1) !== callerSlot) return [];
      const targetSlot = players.findSlotByEntityId(targetEntityId);
      if (targetSlot < 0 || targetSlot === callerSlot) return [];
      if ((this.partyIndexBySlot[targetSlot] ?? -1) !== pIdx) return [];
      return this.removePlayer(targetSlot);
    }

    return [];
  }

  removePlayer(slot: number): number[] {
    this.pendingInviteBySlot[slot] = -1;
    const pIdx = this.partyIndexBySlot[slot] ?? -1;
    if (pIdx < 0) return [];
    const base = pIdx * MAX_PARTY_MEMBERS;
    const count = this.partyMemberCount[pIdx] ?? 0;
    let write = 0;
    const affected: number[] = [slot];
    for (let i = 0; i < count; i++) {
      const m = this.partyMembers[base + i] ?? -1;
      if (m === slot || m < 0) continue;
      this.partyMembers[base + write] = m;
      write += 1;
      affected.push(m);
    }
    for (let i = write; i < MAX_PARTY_MEMBERS; i++) {
      this.partyMembers[base + i] = -1;
    }
    this.partyIndexBySlot[slot] = -1;
    this.partyMemberCount[pIdx] = write;

    if (write === 0) {
      this.partyActive[pIdx] = 0;
      this.partyPublicId[pIdx] = 0;
      this.partyLeaderSlot[pIdx] = -1;
    } else if ((this.partyLeaderSlot[pIdx] ?? -1) === slot) {
      this.partyLeaderSlot[pIdx] = this.partyMembers[base] ?? -1;
    }
    return affected;
  }

  // ===== PERKS & EXP SHARE =====
  hasAuraBonus(slot: number, players: PlayerPool): boolean {
    const pIdx = this.partyIndexBySlot[slot] ?? -1;
    if (pIdx < 0) return false;
    const mapId = players.prog.mapId[slot] ?? MAP_ID.NEBULA_OUTPOST;
    const base = pIdx * MAX_PARTY_MEMBERS;
    const count = this.partyMemberCount[pIdx] ?? 0;
    let sameMap = 0;
    for (let i = 0; i < count; i++) {
      const m = this.partyMembers[base + i] ?? -1;
      if (
        m >= 0 &&
        (players.active[m] ?? 0) === 1 &&
        (players.state[m] ?? 0) === SESSION_STATE.ACTIVE &&
        (players.prog.mapId[m] ?? MAP_ID.NEBULA_OUTPOST) === mapId
      ) {
        sameMap += 1;
      }
    }
    return sameMap >= 2;
  }

  collectExpShareSlots(killerSlot: number, players: PlayerPool, outSlots: number[]): void {
    outSlots.length = 0;
    const pIdx = this.partyIndexBySlot[killerSlot] ?? -1;
    if (pIdx < 0) return;
    const mapId = players.prog.mapId[killerSlot] ?? MAP_ID.NEBULA_OUTPOST;
    const kx = players.tx[killerSlot] ?? 0;
    const ky = players.ty[killerSlot] ?? 0;
    const base = pIdx * MAX_PARTY_MEMBERS;
    const count = this.partyMemberCount[pIdx] ?? 0;
    for (let i = 0; i < count; i++) {
      const m = this.partyMembers[base + i] ?? -1;
      if (m < 0 || m === killerSlot) continue;
      if ((players.active[m] ?? 0) === 0 || (players.state[m] ?? 0) !== SESSION_STATE.ACTIVE) continue;
      if ((players.prog.mapId[m] ?? MAP_ID.NEBULA_OUTPOST) !== mapId) continue;
      if (chebyshevDistance(kx, ky, players.tx[m] ?? 0, players.ty[m] ?? 0) <= PARTY_EXP_SHARE_RANGE) {
        outSlots.push(m);
      }
    }
  }

  getPartyMembersForSlot(slot: number): number[] {
    return this.collectMembersForSlot(slot);
  }

  isInParty(slot: number): boolean {
    return (this.partyIndexBySlot[slot] ?? -1) >= 0;
  }

  buildSyncPacket(slot: number, players: PlayerPool): S2CPartySyncPacket {
    const pIdx = this.partyIndexBySlot[slot] ?? -1;
    if (pIdx < 0 || (this.partyActive[pIdx] ?? 0) === 0) {
      const invIdx = this.pendingInviteBySlot[slot] ?? -1;
      if (invIdx >= 0 && (this.partyActive[invIdx] ?? 0) === 1) {
        const invLeader = this.partyLeaderSlot[invIdx] ?? -1;
        return {
          partyId: this.partyPublicId[invIdx] ?? 0,
          leaderEntityId: invLeader >= 0 ? (players.entityId[invLeader] ?? 0) : 0,
          members: [],
        };
      }
      return { partyId: 0, leaderEntityId: 0, members: [] };
    }
    const leaderSlot = this.partyLeaderSlot[pIdx] ?? -1;
    const leaderEntityId = leaderSlot >= 0 ? (players.entityId[leaderSlot] ?? 0) : 0;
    const base = pIdx * MAX_PARTY_MEMBERS;
    const count = this.partyMemberCount[pIdx] ?? 0;
    const members: PartyMemberEntry[] = [];
    for (let i = 0; i < count; i++) {
      const m = this.partyMembers[base + i] ?? -1;
      if (m < 0 || (players.active[m] ?? 0) === 0) continue;
      members.push({
        entityId: players.entityId[m] ?? 0,
        classId: players.prog.charClass[m] ?? 0,
        level: Math.min(255, players.level[m] ?? 1),
        hp: players.hp[m] ?? 0,
        maxHp: players.maxHp[m] ?? 200,
        mapId: players.prog.mapId[m] ?? 0,
        name: players.prog.charNames[m] || 'Adventurer',
      });
    }
    return {
      partyId: this.partyPublicId[pIdx] ?? 0,
      leaderEntityId,
      members,
    };
  }

  private allocateParty(leaderSlot: number): number {
    for (let i = 0; i < MAX_PARTIES; i++) {
      if ((this.partyActive[i] ?? 0) === 0) {
        this.partyActive[i] = 1;
        this.partyPublicId[i] = this.nextPartyId++;
        this.partyLeaderSlot[i] = leaderSlot;
        this.partyMemberCount[i] = 1;
        const base = i * MAX_PARTY_MEMBERS;
        this.partyMembers[base] = leaderSlot;
        for (let k = 1; k < MAX_PARTY_MEMBERS; k++) this.partyMembers[base + k] = -1;
        this.partyIndexBySlot[leaderSlot] = i;
        return i;
      }
    }
    return -1;
  }

  private collectPartyMembers(pIdx: number): number[] {
    const out: number[] = [];
    const base = pIdx * MAX_PARTY_MEMBERS;
    const count = this.partyMemberCount[pIdx] ?? 0;
    for (let i = 0; i < count; i++) {
      const m = this.partyMembers[base + i] ?? -1;
      if (m >= 0) out.push(m);
    }
    return out;
  }

  private collectMembersForSlot(slot: number): number[] {
    const pIdx = this.partyIndexBySlot[slot] ?? -1;
    return pIdx < 0 ? [] : this.collectPartyMembers(pIdx);
  }
}
