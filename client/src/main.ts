import { GhostIdleController } from '@rpg/ghost';
import {
  ENTITY_KIND,
  QUEUED_ACTION_KIND,
  SKILL_RESULT_STATUS,
  SKILL_SLOTS,
  chebyshevDistance,
  type IGhostClientHost,
  type QueuedPlayerAction,
  type SkillId,
  type SkillSlotId,
} from '@rpg/shared';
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
  const slashes = String.fromCharCode(47, 47);
  return `${proto}${slashes}${window.location.host}/ws`;
}

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const hudLayer = document.getElementById('hud-layer');
  if (!canvas || !hudLayer) {
    throw new Error('Missing game mount elements');
  }

  const assets = new AssetManifest();
  await assets.load();

  const store = new WorldStateStore();
  const scene = new IsometricScene(canvas, store, assets);
  const picker = new GridPicker(scene.proj, store);
  scene.setEntityHitTester((sx, sy) => picker.pickEntity(sx, sy));

  let activeSession: AuthSession | null = null;
  let transport: WsTransport | null = null;
  let ghostController: GhostIdleController | null = null;
  let hud: HudController | null = null;

  const dispatchAction = (action: Readonly<QueuedPlayerAction>): void => {
    if (!transport) {
      return;
    }
    if (action.kind === QUEUED_ACTION_KIND.MOVE) {
      transport.sendMove(action.tx, action.ty);
      scene.vfx.spawnMoveRipple(action.tx, action.ty, performance.now());
    } else if (action.kind === QUEUED_ACTION_KIND.SKILL) {
      transport.sendUseSkill(
        action.slotId,
        action.skillId,
        action.targetEntityId,
        action.tx,
        action.ty,
      );
    } else if (action.kind === QUEUED_ACTION_KIND.PICKUP) {
      transport.sendPickup(action.targetEntityId);
    }
  };

  const submitPlayerAction = (action: Readonly<QueuedPlayerAction>): void => {
    if (!ghostController) {
      return;
    }
    const consumed = ghostController.onPlayerActionInput(action);
    hud?.setSessionState(ghostController.getState());
    if (!consumed) {
      dispatchAction(action);
    }
  };

  const triggerSkill = (slotId: SkillSlotId, skillId: SkillId): void => {
    const spec = SKILL_SLOTS[slotId];
    let targetId = store.selectedTargetId;
    let tx = store.selfTx;
    let ty = store.selfTy;

    if (spec.targetMode === 1) {
      const target = store.getEntityById(targetId);
      if (target && target.kind === ENTITY_KIND.MONSTER) {
        tx = target.tx;
        ty = target.ty;
      } else {
        let bestId = 0;
        let bestDist = Infinity;
        for (let i = 0; i < store.entities.length; i++) {
          const ent = store.entities[i];
          if (!ent || !ent.active || ent.kind !== ENTITY_KIND.MONSTER) {
            continue;
          }
          const d = chebyshevDistance(store.selfTx, store.selfTy, ent.tx, ent.ty);
          if (d < bestDist) {
            bestDist = d;
            bestId = ent.entityId;
            tx = ent.tx;
            ty = ent.ty;
          }
        }
        targetId = bestId;
        store.selectedTargetId = bestId;
      }
    }

    submitPlayerAction({
      kind: QUEUED_ACTION_KIND.SKILL,
      tx,
      ty,
      slotId,
      skillId,
      targetEntityId: targetId,
    });
  };

  const hotkeys = new SkillHotkeyBar({
    onUseSkill: (slotId, skillId) => triggerSkill(slotId, skillId),
    onToggleInventory: () => hud?.toggleInventory(),
    onToggleMinimap: () => hud?.toggleMinimap(),
  });

  hud = new HudController(store, assets, hotkeys, {
    onTestGhostIdle: () => {
      if (ghostController?.triggerGhostIdleNow()) {
        hud?.appendLog('Requesting Ghost-Idle park...');
      }
    },
    onRotateLeft: () => scene.rotateCamera(-Math.PI / 8),
    onRotateRight: () => scene.rotateCamera(Math.PI / 8),
  });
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
    getIdToken: async () => {
      if (!activeSession) {
        return '';
      }
      return activeSession.refreshToken();
    },
    handlers: {
      onWelcome: (pkt) => {
        store.applyWelcome(
          pkt.selfId,
          pkt.tick,
          pkt.tx,
          pkt.ty,
          pkt.hp,
          pkt.maxHp,
          pkt.sp,
          pkt.maxSp,
          pkt.graceTicks,
        );
        ghostController?.onTransportAuthenticated(pkt.tick);
        hud?.setSessionState(ghostController?.getState() ?? 1);
        hud?.appendLog(`Connected at (${pkt.tx}, ${pkt.ty}) tick=${pkt.tick}`);
      },
      onSnapshotFull: (pkt) => {
        store.applyFullSnapshot(pkt.tick, pkt.entities);
        ghostController?.onFullSnapshotReceived(pkt.tick);
        hud?.setSessionState(ghostController?.getState() ?? 1);
      },
      onSnapshotDelta: (pkt) => {
        store.applyDeltaSnapshot(pkt.tick, pkt.upserts, pkt.removes);
      },
      onSkillResult: (pkt) => {
        store.setSkillReadyAt(pkt.slotId, pkt.readyAtTick);
        if (pkt.status === SKILL_RESULT_STATUS.OK) {
          const caster = store.getEntityById(pkt.casterId);
          const wx = caster ? caster.renderX : pkt.tx;
          const wy = caster ? caster.renderY : pkt.ty;
          const nowMs = performance.now();
          scene.vfx.spawnSkillBanner(wx, wy, pkt.skillId, nowMs);
          scene.vfx.spawnSkillEffect(pkt.tx, pkt.ty, pkt.skillId, nowMs);
        } else if (pkt.casterId === store.selfId) {
          const reason = SKILL_STATUS_NAMES[pkt.status] ?? `Error ${pkt.status}`;
          hud?.appendLog(`Skill blocked: ${reason}`);
        }
      },
      onCombatEvent: (pkt) => {
        const nowMs = performance.now();
        store.applyCombatEvent(pkt.dstId, pkt.hpDelta, pkt.newHp, nowMs);
        const dst = store.getEntityById(pkt.dstId);
        if (dst) {
          scene.vfx.spawnDamagePop(dst.renderX, dst.renderY, pkt.hpDelta, nowMs);
        }
        if (pkt.dstId === store.selfId || pkt.srcId === store.selfId) {
          const verb = pkt.hpDelta >= 0 ? 'healed' : 'dealt';
          hud?.appendLog(`${verb} ${Math.abs(pkt.hpDelta)} HP`);
        }
      },
      onInventorySync: (pkt) => {
        store.applyInventorySync(pkt.entries);
      },
      onGhostParkDeferred: (pkt) => {
        ghostController?.onParkDeferred(pkt.tick, pkt.retryAfterTicks);
        hud?.appendLog(`Ghost-Idle deferred (${pkt.retryAfterTicks} ticks)`);
      },
      onGhostParkAck: (pkt) => {
        ghostController?.onParkAck(pkt.savedTick, pkt.savedTx, pkt.savedTy);
        hud?.setSessionState(ghostController?.getState() ?? 2);
        hud?.appendLog(`Ghost-Idle parked at (${pkt.savedTx}, ${pkt.savedTy})`);
      },
      onClose: (code) => {
        ghostController?.onTransportClosed(code);
        hud?.setSessionState(ghostController?.getState() ?? 0);
        hud?.appendLog(`Connection closed (${code})`);
      },
      onStatusLog: (msg) => hud?.appendLog(msg),
    },
  });

  scene.setTapHandler((ev) => {
    if (ev.entity && ev.entity.kind === ENTITY_KIND.GROUND_DROP) {
      submitPlayerAction({
        kind: QUEUED_ACTION_KIND.PICKUP,
        tx: ev.entity.tx,
        ty: ev.entity.ty,
        slotId: 0,
        skillId: 1,
        targetEntityId: ev.entity.entityId,
      });
      return;
    }

    if (ev.entity && ev.entity.kind === ENTITY_KIND.MONSTER) {
      store.selectedTargetId = ev.entity.entityId;
      const dist = chebyshevDistance(store.selfTx, store.selfTy, ev.entity.tx, ev.entity.ty);
      if (dist <= SKILL_SLOTS[0].rangeTiles) {
        triggerSkill(0, 1);
      } else {
        submitPlayerAction({
          kind: QUEUED_ACTION_KIND.MOVE,
          tx: ev.entity.tx,
          ty: ev.entity.ty,
          slotId: 0,
          skillId: 1,
          targetEntityId: 0,
        });
      }
      return;
    }

    submitPlayerAction({
      kind: QUEUED_ACTION_KIND.MOVE,
      tx: ev.tile.tx,
      ty: ev.tile.ty,
      slotId: 0,
      skillId: 1,
      targetEntityId: 0,
    });
  });

  scene.start();
  let lastHudMs = performance.now();
  const uiLoop = (nowMs: number): void => {
    ghostController?.tickFrame(nowMs);
    if (nowMs - lastHudMs >= 80) {
      lastHudMs = nowMs;
      hud?.update();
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
