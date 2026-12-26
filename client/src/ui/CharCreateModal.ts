// made by alienGraphs | client/src/ui/CharCreateModal.ts
import {
  CHAR_CLASS,
  CHAR_GENDER,
  CLASS_SPECS,
  DIFFICULTY_MODE,
  ENTITY_ANIM_STATE,
  HAIR_COLOR_SPECS,
  HAIR_STYLE_NAMES,
  OUTFIT_PALETTE_SPECS,
  getDifficultySpec,
} from '@rpg/shared';
import type { AssetManifest } from '../render/AssetManifest.js';
import { drawPlayerWithPose } from '../render/SpritePoseRenderer.js';

const PREVIEW_POSES: readonly { readonly id: number; readonly label: string }[] = [
  { id: ENTITY_ANIM_STATE.IDLE, label: 'Idle' },
  { id: ENTITY_ANIM_STATE.WALK, label: 'Walk' },
  { id: ENTITY_ANIM_STATE.WALK, label: 'Run' },
  { id: ENTITY_ANIM_STATE.ATTACK, label: 'Attack' },
  { id: ENTITY_ANIM_STATE.HIT, label: 'Hit' },
  { id: ENTITY_ANIM_STATE.DASH, label: 'Dash' },
  { id: ENTITY_ANIM_STATE.DEAD, label: 'Defeated' },
] as const;

export type CharModalMode = 'create' | 'stylist';

export interface CharModalInitial {
  classId: number;
  gender?: number;
  hairStyle: number;
  hairColor: number;
  outfitPalette: number;
  difficulty?: number;
  name: string;
}

export type CharConfirmHandler = (
  classId: number,
  hairStyle: number,
  hairColor: number,
  outfitPalette: number,
  name: string,
  gender: number,
  difficulty: number,
) => void;

type Dir5 = 0 | 1 | 2 | 3 | 4;

// ===== CHARACTER CREATION & STYLIST MODAL =====
export class CharCreateModal {
  readonly root: HTMLDivElement;
  private readonly assets: AssetManifest;
  private readonly onConfirm: CharConfirmHandler;

  private titleEl!: HTMLSpanElement;
  private closeBtn!: HTMLButtonElement;
  private previewCanvas!: HTMLCanvasElement;
  private previewCtx!: CanvasRenderingContext2D;
  private poseBtn!: HTMLButtonElement;
  private nameInput!: HTMLInputElement;
  private confirmBtn!: HTMLButtonElement;
  private diffBlock!: HTMLDivElement;
  private genderBtns: HTMLButtonElement[] = [];
  private diffBtns: HTMLButtonElement[] = [];
  private classCards: HTMLButtonElement[] = [];
  private classImgs: HTMLImageElement[] = [];
  private hairStyleBtns: HTMLButtonElement[] = [];
  private hairColorBtns: HTMLButtonElement[] = [];
  private outfitBtns: HTMLButtonElement[] = [];

  private mode: CharModalMode = 'create';
  private isOpen = false;
  private classId: number = CHAR_CLASS.MAGI_FIGHTER;
  private gender: number = CHAR_GENDER.MALE;
  private hairStyle = 0;
  private hairColor = 0;
  private outfitPalette = 0;
  private difficulty: number = DIFFICULTY_MODE.NORMAL;
  private previewDir: Dir5 = 0;
  private poseIdx = 0;
  private lastDrawMs = 0;

  constructor(assets: AssetManifest, onConfirm: CharConfirmHandler) {
    this.assets = assets;
    this.onConfirm = onConfirm;
    this.root = document.createElement('div');
    this.root.id = 'p4-char-modal';
    this.root.className = 'p4-char-overlay ro-hidden';
    this.buildDom();
  }

  isVisible(): boolean {
    return this.isOpen;
  }

