// made by alienGraphs | client/src/Phase3Wiring.ts
import {
  COMBAT_EVENT_FLAG_BITS,
  ENTITY_KIND,
  ITEM_CATALOG,
  MAP_ID,
  NPC_KIND,
  QUEUED_ACTION_KIND,
  SKILL_TARGET_MODE,
  TELEGRAPH_SHAPE,
  chebyshevDistance,
  clampTile,
  getSpellById,
  isRangedWeaponItem,
  type QueuedPlayerAction,
  type S2CCombatEventPacket,
  type SkillId,
  type SkillSlotId,
} from '@rpg/shared';
import type { SoundEngine } from './audio/SoundEngine.js';
import type { WorldStateStore } from './net/WorldStateStore.js';
import type { WsTransport } from './net/WsTransport.js';
import type { AssetManifest } from './render/AssetManifest.js';
import type { IsometricScene, SceneTapEvent } from './render/IsometricScene.js';
import { isVaultWallTile } from './render/TwilightMaps.js';
import type { HudController, SparkArtProvider } from './ui/HudController.js';

export const KAFRA_FALLBACK_ENTITY_ID = 2002;
const DOUBLE_TAP_MS = 400;
const AUTO_ATTACK_INTERVAL_MS = 450;

let lastEnemyTapId = 0;
let lastEnemyTapMs = 0;
let lastAutoAttackMs = 0;

export interface Phase3ActionContext {
  store: WorldStateStore;
  scene: IsometricScene;
  sound: SoundEngine;
  transport: () => WsTransport | null;
  hud: () => HudController | null;
  submitPlayerAction: (action: Readonly<QueuedPlayerAction>) => void;
  syncZoneAudio: () => void;
  onStylistInteract?: () => void;
}

// ===== ART PROVIDER & ITEM ICONS =====
export function buildArtProvider(assets: AssetManifest): SparkArtProvider {
  return {
    getPortraitUrl: (mood, classId, gender) => assets.getPortraitUrl(mood, classId, gender),
    getSpellIconUrl: (spellId) => assets.getSpellIconUrl(spellId),
    getItemIconUrl: (itemId) => assets.getItemIconUrl(itemId),
  };
}

export function buildAllItemIcons(assets: AssetManifest): Record<number, string> {
  const icons: Record<number, string> = {};
  for (let i = 0; i < ITEM_CATALOG.length; i++) {
    const def = ITEM_CATALOG[i];
    if (!def) continue;
    const url = assets.getItemIconUrl(def.id);
    if (url.length > 0) icons[def.id] = url;
    else {
      const sprite = assets.getDropSprite(def.id);
      if (sprite instanceof HTMLCanvasElement) icons[def.id] = sprite.toDataURL();
    }
  }
  return icons;
}

// ===== TARGETING, FREE MOVEMENT & DIRECTIONAL DASH =====
export function findNearestMonster(store: WorldStateStore): { id: number; tx: number; ty: number; dist: number } {
  let bestId = 0;
  let bestDist = Infinity;
  let tx = store.selfTx;
  let ty = store.selfTy;
  for (let i = 0; i < store.entities.length; i++) {
    const ent = store.entities[i];
    if (!ent || !ent.active || ent.kind !== ENTITY_KIND.MONSTER) continue;
    const d = chebyshevDistance(store.selfTx, store.selfTy, ent.tx, ent.ty);
    if (d < bestDist) { bestDist = d; bestId = ent.entityId; tx = ent.tx; ty = ent.ty; }
  }
  return { id: bestId, tx, ty, dist: bestDist };
}

export function findKafraEntityId(store: WorldStateStore): number {
  for (let i = 0; i < store.entities.length; i++) {
    const ent = store.entities[i];
    if (ent && ent.active && ent.kind === ENTITY_KIND.NPC && ent.archetypeOrItemId === NPC_KIND.KAFRA_WARP) {
      return ent.entityId;
    }
  }
  return KAFRA_FALLBACK_ENTITY_ID;
}

export function computeWasdTargetTile(store: WorldStateStore, dx: number, dy: number): { tx: number; ty: number } | null {
  const len = Math.hypot(dx, dy);
  if (len < 0.08) return null;
  const nx = dx / len;
  const ny = dy / len;
  store.lastMoveDx = nx;
  store.lastMoveDy = ny;
  // Moving freely immediately cancels auto-attack lock
  store.autoAttackTargetId = 0;
  const tx = clampTile(Math.round(store.selfTx + nx * 3));
  const ty = clampTile(Math.round(store.selfTy + ny * 3));
  if (tx === store.selfTx && ty === store.selfTy) return null;
  if (store.currentMapId === MAP_ID.VOID_VAULT && isVaultWallTile(tx, ty, store.unlockedDoorsMask)) {
    const altX = clampTile(Math.round(store.selfTx + nx * 1.5));
    const altY = clampTile(Math.round(store.selfTy + ny * 1.5));
    if (altX === store.selfTx && altY === store.selfTy) return null;
    if (isVaultWallTile(altX, altY, store.unlockedDoorsMask)) return null;
    return { tx: altX, ty: altY };
  }
  return { tx, ty };
}

