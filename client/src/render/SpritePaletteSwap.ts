// made by alienGraphs | client/src/render/SpritePaletteSwap.ts
import {
  CHAR_CLASS,
  HAIR_COLOR_SPECS,
  OUTFIT_PALETTE_SPECS,
} from '@rpg/shared';
import { drawHairstyleOverlay } from './HairstyleOverlay.js';

// ===== SHEET SLICING =====
export function sliceSpriteGrid(
  source: HTMLImageElement | HTMLCanvasElement,
  cols: number,
  rows: number,
): HTMLCanvasElement[] {
  const frames: HTMLCanvasElement[] = [];
  const srcW = source.width || 1;
  const srcH = source.height || 1;
  const fw = Math.max(1, Math.floor(srcW / cols));
  const fh = Math.max(1, Math.floor(srcH / rows));

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const canvas = document.createElement('canvas');
      canvas.width = fw;
      canvas.height = fh;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(source, col * fw, row * fh, fw, fh, 0, 0, fw, fh);
      }
      frames.push(canvas);
    }
  }
  return frames;
}

// ===== COLOR SPACE HELPERS =====
function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  else if (max === gn) h = ((bn - rn) / d + 2) / 6;
  else h = ((rn - gn) / d + 4) / 6;
  return [h * 360, s, l];
}

function getLuminance(r: number, g: number, b: number): number {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function blendTowardTargetRgb(
  lum: number,
  targetR: number,
  targetG: number,
  targetB: number,
  strength: number,
): [number, number, number] {
  const tLum = Math.max(0.08, getLuminance(targetR, targetG, targetB));
  // Preserve highlight & shadow contrast smoothly around target RGB
  const gain = Math.max(0.35, Math.min(1.65, lum / tLum));
  const scaledR = Math.min(255, targetR * gain);
  const scaledG = Math.min(255, targetG * gain);
  const scaledB = Math.min(255, targetB * gain);
  const hiLift = lum > 0.78 ? (lum - 0.78) * 185 : 0;
  const nr = scaledR + (hiLift - scaledR * 0.08) * (lum > 0.78 ? 1 : 0);
  const ng = scaledG + (hiLift - scaledG * 0.08) * (lum > 0.78 ? 1 : 0);
  const nb = scaledB + (hiLift - scaledB * 0.08) * (lum > 0.78 ? 1 : 0);
  const s = Math.max(0, Math.min(1, strength));
  return [
    Math.round(Math.max(0, Math.min(255, nr * s + lum * 255 * (1 - s)))),
    Math.round(Math.max(0, Math.min(255, ng * s + lum * 255 * (1 - s)))),
    Math.round(Math.max(0, Math.min(255, nb * s + lum * 255 * (1 - s)))),
  ];
}

// ===== PIXEL CLASSIFICATION =====
function isNeutralOrOutline(r: number, g: number, b: number, sat: number, lum: number): boolean {
  if (lum <= 0.11) return true; // Dark anime ink outline
  if (lum >= 0.91 && sat <= 0.16) return true; // Pure specular white / eye glints
  void r; void g; void b;
  return false;
}

function isSkinPixel(r: number, g: number, b: number, hue: number, sat: number, lum: number): boolean {
  // Tight warm peach/beige protection (hue 10..42, low-to-mid saturation)
  const inSkinHue = hue >= 10 && hue <= 42;
  const isWarmPeach =
    inSkinHue &&
    r > g &&
    g > b &&
    sat >= 0.14 &&
    sat <= 0.56 &&
    lum >= 0.52 &&
    lum <= 0.94 &&
    r - b <= 98 &&
    g - b <= 56;
  const isPaleFace = r >= 224 && g >= 186 && b >= 158 && r >= g && g >= b - 4 && sat <= 0.42;
  return isWarmPeach || isPaleFace;
}

function isHairPixel(r: number, g: number, b: number, hue: number, sat: number, lum: number): boolean {
  // Broad warm/gold/amber/brown/silver-tinted hair capture across highlights & shadows
  const isWarmHair = hue >= 12 && hue <= 72 && sat >= 0.22 && lum >= 0.14 && lum <= 0.89 && r - b >= 28;
  const isBrightHairHighlight = hue >= 24 && hue <= 68 && lum >= 0.62 && lum <= 0.9 && r - b >= 32;
  const isWarmShadow = hue >= 8 && hue <= 52 && sat >= 0.28 && lum >= 0.13 && lum <= 0.42 && r > b + 16;
  void g;
  return isWarmHair || isBrightHairHighlight || isWarmShadow;
}

function bakeHairstyleOnFrames(
  frames: HTMLCanvasElement[],
  hairStyle: number,
  hairColor: number,
): void {
  if (hairStyle <= 0) return;
  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    if (!frame) continue;
    const ctx = frame.getContext('2d');
    if (!ctx) continue;
    const w = frame.width;
    const h = frame.height;
    const isBack = i === 6 || i === 7;
    if (isBack && hairStyle === 0) continue;
    const mirror = i === 4 || i === 5;
    drawHairstyleOverlay(ctx, w * 0.5, h * 0.06, Math.min(w, h) * 0.96, hairStyle, hairColor, mirror, 0);
  }
}

