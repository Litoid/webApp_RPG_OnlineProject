// made by alienGraphs | client/src/render/ProceduralCharacters.ts
import { ENTITY_ANIM_STATE, ITEM_ID } from '@rpg/shared';
import type { BaseDir5 } from './SpriteDirections.js';

function createCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

// ===== DEAD STATE =====
function drawDeadHero(ctx: CanvasRenderingContext2D): void {
  px(ctx, 3, 27, 26, 9, '#121528');
  px(ctx, 4, 28, 10, 7, '#c94726');
  px(ctx, 6, 29, 6, 3, '#ff7b3b');
  px(ctx, 11, 30, 4, 4, '#ffe0c4');
  px(ctx, 15, 28, 9, 7, '#2e2a6b');
  px(ctx, 15, 28, 9, 2, '#5ee8ff');
  px(ctx, 21, 29, 2, 6, '#7a4b2a');
  px(ctx, 24, 30, 4, 4, '#36243d');
}

// ===== CHIBI MANHWA MAGICIAN FRAME =====
export function paintNoviceDirFrame(
  baseDir5: BaseDir5,
  animState: number,
  frameIdx: number,
): HTMLCanvasElement {
  const c = createCanvas(32, 40);
  const ctx = c.getContext('2d');
  if (!ctx) {
    return c;
  }
  ctx.imageSmoothingEnabled = false;

  if (animState === ENTITY_ANIM_STATE.DEAD) {
    drawDeadHero(ctx);
    return c;
  }

  const f = frameIdx & 3;
  const walking = animState === ENTITY_ANIM_STATE.WALK;
  const casting = animState === ENTITY_ANIM_STATE.CAST;
  const attacking = animState === ENTITY_ANIM_STATE.ATTACK;
  const hit = animState === ENTITY_ANIM_STATE.HIT;

  // Grounded walk stride: subtle stepping lift on alternating boots without vertical jumping
  const bob = casting ? -1 : 0;
  const leanX = attacking ? -1 : hit ? 1 : 0;
  const legL = walking ? (f === 1 ? -1 : 0) : 0;
  const legR = walking ? (f === 3 ? -1 : 0) : 0;
  const strideX = walking ? (f === 1 ? -1 : f === 3 ? 1 : 0) : 0;

  const outline = hit ? '#7a1f28' : '#121528';
  const hairDark = '#a6331b';
  const hairMain = '#e35d2b';
  const hairLight = '#ff944d';
  const skin = hit ? '#fff0ec' : '#ffe0c4';
  const coat = '#2e2a6b';
  const coatShade = '#1d194a';
  const trim = '#5ee8ff';
  const boot = '#4a3228';

  const hx = 10 + leanX;
  const hy = 4 + bob;
  const isSide = baseDir5 === 2;
  const isBack = baseDir5 === 4;
  const isBackDiag = baseDir5 === 3;

  if (casting) {
    px(ctx, 6, 1, 20, 2, 'rgba(94, 232, 255, 0.35)');
    px(ctx, 4, 4, 2, 2, 'rgba(180, 248, 255, 0.8)');
    px(ctx, 26, 5, 2, 2, 'rgba(180, 248, 255, 0.8)');
  }

  // Wavy back hair
  px(ctx, hx - 2, hy + 2, 16, 18, hairDark);
  px(ctx, hx - 1, hy + 1, 14, 15, hairMain);
  px(ctx, hx, hy - 1, 12, 12, outline);
  px(ctx, hx + 1, hy, 10, 11, hairMain);
  px(ctx, hx + 2, hy + 1, 8, 3, hairLight);
  px(ctx, hx - 1, hy + 13, 3, 7, hairMain);
  px(ctx, hx + 10, hy + 13, 3, 7, hairMain);

  if (!isBack && !isBackDiag) {
    px(ctx, hx + 1, hy + 5, isSide ? 8 : 10, 6, skin);
    const eyeY = hy + 7;
    if (baseDir5 === 0) {
      px(ctx, hx + 2, eyeY, 2, 3, '#5e34a6');
      px(ctx, hx + 8, eyeY, 2, 3, '#5e34a6');
      px(ctx, hx + 2, eyeY, 1, 1, '#ffffff');
      px(ctx, hx + 8, eyeY, 1, 1, '#ffffff');
      px(ctx, hx + 5, eyeY + 3, 2, 1, '#c97b6b');
    } else if (baseDir5 === 1) {
      px(ctx, hx + 1, eyeY, 2, 3, '#5e34a6');
      px(ctx, hx + 6, eyeY, 2, 3, '#5e34a6');
      px(ctx, hx + 1, eyeY, 1, 1, '#ffffff');
      px(ctx, hx + 6, eyeY, 1, 1, '#ffffff');
    } else {
      px(ctx, hx + 2, eyeY, 2, 3, '#5e34a6');
      px(ctx, hx + 2, eyeY, 1, 1, '#ffffff');
    }
  } else {
    px(ctx, hx + 1, hy + 4, 10, 8, hairMain);
    px(ctx, hx + 2, hy + 9, 8, 3, hairDark);
  }

  // Indigo high-collar magician coat
  const bx = 9 + leanX;
  const by = 16 + bob;
  const bw = isSide ? 12 : 14;
  const bOff = isSide ? 1 : 0;

  px(ctx, bx + bOff, by, bw, 13, outline);
  px(ctx, bx + bOff + 1, by + 1, bw - 2, 11, coat);
  px(ctx, bx + bOff + 1, by + 9, bw - 2, 3, coatShade);
  // Cyan collar & center trim
  px(ctx, bx + bOff + 1, by + 1, bw - 2, 2, trim);
  px(ctx, bx + bOff + Math.floor(bw / 2) - 1, by + 2, 2, 10, trim);
  // Brown belt + gold buckle
  px(ctx, bx + bOff + 1, by + 8, bw - 2, 2, '#6d4428');
  if (!isBack) {
    px(ctx, bx + bOff + Math.floor(bw / 2) - 1, by + 8, 3, 2, '#f0cb54');
  }

  // Arms with gentle counter-swing during walk
  const armY = casting ? by - 4 : by + 2;
  px(ctx, bx - 2 + bOff, armY - strideX, 3, 6, outline);
  px(ctx, bx - 1 + bOff, armY + 1 - strideX, 1, 4, skin);
  px(ctx, bx + bw - 1 + bOff, armY + strideX, 3, 6, outline);
  px(ctx, bx + bw + bOff, armY + 1 + strideX, 1, 4, skin);

  // Boots (planted on y=37 baseline)
  const legBaseY = 29;
  px(ctx, 10 + leanX + strideX, legBaseY + legL, 5, 8, outline);
  px(ctx, 11 + leanX + strideX, legBaseY + 2 + legL, 3, 5, boot);
  px(ctx, 17 + leanX - strideX, legBaseY + legR, 5, 8, outline);
  px(ctx, 18 + leanX - strideX, legBaseY + 2 + legR, 3, 5, boot);

  if (hit) {
    ctx.fillStyle = 'rgba(255, 110, 110, 0.28)';
    ctx.fillRect(0, 0, 32, 40);
  }
  return c;
}