export function triggerDirectionalDash(ctx: Phase3ActionContext): void {
  const { store, scene, sound } = ctx;
  if (store.playerDead) return;
  let tx: number;
  let ty: number;
  if (store.aimSpellId > 0 && store.aimTx >= 0 && store.aimTy >= 0) {
    tx = clampTile(Math.round(store.aimTx));
    ty = clampTile(Math.round(store.aimTy));
  } else {
    const len = Math.hypot(store.lastMoveDx, store.lastMoveDy);
    const nx = len > 0.05 ? store.lastMoveDx / len : 0;
    const ny = len > 0.05 ? store.lastMoveDy / len : 1;
    tx = clampTile(Math.round(store.selfTx + nx * 5));
    ty = clampTile(Math.round(store.selfTy + ny * 5));
  }
  store.autoAttackTargetId = 0;
  ctx.transport()?.sendWarpDash(tx, ty);
  scene.vfx.spawnMoveRipple(tx, ty, performance.now());
  sound.playWarpDash();
}

export function stepAutoAttack(ctx: Phase3ActionContext, nowMs: number): void {
  const { store, scene, sound } = ctx;
  const targetId = store.autoAttackTargetId;
  if (targetId <= 0 || store.playerDead) return;
  const ent = store.getEntityById(targetId);
  if (!ent || !ent.active || ent.hpOrQty <= 0) {
    store.autoAttackTargetId = 0;
    return;
  }
  if (nowMs - lastAutoAttackMs < AUTO_ATTACK_INTERVAL_MS) return;
  const dist = chebyshevDistance(store.selfTx, store.selfTy, ent.tx, ent.ty);
  const ranged = isRangedWeaponItem(store.equipIds[0] ?? 0);
  const maxRange = ranged ? (store.charClass === 2 ? 10 : 8) : 2;
  lastAutoAttackMs = nowMs;
  if (dist <= maxRange) {
    ctx.transport()?.sendBasicAttack(ent.entityId);
    if (ranged) {
      sound.playLaserBolt();
      scene.vfx.spawnProjectile(store.selfTx, store.selfTy, ent.renderX, ent.renderY, '#6ef0ff', nowMs);
    } else {
      sound.playMeleeSlash();
    }
    store.lastAttackAtMs = nowMs;
  } else {
    ctx.submitPlayerAction({
      kind: QUEUED_ACTION_KIND.MOVE, tx: ent.tx, ty: ent.ty,
      slotId: 0, skillId: 1, targetEntityId: 0,
    });
  }
}

// ===== 2-TAP & HOLD-DRAG SPELL AIMING =====
export function fireSpellAt(
  ctx: Phase3ActionContext,
  hotbarSlot: number,
  spellId: number,
  targetEntityId: number,
  tx: number,
  ty: number,
): void {
  const clampedSlot = Math.max(0, Math.min(3, hotbarSlot)) as SkillSlotId;
  ctx.submitPlayerAction({
    kind: QUEUED_ACTION_KIND.SKILL,
    tx: clampTile(Math.round(tx)),
    ty: clampTile(Math.round(ty)),
    slotId: clampedSlot,
    skillId: spellId as SkillId,
    targetEntityId,
  });
}

export function triggerSpellSlot(
  ctx: Phase3ActionContext,
  hotbarSlot: number,
  spellId: number,
  _fromDirectTap: boolean,
): void {
  const { store } = ctx;
  if (store.playerDead || spellId <= 0) return;
  const spec = getSpellById(spellId);
  if (!spec) return;

  const isSelf = spec.shape === TELEGRAPH_SHAPE.SELF || spec.targetMode === SKILL_TARGET_MODE.SELF;
  if (isSelf) {
    store.aimSpellId = 0;
    fireSpellAt(ctx, hotbarSlot, spellId, store.selfId, store.selfTx, store.selfTy);
    return;
  }

  const nearest = findNearestMonster(store);
  // Tap 2 on the same spell casts immediately at previewed location
  if (store.aimSpellId === spellId) {
    const tx = store.aimTx >= 0 ? store.aimTx : (nearest.id ? nearest.tx : store.selfTx);
    const ty = store.aimTy >= 0 ? store.aimTy : (nearest.id ? nearest.ty : store.selfTy);
    store.aimSpellId = 0;
    fireSpellAt(ctx, hotbarSlot, spellId, nearest.id, tx, ty);
    return;
  }

  // Tap 1 enters aiming mode with live ground telegraph preview
  store.aimSpellId = spellId;
  if (nearest.id !== 0) {
    store.aimTx = nearest.tx;
    store.aimTy = nearest.ty;
  } else if (store.aimTx < 0) {
    store.aimTx = clampTile(Math.round(store.selfTx + store.lastMoveDx * 3));
    store.aimTy = clampTile(Math.round(store.selfTy + store.lastMoveDy * 3));
  }
  ctx.hud()?.showToast(`${spec.name}: tap again or ground to cast`, 1400);
}

