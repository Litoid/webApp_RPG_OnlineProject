// made by alienGraphs | client/src/main.ts
import { GhostIdleController } from '@rpg/ghost';
import {
  ENTITY_KIND, ITEM_ID, MAP_ID, QUEUED_ACTION_KIND, SESSION_STATE,
  SKILL_CAST_TICKS, SKILL_RESULT_STATUS, TICK_MS, getDifficultySpec, getMapSpec, isInSafeZone,
  type IGhostClientHost, type QueuedPlayerAction, type SkillSlotId,
} from '@rpg/shared';
import { SoundEngine } from './audio/SoundEngine.js';
import { promptLogin, type AuthSession } from './auth/FirebaseClientAuth.js';
import { GridPicker } from './input/GridPicker.js';
import { SkillHotkeyBar } from './input/SkillHotkeyBar.js';
import { VirtualJoystick } from './input/VirtualJoystick.js';
import { WasdController } from './input/WasdController.js';
import { WorldStateStore } from './net/WorldStateStore.js';
import { WsTransport } from './net/WsTransport.js';
import {
  buildAllItemIcons, buildArtProvider, computeWasdTargetTile, findStargateEntityId, fireSpellAt,
  handleCanvasTap, handleCombatEventPacket, stepAutoAttack, stepPendingInteract, toggleMoveMode,
  triggerDirectionalDash, triggerSpellSlot, type Phase3ActionContext,
} from './Phase3Wiring.js';
import { createPhase4Controller, type Phase4Controller } from './Phase4Wiring.js';
import { AssetManifest } from './render/AssetManifest.js';
import { IsometricScene } from './render/IsometricScene.js';
import { HudController } from './ui/HudController.js';

const SKILL_STATUS_NAMES: readonly string[] = [
  'OK', 'Cooldown', 'Out of range', 'Blocked in Safe Zone', 'Not enough SP', 'Invalid target',
];

function buildWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}${String.fromCharCode(47, 47)}${window.location.host}/ws`;
}

function sumInventoryQty(qtys: Uint16Array): number {
  let total = 0;
  for (let i = 0; i < qtys.length; i++) total += qtys[i] ?? 0;
  return total;
}

// ===== BOOTSTRAP =====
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
  scene.setAimMoveHandler((tx, ty) => { store.aimTx = tx; store.aimTy = ty; });
  scene.setCancelAimHandler(() => { store.aimSpellId = 0; });

  let activeSession: AuthSession | null = null;
  let transport: WsTransport | null = null;
  let ghostController: GhostIdleController | null = null;
  let hud: HudController | null = null;
  let phase4: Phase4Controller | null = null;
  let hasInventorySnapshot = false;
  let prevInventoryQty = 0;

  const syncZoneAudio = (): void => {
    phase4?.syncMapZoneAudio();
    sound.setSceneTrack(store.currentMapId);
    sound.setZone(store.currentMapId === MAP_ID.STARHAVEN_BASE || isInSafeZone(store.selfTx, store.selfTy));
  };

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

  const actionCtx: Phase3ActionContext = {
    store, scene, sound,
    transport: () => transport,
    hud: () => hud,
    submitPlayerAction,
    syncZoneAudio,
    onStylistInteract: () => phase4?.openStylist(),
  };

  const usePotionByItemId = (itemId: number): void => {
    if (store.playerDead) return;
    const slot = store.findBagSlotByItemId(itemId);
    if (slot < 0) {
      hud?.showToast(itemId === ITEM_ID.RED_POTION ? 'No Nano Medkits!' : 'No Mana Cells!', 1400);
      return;
    }
    transport?.sendUseItem(slot, 0);
    sound.playHeal();
  };

  const triggerDash = (): void => triggerDirectionalDash(actionCtx);

  const handleInteractEntity = (entityId: number): void => {
    if (phase4?.handleNpcInteract(entityId)) return;
    const ent = store.getEntityById(entityId);
    if (ent && ent.kind === ENTITY_KIND.NPC && ent.archetypeOrItemId === 2) {
      sound.playNpcChime();
      hud?.openWarpModal();
    } else {
      transport?.sendInteract(entityId, 0);
      if (ent && ent.kind === ENTITY_KIND.NPC) {
        sound.playNpcChime();
        hud?.showToast('Medic Aria restored HP & MP!');
      }
    }
  };

  const hotkeys = new SkillHotkeyBar({
    onUseSkill: (slotId: SkillSlotId, skillId) => triggerSpellSlot(actionCtx, slotId, skillId, false),
    onToggleInventory: () => hud?.toggleInventory(),
    onToggleMinimap: () => hud?.toggleMinimap(),
  });

  // ===== HUD & INPUT CONTROLLERS =====
  hud = new HudController(store, assets, hotkeys, {
    onTriggerSkill: (slotId) => triggerSpellSlot(actionCtx, slotId, store.hotbarSpells[slotId] ?? 1, true),
    onTriggerDash: triggerDash,
    onTriggerSpellSlot: (hotbarSlot, spellId) => triggerSpellSlot(actionCtx, hotbarSlot, spellId, true),
    onAimScreenPos: (cx, cy) => {
      const t = scene.proj.screenToClampedTile(cx, cy);
      store.aimTx = t.tx; store.aimTy = t.ty;
    },
    onAimReleaseCast: (slot, spellId, cx, cy) => {
      const t = scene.proj.screenToClampedTile(cx, cy);
      store.aimSpellId = 0;
      fireSpellAt(actionCtx, slot, spellId, 0, t.tx, t.ty);
    },
    onAimCancel: () => hud?.showToast('Skill cancelled', 900),
    onUseItem: (invSlot, action) => {
      transport?.sendUseItem(invSlot, action);
      const view = store.getBagItemAt(invSlot);
      if (view.itemId === ITEM_ID.RED_POTION || view.itemId === ITEM_ID.MANA_CELL) sound.playHeal();
      else if (action === 1) sound.playUnequipSfx();
      else sound.playEquipSfx();
    },
    onEquipFeedback: (kind, summary) => {
      if (kind === 'unequip') sound.playUnequipSfx();
      else sound.playEquipSfx();
      hud?.showToast(summary, 2200);
    },
    onUsePotion: usePotionByItemId,
    onAllocStats: (dStr, dAgi, dVit, dInt, dDex, dLuk) => transport?.sendAllocStats(dStr, dAgi, dVit, dInt, dDex, dLuk),
    onSpellbookOp: (subOp, spellId, hotbarSlot) => transport?.sendSpellbookOp(subOp, spellId, hotbarSlot),
    onInteract: handleInteractEntity,
    onWarpSelect: (mapId) => {
      transport?.sendInteract(findStargateEntityId(store), mapId);
      sound.playWarpDash();
    },
    onSetSavePoint: () => {
      transport?.sendInteract(findStargateEntityId(store), 3);
      sound.playNpcChime();
      hud?.showToast('Save point updated!');
    },
    onSendChatEmote: (emoteId, text) => transport?.sendChatEmote(emoteId, text),
    onSetVolume: (vol) => sound.setVolume(vol),
    onSetDifficulty: (d) => {
      transport?.sendSetDifficulty(d);
      hud?.showToast(`Difficulty: ${getDifficultySpec(d).label}`, 1600);
    },
    onTestGhostIdle: () => {
      if (ghostController?.triggerGhostIdleNow()) hud?.appendLog('Requesting Ghost-Idle park...');
    },
    onToggleMute: () => {
      const muted = sound.toggleMute();
      hud?.setMuted(muted);
      return muted;
    },
    onToggleBgm: () => phase4?.toggleBgm() ?? sound.toggleBgm(),
    onToggleFullscreen: () => phase4?.toggleFullscreen(),
    onToggleMoveMode: () => toggleMoveMode(store, transport, hud),
    onCameraRotate: (deltaRad) => scene.rotateCamera(deltaRad),
    onCameraTilt: () => {
      const next = scene.proj.getTiltRatio() > 0.72 ? -0.30 : 0.14;
      scene.tiltCamera(next);
    },
    onRequestRespawn: () => transport?.sendRespawn(),
  });
  hud.setArtProvider(buildArtProvider(assets));
  hud.setItemIcons(buildAllItemIcons(assets));
  hud.setMuted(sound.isMuted());
  hud.setBgmMuted(sound.isBgmMuted());
  hud.mount(hudLayer);

  phase4 = createPhase4Controller({
    hudLayer, store, assets, sound,
    transport: () => transport,
    hud: () => hud,
  });
  syncZoneAudio();
  document.getElementById('boot-fallback')?.remove();

  const wasd = new WasdController({
    onMoveVector: (dx, dy) => {
      if (store.playerDead) return;
      const target = computeWasdTargetTile(store, dx, dy);
      if (!target) return;
      submitPlayerAction({
        kind: QUEUED_ACTION_KIND.MOVE, tx: target.tx, ty: target.ty, slotId: 0, skillId: 1, targetEntityId: 0,
      });
    },
    onWarpDash: triggerDash,
    onToggleMoveMode: () => toggleMoveMode(store, transport, hud),
    onSpellSlot: (slotIdx) => triggerSpellSlot(actionCtx, slotIdx, store.hotbarSpells[slotIdx] ?? 0, false),
    onUseHpPotion: () => usePotionByItemId(ITEM_ID.RED_POTION),
    onUseMpPotion: () => usePotionByItemId(ITEM_ID.MANA_CELL),
    onInteract: () => {
      const targetId = hud?.getNearbyInteractEntityId() ?? 0;
      if (targetId > 0) handleInteractEntity(targetId);
    },
    onToggleBag: () => hud?.toggleInventory(),
    onToggleStats: () => hud?.toggleStats(),
    onToggleSpellbook: () => hud?.toggleSpellbook(),
    onEscape: () => {
      if (store.aimSpellId > 0) { store.aimSpellId = 0; return; }
      hud?.handleEscapeKey();
    },
  });
  wasd.attach();

  const joystick = new VirtualJoystick((dx, dy) => wasd.setJoystickVector(dx, dy));
  joystick.mount(hudLayer);

  // ===== GHOST-IDLE & WEBSOCKET TRANSPORT =====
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
        if (activeSession?.displayName) transport?.sendChatEmote(0, activeSession.displayName);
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
      onProgressionSync: (pkt) => {
        const prevLevel = store.selfLevel;
        store.applyProgressionSync(pkt);
        if (pkt.level > prevLevel) {
          sound.playLevelUp();
          hud?.showToast(`Level Up! Reached Lv.${pkt.level}`, 3000);
        }
      },
      onCharacterProfile: (pkt) => phase4?.onCharacterProfile(pkt),
      onDungeonState: (pkt) => phase4?.onDungeonState(pkt),
      onPartySync: (pkt) => phase4?.onPartySync(pkt),
      onSocialEvent: (pkt) => phase4?.onSocialEvent(pkt),
      onMapChange: (pkt) => {
        scene.triggerMapFade();
        store.applyMapChange(pkt);
        syncZoneAudio();
        const spec = getMapSpec(pkt.mapId);
        hud?.showToast(`Entered ${spec.name}`, 2600);
        hud?.appendLog(`Entered ${spec.name}`);
      },
      onTelegraph: (pkt) => store.addTelegraph(pkt, performance.now()),
      onChatEmote: (pkt) => {
        store.applyChatEmote(pkt, performance.now());
        if (pkt.text && pkt.text.length > 0) hud?.appendLog(`[Chat] ${pkt.text}`);
      },
      onChestOpen: (pkt) => {
        store.markChestOpened(pkt.chestEntityId);
        sound.playChestOpen();
        scene.spawnChestBurst(store.selfTx, store.selfTy);
        hud?.showToast('Chest Opened!', 2200);
      },
      onSkillResult: (pkt) => {
        store.setSkillReadyAt(pkt.slotId, pkt.readyAtTick, pkt.skillId);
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
      onCombatEvent: (pkt) => handleCombatEventPacket(pkt, store, scene, sound, hud, syncZoneAudio),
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

  scene.setTapHandler((ev) => handleCanvasTap(actionCtx, ev));
  scene.setLongPressHandler((ev) => {
    if (ev.entity && ev.entity.kind === ENTITY_KIND.PLAYER && ev.entity.entityId !== store.selfId) phase4?.openPlayerWheel(ev.sx, ev.sy, ev.entity.entityId);
  });
  scene.start();

  let lastHudMs = performance.now(), lastMonitorMs = performance.now();
  const uiLoop = (nowMs: number): void => {
    requestAnimationFrame(uiLoop);
    try {
      ghostController?.tickFrame(nowMs);
      scene.setDeathMode(store.playerDead, store.playerDead ? Math.max(0, nowMs - store.deathAtMs) : 0);
      if (nowMs - lastHudMs >= 80) {
        lastHudMs = nowMs;
        stepPendingInteract(actionCtx); stepAutoAttack(actionCtx, nowMs);
        hud?.update(); phase4?.refreshFrame(nowMs);
      }
      if (nowMs - lastMonitorMs >= 250) {
        lastMonitorMs = nowMs;
        const fps = scene.getFpsStats();
        hud?.updateMonitor(fps.fps, fps.frameMs, transport!.getNetTelemetry(ghostController?.getState() === SESSION_STATE.GHOST_IDLE));
      }
    } catch (err) { console.error('[uiLoop]', err); }
  };
  requestAnimationFrame(uiLoop);

  activeSession = await promptLogin(hudLayer);
  store.charName = activeSession.displayName;
  hud.setPlayerName(activeSession.displayName);
  hud.appendLog(`Signed in as ${activeSession.displayName}`);
  transport.connect(false);
}
void bootstrap();
