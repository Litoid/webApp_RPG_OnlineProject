// made by alienGraphs | client/src/GameplayController.ts
import {
  COMBAT_EVENT_FLAG_BITS,
  ENTITY_KIND,
  ITEM_CATALOG,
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
import { isBlockedMapTile } from './render/TwilightMaps.js';
import type { HudController, SparkArtProvider } from './ui/HudController.js';

export const KAFRA_FALLBACK_ENTITY_ID = 2002;
const AUTO_ATTACK_CD_MS = 520;

export const DIR8_OFFSETS: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 1],
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, -1],
  [-1, 0],
  [-1, 1],
];

export interface GameplayActionContext {
  store: WorldStateStore;
  scene: IsometricScene;
  sound: SoundEngine;
  transport: () => WsTransport | null;
  hud: () => HudController | null;
  submitPlayerAction: (action: Readonly<QueuedPlayerAction>) => void;
  recordActivity?: () => void;
  syncZoneAudio: () => void;
}

export function buildArtProvider(assets: AssetManifest): SparkArtProvider {
  return {
    getPortraitUrl: (mood) => assets.getPortraitUrl(mood),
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
    if (url.length > 0) {
      icons[def.id] = url;
    } else {
      const sprite = assets.getDropSprite(def.id);
      if (sprite instanceof HTMLCanvasElement) icons[def.id] = sprite.toDataURL();
    }
  }
  return icons;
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

export function computeWasdTargetTile(
  store: WorldStateStore,
  wx: number,
  wy: number,
  sprinting = false,
): { tx: number; ty: number } | null {
  const selfEnt = store.getEntityById(store.selfId);
  const baseX = selfEnt ? selfEnt.renderX : store.selfTx;
  const baseY = selfEnt ? selfEnt.renderY : store.selfTy;
  const stepDist = sprinting ? 4 : 3;
  const tx = clampTile(Math.round(baseX + wx * stepDist));
  const ty = clampTile(Math.round(baseY + wy * stepDist));
  if (tx === store.selfTx && ty === store.selfTy) return null;

  const mapId = store.currentMapId;
  if (isBlockedMapTile(mapId, tx, ty)) {
    const altX = clampTile(Math.round(baseX + wx));
    const altY = clampTile(Math.round(baseY + wy));
    if ((altX !== store.selfTx || altY !== store.selfTy) && !isBlockedMapTile(mapId, altX, altY)) {
      return { tx: altX, ty: altY };
    }
    const slideX = clampTile(Math.round(baseX + wx * 2));
    if (slideX !== store.selfTx && !isBlockedMapTile(mapId, slideX, store.selfTy)) {
      return { tx: slideX, ty: store.selfTy };
    }
    const slideY = clampTile(Math.round(baseY + wy * 2));
    if (slideY !== store.selfTy && !isBlockedMapTile(mapId, store.selfTx, slideY)) {
      return { tx: store.selfTx, ty: slideY };
    }
    return null;
  }
  return { tx, ty };
}

// ===== AIMED SPELL CASTING FLOW (ZERO AUTO-AIM) =====
export function fireSpellAt(
  ctx: GameplayActionContext,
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
  ctx: GameplayActionContext,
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

  // Pressing the same spell key/button again cancels aiming cleanly
  if (store.aimSpellId === spellId) {
    store.aimSpellId = 0;
    return;
  }

  // Enter aim mode: anchor to explicitly selected enemy only; otherwise 3 tiles ahead of facing direction
  store.aimSpellId = spellId;
  const sel = store.selectedTargetId > 0 ? store.getEntityById(store.selectedTargetId) : undefined;
  if (sel && sel.active && sel.kind === ENTITY_KIND.MONSTER && sel.hpOrQty > 0) {
    store.aimTx = sel.tx;
    store.aimTy = sel.ty;
  } else {
    const dirIdx = store.localFacingDir8 >= 0 ? (store.localFacingDir8 & 7) : 0;
    const [dx, dy] = DIR8_OFFSETS[dirIdx] ?? [0, 1];
    store.aimTx = clampTile(store.selfTx + dx * 3);
    store.aimTy = clampTile(store.selfTy + dy * 3);
  }
}

// ===== CONTINUOUS AUTO-ATTACK TICK =====
export function tickAutoAttack(ctx: GameplayActionContext, nowMs: number): void {
  const { store, scene, sound } = ctx;
  if (store.playerDead || store.autoAttackTargetId === 0) return;
  if (Math.hypot(store.localMoveWx, store.localMoveWy) > 0.12) {
    store.autoAttackTargetId = 0;
    return;
  }
  const target = store.getEntityById(store.autoAttackTargetId);
  if (!target || !target.active || target.kind !== ENTITY_KIND.MONSTER || target.hpOrQty <= 0) {
    store.autoAttackTargetId = 0;
    return;
  }
  const ranged = isRangedWeaponItem(store.equipIds[0] ?? 0);
  const maxRange = ranged ? 8 : 2;
  const dist = chebyshevDistance(store.selfTx, store.selfTy, target.tx, target.ty);
  if (dist > maxRange) {
    if (nowMs >= store.autoAttackNextAtMs) {
      store.autoAttackNextAtMs = nowMs + 300;
      ctx.submitPlayerAction({
        kind: QUEUED_ACTION_KIND.MOVE, tx: target.tx, ty: target.ty,
        slotId: 0, skillId: 1, targetEntityId: 0,
      });
    }
    return;
  }
  if (nowMs < store.autoAttackNextAtMs) return;
  store.autoAttackNextAtMs = nowMs + AUTO_ATTACK_CD_MS;
  ctx.transport()?.sendBasicAttack(target.entityId);
  if (ranged) {
    sound.playLaserBolt();
    scene.vfx.spawnProjectile(store.selfTx, store.selfTy, target.renderX, target.renderY, '#6ef0ff', nowMs);
  } else {
    sound.playMeleeSlash();
  }
  store.lastAttackAtMs = nowMs;
}

// ===== CANVAS TAP: AIM CONFIRM, 1-TAP SELECT, 2-TAP INTERACT / MOVE / AUTO-ATTACK =====
export function handleCanvasTap(ctx: GameplayActionContext, ev: SceneTapEvent): void {
  const { store, scene, sound } = ctx;
  const transport = ctx.transport();
  const hud = ctx.hud();
  if (store.playerDead) return;
  ctx.recordActivity?.();

  if (store.aimSpellId > 0) {
    const spellId = store.aimSpellId;
    const spec = getSpellById(spellId);
    const tx = ev.entity ? ev.entity.tx : ev.tile.tx;
    const ty = ev.entity ? ev.entity.ty : ev.tile.ty;
    const dist = chebyshevDistance(store.selfTx, store.selfTy, tx, ty);

    // Out-of-range target: keep aim reticle pulsing red on tile & play blocked audio
    if (spec && spec.rangeTiles > 0 && dist > spec.rangeTiles + 0.5) {
      store.aimTx = tx;
      store.aimTy = ty;
      sound.playBlocked();
      return;
    }

    store.aimSpellId = 0;
    let slotIdx = 0;
    for (let i = 0; i < store.hotbarSpells.length; i++) {
      if (store.hotbarSpells[i] === spellId) { slotIdx = i; break; }
    }
    const targetId = ev.entity && ev.entity.kind === ENTITY_KIND.MONSTER ? ev.entity.entityId : 0;
    fireSpellAt(ctx, slotIdx, spellId, targetId, tx, ty);
    return;
  }

  if (ev.entity) {
    const dist = chebyshevDistance(store.selfTx, store.selfTy, ev.entity.tx, ev.entity.ty);
    if (ev.entity.kind === ENTITY_KIND.GROUND_DROP) {
      ctx.submitPlayerAction({
        kind: QUEUED_ACTION_KIND.PICKUP, tx: ev.entity.tx, ty: ev.entity.ty,
        slotId: 0, skillId: 1, targetEntityId: ev.entity.entityId,
      });
      return;
    }
    if (ev.entity.kind === ENTITY_KIND.NPC) {
      store.selectedTargetId = ev.entity.entityId;
      store.selectedTx = ev.entity.tx;
      store.selectedTy = ev.entity.ty;
      if (ev.tapCount < 2) return;
      scene.vfx.spawnMoveRipple(ev.entity.tx, ev.entity.ty, performance.now());
      if (ev.entity.archetypeOrItemId === NPC_KIND.KAFRA_WARP) {
        sound.playNpcChime();
        hud?.openWarpModal();
      } else if (ev.entity.archetypeOrItemId === NPC_KIND.HEALER) {
        transport?.sendInteract(ev.entity.entityId, 0);
        sound.playNpcChime();
        hud?.showToast('Medic Aria restored HP & MP!');
      }
      return;
    }
    if (ev.entity.kind === ENTITY_KIND.PORTAL || ev.entity.kind === ENTITY_KIND.CHEST) {
      store.selectedTargetId = ev.entity.entityId;
      store.selectedTx = ev.entity.tx;
      store.selectedTy = ev.entity.ty;
      if (ev.tapCount < 2) return;
      scene.vfx.spawnMoveRipple(ev.entity.tx, ev.entity.ty, performance.now());
      if (dist <= 3) {
        transport?.sendInteract(ev.entity.entityId, 0);
      } else {
        store.autoAttackTargetId = 0;
        ctx.submitPlayerAction({
          kind: QUEUED_ACTION_KIND.MOVE, tx: ev.entity.tx, ty: ev.entity.ty,
          slotId: 0, skillId: 1, targetEntityId: 0,
        });
      }
      return;
    }
    if (ev.entity.kind === ENTITY_KIND.MONSTER) {
      store.selectedTargetId = ev.entity.entityId;
      store.selectedTx = ev.entity.tx;
      store.selectedTy = ev.entity.ty;
      if (ev.tapCount < 2) {
        if (store.autoAttackTargetId !== ev.entity.entityId) store.autoAttackTargetId = 0;
        return;
      }
      scene.vfx.spawnMoveRipple(ev.entity.tx, ev.entity.ty, performance.now());
      store.autoAttackTargetId = ev.entity.entityId;
      store.autoAttackNextAtMs = 0;
      tickAutoAttack(ctx, performance.now());
      return;
    }
  }

  // Block walking onto solid obstacles or buildings
  if (isBlockedMapTile(store.currentMapId, ev.tile.tx, ev.tile.ty)) {
    sound.playBlocked();
    return;
  }

  store.selectedTargetId = 0;
  store.selectedTx = ev.tile.tx;
  store.selectedTy = ev.tile.ty;
  // 1st tap on ground marks cyan border only; double-tap spawns confirm circle & moves
  if (ev.tapCount < 2) return;

  scene.vfx.spawnMoveRipple(ev.tile.tx, ev.tile.ty, performance.now());
  store.autoAttackTargetId = 0;
  ctx.submitPlayerAction({
    kind: QUEUED_ACTION_KIND.MOVE, tx: ev.tile.tx, ty: ev.tile.ty,
    slotId: 0, skillId: 1, targetEntityId: 0,
  });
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
  const targetDied = !isRespawned && pkt.newHp === 0 && dstBefore !== null && dstBefore !== undefined && dstBefore.kind === ENTITY_KIND.MONSTER;

  store.applyCombatEvent(pkt.dstId, pkt.hpDelta, pkt.newHp, nowMs, pkt.flags);
  const dstAfter = store.getEntityById(pkt.dstId);
  const dstX = dstAfter ? dstAfter.renderX : dstBefore ? dstBefore.renderX : store.selfTx;
  const dstY = dstAfter ? dstAfter.renderY : dstBefore ? dstBefore.renderY : store.selfTy;
  const srcX = srcEnt ? srcEnt.renderX : dstX;
  const srcY = srcEnt ? srcEnt.renderY : dstY;

  if (isMiss) {
    scene.vfx.spawnMissedPop(dstX, dstY, nowMs);
  } else if (isLucky) {
    scene.vfx.spawnLuckyPop(dstX, dstY, nowMs);
  } else {
    scene.spawnCombatEffect(srcX, srcY, dstX, dstY, pkt.skillId, pkt.hpDelta, isCrit, isHeal, targetDied);
  }

  if (isCrit && pkt.srcId === store.selfId) {
    hud?.showPortraitReaction('💥', 'crit', 1100);
  } else if (pkt.dstId === store.selfId && pkt.hpDelta < 0) {
    scene.triggerShake(isCrit ? 7.5 : 5, isCrit ? 220 : 160);
    hud?.showPortraitReaction('!', 'hurt', 850);
  }

  if (isLevelUp && pkt.dstId === store.selfId) {
    sound.playLevelUp();
    hud?.showPortraitReaction('⭐', 'levelup', 1800);
    hud?.showToast('Level Up! +5 Stat Pts, +1 Skill Pt', 3200);
  }

  if (isRespawned && pkt.dstId === store.selfId) {
    sound.playRespawn();
    syncZoneAudio();
    hud?.appendLog('Respawned at Starhaven Base.');
  } else if (isPlayerDied && pkt.dstId === store.selfId) {
    sound.playPlayerDeath();
    hud?.showPortraitReaction('💀', 'hurt', 2000);
    hud?.appendLog('You have been defeated...');
  } else if (isHeal) {
    sound.playHeal();
  } else if (targetDied) {
    sound.playMonsterDie();
  } else if (pkt.dstId === store.selfId) {
    sound.playMonsterHit(isCrit);
  } else if (pkt.srcId === store.selfId && !isMiss && !isLucky) {
    sound.playSkillHit(pkt.skillId, isCrit);
  }

  if (!isPlayerDied && !isRespawned && (pkt.dstId === store.selfId || pkt.srcId === store.selfId)) {
    const msg = isMiss ? 'Miss' : isLucky ? 'Lucky Dodge!' : `${isCrit ? 'CRIT! ' : ''}${isHeal ? 'healed' : 'dealt'} ${Math.abs(pkt.hpDelta)} HP`;
    hud?.appendLog(msg);
  }
}
