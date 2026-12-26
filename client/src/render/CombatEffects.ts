// made by alienGraphs | client/src/render/CombatEffects.ts
import { TELEGRAPH_COLOR, TELEGRAPH_SHAPE } from '@rpg/shared';

export interface ElementPalette {
  readonly main: string;
  readonly core: string;
  readonly rgb: string;
}

export function getElementPalette(skillId: number): ElementPalette {
  if (skillId === 1 || skillId === 3 || skillId === 4) {
    return { main: '#ff8a3d', core: '#fff1c2', rgb: '255, 118, 42' };
  }
  if (skillId === 2 || skillId === 5 || skillId === 6) {
    return { main: '#58e2ff', core: '#e6fbff', rgb: '72, 210, 255' };
  }
  if (skillId >= 7 && skillId <= 9) {
    return { main: '#ffe159', core: '#fffbe0', rgb: '255, 224, 72' };
  }
  if (skillId >= 10 && skillId <= 12) {
    return { main: '#be72ff', core: '#f3e5ff', rgb: '178, 86, 255' };
  }
  return { main: '#5ee8ff', core: '#dcf8ff', rgb: '94, 232, 255' };
}

// ===== PLAYER-CHILD ROTATING CYAN 7-POINT RUNE STAR (BENEATH FEET) =====
export function drawPlayerCastRuneStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  progress: number,
  nowMs: number,
): void {
  const p = Math.max(0, Math.min(1, progress));
  const r = scale * (0.76 + p * 0.14);
  const rotCw = nowMs * 0.0026;
  const rotCcw = -nowMs * 0.0018;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.56);

  ctx.fillStyle = `rgba(72, 225, 255, ${0.12 + p * 0.12})`;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.rotate(rotCw);
  ctx.strokeStyle = 'rgba(94, 240, 255, 0.94)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  // 7-point star (heptagram {7/3})
  ctx.strokeStyle = '#e6fbff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  const points = 7;
  const step = 3;
  for (let i = 0; i <= points; i++) {
    const idx = (i * step) % points;
    const a = (idx * Math.PI * 2) / points - Math.PI * 0.5;
    const px = Math.cos(a) * r * 0.9;
    const py = Math.sin(a) * r * 0.9;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.rotate(rotCcw);
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = 'rgba(130, 245, 255, 0.72)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.64, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Cast progress arc
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.34, -Math.PI * 0.5, -Math.PI * 0.5 + p * Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

// ===== CLOCKWISE-ROTATING ARCANE/SCI-FI MAGIC RUNE CIRCLE =====
export function drawMagicCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  skillId: number,
  progress: number,
  nowMs: number,
  radiusMult = 1,
): void {
  const p = Math.max(0, Math.min(1, progress));
  const pal = getElementPalette(skillId);
  const r = scale * (0.82 + p * 0.16) * radiusMult;
  const cwFast = nowMs * 0.0028;
  const cwSlow = nowMs * 0.0012;
  const ccw = -nowMs * 0.0018;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.56);

  ctx.fillStyle = `rgba(${pal.rgb}, ${0.09 + p * 0.14})`;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();

  ctx.save();
  ctx.rotate(cwFast);
  ctx.strokeStyle = `rgba(${pal.rgb}, 0.92)`;
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();

  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const inner = i % 3 === 0 ? r * 0.78 : r * 0.88;
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.rotate(ccw);
  ctx.setLineDash([7, 5]);
  ctx.strokeStyle = `rgba(${pal.rgb}, 0.68)`;
  ctx.lineWidth = 1.7;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  ctx.save();
  ctx.rotate(cwSlow);
  ctx.strokeStyle = pal.core;
  ctx.lineWidth = 1.4;
  for (let tri = 0; tri < 2; tri++) {
    ctx.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = tri * (Math.PI / 3) + (i * Math.PI * 2) / 3;
      const px = Math.cos(a) * r * 0.68;
      const py = Math.sin(a) * r * 0.68;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();

  ctx.restore();
}

