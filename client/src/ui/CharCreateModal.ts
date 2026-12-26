// made by alienGraphs | client/src/ui/CharCreateModal.ts
import {
  CHAR_CLASS,
  CLASS_SPECS,
  HAIR_COLOR_SPECS,
  HAIR_STYLE_NAMES,
  OUTFIT_PALETTE_SPECS,
} from '@rpg/shared';
import type { AssetManifest } from '../render/AssetManifest.js';

export type CharModalMode = 'create' | 'stylist';

export interface CharModalInitial {
  classId: number;
  hairStyle: number;
  hairColor: number;
  outfitPalette: number;
  name: string;
}

export type CharConfirmHandler = (
  classId: number,
  hairStyle: number,
  hairColor: number,
  outfitPalette: number,
  name: string,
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
  private nameInput!: HTMLInputElement;
  private confirmBtn!: HTMLButtonElement;
  private classCards: HTMLButtonElement[] = [];
  private classImgs: HTMLImageElement[] = [];
  private hairStyleBtns: HTMLButtonElement[] = [];
  private hairColorBtns: HTMLButtonElement[] = [];
  private outfitBtns: HTMLButtonElement[] = [];

  private mode: CharModalMode = 'create';
  private isOpen = false;
  private classId: number = CHAR_CLASS.MAGI_FIGHTER;
  private hairStyle = 0;
  private hairColor = 0;
  private outfitPalette = 0;
  private previewDir: Dir5 = 0;
  private previewAnim = 0;
  private attackUntilMs = 0;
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
    this.hairStyle = Math.max(0, Math.min(HAIR_STYLE_NAMES.length - 1, initial.hairStyle | 0));
    this.hairColor = Math.max(0, Math.min(HAIR_COLOR_SPECS.length - 1, initial.hairColor | 0));
    this.outfitPalette = Math.max(0, Math.min(OUTFIT_PALETTE_SPECS.length - 1, initial.outfitPalette | 0));
    this.nameInput.value = initial.name || '';
    this.titleEl.textContent = mode === 'create' ? 'Forge Your Hero' : 'Stylist Lumina — Salon';
    this.confirmBtn.textContent = mode === 'create' ? 'Enter Starfields' : 'Apply Style';
    this.closeBtn.classList.toggle('ro-hidden', mode === 'create');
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
    if (nowMs - this.lastDrawMs < 110) return;
    this.drawPreview(nowMs);
  }

  private drawPreview(nowMs: number): void {
    this.lastDrawMs = nowMs;
    const ctx = this.previewCtx;
    ctx.clearRect(0, 0, 128, 128);

    // Subtle glowing pedestal
    ctx.save();
    ctx.fillStyle = 'rgba(130, 165, 255, 0.22)';
    ctx.beginPath();
    ctx.ellipse(64, 108, 34, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const anim = nowMs < this.attackUntilMs ? 2 : this.previewAnim;
    const frameIdx = Math.floor(nowMs / 180) % 4;
    const frame = this.assets.getPlayerAppearanceFrame(
      this.classId,
      this.hairStyle,
      this.hairColor,
      this.outfitPalette,
      this.previewDir,
      anim,
      frameIdx,
    );
    if (frame) {
      const w = (frame as HTMLImageElement).width || 64;
      const h = (frame as HTMLImageElement).height || 64;
      const scale = Math.min(98 / Math.max(1, w), 98 / Math.max(1, h));
      const dw = w * scale;
      const dh = h * scale;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(frame as CanvasImageSource, 64 - dw / 2, 106 - dh, dw, dh);
    }
  }

  private refreshPortraits(): void {
    for (let i = 0; i < CLASS_SPECS.length; i++) {
      const spec = CLASS_SPECS[i]!;
      const img = this.classImgs[i];
      if (!img) continue;
      const url = this.assets.getPortraitUrl('normal', spec.id);
      if (url) img.src = url;
    }
  }

  private syncSelection(): void {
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

    // Left: live sprite preview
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
    const atkBtn = document.createElement('button');
    atkBtn.type = 'button';
    atkBtn.className = 'ro-btn';
    atkBtn.textContent = '⚔ Pose';
    atkBtn.addEventListener('click', () => {
      this.attackUntilMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + 900;
      this.drawPreview(typeof performance !== 'undefined' ? performance.now() : Date.now());
    });
    pActions.append(rotBtn, atkBtn);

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

    // Right: class cards + hair + colors
    const customCol = document.createElement('div');
    customCol.className = 'p4-custom-col';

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
          ? 'STR 5 · VIT 4 · INT 4 · Rune Slash'
          : 'AGI 5 · DEX 6 · +2 Rng · Starlight Volley';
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

    const hsBlock = document.createElement('div');
    const hsLbl = document.createElement('div');
    hsLbl.className = 'p4-field-lbl';
    hsLbl.textContent = 'Hair Style';
    const hsRow = document.createElement('div');
    hsRow.className = 'p4-pill-row';
    for (let i = 0; i < HAIR_STYLE_NAMES.length; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'p4-pill';
      btn.textContent = HAIR_STYLE_NAMES[i]!;
      btn.addEventListener('click', () => {
        this.hairStyle = i;
        this.syncSelection();
        this.drawPreview(typeof performance !== 'undefined' ? performance.now() : Date.now());
      });
      this.hairStyleBtns.push(btn);
      hsRow.appendChild(btn);
    }
    hsBlock.append(hsLbl, hsRow);

    const hcBlock = document.createElement('div');
    const hcLbl = document.createElement('div');
    hcLbl.className = 'p4-field-lbl';
    hcLbl.textContent = 'Hair Color';
    const hcRow = document.createElement('div');
    hcRow.className = 'p4-swatch-row';
    for (let i = 0; i < HAIR_COLOR_SPECS.length; i++) {
      const spec = HAIR_COLOR_SPECS[i]!;
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'p4-swatch';
      sw.title = spec.name;
      sw.setAttribute('aria-label', spec.name);
      sw.style.background = spec.hex;
      sw.addEventListener('click', () => {
        this.hairColor = i;
        this.syncSelection();
        this.drawPreview(typeof performance !== 'undefined' ? performance.now() : Date.now());
      });
      this.hairColorBtns.push(sw);
      hcRow.appendChild(sw);
    }
    hcBlock.append(hcLbl, hcRow);

    const opBlock = document.createElement('div');
    const opLbl = document.createElement('div');
    opLbl.className = 'p4-field-lbl';
    opLbl.textContent = 'Outfit Palette';
    const opRow = document.createElement('div');
    opRow.className = 'p4-swatch-row';
    for (let i = 0; i < OUTFIT_PALETTE_SPECS.length; i++) {
      const spec = OUTFIT_PALETTE_SPECS[i]!;
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'p4-swatch';
      sw.title = spec.name;
      sw.setAttribute('aria-label', spec.name);
      sw.style.background = spec.hex;
      sw.addEventListener('click', () => {
        this.outfitPalette = i;
        this.syncSelection();
        this.drawPreview(typeof performance !== 'undefined' ? performance.now() : Date.now());
      });
      this.outfitBtns.push(sw);
      opRow.appendChild(sw);
    }
    opBlock.append(opLbl, opRow);

    customCol.append(classGrid, hsBlock, hcBlock, opBlock);
    body.append(previewCol, customCol);

    const footer = document.createElement('div');
    footer.className = 'p4-char-footer';
    this.confirmBtn = document.createElement('button');
    this.confirmBtn.type = 'button';
    this.confirmBtn.className = 'ro-btn ro-btn-primary p4-confirm-btn';
    this.confirmBtn.textContent = 'Enter Starfields';
    this.confirmBtn.addEventListener('click', () => {
      const cleanName = this.nameInput.value.trim().slice(0, 18) || 'Adventurer';
      this.onConfirm(this.classId, this.hairStyle, this.hairColor, this.outfitPalette, cleanName);
      this.close();
    });
    footer.appendChild(this.confirmBtn);

    win.append(hdr, body, footer);
    this.root.appendChild(win);
  }
}
