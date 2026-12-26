// made by alienGraphs | client/src/render/MonsterRenderer.ts
import {
  ENTITY_ANIM_STATE,
  ENTITY_FLAG_BITS,
  MONSTER_ARCHETYPE,
  MONSTER_VARIANT,
  getMonsterVariantScale,
} from '@rpg/shared';
import type { ClientEntity } from '../net/WorldStateStore.js';
import type { AssetManifest } from './AssetManifest.js';
import type { BaseDir5 } from './SpriteDirections.js';

// ===== MONSTER DRAW HELPERS =====
export interface MonsterDrawCallbacks {
  drawGroundShadow: (ctx: CanvasRenderingContext2D, sx: number, sy: number, rx: number, ry: number, alpha: number) => void;
  drawRing: (ctx: CanvasRenderingContext2D, sx: number, sy: number, rx: number, ry: number, stroke: string, width: number) => void;
  drawMirroredSprite: (ctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement | HTMLImageElement, cx: number, drawY: number, w: number, h: number, mirrorX: boolean) => void;
  drawHpBar: (ctx: CanvasRenderingContext2D, cx: number, y: number, width: number, hp: number, maxHp: number, fillColor: string) => void;
  drawPillLabel: (ctx: CanvasRenderingContext2D, cx: number, y: number, text: string, color: string, bg: string) => void;
}