// ===== RISING SPIRAL CAST ENERGY RIBBONS =====
export function drawCastSpiralRibbons(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  skillId: number,
  progress: number,
  nowMs: number,
): void {
  const pal = getElementPalette(skillId);
  const ribbons = 3;
  const segs = 12;
  const baseRadius = scale * 0.48;
  const height = scale * 1.48;
  const phase = nowMs * 0.0062;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'lighter';

  for (let r = 0; r < ribbons; r++) {
    const offset = (r * Math.PI * 2) / ribbons;
    const baseShift = (nowMs * 0.0014 + r * 0.33) % 1;
    ctx.strokeStyle = `rgba(${pal.rgb}, ${0.34 + progress * 0.26})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let s = 0; s <= segs; s++) {
      const f = s / segs;
      const rise = f * 0.85 + baseShift * 0.15;
      const ang = offset + phase + rise * Math.PI * 3.2;
      const rad = baseRadius * (1.05 - rise * 0.42);
      const px = x + Math.cos(ang) * rad;
      const py = y - rise * height + Math.sin(ang) * rad * 0.28;
      if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.strokeStyle = pal.core;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    const headRise = (nowMs * 0.0018 + r * 0.33) % 1;
    const hAng = offset + phase + headRise * Math.PI * 3.2;
    const hRad = baseRadius * (1.05 - headRise * 0.42);
    ctx.fillStyle = pal.core;
    ctx.beginPath();
    ctx.arc(x + Math.cos(hAng) * hRad, y - headRise * height + Math.sin(hAng) * hRad * 0.28, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ===== TELEGRAPHS & GROUND AIM MARKERS =====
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
  _nowMs = 0,
): void {
  const rgb = getTelegraphRgb(color);
  const p = Math.max(0, Math.min(1, progress));
  ctx.save();
  if (shape === TELEGRAPH_SHAPE.LINE) {
    ctx.strokeStyle = `rgba(${rgb}, 0.36)`;
    ctx.lineWidth = Math.max(12, radiusPx * 0.5);
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(dx, dy); ctx.stroke();
    ctx.strokeStyle = `rgba(${rgb}, ${0.58 + p * 0.38})`;
    ctx.lineWidth = Math.max(3, 6 * p);
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(dx, dy); ctx.stroke();
  } else if (shape === TELEGRAPH_SHAPE.CONE) {
    const ang = Math.atan2(dy - sy, dx - sx);
    const len = Math.max(radiusPx * 1.6, Math.hypot(dx - sx, dy - sy));
    ctx.fillStyle = `rgba(${rgb}, 0.24)`;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.arc(sx, sy, len, ang - 0.42, ang + 0.42); ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgba(${rgb}, 0.44)`;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.arc(sx, sy, len * p, ang - 0.42, ang + 0.42); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = `rgba(${rgb}, 0.22)`;
    ctx.beginPath(); ctx.ellipse(dx, dy, radiusPx, radiusPx * 0.56, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(${rgb}, 0.34)`;
    ctx.beginPath(); ctx.ellipse(dx, dy, radiusPx * p, radiusPx * 0.56 * p, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(${rgb}, 0.92)`;
    ctx.lineWidth = 2.2;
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
  inRange = true,
  nowMs = 0,
): void {
  const pulse = 0.5 + 0.5 * Math.sin((nowMs || performance.now()) * (inRange ? 0.008 : 0.018));
  const rgb = inRange ? '94, 240, 255' : '255, 64, 64';
  const fillAlpha = inRange ? 0.16 + pulse * 0.06 : 0.22 + pulse * 0.14;
  const strokeAlpha = inRange ? 0.85 + pulse * 0.15 : 0.88 + pulse * 0.12;

  ctx.save();
  ctx.strokeStyle = `rgba(${rgb}, ${strokeAlpha})`;
  ctx.fillStyle = `rgba(${rgb}, ${fillAlpha})`;
  ctx.lineWidth = inRange ? 2.2 : 2.8;

  if (shape === TELEGRAPH_SHAPE.LINE) {
    ctx.setLineDash([7, 5]);
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(dx, dy); ctx.stroke();
    ctx.setLineDash([]);
  } else if (shape === TELEGRAPH_SHAPE.CONE) {
    const ang = Math.atan2(dy - sy, dx - sx);
    const len = Math.max(radiusPx * 1.6, Math.hypot(dx - sx, dy - sy));
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.arc(sx, sy, len, ang - 0.42, ang + 0.42); ctx.closePath();
    ctx.fill();
    ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    const r = Math.max(22, radiusPx);
    ctx.beginPath();
    ctx.ellipse(dx, dy, r, r * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.setLineDash(inRange ? [6, 4] : [8, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.lineWidth = inRange ? 1.5 : 2.6;
    if (inRange) {
      ctx.beginPath();
      ctx.ellipse(dx, dy, r * 0.24, r * 0.13, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      const xr = Math.min(14, r * 0.32);
      ctx.beginPath();
      ctx.moveTo(dx - xr, dy - xr * 0.56); ctx.lineTo(dx + xr, dy + xr * 0.56);
      ctx.moveTo(dx + xr, dy - xr * 0.56); ctx.lineTo(dx - xr, dy + xr * 0.56);
      ctx.stroke();
    }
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
  const a = 1 - t;
  const r = scale * (0.28 + t * 1.15);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = `rgba(255, 118, 42, ${0.42 * a})`;
  ctx.beginPath(); ctx.arc(x, y - scale * 0.35, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(255, 232, 130, ${a})`;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y - scale * 0.35, r * 0.72, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

export function drawFrostShardsEffect(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, t: number): void {
  ctx.save();
  for (let i = 0; i < 5; i++) {
    const lt = Math.max(0, Math.min(1, (t - i * 0.08) / 0.68));
    if (lt <= 0) continue;
    const ang = -Math.PI * 0.85 + i * 0.42;
    const dist = scale * (0.15 + lt * 1.1);
    const sx = x + Math.cos(ang) * dist;
    const sy = y - scale * 0.35 + Math.sin(ang) * dist * 0.6;
    const a = lt > 0.6 ? (1 - lt) / 0.4 : 1;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ang + Math.PI * 0.5);
    ctx.fillStyle = `rgba(155, 238, 255, ${0.88 * a})`;
    ctx.strokeStyle = `rgba(26, 111, 168, ${a})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -10); ctx.lineTo(4.5, 0); ctx.lineTo(0, 8); ctx.lineTo(-4.5, 0); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

export function drawLightningArcEffect(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  dx: number,
  dy: number,
  scale: number,
  t: number,
): void {
  const a = 1 - t;
  const segs = 7;
  const vx = dx - sx;
  const vy = dy - sy;
  const len = Math.max(1, Math.hypot(vx, vy));
  const nx = -vy / len;
  const ny = vx / len;
  const jitter = scale * 0.24 * (1 - t * 0.5);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const buildPath = (): void => {
    ctx.beginPath();
    ctx.moveTo(sx, sy - scale * 0.4);
    for (let i = 1; i < segs; i++) {
      const f = i / segs;
      const off = Math.sin(i * 19.3 + t * 28) * jitter;
      ctx.lineTo(sx + vx * f + nx * off, sy - scale * 0.4 + vy * f + ny * off);
    }
    ctx.lineTo(dx, dy - scale * 0.35);
  };
  buildPath();
  ctx.strokeStyle = `rgba(120, 210, 255, ${0.55 * a})`;
  ctx.lineWidth = 7;
  ctx.stroke();
  buildPath();
  ctx.strokeStyle = `rgba(255, 251, 224, ${0.95 * a})`;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();
}

export function drawVoidNovaEffect(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, t: number): void {
  const a = 1 - t;
  const r = scale * (0.3 + t * 2.1);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.56);
  ctx.fillStyle = `rgba(26, 8, 42, ${0.58 * a})`;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(190, 114, 255, ${0.95 * a})`;
  ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = `rgba(243, 229, 255, ${0.75 * a})`;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4 + t * 1.4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * r * 0.45, Math.sin(ang) * r * 0.45);
    ctx.lineTo(Math.cos(ang) * r * 1.05, Math.sin(ang) * r * 1.05);
    ctx.stroke();
  }
  ctx.restore();
}

// ===== WARP BLINK / SHIFT DASH VFX =====
export function drawWarpBlinkEffect(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  dx: number,
  dy: number,
  scale: number,
  t: number,
): void {
  const a = 1 - t;
  const rOrigin = scale * (0.35 + t * 0.72);
  const rArrive = scale * (0.22 + t * 0.88);
  const midY = scale * 0.42;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Origin violet burst ring
  ctx.strokeStyle = `rgba(180, 112, 255, ${0.9 * a})`;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.ellipse(sx, sy, rOrigin, rOrigin * 0.56, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Glowing warp streak + afterimage pulses along path
  ctx.strokeStyle = `rgba(110, 240, 255, ${0.72 * a})`;
  ctx.lineWidth = Math.max(2, (1 - t) * 10);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx, sy - midY);
  ctx.lineTo(dx, dy - midY);
  ctx.stroke();

  ctx.strokeStyle = `rgba(245, 232, 255, ${0.95 * a})`;
  ctx.lineWidth = Math.max(1.2, (1 - t) * 3.5);
  ctx.stroke();

  for (let i = 1; i <= 2; i++) {
    const f = i / 3;
    const ax = sx + (dx - sx) * f;
    const ay = sy + (dy - sy) * f - midY;
    ctx.fillStyle = `rgba(154, 108, 255, ${0.42 * a})`;
    ctx.beginPath();
    ctx.ellipse(ax, ay, scale * 0.22, scale * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Destination cyan arrival burst
  ctx.fillStyle = `rgba(94, 240, 255, ${0.26 * a})`;
  ctx.beginPath();
  ctx.ellipse(dx, dy, rArrive * 0.8, rArrive * 0.44, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(110, 245, 255, ${0.95 * a})`;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(dx, dy, rArrive, rArrive * 0.56, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

export function drawFirstAidEffect(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, t: number): void {
  const a = 1 - t;
  ctx.save();
  ctx.strokeStyle = `rgba(128, 255, 178, ${a})`;
  ctx.lineWidth = 2.6;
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
  const r = scale * (0.42 + t * 0.28);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(255, 210, 138, ${0.75 * a})`;
  ctx.lineWidth = Math.max(1.5, 5.5 * a);
  ctx.beginPath();
  ctx.arc(x, y - scale * 0.42, r, -2.2 + t * 0.4, -0.3 + t * 0.5);
  ctx.stroke();
  ctx.strokeStyle = `rgba(255, 250, 235, ${a})`;
  ctx.lineWidth = Math.max(1, 2 * a);
  ctx.stroke();
  ctx.restore();
}

export function drawHitSparksEffect(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, t: number, isCrit: boolean): void {
  const a = 1 - t;
  const count = isCrit ? 9 : 5;
  ctx.save();
  ctx.strokeStyle = isCrit ? `rgba(255, 234, 102, ${a})` : `rgba(220, 248, 255, ${a})`;
  ctx.lineWidth = Math.max(1, (isCrit ? 2.8 : 2) * a);
  for (let i = 0; i < count; i++) {
    const ang = (i * Math.PI * 2) / count + 0.3;
    const r0 = scale * (0.12 + t * 0.22);
    const r1 = scale * (0.28 + t * (isCrit ? 0.72 : 0.48));
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(ang) * r0, y - scale * 0.4 + Math.sin(ang) * r0 * 0.7);
    ctx.lineTo(x + Math.cos(ang) * r1, y - scale * 0.4 + Math.sin(ang) * r1 * 0.7);
    ctx.stroke();
  }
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

export function drawDustPuffEffect(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, t: number): void {
  const a = (1 - t) * 0.72;
  ctx.save();
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + 0.4;
    const dist = scale * (0.08 + t * 0.42);
    const r = Math.max(2, (3.5 + t * 7) * (1 - t * 0.35));
    ctx.fillStyle = `rgba(216, 224, 244, ${a})`;
    ctx.beginPath();
    ctx.arc(x + Math.cos(ang) * dist, y - t * 10 + Math.sin(ang) * dist * 0.45, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawProjectileBolt(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tailX: number,
  tailY: number,
  color: string,
  radius: number,
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = color;
  ctx.lineWidth = radius * 1.4;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(tailX, tailY); ctx.lineTo(x, y); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(x, y, radius * 0.75, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
