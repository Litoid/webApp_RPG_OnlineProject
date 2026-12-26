// made by alienGraphs | client/src/render/ProceduralMonsters.ts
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
  main: '#ff96b8', light: '#ffd1e0', dark: '#d95c8a',
  outline: '#5a1e38', blush: '#ff6e99', mouth: '#8f2950', eye: '#2d1824',
};
const DROPS_PALETTE: SlimePalette = {
  main: '#ffa94d', light: '#ffd8a8', dark: '#d96b1f',
  outline: '#5c2a0f', blush: '#ff7d40', mouth: '#8c3b14', eye: '#2e1d14',
};
const POPORING_PALETTE: SlimePalette = {
  main: '#5cd67d', light: '#b2f7c4', dark: '#2f9c4e',
  outline: '#164a26', blush: '#ff94b2', mouth: '#1e6b35', eye: '#152e1e',
};

function createCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

// ===== ALIEN ENEMIES (5-ANIMATION) =====
function paintCrawler(ctx: CanvasRenderingContext2D, animState: number, frameIdx: number): void {
  const f = frameIdx & 1;
  const hit = animState === ENTITY_ANIM_STATE.HIT;
  const atk = animState === ENTITY_ANIM_STATE.ATTACK || animState === ENTITY_ANIM_STATE.CAST;
  if (animState === ENTITY_ANIM_STATE.DEAD) {
    px(ctx, 6, 22, 20, 6, '#261a36');
    px(ctx, 9, 24, 14, 3, '#523470');
    px(ctx, 13, 21, 6, 2, '#6cf0ff');
    return;
  }
  const legOff = f === 0 ? 0 : 2;
  const ox = atk ? (f === 0 ? -3 : 2) : 0;
  px(ctx, 3 + ox, 18 + legOff, 6, 2, '#1c1428');
  px(ctx, 2 + ox, 22 - legOff, 7, 2, '#1c1428');
  px(ctx, 5 + ox, 25 + legOff, 5, 2, '#1c1428');
  px(ctx, 23 + ox, 18 - legOff, 6, 2, '#1c1428');
  px(ctx, 23 + ox, 22 + legOff, 7, 2, '#1c1428');
  px(ctx, 22 + ox, 25 - legOff, 5, 2, '#1c1428');
  px(ctx, 8 + ox, 12, 16, 14, '#140f21');
  px(ctx, 9 + ox, 13, 14, 11, hit ? '#ff9eb8' : '#2d1e45');
  px(ctx, 11 + ox, 14, 10, 4, hit ? '#ffffff' : '#5a3b82');
  px(ctx, 11 + ox, 21, 3, 2, atk ? '#ffea66' : '#ff48b0');
  px(ctx, 18 + ox, 21, 3, 2, atk ? '#ffea66' : '#ff48b0');
  if (hit) {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(0, 0, 32, 32);
  }
}

function paintGunner(ctx: CanvasRenderingContext2D, animState: number, frameIdx: number): void {
  const f = frameIdx & 1;
  const hit = animState === ENTITY_ANIM_STATE.HIT;
  const atk = animState === ENTITY_ANIM_STATE.ATTACK || animState === ENTITY_ANIM_STATE.CAST;
  if (animState === ENTITY_ANIM_STATE.DEAD) {
    px(ctx, 5, 24, 22, 5, '#1d1830');
    px(ctx, 10, 22, 8, 3, '#4ef0ff');
    return;
  }
  const bob = animState === ENTITY_ANIM_STATE.WALK ? (f === 1 ? -2 : 0) : (f === 1 ? -1 : 0);
  const ox = atk ? -2 : 0;
  px(ctx, 12 + ox, 22 + bob, 3, 8, '#1a162b');
  px(ctx, 17 + ox, 22 - bob, 3, 8, '#1a162b');
  px(ctx, 11 + ox, 12 + bob, 10, 11, hit ? '#ffb8c8' : '#2f244f');
  px(ctx, 12 + ox, 4 + bob, 8, 8, '#231a3d');
  px(ctx, 12 + ox, 7 + bob, 7, 2, atk ? '#ffea66' : '#4ff0ff');
  px(ctx, 5 + ox, 16 + bob, 11, 3, '#4b556e');
  px(ctx, 3 + ox, 16 + bob, 3, 2, atk ? '#fff08a' : '#ff4d6d');
  if (hit) {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(0, 0, 32, 32);
  }
}

