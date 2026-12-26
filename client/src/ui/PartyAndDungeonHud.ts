// made by alienGraphs | client/src/ui/PartyAndDungeonHud.ts
import {
  CHAR_CLASS,
  DIFFICULTY_MODE,
  ENTITY_KIND,
  MAP_ID,
  PARTY_SUBOP,
  VAULT_DOOR_BIT,
  getDifficultySpec,
  getMapSpec,
} from '@rpg/shared';
import type { WorldStateStore } from '../net/WorldStateStore.js';

export interface PartyDungeonCallbacks {
  onPartyOp: (subOp: number, targetEntityId: number) => void;
  onSetDifficulty: (difficulty: number) => void;
}

// ===== PARTY SIDEBAR & VOID VAULT HUD =====
export class PartyAndDungeonHud {
  readonly partyRoot: HTMLDivElement;
  readonly dungeonRoot: HTMLDivElement;
  private readonly store: WorldStateStore;
  private readonly callbacks: PartyDungeonCallbacks;

  private soloRowEl!: HTMLDivElement;
  private inviteSelectedBtn!: HTMLButtonElement;
  private inviteBannerEl!: HTMLDivElement;
  private partyCardEl!: HTMLDivElement;
  private membersListEl!: HTMLDivElement;
  private inviteInPartyBtn!: HTMLButtonElement;

  private diffBarEl!: HTMLDivElement;
  private diffBtns: HTMLButtonElement[] = [];
  private vaultChipEl!: HTMLDivElement;
  private vaultTextEl!: HTMLSpanElement;
  private eliteBadgeEl!: HTMLSpanElement;

  private lastPartySig = '';
  private lastDungeonSig = '';

  constructor(store: WorldStateStore, callbacks: PartyDungeonCallbacks) {
    this.store = store;
    this.callbacks = callbacks;
    this.partyRoot = document.createElement('div');
    this.partyRoot.id = 'p4-party-hud';
    this.partyRoot.className = 'p4-party-box';
    this.dungeonRoot = document.createElement('div');
    this.dungeonRoot.id = 'p4-dungeon-hud';
    this.dungeonRoot.className = 'p4-dungeon-hud';
    this.buildPartyDom();
    this.buildDungeonDom();
  }

  mount(rootEl: HTMLElement): void {
    rootEl.append(this.partyRoot, this.dungeonRoot);
    this.update();
  }

  update(): void {
    this.updateParty();
    this.updateDungeon();
  }

  private getSelectedOtherPlayerId(): number {
    const id = this.store.selectedTargetId;
    if (!id || id === this.store.selfId) return 0;
    const ent = this.store.getEntityById(id);
    if (!ent || ent.kind !== ENTITY_KIND.PLAYER) return 0;
    return id;
  }

  private updateParty(): void {
    const selPlayerId = this.getSelectedOtherPlayerId();
    const members = this.store.partyMembers;
    const inParty = this.store.partyId > 0 && members.length > 0;
    const pendingId = this.store.pendingInvitePartyId;
    const sig = `${this.store.partyId}|${pendingId}|${selPlayerId}|${members.map((m) => `${m.entityId}:${m.hp}/${m.maxHp}:${m.level}:${m.mapId}:${m.classId}`).join(',')}`;
    if (sig === this.lastPartySig) return;
    this.lastPartySig = sig;

    this.soloRowEl.classList.toggle('ro-hidden', inParty);
    this.inviteSelectedBtn.classList.toggle('ro-hidden', selPlayerId === 0);
    this.inviteBannerEl.classList.toggle('ro-hidden', inParty || pendingId === 0);
    this.partyCardEl.classList.toggle('ro-hidden', !inParty);
    this.inviteInPartyBtn.classList.toggle('ro-hidden', selPlayerId === 0);

    if (!inParty) return;
    this.membersListEl.textContent = '';
    for (let i = 0; i < members.length; i++) {
      const m = members[i]!;
      const row = document.createElement('div');
      row.className = 'p4-party-member';
      const top = document.createElement('div');
      top.className = 'p4-pm-top';
      const name = document.createElement('span');
      name.className = 'p4-pm-name';
      const clsGlyph = m.classId === CHAR_CLASS.MAGICK_ARCHER ? '🏹' : '⚔';
      const crown = m.entityId === this.store.partyLeaderId ? '★ ' : '';
      name.textContent = `${crown}${clsGlyph} ${m.name || `Hero #${m.entityId}`}`;
      const meta = document.createElement('span');
      meta.className = 'p4-pm-meta';
      const mapShort = getMapSpec(m.mapId).shortName;
      meta.textContent = `L${m.level} · ${mapShort}`;
      top.append(name, meta);

      const hpTrack = document.createElement('div');
      hpTrack.className = 'p4-pm-hp';
      const hpFill = document.createElement('div');
      hpFill.className = 'p4-pm-hp-fill';
      const pct = Math.max(0, Math.min(100, (m.hp / Math.max(1, m.maxHp)) * 100));
      hpFill.style.width = `${pct}%`;
      hpTrack.appendChild(hpFill);
      row.append(top, hpTrack);
      this.membersListEl.appendChild(row);
    }
  }

