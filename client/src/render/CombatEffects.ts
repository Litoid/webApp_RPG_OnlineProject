// made by alienGraphs | client/src/render/CombatEffects.ts
import { TELEGRAPH_COLOR, TELEGRAPH_SHAPE } from '@rpg/shared';

// ===== CASTING MAGIC CIRCLE (7-POINT STAR) =====
export function drawMagicCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  skillId: number,
  progress: number,
  nowMs: number,
): void {
  const spin = nowMs * 0.0045;
  const radius = scale * (0.76 + Math.min(1, progress) * 0.14);
  const outer = skillId === 2 ? 'rgba(98, 255, 168, 0.92)' : skillId === 3 ? 'rgba(255, 168, 72, 0.92)' : 'rgba(94, 232, 255, 0.92)';
  const inner = 'rgba(220, 248, 255, 0.78)';

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.56);
  ctx.rotate(spin);

  ctx.strokeStyle = outer;
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 2); ctx.stroke();

  ctx.strokeStyle = inner;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i <= 7; i++) {
    const a = ((i * 3) % 7) * ((Math.PI * 2) / 7);
    const px = Math.cos(a) * radius * 0.9;
    const py = Math.sin(a) * radius * 0.9;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
}

// ===== TELEGRAPHS & AIM MARKERS =====
export function getTelegraphRgb(color: number): string {
  if (color === TELEGRAPH_COLOR.FIRE) return '255, 118, 42';
  if (color === TELEGRAPH_COLOR.ICE) return '72, 210, 255';
  if (color === TELEGRAPH_COLOR.LIGHTNING) return '255, 224, 72';
  if (color === TELEGRAPH_COLOR.VOID) return '178, 86, 255';
  return '255, 58, 78';
}

export function drawTelegraphShape(
  ctx: CanvasRenderingContext2D,
  shape: number,
  color: number,
  sx: number,
  sy: number,
  dx: number,
  dy: number,
  radiusPx: number,
  progress: number,
): void {
  const rgb = getTelegraphRgb(color);
  const p = Math.max(0, Math.min(1, progress));
  ctx.save();
  if (shape === TELEGRAPH_SHAPE.LINE) {
    ctx.strokeStyle = `rgba(${rgb}, 0.35)`;
    ctx.lineWidth = Math.max(10, radiusPx * 0.45);
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(dx, dy); ctx.stroke();
    ctx.strokeStyle = `rgba(${rgb}, ${0.55 + p * 0.4})`;
    ctx.lineWidth = Math.max(3, 6 * p);
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(dx, dy); ctx.stroke();
  } else if (shape === TELEGRAPH_SHAPE.CONE) {
    const ang = Math.atan2(dy - sy, dx - sx);
    const len = Math.max(radiusPx * 1.6, Math.hypot(dx - sx, dy - sy));
    ctx.fillStyle = `rgba(${rgb}, 0.24)`;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.arc(sx, sy, len, ang - 0.42, ang + 0.42); ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgba(${rgb}, 0.42)`;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.arc(sx, sy, len * p, ang - 0.42, ang + 0.42); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = `rgba(${rgb}, 0.2)`;
    ctx.beginPath(); ctx.ellipse(dx, dy, radiusPx, radiusPx * 0.56, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(${rgb}, 0.38)`;
    ctx.beginPath(); ctx.ellipse(dx, dy, radiusPx * p, radiusPx * 0.56 * p, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(${rgb}, 0.9)`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(dx, dy, radiusPx, radiusPx * 0.56, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

export function drawAimMarker(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  dx: number,
  dy: number,
  shape: number,
  radiusPx: number,
): void {
  ctx.save();
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = 'rgba(94, 240, 255, 0.92)';
  ctx.fillStyle = 'rgba(94, 240, 255, 0.16)';
  ctx.lineWidth = 2;
  if (shape === TELEGRAPH_SHAPE.LINE) {
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(dx, dy); ctx.stroke();
  } else if (shape === TELEGRAPH_SHAPE.CONE) {
    const ang = Math.atan2(dy - sy, dx - sx);
    const len = Math.max(radiusPx * 1.6, Math.hypot(dx - sx, dy - sy));
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.arc(sx, sy, len, ang - 0.42, ang + 0.42); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.ellipse(dx, dy, radiusPx, radiusPx * 0.56, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

// ===== CRIT STARBURST =====
export function drawCritStarburst(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, alpha: number): void {
  const spikes = 12;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = (i & 1) === 0 ? radius * 1.18 : radius * 0.56;
    const a = (i * Math.PI) / spikes;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r * 0.82);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.82);
  }
  ctx.closePath();
  ctx.fillStyle = '#e52538'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = '#5e0b14'; ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = (i & 1) === 0 ? radius * 0.86 : radius * 0.44;
    const a = (i * Math.PI) / spikes;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r * 0.8);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.8);
  }
  ctx.closePath();
  ctx.fillStyle = '#ffda47'; ctx.fill();
  ctx.restore();
}

// ===== ELEMENTAL SKILL & IMPACT VFX =====
export function drawSoulBoltEffect(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, t: number): void {
  for (let i = 0; i < 3; i++) {
    const lt = Math.max(0, Math.min(1, (t - i * 0.14) / 0.65));
    if (lt <= 0) continue;
    const ox = (i - 1) * scale * 0.28;
    const hy = y - scale * 0.25 - scale * 2.4 * (1 - lt);
    ctx.save();
    ctx.strokeStyle = `rgba(92, 206, 255, ${1 - Math.max(0, (lt - 0.65) / 0.35)})`;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x + ox + scale * 0.32, hy - scale * 0.72); ctx.lineTo(x + ox, hy); ctx.stroke();
    ctx.restore();
  }
}

export function drawFirstAidEffect(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, t: number): void {
  const a = 1 - t;
  ctx.save();
  ctx.strokeStyle = `rgba(128, 255, 178, ${a})`;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(x, y - t * scale * 0.9, scale * (0.35 + t * 0.55), scale * (0.2 + t * 0.3), 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawMagnumBreakEffect(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, t: number): void {
  const a = 1 - t;
  const r = scale * (0.45 + t * 2.25);
  ctx.save();
  ctx.fillStyle = `rgba(255, 112, 32, ${0.42 * a})`;
  ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.56, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(255, 224, 96, ${a})`;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.56, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

export function drawMonsterSlashEffect(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, t: number): void {
  const a = 1 - t;
  const r = scale * (0.35 + t * 0.35);
  ctx.save();
  ctx.strokeStyle = `rgba(255, 240, 220, ${a})`;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x - r, y - scale * 0.55 + t * 10); ctx.lineTo(x + r, y - scale * 0.15 + t * 10); ctx.stroke();
  ctx.restore();
}

export function drawJellyPopEffect(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, t: number): void {
  const a = 1 - t;
  ctx.save();
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3;
    const dist = scale * (0.2 + t * 0.9);
    ctx.fillStyle = `rgba(180, 120, 255, ${a})`;
    ctx.beginPath();
    ctx.arc(x + Math.cos(ang) * dist, y - scale * 0.25 + Math.sin(ang) * dist * 0.55 - Math.sin(t * Math.PI) * 16, Math.max(1.5, (1 - t) * 4.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawProjectileBolt(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  radius: number,
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
