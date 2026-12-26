// made by alienGraphs | client/src/render/RenderStoreView.ts
import type { ClientEntity, WorldStateStore } from '../net/WorldStateStore.js';

// ===== PHASE 3 TELEGRAPH & SOCIAL TYPES =====
export interface RenderTelegraph {
  shape: number;
  color: number;
  srcTx: number;
  srcTy: number;
  dstTx: number;
  dstTy: number;
  radius: number;
  startMs: number;
  durationMs: number;
  casterId: number;
}

export interface RenderSocialBubble {
  name?: string;
  text?: string;
  textUntilMs?: number;
  emoteId?: number;
  emoteUntilMs?: number;
}

export interface RenderDashTrailPoint {
  wx: number;
  wy: number;
  startedAtMs: number;
  durationMs?: number;
  mirrorX?: boolean;
}

// ===== STRUCTURAL STORE VIEW =====
export type RenderStoreView = WorldStateStore & {
  readonly currentMapId?: number;
  readonly selfHp?: number;
  readonly selfMaxHp?: number;
  readonly selfLevel?: number;
  readonly playerDead?: boolean;
  readonly equipIds?: Uint16Array;
  readonly telegraphs?: readonly RenderTelegraph[];
  readonly socialBubbles?: Map<number, RenderSocialBubble>;
  readonly aimTx?: number;
  readonly aimTy?: number;
  readonly aimSpellId?: number;
  readonly openedChests?: Set<number>;
  readonly activeCastSpellName?: string;
  readonly charClass?: number;
  readonly gender?: number;
  readonly hairStyle?: number;
  readonly hairColor?: number;
  readonly outfitPalette?: number;
  readonly unlockedDoorsMask?: number;
  readonly difficulty?: number;
  readonly partyMembers?: readonly { readonly entityId: number }[];
  readonly autoAttackTargetId?: number;
  readonly duelOpponentId?: number;
  readonly skillAimDragActive?: boolean;
  readonly dashTrail?: readonly RenderDashTrailPoint[];
};

// ===== STORE ACCESSORS =====
export function getStoreMapId(store: RenderStoreView): number {
  return typeof store.currentMapId === 'number' ? store.currentMapId : 0;
}

export function getStoreEquipWeaponId(store: RenderStoreView): number {
  return store.equipIds ? (store.equipIds[0] ?? 0) : 0;
}

export function getStoreEquipHeadgearId(store: RenderStoreView): number {
  return store.equipIds ? (store.equipIds[2] ?? 0) : 0;
}

export function isChestOpened(store: RenderStoreView, chestId: number): boolean {
  return store.openedChests ? store.openedChests.has(chestId) : false;
}

export function getSelfWorldPos(store: RenderStoreView): { x: number; y: number } {
  const ent: ClientEntity | undefined = store.getEntityById(store.selfId);
  return {
    x: ent ? ent.renderX : store.selfTx,
    y: ent ? ent.renderY : store.selfTy,
  };
}
