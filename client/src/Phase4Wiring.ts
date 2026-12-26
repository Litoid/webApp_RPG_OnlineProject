// made by alienGraphs | client/src/Phase4Wiring.ts
import {
  ENTITY_KIND,
  MAP_ID,
  NPC_KIND,
  SOCIAL_ACTION,
  VAULT_DOOR_BIT,
  getDifficultySpec,
  isInSafeZone,
  type S2CCharacterProfilePacket,
  type S2CDungeonStatePacket,
  type S2CPartySyncPacket,
  type S2CSocialEventPacket,
} from '@rpg/shared';
import type { SoundEngine } from './audio/SoundEngine.js';
import type { WorldStateStore } from './net/WorldStateStore.js';
import type { WsTransport } from './net/WsTransport.js';
import type { AssetManifest } from './render/AssetManifest.js';
import { CharCreateModal } from './ui/CharCreateModal.js';
import type { HudController } from './ui/HudController.js';
import { PartyAndDungeonHud } from './ui/PartyAndDungeonHud.js';
import { PlayerActionWheel } from './ui/PlayerActionWheel.js';

export interface Phase4Deps {
  hudLayer: HTMLElement;
  store: WorldStateStore;
  assets: AssetManifest;
  sound: SoundEngine;
  transport: () => WsTransport | null;
  hud: () => HudController | null;
}

export interface Phase4Controller {
  readonly charModal: CharCreateModal;
  readonly partyDungeonHud: PartyAndDungeonHud;
  readonly actionWheel: PlayerActionWheel;
  onCharacterProfile(pkt: S2CCharacterProfilePacket): void;
  onDungeonState(pkt: S2CDungeonStatePacket): void;
  onPartySync(pkt: S2CPartySyncPacket): void;
  onSocialEvent(pkt: S2CSocialEventPacket): void;
  openPlayerWheel(sx: number, sy: number, entityId: number, name?: string): void;
  handleNpcInteract(entityId: number): boolean;
  openStylist(): void;
  syncMapZoneAudio(): void;
  toggleBgm(): boolean;
  toggleFullscreen(): void;
  refreshFrame(nowMs: number): void;
}

