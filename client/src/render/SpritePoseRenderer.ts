// made by alienGraphs | client/src/render/SpritePoseRenderer.ts
import { ENTITY_ANIM_STATE, ITEM_ID } from '@rpg/shared';
import type { SpriteSource } from './ProceduralRoAtlas.js';

// ===== POSE CATALOG =====
export interface PlayerPoseSpec {
  readonly id: number;
  readonly label: string;
}

export const PLAYER_POSE_LIST: readonly PlayerPoseSpec[] = [
  { id: ENTITY_ANIM_STATE.IDLE, label: 'Idle' },
  { id: ENTITY_ANIM_STATE.WALK, label: 'Walk' },
  { id: ENTITY_ANIM_STATE.ATTACK, label: 'Attack' },
  { id: ENTITY_ANIM_STATE.JUMP, label: 'Jump' },
  { id: ENTITY_ANIM_STATE.DASH, label: 'Dash / Roll' },
  { id: ENTITY_ANIM_STATE.SIDE_JUMP, label: 'Side Jump' },
  { id: ENTITY_ANIM_STATE.HIT, label: 'Hit' },
  { id: ENTITY_ANIM_STATE.KNOCKBACK, label: 'Knockback' },
  { id: ENTITY_ANIM_STATE.KNOCKDOWN, label: 'Knockdown' },
] as const;

