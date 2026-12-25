import { ENTITY_ANIM_STATE } from '@rpg/shared';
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

function drawDeadNovice(ctx: CanvasRenderingContext2D): void {
  const outline = '#1b2030';
  px(ctx, 3, 27, 26, 9, outline);
  px(ctx, 4, 28, 9, 7, '#3c5d99');
  px(ctx, 5, 29, 5, 3, '#6b91d6');
  px(ctx, 10, 30, 4, 4, '#ffe0c4');
  px(ctx, 11, 32, 1, 1, '#26314a');
  px(ctx, 14, 28, 10, 7, '#f2f5fa');
  px(ctx, 14, 28, 4, 3, '#4a6da8');
  px(ctx, 16, 30, 3, 2, '#c94545');
  px(ctx, 20, 28, 2, 7, '#7c4d2a');
  px(ctx, 20, 30, 2, 2, '#ebca59');
  px(ctx, 23, 29, 5, 3, '#7c4d2a');
  px(ctx, 24, 32, 4, 3, '#683f22');
  px(ctx, 8, 26, 2, 2, '#b8c3d4');
  px(ctx, 10, 24, 1, 4, '#dce6f2');
}

function drawShield(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  px(ctx, x, y, 6, 8, '#2b1e16');
  px(ctx, x + 1, y + 1, 4, 6, '#9c683c');
  px(ctx, x + 2, y + 1, 2, 4, '#c48d5a');
  px(ctx, x + 1, y + 3, 4, 1, '#7a4d28');
  px(ctx, x + 2, y + 3, 2, 2, '#d8b454');
}