// ===== CANVAS TAP / SINGLE-TAP ATTACK / DOUBLE-TAP AUTO-ATTACK =====
export function handleCanvasTap(ctx: Phase3ActionContext, ev: SceneTapEvent): void {
  const { store, scene, sound } = ctx;
  const transport = ctx.transport();
  const hud = ctx.hud();
  if (store.playerDead) return;

  if (store.aimSpellId > 0) {
    const spellId = store.aimSpellId;
    store.aimSpellId = 0;
    let slotIdx = 0;
    for (let i = 0; i < store.hotbarSpells.length; i++) {
      if (store.hotbarSpells[i] === spellId) { slotIdx = i; break; }
    }
    const targetId = ev.entity && ev.entity.kind === ENTITY_KIND.MONSTER ? ev.entity.entityId : 0;
    fireSpellAt(ctx, slotIdx, spellId, targetId, ev.tile.tx, ev.tile.ty);
    return;
  }

  if (ev.entity) {
    const dist = chebyshevDistance(store.selfTx, store.selfTy, ev.entity.tx, ev.entity.ty);
    if (ev.entity.kind === ENTITY_KIND.GROUND_DROP) {
      store.autoAttackTargetId = 0;
      ctx.submitPlayerAction({
        kind: QUEUED_ACTION_KIND.PICKUP, tx: ev.entity.tx, ty: ev.entity.ty,
        slotId: 0, skillId: 1, targetEntityId: ev.entity.entityId,
      });
      return;
    }
    if (ev.entity.kind === ENTITY_KIND.PLAYER && ev.entity.entityId !== store.selfId) {
      store.selectedTargetId = ev.entity.entityId;
      hud?.showToast('Player targeted (Hold for actions)', 1600);
      return;
    }
    if (ev.entity.kind === ENTITY_KIND.NPC) {
      store.autoAttackTargetId = 0;
      if (ev.entity.archetypeOrItemId === NPC_KIND.KAFRA_WARP) { sound.playNpcChime(); hud?.openWarpModal(); }
      else if (ev.entity.archetypeOrItemId === NPC_KIND.STYLIST) { sound.playNpcChime(); ctx.onStylistInteract?.(); }
      else if (ev.entity.archetypeOrItemId === NPC_KIND.HEALER) {
        transport?.sendInteract(ev.entity.entityId, 0);
        sound.playNpcChime();
        hud?.showToast('Medic Aria restored HP & MP!');
      }
      return;
    }
    if (ev.entity.kind === ENTITY_KIND.PORTAL || ev.entity.kind === ENTITY_KIND.CHEST) {
      store.autoAttackTargetId = 0;
      if (dist <= 3) transport?.sendInteract(ev.entity.entityId, 0);
      else ctx.submitPlayerAction({ kind: QUEUED_ACTION_KIND.MOVE, tx: ev.entity.tx, ty: ev.entity.ty, slotId: 0, skillId: 1, targetEntityId: 0 });
      return;
    }
    if (ev.entity.kind === ENTITY_KIND.MONSTER) {
      const nowMs = performance.now();
      store.selectedTargetId = ev.entity.entityId;
      if (lastEnemyTapId === ev.entity.entityId && nowMs - lastEnemyTapMs <= DOUBLE_TAP_MS) {
        store.autoAttackTargetId = ev.entity.entityId;
        lastAutoAttackMs = 0;
        hud?.showToast('Auto-Attack Locked!', 1400);
      } else {
        store.autoAttackTargetId = 0;
      }
      lastEnemyTapId = ev.entity.entityId;
      lastEnemyTapMs = nowMs;

      const ranged = isRangedWeaponItem(store.equipIds[0] ?? 0);
      const maxRange = ranged ? (store.charClass === 2 ? 10 : 8) : 2;
      if (dist <= maxRange) {
        transport?.sendBasicAttack(ev.entity.entityId);
        if (ranged) {
          sound.playLaserBolt();
          scene.vfx.spawnProjectile(store.selfTx, store.selfTy, ev.entity.renderX, ev.entity.renderY, '#6ef0ff', nowMs);
        } else {
          sound.playMeleeSlash();
        }
        store.lastAttackAtMs = nowMs;
      } else {
        ctx.submitPlayerAction({ kind: QUEUED_ACTION_KIND.MOVE, tx: ev.entity.tx, ty: ev.entity.ty, slotId: 0, skillId: 1, targetEntityId: 0 });
      }
      return;
    }
  }

  // Ground tap cancels auto-attack lock and moves player
  store.autoAttackTargetId = 0;
  const gdx = ev.tile.tx - store.selfTx;
  const gdy = ev.tile.ty - store.selfTy;
  const glen = Math.hypot(gdx, gdy);
  if (glen > 0.1) { store.lastMoveDx = gdx / glen; store.lastMoveDy = gdy / glen; }
  ctx.submitPlayerAction({ kind: QUEUED_ACTION_KIND.MOVE, tx: ev.tile.tx, ty: ev.tile.ty, slotId: 0, skillId: 1, targetEntityId: 0 });
}