// ===== WEAPON OVERLAY RENDERER =====
export function drawEquippedWeaponOverlay(
  ctx: CanvasRenderingContext2D,
  cx: number,
  handY: number,
  scale: number,
  weaponId: number,
  mirrorX: boolean,
  animState: number,
  nowMs: number,
): void {
  if (weaponId <= 0) return;
  const dir = mirrorX ? 1 : -1;
  const swing =
    animState === ENTITY_ANIM_STATE.ATTACK || animState === ENTITY_ANIM_STATE.CAST
      ? Math.sin(nowMs * 0.024) * 0.55
      : Math.sin(nowMs * 0.005) * 0.06;

  ctx.save();
  ctx.translate(Math.round(cx + dir * scale * 0.3), Math.round(handY));
  ctx.rotate(dir * (0.28 + swing));

  if (weaponId === ITEM_ID.NOVICE_KNIFE) {
    // Gleaming silver-cyan dagger glint
    ctx.strokeStyle = '#c8f0ff';
    ctx.lineWidth = Math.max(2.2, scale * 0.065);
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(dir * scale * 0.24, -scale * 0.24);
    ctx.stroke();
    ctx.strokeStyle = '#d4a64c';
    ctx.lineWidth = Math.max(1.8, scale * 0.055);
    ctx.beginPath();
    ctx.moveTo(-dir * scale * 0.06, -scale * 0.04);
    ctx.lineTo(dir * scale * 0.09, -scale * 0.01);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(dir * scale * 0.22, -scale * 0.22, Math.max(1.5, scale * 0.042), 0, Math.PI * 2);
    ctx.fill();
  } else if (weaponId === ITEM_ID.APPRENTICE_STAFF) {
    // Glowing azure crystal-tipped mage staff
    ctx.strokeStyle = '#7e5c3e';
    ctx.lineWidth = Math.max(2.4, scale * 0.068);
    ctx.beginPath();
    ctx.moveTo(0, scale * 0.28);
    ctx.lineTo(dir * scale * 0.08, -scale * 0.56);
    ctx.stroke();
    const glow = 0.72 + Math.sin(nowMs * 0.008) * 0.24;
    ctx.fillStyle = `rgba(82, 198, 255, ${glow})`;
    ctx.beginPath();
    ctx.arc(dir * scale * 0.09, -scale * 0.62, Math.max(3.6, scale * 0.11), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e0f8ff';
    ctx.beginPath();
    ctx.arc(dir * scale * 0.09, -scale * 0.62, Math.max(1.8, scale * 0.055), 0, Math.PI * 2);
    ctx.fill();
  } else if (weaponId === ITEM_ID.STARWOOD_STAFF) {
    // Radiant golden-violet starwood orb staff with floating starlight motes
    ctx.strokeStyle = '#c89b44';
    ctx.lineWidth = Math.max(2.6, scale * 0.072);
    ctx.beginPath();
    ctx.moveTo(0, scale * 0.3);
    ctx.lineTo(dir * scale * 0.1, -scale * 0.6);
    ctx.stroke();
    const orbX = dir * scale * 0.11;
    const orbY = -scale * 0.68;
    const pulse = 0.8 + Math.sin(nowMs * 0.01) * 0.2;
    ctx.fillStyle = `rgba(196, 114, 255, ${0.5 * pulse})`;
    ctx.beginPath();
    ctx.arc(orbX, orbY, Math.max(5.5, scale * 0.17), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffdf66';
    ctx.beginPath();
    ctx.arc(orbX, orbY, Math.max(2.6, scale * 0.08), 0, Math.PI * 2);
    ctx.fill();
    // Orbiting starlight mote
    const ma = nowMs * 0.008;
    ctx.fillStyle = '#a8f8ff';
    ctx.beginPath();
    ctx.arc(orbX + Math.cos(ma) * scale * 0.16, orbY + Math.sin(ma) * scale * 0.1, Math.max(1.2, scale * 0.032), 0, Math.PI * 2);
    ctx.fill();
  } else if (weaponId === ITEM_ID.HUNTER_BOW) {
    // Luminous emerald-cyan arcane recurve bow + starlight arrow nock
    ctx.strokeStyle = '#62f0d4';
    ctx.lineWidth = Math.max(2.3, scale * 0.062);
    ctx.beginPath();
    if (mirrorX) {
      ctx.arc(-scale * 0.08, -scale * 0.08, scale * 0.32, -1.15, 1.15);
    } else {
      ctx.arc(scale * 0.08, -scale * 0.08, scale * 0.32, Math.PI - 1.15, Math.PI + 1.15);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(208, 255, 248, 0.88)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(dir * scale * 0.06, -scale * 0.37);
    ctx.lineTo(dir * scale * 0.06, scale * 0.21);
    ctx.stroke();
    // Starlight arrow nock
    ctx.strokeStyle = '#9cf8ff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(dir * scale * 0.02, -scale * 0.08);
    ctx.lineTo(dir * scale * 0.34, -scale * 0.08);
    ctx.stroke();
  }

  ctx.restore();
}

// ===== MAIN 9-POSE KINEMATIC RENDERER =====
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

  // Knockdown / Dead: classic RO 90-degree flat knockdown with dizzy stars
  if (animState === ENTITY_ANIM_STATE.KNOCKDOWN || animState === ENTITY_ANIM_STATE.DEAD) {
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.translate(Math.round(cx), Math.round(footY - scale * 0.14));
    ctx.rotate(Math.PI * 0.5);
    ctx.drawImage(sprite, Math.round(-rw * 0.5), Math.round(-rh * 0.52), rw, rh);
    ctx.restore();

    // Dizzy stars orbiting head
    ctx.save();
    ctx.fillStyle = '#ffdf66';
    const sa = nowMs * 0.008;
    for (let i = 0; i < 3; i++) {
      const a = sa + (i * Math.PI * 2) / 3;
      const sx = cx + scale * 0.38 + Math.cos(a) * scale * 0.18;
      const sy = footY - scale * 0.28 + Math.sin(a) * scale * 0.08;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1.8, scale * 0.045), 0, Math.PI * 2);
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
    // Alive classic RO breathing animation
    const breath = Math.sin(nowMs * 0.0052);
    scaleY = 1.007 + breath * 0.022;
    scaleX = 1 / scaleY;
    offsetY = -Math.abs(breath) * 1.8;
  } else if (animState === ENTITY_ANIM_STATE.WALK) {
    // Crisp 4-frame stride cycle with bouncy step arc + forward lean
    const phase = (nowMs / 130) * Math.PI * 0.5;
    offsetY = -Math.abs(Math.sin(phase * 2)) * 3.8;
    scaleY = 0.97 + Math.abs(Math.sin(phase * 2)) * 0.045;
    scaleX = 1 / scaleY;
    rot = dir * 0.055;
  } else if (animState === ENTITY_ANIM_STATE.ATTACK || animState === ENTITY_ANIM_STATE.CAST) {
    // Forward lunge + crisp energy slash/arrow glow burst
    const t = (Math.sin(nowMs * 0.022) + 1) * 0.5;
    offsetX = dir * (4 + t * 8);
    offsetY = -t * 3;
    rot = dir * (0.08 + t * 0.1);
  } else if (animState === ENTITY_ANIM_STATE.JUMP) {
    // High parabolic vertical jump arc with squash/stretch landing
    const s = Math.abs(Math.sin(nowMs * 0.008));
    offsetY = -26 * s;
    scaleY = s > 0.25 ? 1.08 : 0.88;
    scaleX = 1 / scaleY;
  } else if (animState === ENTITY_ANIM_STATE.DASH) {
    // Forward speed-roll / warp blur with 2 translucent cyan afterimages
    offsetX = dir * 10;
    offsetY = -4;
    rot = dir * 0.22;
    scaleX = 1.08;
    scaleY = 0.94;
    for (let g = 2; g >= 1; g--) {
      ctx.save();
      ctx.globalAlpha = g === 1 ? 0.36 : 0.18;
      ctx.filter = 'brightness(1.4) hue-rotate(15deg)';
      ctx.translate(Math.round(cx + offsetX - dir * g * 12), Math.round(footY + offsetY));
      ctx.scale(mirrorX ? -scaleX : scaleX, scaleY);
      ctx.drawImage(sprite, Math.round(-rw * 0.5), Math.round(-rh + 8), rw, rh);
      ctx.restore();
    }
  } else if (animState === ENTITY_ANIM_STATE.SIDE_JUMP) {
    // Lateral evasive hop arc with dynamic lean
    const p = Math.sin(nowMs * 0.01);
    offsetX = p * 14;
    offsetY = -Math.abs(p) * 18;
    rot = p * 0.18;
    scaleY = 1.05;
    scaleX = 0.95;
  } else if (animState === ENTITY_ANIM_STATE.HIT) {
    // Rapid recoil jitter + bright flash
    offsetX = Math.sin(nowMs * 0.09) * 4.2;
    rot = -dir * 0.08;
  } else if (animState === ENTITY_ANIM_STATE.KNOCKBACK) {
    // Backward tilted slide + dust puff
    offsetX = -dir * 8;
    offsetY = -2;
    rot = -0.28 * dir;
    ctx.save();
    ctx.fillStyle = 'rgba(208, 224, 248, 0.34)';
    ctx.beginPath();
    ctx.ellipse(cx + dir * 10, footY, scale * 0.34, scale * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const drawX = cx + offsetX;
  const drawY = footY + offsetY - rh + 8;

  // Draw sprite anchored at footY so breathing/jump/squash pivot naturally from feet
  ctx.save();
  ctx.translate(Math.round(drawX), Math.round(footY + offsetY + 8));
  ctx.rotate(rot);
  ctx.scale(mirrorX ? -scaleX : scaleX, scaleY);
  if (animState === ENTITY_ANIM_STATE.HIT) {
    ctx.filter = 'brightness(1.85)';
  }
  ctx.drawImage(sprite, Math.round(-rw * 0.5), -rh, rw, rh);
  ctx.restore();

  // Gentle idle sparkle mote
  if (animState === ENTITY_ANIM_STATE.IDLE) {
    const spA = 0.32 + 0.32 * Math.sin(nowMs * 0.0065);
    ctx.save();
    ctx.fillStyle = `rgba(148, 242, 255, ${spA})`;
    const sx = drawX + Math.sin(nowMs * 0.003) * scale * 0.36;
    const sy = footY - rh * 0.55 + Math.cos(nowMs * 0.004) * scale * 0.16;
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(1.2, scale * 0.032), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Attack / Cast energy burst
  if (animState === ENTITY_ANIM_STATE.ATTACK || animState === ENTITY_ANIM_STATE.CAST) {
    const t = (Math.sin(nowMs * 0.022) + 1) * 0.5;
    ctx.save();
    ctx.strokeStyle = `rgba(110, 244, 255, ${0.45 + t * 0.45})`;
    ctx.lineWidth = Math.max(2, scale * 0.07);
    ctx.beginPath();
    ctx.arc(drawX + dir * scale * 0.28, footY - rh * 0.42, scale * (0.28 + t * 0.14), -0.9, 0.9);
    ctx.stroke();
    ctx.restore();
  }

  // Visible equipped weapon overlay
  if (weaponId > 0) {
    drawEquippedWeaponOverlay(ctx, drawX, footY + offsetY - rh * 0.36, scale, weaponId, mirrorX, animState, nowMs);
  }

  return { drawX, drawY };
}