function drawDagger(ctx: CanvasRenderingContext2D, x: number, y: number, swinging: boolean): void {
  if (swinging) {
    px(ctx, x - 2, y - 3, 3, 2, '#6d4727');
    px(ctx, x - 6, y - 4, 5, 2, '#dce9f7');
    px(ctx, x - 9, y - 5, 4, 1, '#ffffff');
    px(ctx, x - 11, y - 3, 2, 5, 'rgba(220, 244, 255, 0.85)');
    px(ctx, x - 9, y + 1, 3, 2, 'rgba(180, 224, 255, 0.65)');
    return;
  }
  px(ctx, x, y + 2, 2, 3, '#6d4727');
  px(ctx, x - 1, y + 1, 4, 1, '#c89d4c');
  px(ctx, x, y - 3, 2, 4, '#b8cadb');
  px(ctx, x, y - 5, 1, 2, '#f0f7ff');
}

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
    drawDeadNovice(ctx);
    return c;
  }

  const f = frameIdx & 3;
  const walking = animState === ENTITY_ANIM_STATE.WALK;
  const casting = animState === ENTITY_ANIM_STATE.CAST;
  const attacking = animState === ENTITY_ANIM_STATE.ATTACK;
  const hit = animState === ENTITY_ANIM_STATE.HIT;

  const bob = walking ? (f === 1 || f === 3 ? -1 : 0) : casting ? -1 : 0;
  const leanX = attacking ? -1 : hit ? 1 : 0;
  const legL = walking ? (f === 1 ? -2 : f === 3 ? 2 : 0) : 0;
  const legR = walking ? (f === 3 ? -2 : f === 1 ? 2 : 0) : 0;

  const outline = hit ? '#7a1f28' : '#1b2030';
  const hairDark = '#2b4475';
  const hairMain = '#3f62a6';
  const hairLight = '#7398e0';
  const skin = hit ? '#fff0ec' : '#ffe0c4';
  const skinShade = '#e8bfa0';
  const tunic = '#f4f6fb';
  const tunicShade = '#d4dbe8';
  const scarf = '#cf3f48';
  const scarfLight = '#ed666f';
  const boot = '#7b4c28';
  const bootDark = '#58341b';

  const hx = 10 + leanX;
  const hy = 4 + bob;
  const shiftFace = baseDir5 === 0 ? 0 : baseDir5 === 1 ? -1 : baseDir5 === 2 ? -2 : baseDir5 === 3 ? -1 : 0;
  const showFace = baseDir5 <= 2;
  const isSide = baseDir5 === 2;
  const isBack = baseDir5 === 4;
  const isBackDiag = baseDir5 === 3;

  if (casting) {
    px(ctx, 7, 1, 18, 2, 'rgba(130, 224, 255, 0.35)');
    px(ctx, 5, 3, 2, 2, 'rgba(200, 245, 255, 0.7)');
    px(ctx, 25, 4, 2, 2, 'rgba(200, 245, 255, 0.7)');
  }

  px(ctx, hx - 1, hy + 1, 14, 11, outline);
  px(ctx, hx, hy - 1, 12, 13, outline);
  px(ctx, hx + 1, hy, 10, 11, hairMain);
  px(ctx, hx + 2, hy + 1, 8, 3, hairLight);
  px(ctx, hx + 1, hy + 3, 2, 5, hairDark);
  px(ctx, hx + 9, hy + 3, 2, 5, hairDark);

  if (baseDir5 === 1 || baseDir5 === 2) {
    px(ctx, hx + 8, hy + 2, 3, 7, hairDark);
  }
  if (isBack || isBackDiag) {
    px(ctx, hx + 1, hy + 4, 10, 7, hairMain);
    px(ctx, hx + 2, hy + 8, 8, 3, hairDark);
    if (isBackDiag) {
      px(ctx, hx + 1, hy + 6, 3, 4, skinShade);
    }
  } else if (showFace) {
    px(ctx, hx + 1 + (isSide ? 0 : 0), hy + 5, isSide ? 8 : 10, 6, skin);
    px(ctx, hx + 1, hy + 9, isSide ? 8 : 10, 2, skinShade);
    const eyeY = hy + 7;
    if (baseDir5 === 0) {
      px(ctx, hx + 3, eyeY, 2, 2, '#1f2b44');
      px(ctx, hx + 7, eyeY, 2, 2, '#1f2b44');
      px(ctx, hx + 3, eyeY, 1, 1, '#9cc4ff');
      px(ctx, hx + 7, eyeY, 1, 1, '#9cc4ff');
      px(ctx, hx + 2, eyeY + 2, 1, 1, '#f7a6a6');
      px(ctx, hx + 9, eyeY + 2, 1, 1, '#f7a6a6');
      px(ctx, hx + 5, eyeY + 3, 2, 1, '#cf8272');
    } else if (baseDir5 === 1) {
      px(ctx, hx + 2 + shiftFace + 1, eyeY, 2, 2, '#1f2b44');
      px(ctx, hx + 6 + shiftFace + 1, eyeY, 2, 2, '#1f2b44');
      px(ctx, hx + 2, eyeY, 1, 1, '#9cc4ff');
      px(ctx, hx + 6, eyeY, 1, 1, '#9cc4ff');
      px(ctx, hx + 4, eyeY + 3, 2, 1, '#cf8272');
    } else {
      px(ctx, hx + 2, eyeY, 2, 2, '#1f2b44');
      px(ctx, hx + 2, eyeY, 1, 1, '#9cc4ff');
      px(ctx, hx + 1, eyeY + 3, 2, 1, '#cf8272');
      px(ctx, hx + 7, hy + 5, 3, 6, hairDark);
    }
  }

  const bx = 9 + leanX;
  const by = 16 + bob;
  const bw = isSide ? 12 : 14;
  const bOff = isSide ? 1 : 0;

  px(ctx, bx + bOff, by, bw, 13, outline);
  px(ctx, bx + bOff + 1, by + 1, bw - 2, 11, tunic);
  px(ctx, bx + bOff + 1, by + 9, bw - 2, 3, tunicShade);

  px(ctx, bx + bOff + 1, by + 1, bw - 2, 3, scarf);
  px(ctx, bx + bOff + 2, by + 1, bw - 4, 1, scarfLight);

  if (isBack || isBackDiag) {
    px(ctx, bx + bOff + 4, by + 3, 3, 5, scarf);
    px(ctx, bx + bOff + 5, by + 7, 2, 2, scarfLight);
  } else {
    px(ctx, bx + bOff + (isSide ? 2 : 5), by + 3, 3, 5, scarf);
    px(ctx, bx + bOff + (isSide ? 2 : 6), by + 3, 1, 4, scarfLight);
  }

  px(ctx, bx + bOff + 1, by + 8, bw - 2, 2, '#7d4f2b');
  if (!isBack) {
    px(ctx, bx + bOff + (isSide ? 2 : 5), by + 8, 4, 2, '#f0cb54');
    px(ctx, bx + bOff + (isSide ? 3 : 6), by + 8, 2, 1, '#fff3b0');
  }

  const armY = casting ? by - 4 : by + 2;
  const armH = casting ? 6 : 7;
  px(ctx, bx - 2 + bOff, armY, 3, armH, outline);
  px(ctx, bx - 1 + bOff, armY + 1, 1, armH - 2, skin);
  px(ctx, bx + bw - 1 + bOff, armY, 3, armH, outline);
  px(ctx, bx + bw + bOff, armY + 1, 1, armH - 2, skin);

  if (baseDir5 === 0) {
    drawShield(ctx, bx + bw - 2, by + 3);
    drawDagger(ctx, bx - 3, by + 3, attacking);
  } else if (baseDir5 === 1) {
    drawShield(ctx, bx + bw - 3, by + 3);
    drawDagger(ctx, bx - 4, by + 3, attacking);
  } else if (baseDir5 === 2) {
    drawDagger(ctx, bx - 4, by + 3, attacking);
  } else if (baseDir5 === 3) {
    drawShield(ctx, bx + bw - 2, by + 3);
  } else {
    drawShield(ctx, bx + bw - 2, by + 4);
    drawDagger(ctx, bx - 2, by + 2, attacking);
  }

  const legBaseY = 29;
  px(ctx, 10 + leanX, legBaseY + legL, 5, 8, outline);
  px(ctx, 11 + leanX, legBaseY + legL, 3, 4, skin);
  px(ctx, 11 + leanX, legBaseY + 3 + legL, 3, 4, boot);
  px(ctx, 11 + leanX, legBaseY + 6 + legL, 3, 1, bootDark);

  px(ctx, 17 + leanX, legBaseY + legR, 5, 8, outline);
  px(ctx, 18 + leanX, legBaseY + legR, 3, 4, skin);
  px(ctx, 18 + leanX, legBaseY + 3 + legR, 3, 4, boot);
  px(ctx, 18 + leanX, legBaseY + 6 + legR, 3, 1, bootDark);

  if (hit) {
    ctx.fillStyle = 'rgba(255, 110, 110, 0.28)';
    ctx.fillRect(0, 0, 32, 40);
  }

  return c;
}
