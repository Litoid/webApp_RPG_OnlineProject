// made by alienGraphs | client/src/render/SpritePoseRenderer.ts
import { ENTITY_ANIM_STATE, ITEM_ID } from '@rpg/shared';
import type { SpriteSource } from './ProceduralRoAtlas.js';

// ===== POSE CATALOG =====
export interface PlayerPoseSpec {
  readonly id: number;
  readonly label: string;
}

export const POSE_PREVIEW_MODES: readonly PlayerPoseSpec[] = [
  { id: ENTITY_ANIM_STATE.IDLE, label: 'Idle' },
  { id: ENTITY_ANIM_STATE.WALK, label: 'Walk' },
  { id: ENTITY_ANIM_STATE.SIDE_JUMP, label: 'Run' },
  { id: ENTITY_ANIM_STATE.ATTACK, label: 'Attack' },
  { id: ENTITY_ANIM_STATE.HIT, label: 'Hit' },
  { id: ENTITY_ANIM_STATE.DASH, label: 'Dash' },
  { id: ENTITY_ANIM_STATE.DEAD, label: 'Defeated' },
] as const;

export const PLAYER_POSE_LIST: readonly PlayerPoseSpec[] = POSE_PREVIEW_MODES;

// ===== SUBTLE ELEMENTAL WEAPON AURA (NO DUPLICATE WEAPON) =====
function getWeaponAuraColor(weaponId: number): string | null {
  if (weaponId === ITEM_ID.STARWOOD_STAFF) return 'rgba(202, 128, 255, ';
  if (weaponId === ITEM_ID.HUNTER_BOW) return 'rgba(98, 240, 214, ';
  if (weaponId === ITEM_ID.APPRENTICE_STAFF) return 'rgba(98, 198, 255, ';
  if (weaponId === ITEM_ID.NOVICE_KNIFE) return 'rgba(196, 240, 255, ';
  return null;
}

