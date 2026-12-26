// made by alienGraphs | client/src/ui/HudWindows.ts
import { ITEM_ID, MAP_SIZE, SKILL_SLOTS, type SkillSlotId } from '@rpg/shared';
import type { AssetManifest } from '../render/AssetManifest.js';
import { createBagIcon, createLogIcon, createMoonIcon } from './HudIcons.js';

export const BAG_SLOT_COUNT = 8;
export const BAG_SLOT_ITEMS: readonly number[] = [
  ITEM_ID.JELLOPY,
  ITEM_ID.RED_POTION,
  ITEM_ID.GOLDEN_PORING_CARD,
];
export const BAG_ITEM_NAMES: Readonly<Record<number, string>> = {
  [ITEM_ID.JELLOPY]: 'Xenogel',
  [ITEM_ID.RED_POTION]: 'Nano Medkit',
  [ITEM_ID.GOLDEN_PORING_CARD]: 'Starlight Core Card',
};

export interface BasicInfoRefs {
  root: HTMLDivElement;
  nameEl: HTMLSpanElement;
  jobEl: HTMLSpanElement;
  hpFillEl: HTMLDivElement;
  hpTextEl: HTMLSpanElement;
  spFillEl: HTMLDivElement;
  spTextEl: HTMLSpanElement;
  coordsEl: HTMLSpanElement;
  zoneBadgeEl: HTMLSpanElement;
  sessionBadgeEl: HTMLSpanElement;
}

export interface MinimapRefs {
  root: HTMLDivElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
}

export interface BagRefs {
  root: HTMLDivElement;
  slotIcons: HTMLDivElement[];
  slotQtys: HTMLSpanElement[];
}

export interface SkillAreaRefs {
  root: HTMLDivElement;
  muteBtn: HTMLButtonElement;
  cdOverlays: HTMLDivElement[];
}

export interface LogRefs {
  root: HTMLDivElement;
  monitorDotEl: HTMLSpanElement;
  monitorTextEl: HTMLSpanElement;
  bodyEl: HTMLDivElement;
}

function createMeter(label: string, fillClass: string): { row: HTMLDivElement; fill: HTMLDivElement; text: HTMLSpanElement } {
  const row = document.createElement('div');
  row.className = 'ro-meter-row';
  const lbl = document.createElement('span');
  lbl.className = 'ro-meter-label';
  lbl.textContent = label;
  const track = document.createElement('div');
  track.className = 'ro-meter-track';
  const fill = document.createElement('div');
  fill.className = fillClass;
  const text = document.createElement('span');
  text.className = 'ro-meter-text';
  track.append(fill, text);
  row.append(lbl, track);
  return { row, fill, text };
}

function createIconBtn(id: string, title: string, icon: SVGSVGElement, onClick: () => void): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.id = id;
  btn.type = 'button';
  btn.className = 'ro-btn ro-icon-btn';
  btn.title = title;
  btn.setAttribute('aria-label', title);
  btn.appendChild(icon);
  btn.addEventListener('click', onClick);
  return btn;
}

export function buildBasicInfoWindow(playerName: string, level: number, onTestGhostIdle: () => void): BasicInfoRefs {
  const root = document.createElement('div');
  root.id = 'ro-basic-info';
  root.className = 'ro-window ro-basic-info';
  const title = document.createElement('div');
  title.className = 'ro-titlebar';
  title.textContent = 'Basic Info';
  const body = document.createElement('div');
  body.className = 'ro-window-body';

  const playerRow = document.createElement('div');
  playerRow.className = 'ro-player-row';
  const nameEl = document.createElement('span');
  nameEl.textContent = playerName;
  const jobEl = document.createElement('span');
  jobEl.textContent = `Lv.${level} Starfarer`;
  playerRow.append(nameEl, jobEl);

  const hpRow = createMeter('HP', 'ro-meter-fill-hp');
  const spRow = createMeter('SP', 'ro-meter-fill-sp');

  const metaRow = document.createElement('div');
  metaRow.className = 'ro-meta-row';
  const coordsEl = document.createElement('span');
  coordsEl.textContent = '(64, 64)';
  const zoneBadgeEl = document.createElement('span');
  zoneBadgeEl.className = 'ro-badge ro-badge-safe';
  zoneBadgeEl.textContent = 'Safe';
  const sessionBadgeEl = document.createElement('span');
  sessionBadgeEl.className = 'ro-badge';
  sessionBadgeEl.textContent = 'OFFLINE';
  metaRow.append(coordsEl, zoneBadgeEl, sessionBadgeEl);

  const ghostRow = document.createElement('div');
  ghostRow.className = 'ro-debug-row';
  const ghostBtn = document.createElement('button');
  ghostBtn.id = 'btn-test-ghost';
  ghostBtn.type = 'button';
  ghostBtn.className = 'ro-btn ro-ghost-btn';
  ghostBtn.title = 'Enter Ghost-Idle Mode';
  ghostBtn.setAttribute('aria-label', 'Ghost-Idle');
  const ghostText = document.createElement('span');
  ghostText.textContent = 'Idle';
  ghostBtn.append(createMoonIcon(13), ghostText);
  ghostBtn.addEventListener('click', onTestGhostIdle);
  ghostRow.appendChild(ghostBtn);

  body.append(playerRow, hpRow.row, spRow.row, metaRow, ghostRow);
  root.append(title, body);
  return {
    root, nameEl, jobEl, hpFillEl: hpRow.fill, hpTextEl: hpRow.text,
    spFillEl: spRow.fill, spTextEl: spRow.text, coordsEl, zoneBadgeEl, sessionBadgeEl,
  };
}