// ===== PALETTE SWAP CACHE =====
export class SpritePaletteSwapCache {
  private readonly cache = new Map<number, HTMLCanvasElement[]>();

  clear(): void {
    this.cache.clear();
  }

  getSwappedFrames(
    baseImage: HTMLImageElement,
    classId: number,
    hairStyle: number,
    hairColor: number,
    outfitPalette: number,
    gender = 0,
  ): HTMLCanvasElement[] {
    const cId = classId === CHAR_CLASS.MAGICK_ARCHER ? 2 : 1;
    const gBit = gender ? 1 : 0;
    const hStyle = hairStyle & 0x03;
    const hColor = Math.max(0, Math.min(HAIR_COLOR_SPECS.length - 1, hairColor));
    const oPalette = Math.max(0, Math.min(OUTFIT_PALETTE_SPECS.length - 1, outfitPalette));
    const key = (gBit << 10) | (cId << 8) | (oPalette << 5) | (hStyle << 3) | hColor;

    const cached = this.cache.get(key);
    if (cached) return cached;

    if (hColor === 0 && oPalette === 0) {
      const baseFrames = sliceSpriteGrid(baseImage, 4, 2);
      bakeHairstyleOnFrames(baseFrames, hStyle, hColor);
      this.cache.set(key, baseFrames);
      return baseFrames;
    }

    const w = baseImage.width || 512;
    const h = baseImage.height || 256;
    const frameH = Math.max(1, h / 2);
    const hairMaxY = Math.round(frameH * 0.64);

    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      const fallback = sliceSpriteGrid(baseImage, 4, 2);
      this.cache.set(key, fallback);
      return fallback;
    }

    ctx.drawImage(baseImage, 0, 0);
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const hairSpec = HAIR_COLOR_SPECS[hColor] ?? HAIR_COLOR_SPECS[0]!;
    const outfitSpec = OUTFIT_PALETTE_SPECS[oPalette] ?? OUTFIT_PALETTE_SPECS[0]!;
    const isArcher = cId === CHAR_CLASS.MAGICK_ARCHER;

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3] ?? 0;
      if (a <= 20) continue;
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;

      const [hue, sat] = rgbToHsl(r, g, b);
      const lum = getLuminance(r, g, b);

      // Protect outlines, eye whites, and skin tones strictly
      if (isNeutralOrOutline(r, g, b, sat, lum)) continue;
      if (isSkinPixel(r, g, b, hue, sat, lum)) continue;

      const localY = Math.floor(i / 4 / w) % frameH;

      // Exact RGB target blend for hair (preserving highlights & shadows)
      if (hColor !== 0 && localY < hairMaxY && isHairPixel(r, g, b, hue, sat, lum)) {
        const strength = hColor === 5 ? 0.92 : hColor === 6 ? 0.96 : 0.95;
        const [nr, ng, nb] = blendTowardTargetRgb(lum, hairSpec.r, hairSpec.g, hairSpec.b, strength);
        data[i] = nr;
        data[i + 1] = ng;
        data[i + 2] = nb;
        continue;
      }

      // Exact RGB target blend for outfit palettes
      if (oPalette !== 0) {
        const inFighterOutfit = !isArcher && hue >= 188 && hue <= 258 && sat >= 0.2;
        const inArcherOutfit = isArcher && hue >= 122 && hue <= 198 && sat >= 0.18;
        if (inFighterOutfit || inArcherOutfit) {
          let tr = outfitSpec.r;
          let tg = outfitSpec.g;
          let tb = outfitSpec.b;
          if (oPalette === 5 && lum > 0.64) {
            // Obsidian Gold: gold trim on bright edges
            tr = 232; tg = 192; tb = 88;
          }
          const [nr, ng, nb] = blendTowardTargetRgb(lum, tr, tg, tb, 0.94);
          data[i] = nr;
          data[i + 1] = ng;
          data[i + 2] = nb;
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    const frames = sliceSpriteGrid(off, 4, 2);
    bakeHairstyleOnFrames(frames, hStyle, hColor);
    this.cache.set(key, frames);
    return frames;
  }
}

// ===== BACKWARD-COMPATIBLE ACCENT EXPORT =====
export function drawHairStyleAccent(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  scale: number,
  hairStyle: number,
  _hairHex: string,
  nowMs: number,
): void {
  drawHairstyleOverlay(ctx, cx, topY, scale, hairStyle, 0, false, nowMs);
}