  private updateDungeon(): void {
    const mapId = this.store.currentMapId;
    const inTown = mapId === MAP_ID.STARHAVEN_BASE || mapId === MAP_ID.NEBULA_OUTPOST;
    const inVault = mapId === MAP_ID.VOID_VAULT;
    const diff = this.store.difficulty;
    const mask = this.store.unlockedDoorsMask;
    const r0 = this.store.room0Remaining;
    const r1 = this.store.room1Remaining;
    const elite = this.store.eliteAlive;
    const sig = `${mapId}|${diff}|${mask}|${r0}|${r1}|${elite}`;
    if (sig === this.lastDungeonSig) return;
    this.lastDungeonSig = sig;

    this.diffBarEl.classList.toggle('ro-hidden', !inTown && !inVault);
    for (let i = 0; i < this.diffBtns.length; i++) {
      const btn = this.diffBtns[i]!;
      btn.className = i === diff ? `p4-diff-btn is-active-${i}` : 'p4-diff-btn';
      btn.disabled = inVault;
    }

    this.vaultChipEl.classList.toggle('ro-hidden', !inVault);
    if (!inVault) return;
    const d1 = (mask & VAULT_DOOR_BIT.SOUTH_DOOR) !== 0 ? 'Open' : 'Sealed';
    const d2 = (mask & VAULT_DOOR_BIT.SANCTUM_DOOR) !== 0 ? 'Open' : 'Sealed';
    const diffLabel = getDifficultySpec(diff).label;
    this.vaultTextEl.textContent = `${diffLabel} · R1: ${r0} (${d1}) | R2: ${r1} (${d2}) | Boss`;
    this.eliteBadgeEl.classList.toggle('ro-hidden', elite === 0);
  }

