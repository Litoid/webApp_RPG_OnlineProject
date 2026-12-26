// made by alienGraphs | client/src/render/SpritePaletteSwap.ts
import {
  CHAR_CLASS,
  HAIR_COLOR_SPECS,
  OUTFIT_PALETTE_SPECS,
} from '@rpg/shared';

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
  if (max === min) {
    return [0, 0, l];
  }
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) {
    h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  } else if (max === gn) {
    h = ((bn - rn) / d + 2) / 6;
  } else {
    h = ((rn - gn) / d + 4) / 6;
  }
  return [h * 360, s, l];
}

function hueToRgb(p: number, q: number, t: number): number {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 1 / 2) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

function hslToRgb(hDeg: number, s: number, l: number): [number, number, number] {
  const h = (((hDeg % 360) + 360) % 360) / 360;
  const sc = Math.max(0, Math.min(1, s));
  const lc = Math.max(0, Math.min(1, l));
  if (sc === 0) {
    const v = Math.round(lc * 255);
    return [v, v, v];
  }
  const q = lc < 0.5 ? lc * (1 + sc) : lc + sc - lc * sc;
  const p = 2 * lc - q;
  const r = Math.round(hueToRgb(p, q, h + 1 / 3) * 255);
  const g = Math.round(hueToRgb(p, q, h) * 255);
  const b = Math.round(hueToRgb(p, q, h - 1 / 3) * 255);
  return [r, g, b];
}

// ===== PIXEL CLASSIFICATION =====
function isSkinPixel(r: number, g: number, b: number): boolean {
  const isPeachSkin =
    r >= 195 &&
    g >= 140 &&
    b >= 105 &&
    r > g &&
    g > b &&
    r - b <= 95 &&
    g - b <= 58;
  const isPaleHighlight = r >= 232 && g >= 196 && b >= 165;
  return isPeachSkin || isPaleHighlight;
}

function isHairPixel(r: number, g: number, b: number, hue: number, sat: number, light: number): boolean {
  return (
    hue >= 16 &&
    hue <= 66 &&
    sat >= 0.26 &&
    light >= 0.2 &&
    light <= 0.9 &&
    r - b >= 40
  );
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
    if (cached) {
      return cached;
    }

    if (hColor === 0 && oPalette === 0) {
      const baseFrames = sliceSpriteGrid(baseImage, 4, 2);
      this.cache.set(key, baseFrames);
      return baseFrames;
    }

    const w = baseImage.width || 512;
    const h = baseImage.height || 256;
    const frameH = Math.max(1, h / 2);
    const hairMaxY = Math.round(frameH * 0.62);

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

      // Never recolor anime peach skin or pale highlight skin
      if (isSkinPixel(r, g, b)) continue;

      const localY = Math.floor(i / 4 / w) % frameH;
      const [hue, sat, light] = rgbToHsl(r, g, b);

      // 100% full hair capture in upper head/hair region
      if (hColor !== 0 && localY < hairMaxY && isHairPixel(r, g, b, hue, sat, light)) {
        let nextHue = hue + hairSpec.hueDeg;
        let nextSat = sat * hairSpec.satMul;
        let nextLight = light * hairSpec.lightMul;

        if (hColor === 5) {
          // Silver Moon: crisp cool silver-white
          nextHue = 215;
          nextSat = Math.min(0.14, sat * 0.25);
          nextLight = Math.min(0.94, light * 1.18 + 0.12);
        } else if (hColor === 6) {
          // Obsidian Jet: deep natural charcoal-black with sheen
          nextHue = 228;
          nextSat = Math.min(0.16, sat * 0.18);
          nextLight = Math.max(0.08, Math.min(0.42, light * 0.42));
        }

        const [nr, ng, nb] = hslToRgb(nextHue, nextSat, nextLight);
        data[i] = nr;
        data[i + 1] = ng;
        data[i + 2] = nb;
        continue;
      }

      // Rich outfit palette recolor across all 8 palettes
      if (oPalette !== 0) {
        const inFighterOutfit = !isArcher && hue >= 190 && hue <= 255 && sat > 0.22;
        const inArcherOutfit = isArcher && hue >= 125 && hue <= 195 && sat > 0.2;
        if (inFighterOutfit || inArcherOutfit) {
          let nextHue = hue + outfitSpec.hueDeg;
          let nextSat = sat * outfitSpec.satMul;
          let nextLight = light;

          if (oPalette === 5) {
            // Obsidian Gold: deep charcoal armor/tunic with subtle gold trim on bright edges
            if (light > 0.62) {
              nextHue = 44;
              nextSat = 0.85;
              nextLight = 0.62;
            } else {
              nextHue = 226;
              nextSat = 0.16;
              nextLight = Math.max(0.1, light * 0.52);
            }
          } else if (oPalette === 6) {
            // Pearl Paladin: crisp bright ivory-silver
            nextHue = 218;
            nextSat = 0.14;
            nextLight = Math.min(0.95, light * 1.24 + 0.16);
          }

          const [nr, ng, nb] = hslToRgb(nextHue, nextSat, nextLight);
          data[i] = nr;
          data[i + 1] = ng;
          data[i + 2] = nb;
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    const frames = sliceSpriteGrid(off, 4, 2);
    this.cache.set(key, frames);
    return frames;
  }
}

// ===== HAIR STYLE ACCENTS =====
export function drawHairStyleAccent(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  scale: number,
  hairStyle: number,
  hairHex: string,
  nowMs: number,
): void {
  if (hairStyle <= 0) return;
  ctx.save();
  if (hairStyle === 1) {
    // Star Bandana ribbon
    ctx.strokeStyle = hairHex;
    ctx.lineWidth = Math.max(2, scale * 0.065);
    ctx.beginPath();
    ctx.moveTo(cx - scale * 0.2, topY + scale * 0.22);
    ctx.quadraticCurveTo(cx, topY + scale * 0.14, cx + scale * 0.2, topY + scale * 0.22);
    ctx.stroke();
    ctx.fillStyle = '#ffe878';
    ctx.beginPath();
    ctx.arc(cx + scale * 0.16, topY + scale * 0.2, Math.max(2.2, scale * 0.055), 0, Math.PI * 2);
    ctx.fill();
  } else if (hairStyle === 2) {
    // Golden Crown Ribbon
    const y = topY + scale * 0.11;
    const hw = scale * 0.17;
    ctx.fillStyle = '#f8d25a';
    ctx.strokeStyle = '#6c4912';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - hw, y + scale * 0.08);
    ctx.lineTo(cx - hw * 0.85, y - scale * 0.05);
    ctx.lineTo(cx - hw * 0.25, y + scale * 0.02);
    ctx.lineTo(cx, y - scale * 0.1);
    ctx.lineTo(cx + hw * 0.25, y + scale * 0.02);
    ctx.lineTo(cx + hw * 0.85, y - scale * 0.05);
    ctx.lineTo(cx + hw, y + scale * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Floating Astral Halo
    const hover = Math.sin(nowMs * 0.005) * 2.2;
    const hy = topY - scale * 0.04 + hover;
    ctx.strokeStyle = 'rgba(130, 240, 255, 0.92)';
    ctx.lineWidth = Math.max(1.8, scale * 0.048);
    ctx.beginPath();
    ctx.ellipse(cx, hy, scale * 0.24, scale * 0.075, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = hairHex;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, hy, scale * 0.17, scale * 0.05, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