function drawWeaponAuraSpark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  footY: number,
  scale: number,
  weaponId: number,
  mirrorX: boolean,
  nowMs: number,
): void {
  const rgbaPrefix = getWeaponAuraColor(weaponId);
  if (!rgbaPrefix) return;
  const dir = mirrorX ? 1 : -1;
  const pulse = 0.45 + 0.45 * Math.sin(nowMs * 0.0075);
  const sparkX = cx + dir * scale * 0.28 + Math.sin(nowMs * 0.004) * scale * 0.04;
  const sparkY = footY - scale * 0.56 + Math.cos(nowMs * 0.005) * scale * 0.05;
  const r = Math.max(3, scale * (0.09 + pulse * 0.04));

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const grad = ctx.createRadialGradient(sparkX, sparkY, 0.5, sparkX, sparkY, r);
  grad.addColorStop(0, `${rgbaPrefix}${0.75 * pulse})`);
  grad.addColorStop(1, `${rgbaPrefix}0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(sparkX, sparkY, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ===== MAIN DIGNIFIED POSE RENDERER =====
export function drawPlayerWithPose(
  ctx: CanvasRenderingContext2D,
  sprite: SpriteSource,
  cx: number,
  footY: number,
  w: number,
  h: number,
  animState: number,
  mirrorX: boolean,
  nowMs: number,
  weaponId = 0,
): { drawX: number; drawY: number } {
  const dir = mirrorX ? 1 : -1;
  const rw = Math.round(w);
  const rh = Math.round(h);
  const scale = h / 1.48;

  // Defeated / Knockdown: clean grounded rest pose with subtle golden motes
  if (animState === ENTITY_ANIM_STATE.KNOCKDOWN || animState === ENTITY_ANIM_STATE.DEAD) {
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.translate(Math.round(cx), Math.round(footY - scale * 0.14));
    ctx.rotate(Math.PI * 0.48);
    ctx.drawImage(sprite, Math.round(-rw * 0.5), Math.round(-rh * 0.52), rw, rh);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = '#ffdf66';
    const sa = nowMs * 0.0065;
    for (let i = 0; i < 3; i++) {
      const a = sa + (i * Math.PI * 2) / 3;
      const sx = cx + scale * 0.34 + Math.cos(a) * scale * 0.16;
      const sy = footY - scale * 0.26 + Math.sin(a) * scale * 0.06;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1.5, scale * 0.04), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return { drawX: cx, drawY: footY - rh * 0.4 };
  }

  let offsetX = 0;
  let offsetY = 0;
  let scaleX = 1;
  let scaleY = 1;
  let rot = 0;

  if (animState === ENTITY_ANIM_STATE.IDLE) {
    // Dignified natural breathing: subtle 0..1.5px vertical rise, ZERO squash/stretch
    const breath = (Math.sin(nowMs * 0.0038) + 1) * 0.5;
    offsetY = -breath * 1.5;
  } else if (animState === ENTITY_ANIM_STATE.WALK) {
    // Crisp, balanced stride cycle with gentle bob
    const phase = (nowMs / 140) * Math.PI * 0.5;
    offsetY = -Math.abs(Math.sin(phase * 2)) * 2.8;
    rot = dir * 0.04;
  } else if (animState === ENTITY_ANIM_STATE.SIDE_JUMP) {
    // Run preview pose: energetic forward stride with subtle lean
    const phase = (nowMs / 95) * Math.PI * 0.5;
    offsetY = -Math.abs(Math.sin(phase * 2)) * 4.2;
    rot = dir * 0.11;
  } else if (animState === ENTITY_ANIM_STATE.ATTACK || animState === ENTITY_ANIM_STATE.CAST) {
    // Sharp forward lunge strike
    const t = (Math.sin(nowMs * 0.02) + 1) * 0.5;
    offsetX = dir * (3 + t * 7);
    offsetY = -t * 2;
    rot = dir * (0.06 + t * 0.08);
  } else if (animState === ENTITY_ANIM_STATE.DASH) {
    // Sleek directional warp lean (world dash trail is drawn by BillboardSprites)
    offsetX = dir * 8;
    offsetY = -2.5;
    rot = dir * 0.18;
  } else if (animState === ENTITY_ANIM_STATE.JUMP) {
    const s = Math.abs(Math.sin(nowMs * 0.0075));
    offsetY = -22 * s;
  } else if (animState === ENTITY_ANIM_STATE.HIT) {
    // Crisp recoil shake + flash
    offsetX = Math.sin(nowMs * 0.09) * 3.6;
    rot = -dir * 0.07;
  } else if (animState === ENTITY_ANIM_STATE.KNOCKBACK) {
    offsetX = -dir * 7;
    offsetY = -1.5;
    rot = -0.2 * dir;
  }

  const drawX = cx + offsetX;
  const drawY = footY + offsetY - rh + 8;

  ctx.save();
  ctx.translate(Math.round(drawX), Math.round(footY + offsetY + 8));
  ctx.rotate(rot);
  ctx.scale(mirrorX ? -scaleX : scaleX, scaleY);
  if (animState === ENTITY_ANIM_STATE.HIT) {
    ctx.filter = 'brightness(1.9) contrast(1.1)';
  }
  ctx.drawImage(sprite, Math.round(-rw * 0.5), -rh, rw, rh);
  ctx.restore();

  // Subtle weapon elemental aura spark (replaces floating duplicate weapon)
  if (weaponId > 0) {
    drawWeaponAuraSpark(ctx, drawX, footY + offsetY, scale, weaponId, mirrorX, nowMs);
  }

  // Attack / Cast crisp arc flash
  if (animState === ENTITY_ANIM_STATE.ATTACK || animState === ENTITY_ANIM_STATE.CAST) {
    const t = (Math.sin(nowMs * 0.022) + 1) * 0.5;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(116, 244, 255, ${0.42 + t * 0.42})`;
    ctx.lineWidth = Math.max(2, scale * 0.06);
    ctx.beginPath();
    ctx.arc(drawX + dir * scale * 0.26, footY - rh * 0.44, scale * (0.26 + t * 0.12), -0.85, 0.85);
    ctx.stroke();
    ctx.restore();
  }

  return { drawX, drawY };
}
