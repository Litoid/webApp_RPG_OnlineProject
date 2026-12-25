import { GhostIdleController } from '@rpg/ghost';
import {
  COMBAT_EVENT_FLAG_BITS,
  ENTITY_KIND,
  ITEM_ID,
  QUEUED_ACTION_KIND,
  SESSION_STATE,
  SKILL_CAST_TICKS,
  SKILL_RESULT_STATUS,
  SKILL_SLOTS,
  TICK_MS,
  chebyshevDistance,
  isInSafeZone,
  type IGhostClientHost,
  type QueuedPlayerAction,
  type S2CCombatEventPacket,
  type SkillId,
  type SkillSlotId,
} from '@rpg/shared';
import { SoundEngine } from './audio/SoundEngine.js';
import { promptLogin, type AuthSession } from './auth/FirebaseClientAuth.js';
import { GridPicker } from './input/GridPicker.js';
import { SkillHotkeyBar } from './input/SkillHotkeyBar.js';
import { WorldStateStore } from './net/WorldStateStore.js';
import { WsTransport } from './net/WsTransport.js';
import { AssetManifest } from './render/AssetManifest.js';
import { IsometricScene } from './render/IsometricScene.js';
import { HudController } from './ui/HudController.js';

const SKILL_STATUS_NAMES: readonly string[] = [
  'OK',
  'Cooldown',
  'Out of range',
  'Blocked in Safe Zone',
  'Not enough SP',
  'Invalid target',
];

function buildWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}${String.fromCharCode(47, 47)}${window.location.host}/ws`;
}

function buildItemIcons(assets: AssetManifest): Record<number, string> {
  const icons: Record<number, string> = {};
  const ids = [ITEM_ID.JELLOPY, ITEM_ID.RED_POTION, ITEM_ID.GOLDEN_PORING_CARD];
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i]!;
    const sprite = assets.getDropSprite(id);
    if (sprite instanceof HTMLCanvasElement) {
      icons[id] = sprite.toDataURL();
    }
  }
  return icons;
}

function sumInventoryQty(qtys: Uint16Array): number {
  let total = 0;
  for (let i = 0; i < qtys.length; i++) total += qtys[i] ?? 0;
  return total;
}

function findNearestMonster(store: WorldStateStore): { id: number; tx: number; ty: number } {
  let bestId = 0;
  let bestDist = Infinity;
  let tx = store.selfTx;
  let ty = store.selfTy;
  for (let i = 0; i < store.entities.length; i++) {
    const ent = store.entities[i];
    if (!ent || !ent.active || ent.kind !== ENTITY_KIND.MONSTER) continue;
    const d = chebyshevDistance(store.selfTx, store.selfTy, ent.tx, ent.ty);
    if (d < bestDist) {
      bestDist = d;
      bestId = ent.entityId;
      tx = ent.tx;
      ty = ent.ty;
    }
  }
  return { id: bestId, tx, ty };
}

function handleCombatPacket(
  pkt: S2CCombatEventPacket,
  store: WorldStateStore,
  scene: IsometricScene,
  sound: SoundEngine,
  hud: HudController | null,
  syncZoneAudio: () => void,
): void {
  const nowMs = performance.now();
  const isCrit = (pkt.flags & COMBAT_EVENT_FLAG_BITS.CRITICAL_HIT) !== 0;
  const isPlayerDied = (pkt.flags & COMBAT_EVENT_FLAG_BITS.PLAYER_DIED) !== 0;
  const isRespawned = (pkt.flags & COMBAT_EVENT_FLAG_BITS.RESPAWNED_TOWN) !== 0;
  const isHeal = pkt.hpDelta > 0 && !isRespawned;
  const srcEnt = store.getEntityById(pkt.srcId);
  const dstBefore = store.getEntityById(pkt.dstId);
  const targetDied =
    !isRespawned &&
    pkt.newHp === 0 &&
    dstBefore !== null &&
    dstBefore.kind === ENTITY_KIND.MONSTER;

  store.applyCombatEvent(pkt.dstId, pkt.hpDelta, pkt.newHp, nowMs, pkt.flags);
  const dstAfter = store.getEntityById(pkt.dstId);
  const dstX = dstAfter ? dstAfter.renderX : dstBefore ? dstBefore.renderX : store.selfTx;
  const dstY = dstAfter ? dstAfter.renderY : dstBefore ? dstBefore.renderY : store.selfTy;
  const srcX = srcEnt ? srcEnt.renderX : dstX;
  const srcY = srcEnt ? srcEnt.renderY : dstY;

  scene.spawnCombatEffect(srcX, srcY, dstX, dstY, pkt.skillId, pkt.hpDelta, isCrit, isHeal, targetDied);

  if (isRespawned && pkt.dstId === store.selfId) {
    sound.playRespawn();
    syncZoneAudio();
    hud?.appendLog('Respawned at Starfields Town.');
  } else if (isPlayerDied && pkt.dstId === store.selfId) {
    sound.playPlayerDeath();
    hud?.appendLog('You have been defeated...');
  } else if (isHeal) {
    sound.playHeal();
  } else if (targetDied) {
    sound.playMonsterDie();
  } else if (pkt.dstId === store.selfId) {
    sound.playMonsterHit(isCrit);
  } else if (pkt.srcId === store.selfId) {
    sound.playSkillHit(pkt.skillId, isCrit);
  }

  if (!isPlayerDied && !isRespawned && (pkt.dstId === store.selfId || pkt.srcId === store.selfId)) {
    hud?.appendLog(`${isCrit ? 'CRIT! ' : ''}${isHeal ? 'healed' : 'dealt'} ${Math.abs(pkt.hpDelta)} HP`);
  }
}

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const hudLayer = document.getElementById('hud-layer');
  if (!canvas || !hudLayer) throw new Error('Missing game mount elements');

  const assets = new AssetManifest();
  await assets.load();

  const sound = new SoundEngine();
  const unlockAudio = (): void => sound.unlock();
  document.addEventListener('pointerdown', unlockAudio, { once: true, passive: true });
  document.addEventListener('keydown', unlockAudio, { once: true, passive: true });

  const store = new WorldStateStore();
  const scene = new IsometricScene(canvas, store, assets);
  const picker = new GridPicker(scene.proj, store);
  scene.setEntityHitTester((sx, sy) => picker.pickEntity(sx, sy));

  let lastInSafeZone = isInSafeZone(store.selfTx, store.selfTy);
  sound.setZone(lastInSafeZone);
  const syncZoneAudio = (): void => {
    const inSafe = isInSafeZone(store.selfTx, store.selfTy);
    if (inSafe !== lastInSafeZone) {
      lastInSafeZone = inSafe;
      sound.setZone(inSafe);
    }
  };

  let activeSession: AuthSession | null = null;
  let transport: WsTransport | null = null;
  let ghostController: GhostIdleController | null = null;
  let hud: HudController | null = null;
  let hasInventorySnapshot = false;
  let prevInventoryQty = 0;

  const dispatchAction = (action: Readonly<QueuedPlayerAction>): void => {
    if (!transport || store.playerDead) return;
    if (action.kind === QUEUED_ACTION_KIND.MOVE) {
      transport.sendMove(action.tx, action.ty);
      scene.vfx.spawnMoveRipple(action.tx, action.ty, performance.now());
      sound.playStep();
    } else if (action.kind === QUEUED_ACTION_KIND.SKILL) {
      transport.sendUseSkill(action.slotId, action.skillId, action.targetEntityId, action.tx, action.ty);
    } else if (action.kind === QUEUED_ACTION_KIND.PICKUP) {
      transport.sendPickup(action.targetEntityId);
    }
  };

  const submitPlayerAction = (action: Readonly<QueuedPlayerAction>): void => {
    if (!ghostController || store.playerDead) return;
    const consumed = ghostController.onPlayerActionInput(action);
    hud?.setSessionState(ghostController.getState());
    if (!consumed) dispatchAction(action);
  };

  const triggerSkill = (slotId: SkillSlotId, skillId: SkillId): void => {
    if (store.playerDead) return;
    let targetId = store.selectedTargetId;
    let tx = store.selfTx;
    let ty = store.selfTy;
    if (SKILL_SLOTS[slotId].targetMode === 1) {
      const target = store.getEntityById(targetId);
      if (target && target.kind === ENTITY_KIND.MONSTER) {
        tx = target.tx;
        ty = target.ty;
      } else {
        const nearest = findNearestMonster(store);
        targetId = nearest.id;
        tx = nearest.tx;
        ty = nearest.ty;
        store.selectedTargetId = nearest.id;
      }
    }
    submitPlayerAction({ kind: QUEUED_ACTION_KIND.SKILL, tx, ty, slotId, skillId, targetEntityId: targetId });
  };

  const hotkeys = new SkillHotkeyBar({
    onUseSkill: (slotId, skillId) => triggerSkill(slotId, skillId),
    onToggleInventory: () => hud?.toggleInventory(),
    onToggleMinimap: () => hud?.toggleMinimap(),
  });

  hud = new HudController(store, assets, hotkeys, {
    onTriggerSkill: (slotId) => triggerSkill(slotId, SKILL_SLOTS[slotId].skillId),
    onTestGhostIdle: () => {
      if (ghostController?.triggerGhostIdleNow()) hud?.appendLog('Requesting Ghost-Idle park...');
    },
    onToggleMute: () => {
      const muted = sound.toggleMute();
      hud?.setMuted(muted);
      return muted;
    },
    onRequestRespawn: () => transport?.sendRespawn(),
  });
  hud.setItemIcons(buildItemIcons(assets));
  hud.setMuted(sound.isMuted());
  hud.mount(hudLayer);
  hotkeys.attach();

  const ghostHost: IGhostClientHost = {
    nowMs: () => performance.now(),
    getLastServerTick: () => store.lastServerTick,
    sendGhostParkPacket: (lastSeenTick) => transport?.sendGhostPark(lastSeenTick),
    setWorldFreeze: (frozen) => store.setFreezeMode(frozen),
    setChannelingOverlayVisible: (visible) => scene.wakeOverlay.setVisible(visible),
    openWakeWebSocket: () => transport?.connect(true),
    entityExistsInFreshSnapshot: (entityId) => store.hasEntity(entityId),
    dispatchLiveAction: (action) => dispatchAction(action),
  };
  ghostController = new GhostIdleController(ghostHost);

  transport = new WsTransport({
    url: buildWsUrl(),
    getIdToken: async () => (activeSession ? activeSession.refreshToken() : ''),
    handlers: {
      onWelcome: (pkt) => {
        store.applyWelcome(pkt.selfId, pkt.tick, pkt.tx, pkt.ty, pkt.hp, pkt.maxHp, pkt.sp, pkt.maxSp, pkt.graceTicks);
        syncZoneAudio();
        ghostController?.onTransportAuthenticated(pkt.tick);
        hud?.setSessionState(ghostController?.getState() ?? SESSION_STATE.ACTIVE);
        hud?.appendLog(`Connected at (${pkt.tx}, ${pkt.ty}) tick=${pkt.tick}`);
      },
      onSnapshotFull: (pkt) => {
        store.applyFullSnapshot(pkt.tick, pkt.entities);
        syncZoneAudio();
        ghostController?.onFullSnapshotReceived(pkt.tick);
        hud?.setSessionState(ghostController?.getState() ?? SESSION_STATE.ACTIVE);
      },
      onSnapshotDelta: (pkt) => {
        let spawnedDrop = false;
        for (let i = 0; i < pkt.upserts.length; i++) {
          const rec = pkt.upserts[i];
          if (rec && rec.kind === ENTITY_KIND.GROUND_DROP && !store.hasEntity(rec.entityId)) spawnedDrop = true;
        }
        store.applyDeltaSnapshot(pkt.tick, pkt.upserts, pkt.removes);
        syncZoneAudio();
        if (spawnedDrop) sound.playDropSpawn();
      },
      onVitalsSync: (pkt) => {
        const prevLevel = store.selfLevel;
        store.applyVitalsSync(pkt);
        if (pkt.level > prevLevel) {
          sound.playLevelUp();
          hud?.appendLog(`Level Up! Reached Lv.${pkt.level}`);
        }
      },
      onSkillResult: (pkt) => {
        store.setSkillReadyAt(pkt.slotId, pkt.readyAtTick);
        if (pkt.status === SKILL_RESULT_STATUS.OK) {
          const caster = store.getEntityById(pkt.casterId);
          scene.startEntityCast(pkt.casterId, pkt.skillId, SKILL_CAST_TICKS * TICK_MS);
          scene.vfx.spawnSkillBanner(caster ? caster.renderX : pkt.tx, caster ? caster.renderY : pkt.ty, pkt.skillId, performance.now());
          sound.playCastStart(pkt.skillId);
        } else if (pkt.casterId === store.selfId) {
          sound.playBlocked();
          hud?.appendLog(`Skill blocked: ${SKILL_STATUS_NAMES[pkt.status] ?? `Error ${pkt.status}`}`);
        }
      },
      onCombatEvent: (pkt) => handleCombatPacket(pkt, store, scene, sound, hud, syncZoneAudio),
      onInventorySync: (pkt) => {
        store.applyInventorySync(pkt.entries);
        const nextTotal = sumInventoryQty(store.inventoryQtys);
        if (hasInventorySnapshot && nextTotal > prevInventoryQty) sound.playPickup();
        hasInventorySnapshot = true;
        prevInventoryQty = nextTotal;
      },
      onGhostParkDeferred: (pkt) => {
        ghostController?.onParkDeferred(pkt.tick, pkt.retryAfterTicks);
        hud?.appendLog(`Ghost-Idle deferred (${pkt.retryAfterTicks} ticks)`);
      },
      onGhostParkAck: (pkt) => {
        ghostController?.onParkAck(pkt.savedTick, pkt.savedTx, pkt.savedTy);
        hud?.setSessionState(ghostController?.getState() ?? SESSION_STATE.GHOST_IDLE);
        hud?.appendLog(`Ghost-Idle parked at (${pkt.savedTx}, ${pkt.savedTy})`);
      },
      onClose: (code) => {
        ghostController?.onTransportClosed(code);
        hud?.setSessionState(ghostController?.getState() ?? SESSION_STATE.OFFLINE);
        hud?.appendLog(`Connection closed (${code})`);
      },
      onStatusLog: (msg) => hud?.appendLog(msg),
    },
  });

  scene.setTapHandler((ev) => {
    if (store.playerDead) return;
    if (ev.entity && ev.entity.kind === ENTITY_KIND.GROUND_DROP) {
      submitPlayerAction({ kind: QUEUED_ACTION_KIND.PICKUP, tx: ev.entity.tx, ty: ev.entity.ty, slotId: 0, skillId: 1, targetEntityId: ev.entity.entityId });
      return;
    }
    if (ev.entity && ev.entity.kind === ENTITY_KIND.MONSTER) {
      store.selectedTargetId = ev.entity.entityId;
      if (chebyshevDistance(store.selfTx, store.selfTy, ev.entity.tx, ev.entity.ty) <= SKILL_SLOTS[0].rangeTiles) {
        triggerSkill(0, 1);
      } else {
        submitPlayerAction({ kind: QUEUED_ACTION_KIND.MOVE, tx: ev.entity.tx, ty: ev.entity.ty, slotId: 0, skillId: 1, targetEntityId: 0 });
      }
      return;
    }
    submitPlayerAction({ kind: QUEUED_ACTION_KIND.MOVE, tx: ev.tile.tx, ty: ev.tile.ty, slotId: 0, skillId: 1, targetEntityId: 0 });
  });

  scene.start();
  let lastHudMs = performance.now();
  let lastMonitorMs = performance.now();
  const uiLoop = (nowMs: number): void => {
    ghostController?.tickFrame(nowMs);
    scene.setDeathMode(store.playerDead, store.playerDead ? Math.max(0, nowMs - store.deathAtMs) : 0);
    if (nowMs - lastHudMs >= 80) {
      lastHudMs = nowMs;
      hud?.update();
    }
    if (nowMs - lastMonitorMs >= 250) {
      lastMonitorMs = nowMs;
      const fps = scene.getFpsStats();
      hud?.updateMonitor(fps.fps, fps.frameMs, transport!.getNetTelemetry(ghostController?.getState() === SESSION_STATE.GHOST_IDLE));
    }
    requestAnimationFrame(uiLoop);
  };
  requestAnimationFrame(uiLoop);

  activeSession = await promptLogin(hudLayer);
  hud.setPlayerName(activeSession.displayName);
  hud.appendLog(`Signed in as ${activeSession.displayName}`);
  transport.connect(false);
}

void bootstrap();
