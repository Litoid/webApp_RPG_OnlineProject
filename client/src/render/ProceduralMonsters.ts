import { ENTITY_ANIM_STATE, MONSTER_ARCHETYPE } from '@rpg/shared';
import type { BaseDir5 } from './SpriteDirections.js';

interface SlimePalette {
  main: string;
  light: string;
  dark: string;
  outline: string;
  blush: string;
  mouth: string;
  eye: string;
}

const PORING_PALETTE: SlimePalette = {
  main: '#ff96b8',
  light: '#ffd1e0',
  dark: '#d95c8a',
  outline: '#5a1e38',
  blush: '#ff6e99',
  mouth: '#8f2950',
  eye: '#2d1824',
};

const DROPS_PALETTE: SlimePalette = {
  main: '#ffa94d',
  light: '#ffd8a8',
  dark: '#d96b1f',
  outline: '#5c2a0f',
  blush: '#ff7d40',
  mouth: '#8c3b14',
  eye: '#2e1d14',
};

const POPORING_PALETTE: SlimePalette = {
  main: '#5cd67d',
  light: '#b2f7c4',
  dark: '#2f9c4e',
  outline: '#164a26',
  blush: '#ff94b2',
  mouth: '#1e6b35',
  eye: '#152e1e',
};

function getPalette(archetype: number): SlimePalette {
  if (archetype === MONSTER_ARCHETYPE.DROPS) {
    return DROPS_PALETTE;
  }
  if (archetype === MONSTER_ARCHETYPE.POPORING) {
    return POPORING_PALETTE;
  }
  return PORING_PALETTE;
}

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

function drawDeadJelly(ctx: CanvasRenderingContext2D, pal: SlimePalette): void {
  px(ctx, 4, 24, 24, 5, pal.outline);
  px(ctx, 5, 25, 22, 3, pal.main);
  px(ctx, 7, 25, 6, 1, pal.light);
  px(ctx, 11, 27, 10, 1, pal.dark);
  px(ctx, 3, 21, 3, 2, pal.main);
  px(ctx, 25, 20, 3, 2, pal.main);
  px(ctx, 9, 18, 2, 2, pal.light);
  px(ctx, 20, 16, 2, 2, pal.light);
  px(ctx, 14, 15, 3, 2, pal.dark);
}

export function paintSlimeDirFrame(
  archetype: number,
  baseDir5: BaseDir5,
  animState: number,
  frameIdx: number,
): HTMLCanvasElement {
  const c = createCanvas(32, 32);
  const ctx = c.getContext('2d');
  if (!ctx) {
    return c;
  }
  ctx.imageSmoothingEnabled = false;
  const pal = getPalette(archetype);

  if (animState === ENTITY_ANIM_STATE.DEAD) {
    drawDeadJelly(ctx, pal);
    return c;
  }

  const f = frameIdx & 1;
  const walking = animState === ENTITY_ANIM_STATE.WALK;
  const attacking = animState === ENTITY_ANIM_STATE.ATTACK;
  const hit = animState === ENTITY_ANIM_STATE.HIT;

  const squashY = hit ? 3 : walking ? (f === 1 ? -2 : 2) : attacking ? 1 : f === 1 ? 1 : 0;
  const widenX = hit ? 2 : walking ? (f === 1 ? -2 : 2) : attacking ? 2 : f === 1 ? 1 : 0;
  const topY = 7 + squashY;
  const botY = 27;
  const lx = 4 - widenX;
  const w = 24 + widenX * 2;
  const ox = attacking ? -1 : 0;

  px(ctx, 13 + ox, topY - 2, 6, 3, pal.outline);
  px(ctx, 14 + ox, topY - 1, 4, 2, pal.light);
  px(ctx, 15 + ox, topY - 1, 2, 1, '#ffffff');

  px(ctx, lx + 3 + ox, topY + 1, w - 6, 3, pal.outline);
  px(ctx, lx + 1 + ox, topY + 4, w - 2, 4, pal.outline);
  px(ctx, lx + ox, topY + 8, w, Math.max(6, botY - (topY + 10)), pal.outline);
  px(ctx, lx + 2 + ox, botY - 2, w - 4, 3, pal.outline);
  px(ctx, lx + 5 + ox, botY + 1, w - 10, 1, pal.outline);

  px(ctx, lx + 4 + ox, topY + 2, w - 8, 3, pal.main);
  px(ctx, lx + 2 + ox, topY + 5, w - 4, 4, pal.main);
  px(ctx, lx + 1 + ox, topY + 9, w - 2, Math.max(5, botY - (topY + 11)), pal.main);
  px(ctx, lx + 3 + ox, botY - 2, w - 6, 2, pal.dark);
  px(ctx, lx + 6 + ox, botY - 1, w - 12, 2, pal.dark);

  px(ctx, lx + 4 + ox, topY + 5, 6, 2, pal.light);
  px(ctx, lx + 3 + ox, topY + 7, 3, 2, pal.light);
  px(ctx, lx + 5 + ox, topY + 5, 3, 2, '#ffffff');
  px(ctx, lx + 4 + ox, topY + 8, 1, 1, '#ffffff');

  const isBack = baseDir5 === 4;
  const isBackDiag = baseDir5 === 3;
  if (!isBack && !isBackDiag) {
    const faceShift = baseDir5 === 0 ? 0 : baseDir5 === 1 ? -2 : -4;
    const eyeY = Math.round((topY + botY) * 0.5) - 1;
    const leftEyeX = 11 + faceShift + ox;
    const rightEyeX = (baseDir5 === 2 ? 15 : 19) + faceShift + ox;

    if (hit) {
      px(ctx, leftEyeX, eyeY, 2, 1, pal.eye);
      px(ctx, leftEyeX + 1, eyeY + 1, 1, 1, pal.eye);
      px(ctx, rightEyeX, eyeY, 2, 1, pal.eye);
      px(ctx, rightEyeX, eyeY + 1, 1, 1, pal.eye);
      px(ctx, leftEyeX + 3, eyeY + 3, 3, 2, pal.mouth);
    } else if (attacking) {
      px(ctx, leftEyeX, eyeY, 2, 2, pal.eye);
      px(ctx, rightEyeX, eyeY, 2, 2, pal.eye);
      px(ctx, leftEyeX, eyeY, 1, 1, '#ffffff');
      px(ctx, rightEyeX, eyeY, 1, 1, '#ffffff');
      px(ctx, leftEyeX + 2, eyeY + 3, 4, 2, pal.mouth);
      px(ctx, leftEyeX + 3, eyeY + 3, 2, 1, '#ffffff');
    } else {
      px(ctx, leftEyeX, eyeY, 2, 3, pal.eye);
      px(ctx, rightEyeX, eyeY, 2, 3, pal.eye);
      px(ctx, leftEyeX, eyeY, 1, 1, '#ffffff');
      px(ctx, rightEyeX, eyeY, 1, 1, '#ffffff');
      px(ctx, leftEyeX - 1, eyeY + 3, 2, 1, pal.blush);
      px(ctx, rightEyeX + 1, eyeY + 3, 2, 1, pal.blush);
      px(ctx, Math.round((leftEyeX + rightEyeX) * 0.5) + 1, eyeY + 3, 2, 1, pal.mouth);
    }
  } else if (isBackDiag) {
    px(ctx, lx + 4, Math.round((topY + botY) * 0.5), 2, 2, pal.eye);
  }

  if (hit) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.fillRect(0, 0, 32, 32);
  }

  return c;
}