// ===== COMBAT EVENT HANDLER =====
export function handleCombatEventPacket(
  pkt: S2CCombatEventPacket,
  store: WorldStateStore,
  scene: IsometricScene,
  sound: SoundEngine,
  hud: HudController | null,
  syncZoneAudio: () => void,
): void {
  const nowMs = performance.now();
  const isCrit = (pkt.flags & COMBAT_EVENT_FLAG_BITS.CRITICAL_HIT) !== 0;
  const isMiss = (pkt.flags & COMBAT_EVENT_FLAG_BITS.MISS) !== 0;
  const isLucky = (pkt.flags & COMBAT_EVENT_FLAG_BITS.LUCKY_DODGE) !== 0;
  const isLevelUp = (pkt.flags & COMBAT_EVENT_FLAG_BITS.LEVEL_UP) !== 0;
  const isPlayerDied = (pkt.flags & COMBAT_EVENT_FLAG_BITS.PLAYER_DIED) !== 0;
  const isRespawned = (pkt.flags & COMBAT_EVENT_FLAG_BITS.RESPAWNED_TOWN) !== 0;
  const isHeal = pkt.hpDelta > 0 && !isRespawned;
  const srcEnt = store.getEntityById(pkt.srcId);
  const dstBefore = store.getEntityById(pkt.dstId);
  const targetDied = !isRespawned && pkt.newHp === 0 && dstBefore !== undefined && dstBefore.kind === ENTITY_KIND.MONSTER;

  store.applyCombatEvent(pkt.dstId, pkt.hpDelta, pkt.newHp, nowMs, pkt.flags);
  if (targetDied && store.autoAttackTargetId === pkt.dstId) store.autoAttackTargetId = 0;

  const dstAfter = store.getEntityById(pkt.dstId);
  const dstX = dstAfter ? dstAfter.renderX : dstBefore ? dstBefore.renderX : store.selfTx;
  const dstY = dstAfter ? dstAfter.renderY : dstBefore ? dstBefore.renderY : store.selfTy;
  const srcX = srcEnt ? srcEnt.renderX : dstX;
  const srcY = srcEnt ? srcEnt.renderY : dstY;

  if (isMiss) scene.vfx.spawnMissedPop(dstX, dstY, nowMs);
  else if (isLucky) scene.vfx.spawnLuckyPop(dstX, dstY, nowMs);
  else scene.spawnCombatEffect(srcX, srcY, dstX, dstY, pkt.skillId, pkt.hpDelta, isCrit, isHeal, targetDied);

  if (isCrit) scene.triggerShake(6, 180);
  else if (pkt.dstId === store.selfId && pkt.hpDelta < 0) scene.triggerShake(3.5, 120);

  if (isLevelUp && pkt.dstId === store.selfId) {
    sound.playLevelUp();
    hud?.showToast('Level Up! +5 Stat Pts, +1 Skill Pt', 3200);
  }
  if (isRespawned && pkt.dstId === store.selfId) {
    sound.playRespawn(); syncZoneAudio(); hud?.appendLog('Respawned at Starhaven Base.');
  } else if (isPlayerDied && pkt.dstId === store.selfId) {
    sound.playPlayerDeath(); hud?.appendLog('You have been defeated...');
  } else if (isHeal) sound.playHeal();
  else if (targetDied) sound.playMonsterDie();
  else if (pkt.dstId === store.selfId) sound.playMonsterHit(isCrit);
  else if (pkt.srcId === store.selfId && !isMiss && !isLucky) sound.playSkillHit(pkt.skillId, isCrit);

  if (!isPlayerDied && !isRespawned && (pkt.dstId === store.selfId || pkt.srcId === store.selfId)) {
    hud?.appendLog(isMiss ? 'Miss' : isLucky ? 'Lucky Dodge!' : `${isCrit ? 'CRIT! ' : ''}${isHeal ? 'healed' : 'dealt'} ${Math.abs(pkt.hpDelta)} HP`);
  }
}