// ===== PHASE 4 COMPOSITION WIRING =====
export function createPhase4Controller(deps: Phase4Deps): Phase4Controller {
  const { hudLayer, store, assets, sound } = deps;

  const charModal = new CharCreateModal(
    assets,
    (classId, hairStyle, hairColor, outfitPalette, name, gender, difficulty) => {
      const wasCreate = !store.charCreated;
      deps.transport()?.sendCreateCharacter(classId, hairStyle, hairColor, outfitPalette, name, gender);
      if (wasCreate && difficulty !== store.difficulty) {
        deps.transport()?.sendSetDifficulty(difficulty);
        store.difficulty = difficulty;
      }
      store.charClass = classId;
      store.gender = gender & 1;
      store.hairStyle = hairStyle;
      store.hairColor = hairColor;
      store.outfitPalette = outfitPalette;
      store.charName = name;
      store.charCreated = true;
      deps.hud()?.setPlayerName(name);
      deps.hud()?.showToast(`Welcome, ${name}!`);
      sound.playPartyChime();
    },
  );
  hudLayer.appendChild(charModal.root);

  const partyDungeonHud = new PartyAndDungeonHud(store, {
    onPartyOp: (subOp, targetEntityId) => {
      deps.transport()?.sendPartyOp(subOp, targetEntityId);
      sound.playPartyChime();
    },
    onSetDifficulty: (difficulty) => {
      deps.transport()?.sendSetDifficulty(difficulty);
      const spec = getDifficultySpec(difficulty);
      deps.hud()?.showToast(`Void Vault set to ${spec.label}`);
      sound.playDoorUnlock();
    },
  });
  partyDungeonHud.mount(hudLayer);

  const actionWheel = new PlayerActionWheel({
    onDuel: (targetId) => {
      deps.transport()?.sendSocialOp(SOCIAL_ACTION.DUEL_REQ, targetId);
      deps.hud()?.showToast('Duel challenge sent!', 1800);
      sound.playPartyChime();
    },
    onPartyInvite: (subOp, targetId) => {
      deps.transport()?.sendPartyOp(subOp, targetId);
      deps.hud()?.showToast('Party invite sent!', 1800);
      sound.playPartyChime();
    },
    onTrade: (targetId) => {
      deps.transport()?.sendSocialOp(SOCIAL_ACTION.TRADE_REQ, targetId);
      deps.hud()?.showToast('Trade request sent!', 1800);
      sound.playPartyChime();
    },
    onFriend: (targetId) => {
      deps.transport()?.sendSocialOp(SOCIAL_ACTION.FRIEND_REQ, targetId);
      deps.hud()?.showToast('Friend request sent!', 1800);
      sound.playPartyChime();
    },
    onSendDm: (targetId, text) => {
      deps.transport()?.sendSocialOp(SOCIAL_ACTION.DM, targetId, text);
      deps.hud()?.appendLog(`[DM → #${targetId}]: ${text}`);
      sound.playPartyChime();
    },
  });
  actionWheel.mount(hudLayer);

  // Incoming social request banner (Duel / Trade / Friend)
  const socialBanner = document.createElement('div');
  socialBanner.id = 'p4-social-banner';
  socialBanner.className = 'p4-social-banner ro-hidden';
  hudLayer.appendChild(socialBanner);

  const showSocialBanner = (
    label: string,
    acceptText: string,
    onAccept: () => void,
    onDecline: () => void,
  ): void => {
    socialBanner.textContent = '';
    const msg = document.createElement('span');
    msg.className = 'p4-social-msg';
    msg.textContent = label;
    const btns = document.createElement('div');
    btns.className = 'p4-party-actions';
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'ro-btn ro-btn-primary';
    ok.textContent = acceptText;
    ok.addEventListener('click', () => {
      socialBanner.classList.add('ro-hidden');
      onAccept();
    });
    const no = document.createElement('button');
    no.type = 'button';
    no.className = 'ro-btn';
    no.textContent = 'Decline';
    no.addEventListener('click', () => {
      socialBanner.classList.add('ro-hidden');
      onDecline();
    });
    btns.append(ok, no);
    socialBanner.append(msg, btns);
    socialBanner.classList.remove('ro-hidden');
    sound.playPartyChime();
  };

  let prevDoorMask = store.unlockedDoorsMask;
  let prevPendingInvite = store.pendingInvitePartyId;
  let prevPartyId = store.partyId;
  let lastZoneMapId = -1;
  let lastZoneSafe = true;

  const syncMapZoneAudio = (): void => {
    const mapId = store.currentMapId;
    const inSafe = mapId === MAP_ID.STARHAVEN_BASE || isInSafeZone(store.selfTx, store.selfTy);
    if (mapId !== lastZoneMapId || inSafe !== lastZoneSafe) {
      lastZoneMapId = mapId;
      lastZoneSafe = inSafe;
      sound.setMapZone(mapId, inSafe);
    }
  };

  const openStylist = (): void => {
    charModal.open('stylist', {
      classId: store.charClass,
      gender: store.gender,
      hairStyle: store.hairStyle,
      hairColor: store.hairColor,
      outfitPalette: store.outfitPalette,
      difficulty: store.difficulty,
      name: store.charName,
    });
  };

  const toggleFullscreen = (): void => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void>;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    const active = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
    if (active) {
      const exitFn = doc.exitFullscreen ?? doc.webkitExitFullscreen;
      if (exitFn) void Promise.resolve(exitFn.call(doc)).catch(() => {});
      deps.hud()?.setFullscreenActive(false);
    } else {
      const reqFn = root.requestFullscreen ?? root.webkitRequestFullscreen;
      if (reqFn) {
        void Promise.resolve(reqFn.call(root)).then(() => {
          deps.hud()?.setFullscreenActive(true);
          const orient = screen.orientation as (ScreenOrientation & { lock?: (m: string) => Promise<void> }) | undefined;
          if (orient?.lock && 'ontouchstart' in window) void orient.lock('landscape').catch(() => {});
        }).catch(() => {});
      }
    }
  };

  return {
    charModal,
    partyDungeonHud,
    actionWheel,
    onCharacterProfile(pkt): void {
      store.applyCharacterProfile(pkt);
      if (pkt.name) deps.hud()?.setPlayerName(pkt.name);
      if (pkt.created === 0) {
        charModal.open('create', {
          classId: pkt.classId,
          gender: pkt.gender ?? 0,
          hairStyle: pkt.hairStyle,
          hairColor: pkt.hairColor,
          outfitPalette: pkt.outfitPalette,
          difficulty: pkt.difficulty,
          name: pkt.name || store.charName,
        });
      }
    },
    onDungeonState(pkt): void {
      const nextMask = pkt.unlockedDoorMask & 0xff;
      const southJustOpened = (prevDoorMask & VAULT_DOOR_BIT.SOUTH_DOOR) === 0 && (nextMask & VAULT_DOOR_BIT.SOUTH_DOOR) !== 0;
      const sanctumJustOpened = (prevDoorMask & VAULT_DOOR_BIT.SANCTUM_DOOR) === 0 && (nextMask & VAULT_DOOR_BIT.SANCTUM_DOOR) !== 0;
      prevDoorMask = nextMask;
      store.applyDungeonState(pkt);
      if (southJustOpened || sanctumJustOpened) {
        sound.playDoorUnlock();
        const label = sanctumJustOpened ? 'Sanctum Seal Broken!' : 'Vault South Door Unlocked!';
        deps.hud()?.showToast(label, 3000);
        deps.hud()?.appendLog(label);
      }
      partyDungeonHud.update();
    },
    onPartySync(pkt): void {
      store.applyPartySync(pkt);
      if (store.pendingInvitePartyId > 0 && store.pendingInvitePartyId !== prevPendingInvite) {
        sound.playPartyChime();
        deps.hud()?.showToast('Party invite received!');
      } else if (store.partyId > 0 && store.partyId !== prevPartyId) {
        sound.playPartyChime();
        deps.hud()?.showToast('Joined party! +20% Co-op EXP');
      }
      prevPendingInvite = store.pendingInvitePartyId;
      prevPartyId = store.partyId;
      partyDungeonHud.update();
    },
    onSocialEvent(pkt): void {
      const sender = pkt.srcName || `Hero #${pkt.srcEntityId}`;
      if (pkt.subOp === SOCIAL_ACTION.DUEL_REQ) {
        showSocialBanner(
          `⚔ ${sender} challenged you to a Duel!`,
          'Accept Duel',
          () => deps.transport()?.sendSocialOp(SOCIAL_ACTION.DUEL_ACCEPT, pkt.srcEntityId),
          () => deps.transport()?.sendSocialOp(SOCIAL_ACTION.DUEL_DECLINE, pkt.srcEntityId),
        );
      } else if (pkt.subOp === SOCIAL_ACTION.DUEL_ACCEPT) {
        store.duelOpponentId = pkt.srcEntityId === store.selfId ? pkt.dstEntityId : pkt.srcEntityId;
        store.duelActive = true;
        deps.hud()?.showToast(`Duel Started vs ${sender}!`, 3000);
        deps.hud()?.appendLog(`⚔ Duel started vs ${sender}!`);
        sound.playDoorUnlock();
      } else if (pkt.subOp === SOCIAL_ACTION.DUEL_DECLINE) {
        deps.hud()?.showToast(`${sender} declined the duel.`, 2000);
      } else if (pkt.subOp === SOCIAL_ACTION.TRADE_REQ) {
        showSocialBanner(
          `💱 ${sender} wants to trade!`,
          'Accept',
          () => deps.hud()?.showToast(`Trade window opened with ${sender}`, 2200),
          () => deps.hud()?.showToast('Trade declined', 1600),
        );
      } else if (pkt.subOp === SOCIAL_ACTION.FRIEND_REQ) {
        showSocialBanner(
          `★ ${sender} sent a Friend Request!`,
          'Add Friend',
          () => {
            if (!store.friends.includes(sender)) store.friends.push(sender);
            deps.hud()?.showToast(`${sender} added to Friends!`, 2400);
          },
          () => deps.hud()?.showToast('Friend request declined', 1600),
        );
      } else if (pkt.subOp === SOCIAL_ACTION.DM) {
        deps.hud()?.appendLog(`[DM from ${sender}]: ${pkt.text}`);
        deps.hud()?.showToast(`DM from ${sender}: ${pkt.text.slice(0, 32)}`, 3200);
        sound.playPartyChime();
      }
    },
    openPlayerWheel(sx, sy, entityId, name): void {
      if (entityId <= 0 || entityId === store.selfId) return;
      actionWheel.open(sx, sy, entityId, name);
    },
    handleNpcInteract(entityId): boolean {
      const ent = store.getEntityById(entityId);
      if (!ent) return false;
      if (ent.kind === ENTITY_KIND.NPC && ent.archetypeOrItemId === NPC_KIND.STYLIST) {
        sound.playPartyChime();
        openStylist();
        return true;
      }
      return false;
    },
    openStylist,
    syncMapZoneAudio,
    toggleBgm(): boolean {
      const muted = sound.toggleBgm();
      deps.hud()?.setBgmMuted(muted);
      return muted;
    },
    toggleFullscreen,
    refreshFrame(nowMs): void {
      partyDungeonHud.update();
      charModal.refreshFrame(nowMs);
    },
  };
}