export function buildMinimapWindow(onToggle: () => void): MinimapRefs {
  const root = document.createElement('div');
  root.id = 'ro-minimap-win';
  root.className = 'ro-window ro-minimap-win';
  const title = document.createElement('button');
  title.type = 'button';
  title.className = 'ro-titlebar ro-minimap-title';
  title.title = 'Tap to collapse or expand map';
  title.textContent = 'Field Map';
  title.addEventListener('click', onToggle);
  const canvas = document.createElement('canvas');
  canvas.width = MAP_SIZE;
  canvas.height = MAP_SIZE;
  canvas.className = 'ro-minimap-canvas';
  root.append(title, canvas);
  return { root, canvas, ctx: canvas.getContext('2d') };
}

export function buildInventoryWindow(): BagRefs {
  const root = document.createElement('div');
  root.id = 'ro-inventory-win';
  root.className = 'ro-window ro-inventory-win ro-hidden';
  const title = document.createElement('div');
  title.className = 'ro-titlebar';
  title.textContent = 'Bag (Alt+E)';
  const grid = document.createElement('div');
  grid.className = 'ro-window-body ro-bag-grid';
  const slotIcons: HTMLDivElement[] = [];
  const slotQtys: HTMLSpanElement[] = [];
  for (let i = 0; i < BAG_SLOT_COUNT; i++) {
    const slot = document.createElement('div');
    slot.className = 'ro-bag-slot';
    const itemId = BAG_SLOT_ITEMS[i];
    if (itemId !== undefined) {
      slot.title = BAG_ITEM_NAMES[itemId] ?? 'Item';
    }
    const iconWrap = document.createElement('div');
    iconWrap.className = 'ro-bag-icon';
    const qtyEl = document.createElement('span');
    qtyEl.className = 'ro-bag-qty ro-bag-qty-zero';
    qtyEl.textContent = itemId !== undefined ? '0' : '';
    slot.append(iconWrap, qtyEl);
    grid.appendChild(slot);
    slotIcons.push(iconWrap);
    slotQtys.push(qtyEl);
  }
  root.append(title, grid);
  return { root, slotIcons, slotQtys };
}

export function buildSkillAreaWindow(
  assets: AssetManifest,
  muteIcon: SVGSVGElement,
  onToggleInv: () => void,
  onToggleLog: () => void,
  onToggleMute: () => void,
  onTriggerSkill: (slotId: SkillSlotId) => void,
): SkillAreaRefs {
  const root = document.createElement('div');
  root.className = 'ro-skillbar-wrap';
  const quickTools = document.createElement('div');
  quickTools.className = 'ro-quick-tools';
  const invBtn = createIconBtn('btn-toggle-inv', 'Bag', createBagIcon(20), onToggleInv);
  const logBtn = createIconBtn('btn-toggle-log', 'Log', createLogIcon(20), onToggleLog);
  const muteBtn = createIconBtn('btn-toggle-mute', 'Mute Audio', muteIcon, onToggleMute);
  quickTools.append(invBtn, logBtn, muteBtn);

  const skillBar = document.createElement('div');
  skillBar.id = 'ro-skillbar';
  skillBar.className = 'ro-window ro-skillbar';
  const names = ['Astral Bolt', 'Nano Mend', 'Solar Nova'];
  const cdOverlays: HTMLDivElement[] = [];
  for (let i = 0; i < SKILL_SLOTS.length; i++) {
    const spec = SKILL_SLOTS[i]!;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = `btn-skill-f${i + 1}`;
    btn.className = 'ro-skill-slot';
    btn.title = `F${i + 1} ${names[i]} (${spec.spCost} SP)`;
    const img = document.createElement('img');
    img.src = assets.getSkillIconUrl(i);
    img.alt = names[i] ?? 'Skill';
    const keyTag = document.createElement('span');
    keyTag.className = 'ro-skill-key';
    keyTag.textContent = `F${i + 1}`;
    const spTag = document.createElement('span');
    spTag.className = 'ro-skill-sp';
    spTag.textContent = `${spec.spCost}`;
    const cdEl = document.createElement('div');
    cdEl.className = 'ro-skill-cd';
    cdOverlays.push(cdEl);
    btn.append(img, keyTag, spTag, cdEl);
    btn.addEventListener('click', () => onTriggerSkill(spec.slotId as SkillSlotId));
    skillBar.appendChild(btn);
  }
  root.append(quickTools, skillBar);
  return { root, muteBtn, cdOverlays };
}

export function buildLogWindow(): LogRefs {
  const root = document.createElement('div');
  root.id = 'ro-log-win';
  root.className = 'ro-log-win';
  const monitorRow = document.createElement('div');
  monitorRow.id = 'ro-monitor-row';
  monitorRow.className = 'ro-monitor-row';
  const monitorDotEl = document.createElement('span');
  monitorDotEl.className = 'ro-mon-dot ro-mon-offline';
  const monitorTextEl = document.createElement('span');
  monitorTextEl.className = 'ro-mon-text';
  monitorTextEl.textContent = '0fps 0ms | --ms | 0p/s 0B/s';
  monitorRow.append(monitorDotEl, monitorTextEl);
  const bodyEl = document.createElement('div');
  bodyEl.className = 'ro-log-body';
  root.append(monitorRow, bodyEl);
  return { root, monitorDotEl, monitorTextEl, bodyEl };
}