  open(mode: CharModalMode, initial: CharModalInitial): void {
    this.mode = mode;
    this.isOpen = true;
    this.classId = initial.classId === CHAR_CLASS.MAGICK_ARCHER ? CHAR_CLASS.MAGICK_ARCHER : CHAR_CLASS.MAGI_FIGHTER;
    this.gender = (initial.gender ?? 0) & 1;
    this.hairStyle = Math.max(0, Math.min(HAIR_STYLE_NAMES.length - 1, initial.hairStyle | 0));
    this.hairColor = Math.max(0, Math.min(HAIR_COLOR_SPECS.length - 1, initial.hairColor | 0));
    this.outfitPalette = Math.max(0, Math.min(OUTFIT_PALETTE_SPECS.length - 1, initial.outfitPalette | 0));
    this.difficulty = Math.max(0, Math.min(2, (initial.difficulty ?? 0) | 0));
    this.poseIdx = 0;
    this.nameInput.value = initial.name || '';
    this.titleEl.textContent = mode === 'create' ? 'Forge Your Hero' : 'Stylist Lumina — Salon';
    this.confirmBtn.textContent = mode === 'create' ? 'Enter Starfields' : 'Apply Style';
    this.closeBtn.classList.toggle('ro-hidden', mode === 'create');
    this.diffBlock.classList.toggle('ro-hidden', mode !== 'create');
    this.updatePoseLabel();
    this.refreshPortraits();
    this.syncSelection();
    this.root.classList.remove('ro-hidden');
    this.drawPreview(typeof performance !== 'undefined' ? performance.now() : Date.now());
  }

  close(): void {
    this.isOpen = false;
    this.root.classList.add('ro-hidden');
  }

  refreshFrame(nowMs: number): void {
    if (!this.isOpen) return;
    if (nowMs - this.lastDrawMs < 33) return;
    this.drawPreview(nowMs);
  }

  private updatePoseLabel(): void {
    const pose = PREVIEW_POSES[this.poseIdx] ?? { id: 0, label: 'Idle' };
    if (this.poseBtn) this.poseBtn.textContent = `Pose: ${pose.label}`;
  }