  private buildPartyDom(): void {
    this.soloRowEl = document.createElement('div');
    this.soloRowEl.className = 'p4-party-actions';
    const createBtn = document.createElement('button');
    createBtn.type = 'button';
    createBtn.className = 'ro-btn';
    createBtn.textContent = '+ Party';
    createBtn.addEventListener('click', () => this.callbacks.onPartyOp(PARTY_SUBOP.CREATE, 0));

    this.inviteSelectedBtn = document.createElement('button');
    this.inviteSelectedBtn.type = 'button';
    this.inviteSelectedBtn.className = 'ro-btn ro-btn-primary ro-hidden';
    this.inviteSelectedBtn.textContent = 'Invite';
    this.inviteSelectedBtn.addEventListener('click', () => {
      const id = this.getSelectedOtherPlayerId();
      if (id > 0) this.callbacks.onPartyOp(PARTY_SUBOP.INVITE, id);
    });
    this.soloRowEl.append(createBtn, this.inviteSelectedBtn);

    this.inviteBannerEl = document.createElement('div');
    this.inviteBannerEl.className = 'p4-invite-banner ro-hidden';
    const invTxt = document.createElement('span');
    invTxt.textContent = 'Party Invite!';
    const invBtns = document.createElement('div');
    invBtns.className = 'p4-party-actions';
    const acceptBtn = document.createElement('button');
    acceptBtn.type = 'button';
    acceptBtn.className = 'ro-btn ro-btn-primary';
    acceptBtn.textContent = 'Join Party';
    acceptBtn.addEventListener('click', () => this.callbacks.onPartyOp(PARTY_SUBOP.ACCEPT, 0));
    const declineBtn = document.createElement('button');
    declineBtn.type = 'button';
    declineBtn.className = 'ro-btn';
    declineBtn.textContent = 'Decline';
    declineBtn.addEventListener('click', () => {
      this.store.pendingInvitePartyId = 0;
      this.updateParty();
    });
    invBtns.append(acceptBtn, declineBtn);
    this.inviteBannerEl.append(invTxt, invBtns);

    this.partyCardEl = document.createElement('div');
    this.partyCardEl.className = 'p4-party-card ro-hidden';
    const hdr = document.createElement('div');
    hdr.className = 'p4-party-hdr';
    const title = document.createElement('span');
    title.textContent = 'Party';
    const pill = document.createElement('span');
    pill.className = 'p4-coop-pill';
    pill.textContent = '+20% Co-op EXP';
    hdr.append(title, pill);

    this.membersListEl = document.createElement('div');
    const foot = document.createElement('div');
    foot.className = 'p4-party-actions';
    this.inviteInPartyBtn = document.createElement('button');
    this.inviteInPartyBtn.type = 'button';
    this.inviteInPartyBtn.className = 'ro-btn ro-btn-primary ro-hidden';
    this.inviteInPartyBtn.textContent = 'Invite Sel.';
    this.inviteInPartyBtn.addEventListener('click', () => {
      const id = this.getSelectedOtherPlayerId();
      if (id > 0) this.callbacks.onPartyOp(PARTY_SUBOP.INVITE, id);
    });
    const leaveBtn = document.createElement('button');
    leaveBtn.type = 'button';
    leaveBtn.className = 'ro-btn';
    leaveBtn.textContent = 'Leave';
    leaveBtn.addEventListener('click', () => this.callbacks.onPartyOp(PARTY_SUBOP.LEAVE, 0));
    foot.append(this.inviteInPartyBtn, leaveBtn);
    this.partyCardEl.append(hdr, this.membersListEl, foot);

    this.partyRoot.append(this.soloRowEl, this.inviteBannerEl, this.partyCardEl);
  }

  private buildDungeonDom(): void {
    this.diffBarEl = document.createElement('div');
    this.diffBarEl.className = 'p4-diff-bar ro-hidden';
    const modes = [DIFFICULTY_MODE.NORMAL, DIFFICULTY_MODE.NIGHTMARE, DIFFICULTY_MODE.HELL];
    for (let i = 0; i < modes.length; i++) {
      const mode = modes[i]!;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'p4-diff-btn';
      btn.textContent = getDifficultySpec(mode).label;
      btn.addEventListener('click', () => this.callbacks.onSetDifficulty(mode));
      this.diffBtns.push(btn);
      this.diffBarEl.appendChild(btn);
    }

    this.vaultChipEl = document.createElement('div');
    this.vaultChipEl.className = 'p4-vault-chip ro-hidden';
    this.vaultTextEl = document.createElement('span');
    this.vaultTextEl.textContent = 'Void Vault';
    this.eliteBadgeEl = document.createElement('span');
    this.eliteBadgeEl.className = 'p4-elite-badge ro-hidden';
    this.eliteBadgeEl.textContent = 'HELL ELITE ACTIVE';
    this.vaultChipEl.append(this.vaultTextEl, this.eliteBadgeEl);

    this.dungeonRoot.append(this.diffBarEl, this.vaultChipEl);
  }
}