// ===== EQUIPPED HEADGEAR & WEAPON OVERLAYS =====
export function drawEquippedGearOverlay(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  scale: number,
  weaponId: number,
  headgearId: number,
  mirrorX: boolean,
  nowMs: number,
): void {
  const dir = mirrorX ? -1 : 1;
  const s = scale;

  // Headgear
  if (headgearId === ITEM_ID.COMET_HAT) {
    const hy = sy - s * 1.12;
    ctx.fillStyle = '#2a2460';
    ctx.beginPath();
    ctx.ellipse(sx, hy + s * 0.14, s * 0.44, s * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(sx - s * 0.28, hy + s * 0.12);
    ctx.lineTo(sx + dir * s * 0.08, hy - s * 0.42);
    ctx.lineTo(sx + s * 0.28, hy + s * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffdc5e';
    ctx.beginPath();
    ctx.arc(sx, hy - s * 0.06, Math.max(2.5, s * 0.08), 0, Math.PI * 2);
    ctx.fill();
  } else if (headgearId === ITEM_ID.VOID_HELM) {
    const hy = sy - s * 1.02;
    ctx.fillStyle = '#1f1a36';
    ctx.beginPath();
    ctx.arc(sx, hy, s * 0.28, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5ee8ff';
    ctx.fillRect(sx - s * 0.2, hy - s * 0.04, s * 0.4, Math.max(2.5, s * 0.09));
  } else if (headgearId === ITEM_ID.RUNE_CIRCLET) {
    const hy = sy - s * 1.03;
    ctx.strokeStyle = '#f0c850';
    ctx.lineWidth = Math.max(1.8, s * 0.06);
    ctx.beginPath();
    ctx.ellipse(sx, hy, s * 0.26, s * 0.09, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#5ee8ff';
    ctx.beginPath();
    ctx.arc(sx, hy - s * 0.04, Math.max(2, s * 0.06), 0, Math.PI * 2);
    ctx.fill();
  }

  // Weapon
  const wx = sx + dir * s * 0.34;
  const wy = sy - s * 0.46;
  const glow = 0.75 + 0.25 * Math.sin(nowMs * 0.008);
  if (weaponId === ITEM_ID.APPRENTICE_STAFF || weaponId === ITEM_ID.STARWOOD_STAFF) {
    ctx.strokeStyle = '#9c6e42';
    ctx.lineWidth = Math.max(2, s * 0.07);
    ctx.beginPath();
    ctx.moveTo(wx, wy + s * 0.36);
    ctx.lineTo(wx + dir * s * 0.08, wy - s * 0.56);
    ctx.stroke();
    const orbX = wx + dir * s * 0.08;
    const orbY = wy - s * 0.6;
    ctx.fillStyle = weaponId === ITEM_ID.STARWOOD_STAFF
      ? `rgba(94, 240, 255, ${0.4 * glow})`
      : `rgba(150, 175, 255, ${0.35 * glow})`;
    ctx.beginPath();
    ctx.arc(orbX, orbY, s * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = weaponId === ITEM_ID.STARWOOD_STAFF ? '#8ef8ff' : '#c0ccff';
    ctx.beginPath();
    ctx.arc(orbX, orbY, s * 0.09, 0, Math.PI * 2);
    ctx.fill();
  } else if (weaponId === ITEM_ID.HUNTER_BOW) {
    ctx.strokeStyle = '#b88248';
    ctx.lineWidth = Math.max(1.8, s * 0.06);
    ctx.beginPath();
    ctx.arc(wx, wy - s * 0.08, s * 0.28, -1.1, 1.1);
    ctx.stroke();
    ctx.strokeStyle = '#5ee8ff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(wx + s * 0.12, wy - s * 0.32);
    ctx.lineTo(wx + s * 0.12, wy + s * 0.16);
    ctx.stroke();
  } else if (weaponId === ITEM_ID.NOVICE_KNIFE) {
    ctx.strokeStyle = '#dce8f8';
    ctx.lineWidth = Math.max(2, s * 0.06);
    ctx.beginPath();
    ctx.moveTo(wx, wy + s * 0.08);
    ctx.lineTo(wx + dir * s * 0.2, wy - s * 0.16);
    ctx.stroke();
  }
}