function paintHivePod(ctx: CanvasRenderingContext2D, animState: number, frameIdx: number): void {
  const f = frameIdx & 1;
  const hit = animState === ENTITY_ANIM_STATE.HIT;
  const atk = animState === ENTITY_ANIM_STATE.ATTACK || animState === ENTITY_ANIM_STATE.CAST;
  if (animState === ENTITY_ANIM_STATE.DEAD) {
    px(ctx, 6, 23, 20, 5, '#3b1538');
    px(ctx, 10, 22, 12, 2, '#e05cd0');
    return;
  }
  const pulse = atk ? 2 : f === 1 ? 1 : 0;
  px(ctx, 9 - pulse, 10 - pulse, 14 + pulse * 2, 18 + pulse, '#24112e');
  px(ctx, 10 - pulse, 11 - pulse, 12 + pulse * 2, 15 + pulse, hit ? '#ff9ee0' : '#59235c');
  px(ctx, 12, 14, 8, 8, atk ? '#fff08a' : '#e05cd0');
  px(ctx, 14, 16, 4, 4, '#ffd2f8');
  px(ctx, 11, 26, 10, 3, '#2d1838');
}

function paintVoidWeaver(ctx: CanvasRenderingContext2D, animState: number, frameIdx: number): void {
  const f = frameIdx & 1;
  const hit = animState === ENTITY_ANIM_STATE.HIT;
  const atk = animState === ENTITY_ANIM_STATE.ATTACK || animState === ENTITY_ANIM_STATE.CAST;
  if (animState === ENTITY_ANIM_STATE.DEAD) {
    px(ctx, 4, 24, 24, 6, '#281145');
    px(ctx, 10, 22, 12, 3, '#b86bff');
    return;
  }
  const floatY = atk ? -3 : f === 1 ? -2 : 0;
  px(ctx, 8, 22 + floatY, 3, 8, '#36195c');
  px(ctx, 14, 23 + floatY, 4, 8, '#481f7a');
  px(ctx, 21, 22 + floatY, 3, 8, '#36195c');
  ctx.strokeStyle = atk ? '#ff6cf8' : '#a855ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(16, 12 + floatY, atk ? 15 : 13, 5, -0.15, 0, Math.PI * 2);
  ctx.stroke();
  px(ctx, 9, 6 + floatY, 14, 16, '#140826');
  px(ctx, 10, 7 + floatY, 12, 14, hit ? '#ffc2e6' : '#321459');
  px(ctx, 12, 10 + floatY, 8, 8, atk ? '#ffe066' : '#c048ff');
  px(ctx, 14, 12 + floatY, 4, 4, '#7cf8ff');
}

// ===== SLIME MONSTERS (PHASE 2 COMPATIBLE) =====
function getPalette(archetype: number): SlimePalette {
  if (archetype === MONSTER_ARCHETYPE.DROPS) return DROPS_PALETTE;
  if (archetype === MONSTER_ARCHETYPE.POPORING) return POPORING_PALETTE;
  return PORING_PALETTE;
}

function drawDeadJelly(ctx: CanvasRenderingContext2D, pal: SlimePalette): void {
  px(ctx, 4, 24, 24, 5, pal.outline);
  px(ctx, 5, 25, 22, 3, pal.main);
  px(ctx, 7, 25, 6, 1, pal.light);
  px(ctx, 11, 27, 10, 1, pal.dark);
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

  if (archetype === MONSTER_ARCHETYPE.CRAWLER) {
    paintCrawler(ctx, animState, frameIdx);
    return c;
  }
  if (archetype === MONSTER_ARCHETYPE.GUNNER) {
    paintGunner(ctx, animState, frameIdx);
    return c;
  }
  if (archetype === MONSTER_ARCHETYPE.HIVE_POD) {
    paintHivePod(ctx, animState, frameIdx);
    return c;
  }
  if (archetype === MONSTER_ARCHETYPE.VOID_WEAVER) {
    paintVoidWeaver(ctx, animState, frameIdx);
    return c;
  }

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
  px(ctx, lx + 1 + ox, topY + 4, w - 2, botY - topY - 5, pal.outline);
  px(ctx, lx + 2 + ox, topY + 5, w - 4, botY - topY - 7, pal.main);
  px(ctx, lx + 4 + ox, topY + 5, 6, 2, pal.light);
  px(ctx, lx + 5 + ox, topY + 5, 3, 2, '#ffffff');
  px(ctx, lx + 3 + ox, botY - 2, w - 6, 2, pal.dark);

  if (baseDir5 <= 2) {
    const faceShift = baseDir5 === 0 ? 0 : baseDir5 === 1 ? -2 : -4;
    const eyeY = Math.round((topY + botY) * 0.5) - 1;
    px(ctx, 11 + faceShift + ox, eyeY, 2, 3, pal.eye);
    px(ctx, (baseDir5 === 2 ? 15 : 19) + faceShift + ox, eyeY, 2, 3, pal.eye);
    px(ctx, 10 + faceShift + ox, eyeY + 3, 2, 1, pal.blush);
  }
  if (hit) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.fillRect(0, 0, 32, 32);
  }
  return c;
}