// ===== 5-ANIMATION MONSTER, VARIANT & BOSS RENDER =====
export function drawMonsterEntity(
  ctx: CanvasRenderingContext2D,
  assets: AssetManifest,
  deadStartMs: Map<number, number>,
  cb: MonsterDrawCallbacks,
  ent: ClientEntity,
  sx: number,
  sy: number,
  scale: number,
  baseDir5: BaseDir5,
  mirrorX: boolean,
  isDead: boolean,
  isFlashing: boolean,
  isTarget: boolean,
  recoilX: number,
  nowMs: number,
): void {
  const variant = (ent.facingAndFlags & ENTITY_FLAG_BITS.VARIANT_MASK) >> ENTITY_FLAG_BITS.VARIANT_SHIFT;
  const isSwift = variant === MONSTER_VARIANT.SWIFT_MINI;
  const isAlpha = variant === MONSTER_VARIANT.ALPHA_GIANT;
  const isBoss = ent.archetypeOrItemId === MONSTER_ARCHETYPE.VOID_WEAVER;
  const isElite = ent.archetypeOrItemId === MONSTER_ARCHETYPE.HELL_ELITE;
  const sizeMul = (isBoss ? 2.4 : isElite ? 1.8 : 1.18) * getMonsterVariantScale(variant);
  const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.008 + ent.entityId);

  if (isDead) {
    if (!deadStartMs.has(ent.entityId)) deadStartMs.set(ent.entityId, nowMs);
  } else if (deadStartMs.has(ent.entityId)) {
    deadStartMs.delete(ent.entityId);
  }

  if (!isDead && isBoss) {
    cb.drawRing(ctx, sx, sy + 2, scale * 1.15, scale * 0.58, `rgba(182, 92, 255, ${0.48 + pulse * 0.42})`, 3);
  } else if (!isDead && isAlpha) {
    cb.drawRing(ctx, sx, sy + 2, scale * 0.86, scale * 0.44, `rgba(255, 194, 68, ${0.5 + pulse * 0.45})`, 2.8);
  } else if (!isDead && isElite) {
    cb.drawRing(ctx, sx, sy + 2, scale * 0.84, scale * 0.42, `rgba(255, 68, 78, ${0.55 + pulse * 0.4})`, 2.6);
  }
  cb.drawGroundShadow(ctx, sx, sy, scale * 0.36 * sizeMul, scale * 0.17 * sizeMul, isDead ? 0.14 : 0.44);

  const phase = nowMs * 0.007 + ent.entityId * 1.3;
  const walking = ent.animState === ENTITY_ANIM_STATE.WALK && !isDead;
  const attacking = (ent.animState === ENTITY_ANIM_STATE.ATTACK || ent.animState === ENTITY_ANIM_STATE.CAST) && !isDead;
  const dir = mirrorX ? 1 : -1;
  const bounce = isDead ? 0 : Math.abs(Math.sin(phase)) * scale * (isBoss ? 0.14 : walking ? 0.18 : 0.07);
  const atkLunge = attacking ? Math.sin(nowMs * 0.024) * scale * 0.24 * dir : 0;
  const walkTilt = walking ? Math.sin(phase) * 0.065 : 0;
  const visualState = isDead ? ENTITY_ANIM_STATE.DEAD : isFlashing ? ENTITY_ANIM_STATE.HIT : ent.animState;
  const sprite = assets.getMonsterSprite(ent.archetypeOrItemId, Math.sin(phase) > 0.25 ? 1 : 0, baseDir5, visualState);
  const sz = scale * sizeMul;

  ctx.save();
  if (isDead) {
    const deadAge = Math.min(1, (nowMs - (deadStartMs.get(ent.entityId) ?? nowMs)) / 650);
    ctx.globalAlpha = Math.max(0.08, 1 - deadAge * 0.92);
    cb.drawMirroredSprite(ctx, sprite, sx, sy - sz + 8 + deadAge * sz * 0.25, sz * (1 + deadAge * 0.14), sz * (1 - deadAge * 0.38), mirrorX);
    ctx.globalCompositeOperation = 'lighter';
    for (let m = 0; m < 5; m++) {
      const mx = sx + Math.sin(m * 2.1 + ent.entityId) * sz * 0.36;
      const my = sy - sz * 0.3 - deadAge * sz * 0.9 - m * 4;
      ctx.fillStyle = m % 2 === 0 ? `rgba(98, 240, 255, ${1 - deadAge})` : `rgba(196, 108, 255, ${1 - deadAge})`;
      ctx.fillRect(mx - 2, my - 2, 4, 4);
    }
    ctx.restore();
    return;
  }

  if (isSwift) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(98, 240, 255, ${0.42 + pulse * 0.3})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx - dir * sz * 0.45, sy - sz * 0.4);
    ctx.lineTo(sx - dir * sz * 0.15, sy - sz * 0.45);
    ctx.moveTo(sx - dir * sz * 0.38, sy - sz * 0.24);
    ctx.lineTo(sx - dir * sz * 0.12, sy - sz * 0.26);
    ctx.stroke();
    ctx.restore();
  }

  ctx.translate(Math.round(sx + recoilX + atkLunge), Math.round(sy + 8 - bounce));
  ctx.rotate(walkTilt);
  if (isFlashing) ctx.filter = 'brightness(2.35)';
  cb.drawMirroredSprite(ctx, sprite, 0, -sz, sz, sz, mirrorX);
  if (attacking) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255, 112, 168, 0.8)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(dir * sz * 0.28, -sz * 0.45, sz * 0.28, -0.8, 0.8);
    ctx.stroke();
  }
  ctx.restore();

  if (ent.hpOrQty < ent.maxHpOrLockTicks || isTarget || isBoss || isElite || isAlpha) {
    const barColor = isBoss ? '#c048ff' : isAlpha ? '#ffba40' : isElite ? '#ff404c' : '#ff5e8c';
    cb.drawHpBar(ctx, sx, sy + 10, scale * (isBoss ? 1.55 : isAlpha || isElite ? 1.25 : 0.86), ent.hpOrQty, ent.maxHpOrLockTicks, barColor);
    if (isBoss) cb.drawPillLabel(ctx, sx, sy - sz + 2, 'MVP · VOID WEAVER', '#f0c4ff', 'rgba(28, 12, 52, 0.9)');
    else if (isAlpha) cb.drawPillLabel(ctx, sx, sy - sz + 2, '[ALPHA]', '#ffe478', 'rgba(54, 24, 8, 0.92)');
    else if (isElite) cb.drawPillLabel(ctx, sx, sy - sz + 2, 'ELITE · DREADNOUGHT', '#ffb8b8', 'rgba(54, 10, 16, 0.9)');
  }
}
