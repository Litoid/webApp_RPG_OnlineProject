// made by alienGraphs | client/src/Phase4Wiring.ts
import {
  ENTITY_KIND,
  MAP_ID,
  NPC_KIND,
  VAULT_DOOR_BIT,
  getDifficultySpec,
  isInSafeZone,
  type S2CCharacterProfilePacket,
  type S2CDungeonStatePacket,
  type S2CPartySyncPacket,
} from '@rpg/shared';
import type { SoundEngine } from './audio/SoundEngine.js';
import type { WorldStateStore } from './net/WorldStateStore.js';
import type { WsTransport } from './net/WsTransport.js';
import type { AssetManifest } from './render/AssetManifest.js';
import { CharCreateModal } from './ui/CharCreateModal.js';
import type { HudController } from './ui/HudController.js';
import { PartyAndDungeonHud } from './ui/PartyAndDungeonHud.js';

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
  onCharacterProfile(pkt: S2CCharacterProfilePacket): void;
  onDungeonState(pkt: S2CDungeonStatePacket): void;
  onPartySync(pkt: S2CPartySyncPacket): void;
  handleNpcInteract(entityId: number): boolean;
  openStylist(): void;
  syncMapZoneAudio(): void;
  toggleBgm(): boolean;
  refreshFrame(nowMs: number): void;
}

// ===== PHASE 4 COMPOSITION WIRING =====
export function createPhase4Controller(deps: Phase4Deps): Phase4Controller {
  const { hudLayer, store, assets, sound } = deps;

  const charModal = new CharCreateModal(
    assets,
    (classId, hairStyle, hairColor, outfitPalette, name) => {
      deps.transport()?.sendCreateCharacter(classId, hairStyle, hairColor, outfitPalette, name);
      store.charClass = classId;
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
      hairStyle: store.hairStyle,
      hairColor: store.hairColor,
      outfitPalette: store.outfitPalette,
      name: store.charName,
    });
  };

  return {
    charModal,
    partyDungeonHud,
    onCharacterProfile(pkt): void {
      store.applyCharacterProfile(pkt);
      if (pkt.name) deps.hud()?.setPlayerName(pkt.name);
      if (pkt.created === 0) {
        charModal.open('create', {
          classId: pkt.classId,
          hairStyle: pkt.hairStyle,
          hairColor: pkt.hairColor,
          outfitPalette: pkt.outfitPalette,
          name: pkt.name,
        });
      }
    },
    onDungeonState(pkt): void {
      const nextMask = pkt.unlockedDoorMask & 0xff;
      const southJustOpened =
        (prevDoorMask & VAULT_DOOR_BIT.SOUTH_DOOR) === 0 &&
        (nextMask & VAULT_DOOR_BIT.SOUTH_DOOR) !== 0;
      const sanctumJustOpened =
        (prevDoorMask & VAULT_DOOR_BIT.SANCTUM_DOOR) === 0 &&
        (nextMask & VAULT_DOOR_BIT.SANCTUM_DOOR) !== 0;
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
    refreshFrame(nowMs): void {
      partyDungeonHud.update();
      charModal.refreshFrame(nowMs);
    },
  };
}