  private drawPreview(nowMs: number): void {
    this.lastDrawMs = nowMs;
    const ctx = this.previewCtx;
    ctx.clearRect(0, 0, 128, 128);

    ctx.save();
    ctx.fillStyle = 'rgba(130, 165, 255, 0.24)';
    ctx.beginPath();
    ctx.ellipse(64, 108, 34, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const pose = PREVIEW_POSES[this.poseIdx] ?? { id: 0, label: 'Idle' };
    const frameIdx = Math.floor(nowMs / 160) % 4;
    const frame = this.assets.getPlayerAppearanceFrame(
      this.classId,
      this.hairStyle,
      this.hairColor,
      this.outfitPalette,
      this.previewDir,
      pose.id,
      frameIdx,
      this.gender,
    );
    if (frame) {
      const w = (frame as HTMLImageElement).width || 64;
      const h = (frame as HTMLImageElement).height || 64;
      const scale = Math.min(96 / Math.max(1, w), 96 / Math.max(1, h));
      const dw = w * scale;
      const dh = h * scale;
      ctx.imageSmoothingEnabled = false;
      drawPlayerWithPose(ctx, frame as CanvasImageSource, 64, 106, dw, dh, pose.id, false, nowMs);
    }
  }

  private refreshPortraits(): void {
    for (let i = 0; i < CLASS_SPECS.length; i++) {
      const spec = CLASS_SPECS[i]!;
      const img = this.classImgs[i];
      if (!img) continue;
      const url = this.assets.getPortraitUrl('normal', spec.id, this.gender);
      if (url) img.src = url;
    }
  }

  private syncSelection(): void {
    for (let i = 0; i < this.genderBtns.length; i++) {
      this.genderBtns[i]?.classList.toggle('is-selected', this.gender === i);
    }
    for (let i = 0; i < this.diffBtns.length; i++) {
      this.diffBtns[i]?.classList.toggle('is-selected', this.difficulty === i);
    }
    for (let i = 0; i < CLASS_SPECS.length; i++) {
      this.classCards[i]?.classList.toggle('is-selected', this.classId === CLASS_SPECS[i]!.id);
    }
    for (let i = 0; i < this.hairStyleBtns.length; i++) {
      this.hairStyleBtns[i]?.classList.toggle('is-selected', this.hairStyle === i);
    }
    for (let i = 0; i < this.hairColorBtns.length; i++) {
      this.hairColorBtns[i]?.classList.toggle('is-selected', this.hairColor === i);
    }
    for (let i = 0; i < this.outfitBtns.length; i++) {
      this.outfitBtns[i]?.classList.toggle('is-selected', this.outfitPalette === i);
    }
  }

  private buildDom(): void {
    const win = document.createElement('div');
    win.className = 'p4-char-win';

    const hdr = document.createElement('div');
    hdr.className = 'p4-char-hdr';
    this.titleEl = document.createElement('span');
    this.titleEl.className = 'p4-char-title';
    this.titleEl.textContent = 'Forge Your Hero';
    this.closeBtn = document.createElement('button');
    this.closeBtn.type = 'button';
    this.closeBtn.className = 'spark-close-btn';
    this.closeBtn.textContent = '×';
    this.closeBtn.addEventListener('click', () => this.close());
    hdr.append(this.titleEl, this.closeBtn);

    const body = document.createElement('div');
    body.className = 'p4-char-body';

    const previewCol = document.createElement('div');
    previewCol.className = 'p4-preview-col';
    this.previewCanvas = document.createElement('canvas');
    this.previewCanvas.width = 128;
    this.previewCanvas.height = 128;
    this.previewCanvas.className = 'p4-preview-canvas';
    this.previewCtx = this.previewCanvas.getContext('2d')!;

    const pActions = document.createElement('div');
    pActions.className = 'p4-preview-actions';
    const rotBtn = document.createElement('button');
    rotBtn.type = 'button';
    rotBtn.className = 'ro-btn';
    rotBtn.textContent = '↻ Rotate';
    rotBtn.addEventListener('click', () => {
      this.previewDir = ((this.previewDir + 1) % 5) as Dir5;
      this.drawPreview(typeof performance !== 'undefined' ? performance.now() : Date.now());
    });
    this.poseBtn = document.createElement('button');
    this.poseBtn.type = 'button';
    this.poseBtn.className = 'ro-btn';
    this.poseBtn.textContent = 'Pose: Idle';
    this.poseBtn.addEventListener('click', () => {
      this.poseIdx = (this.poseIdx + 1) % PREVIEW_POSES.length;
      this.updatePoseLabel();
      this.drawPreview(typeof performance !== 'undefined' ? performance.now() : Date.now());
    });
    pActions.append(rotBtn, this.poseBtn);

    const nameLbl = document.createElement('div');
    nameLbl.className = 'p4-field-lbl';
    nameLbl.style.alignSelf = 'flex-start';
    nameLbl.textContent = 'Hero Name';
    this.nameInput = document.createElement('input');
    this.nameInput.type = 'text';
    this.nameInput.maxLength = 18;
    this.nameInput.placeholder = 'Enter hero name...';
    this.nameInput.className = 'ro-input';
    previewCol.append(this.previewCanvas, pActions, nameLbl, this.nameInput);

    const customCol = document.createElement('div');
    customCol.className = 'p4-custom-col';

    // Gender selector (Male / Female)
    const gBlock = document.createElement('div');
    const gLbl = document.createElement('div');
    gLbl.className = 'p4-field-lbl';
    gLbl.textContent = 'Body / Gender';
    const gRow = document.createElement('div');
    gRow.className = 'p4-pill-row';
    const gOpts = ['♂ Male', '♀ Female'] as const;
    for (let i = 0; i < gOpts.length; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'p4-pill';
      btn.textContent = gOpts[i]!;
      btn.addEventListener('click', () => {
        this.gender = i;
        this.refreshPortraits();
        this.syncSelection();
        this.drawPreview(typeof performance !== 'undefined' ? performance.now() : Date.now());
      });
      this.genderBtns.push(btn);
      gRow.appendChild(btn);
    }
    gBlock.append(gLbl, gRow);

    // Class cards
    const classGrid = document.createElement('div');
    classGrid.className = 'p4-class-grid';
    for (let i = 0; i < CLASS_SPECS.length; i++) {
      const spec = CLASS_SPECS[i]!;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'p4-class-card';
      const img = document.createElement('img');
      img.className = 'p4-class-portrait';
      img.alt = spec.name;
      const name = document.createElement('span');
      name.className = 'p4-class-name';
      name.textContent = spec.name;
      const role = document.createElement('span');
      role.className = 'p4-class-role';
      role.textContent = spec.role;
      const stats = document.createElement('span');
      stats.className = 'p4-class-stats';
      stats.textContent =
        spec.id === CHAR_CLASS.MAGI_FIGHTER
          ? 'STR 5 · VIT 4 · INT 4 · Blade'
          : 'AGI 5 · DEX 6 · +2 Rng · Bow';
      card.append(img, name, role, stats);
      card.addEventListener('click', () => {
        this.classId = spec.id;
        this.syncSelection();
        this.drawPreview(typeof performance !== 'undefined' ? performance.now() : Date.now());
      });
      this.classCards.push(card);
      this.classImgs.push(img);
      classGrid.appendChild(card);
    }

    const hsBlock = this.makePillBlock('Hair Style', HAIR_STYLE_NAMES, this.hairStyleBtns, (idx) => {
      this.hairStyle = idx;
      this.syncSelection();
      this.drawPreview(typeof performance !== 'undefined' ? performance.now() : Date.now());
    });
    const hcBlock = this.makeSwatchBlock('Hair Color (8)', HAIR_COLOR_SPECS, this.hairColorBtns, (idx) => {
      this.hairColor = idx;
      this.syncSelection();
      this.drawPreview(typeof performance !== 'undefined' ? performance.now() : Date.now());
    });
    const opBlock = this.makeSwatchBlock('Outfit Palette (8)', OUTFIT_PALETTE_SPECS, this.outfitBtns, (idx) => {
      this.outfitPalette = idx;
      this.syncSelection();
      this.drawPreview(typeof performance !== 'undefined' ? performance.now() : Date.now());
    });

    this.diffBlock = this.makePillBlock(
      'Starting Difficulty',
      [DIFFICULTY_MODE.NORMAL, DIFFICULTY_MODE.NIGHTMARE, DIFFICULTY_MODE.HELL].map((m) => getDifficultySpec(m).label),
      this.diffBtns,
      (idx) => { this.difficulty = idx; this.syncSelection(); },
    );

    customCol.append(gBlock, classGrid, hsBlock, hcBlock, opBlock, this.diffBlock);
    body.append(previewCol, customCol);

    const footer = document.createElement('div');
    footer.className = 'p4-char-footer';
    this.confirmBtn = document.createElement('button');
    this.confirmBtn.type = 'button';
    this.confirmBtn.className = 'ro-btn ro-btn-primary p4-confirm-btn';
    this.confirmBtn.textContent = 'Enter Starfields';
    this.confirmBtn.addEventListener('click', () => {
      const cleanName = this.nameInput.value.trim().slice(0, 18) || 'Adventurer';
      this.onConfirm(this.classId, this.hairStyle, this.hairColor, this.outfitPalette, cleanName, this.gender, this.difficulty);
      this.close();
    });
    footer.appendChild(this.confirmBtn);
    win.append(hdr, body, footer);
    this.root.appendChild(win);
  }

  private makePillBlock(label: string, names: readonly string[], out: HTMLButtonElement[], onPick: (idx: number) => void): HTMLDivElement {
    const block = document.createElement('div');
    const lbl = document.createElement('div');
    lbl.className = 'p4-field-lbl'; lbl.textContent = label;
    const row = document.createElement('div');
    row.className = 'p4-pill-row';
    for (let i = 0; i < names.length; i++) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'p4-pill'; btn.textContent = names[i]!;
      btn.addEventListener('click', () => onPick(i));
      out.push(btn); row.appendChild(btn);
    }
    block.append(lbl, row); return block;
  }

  private makeSwatchBlock(label: string, specs: readonly { readonly name: string; readonly hex: string }[], out: HTMLButtonElement[], onPick: (idx: number) => void): HTMLDivElement {
    const block = document.createElement('div');
    const lbl = document.createElement('div');
    lbl.className = 'p4-field-lbl'; lbl.textContent = label;
    const row = document.createElement('div');
    row.className = 'p4-swatch-row';
    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i]!;
      const sw = document.createElement('button');
      sw.type = 'button'; sw.className = 'p4-swatch'; sw.title = spec.name;
      sw.setAttribute('aria-label', spec.name); sw.style.background = spec.hex;
      sw.addEventListener('click', () => onPick(i));
      out.push(sw); row.appendChild(sw);
    }
    block.append(lbl, row); return block;
  }
}
