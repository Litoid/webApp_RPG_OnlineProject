// made by alienGraphs | client/src/render/CombatEffects.ts
import { TELEGRAPH_COLOR, TELEGRAPH_SHAPE } from '@rpg/shared';

// ===== CASTING MAGIC CIRCLE (7-POINT RUNES + ADDITIVE BLOOM) =====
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
  const radius = scale * (0.76 + Math.min(1, progress) * 0.16);
  const outer = skillId === 2 ? 'rgba(98, 255, 168, 0.9)' : skillId === 3 ? 'rgba(255, 168, 72, 0.92)' : skillId >= 10 ? 'rgba(196, 108, 255, 0.92)' : 'rgba(94, 232, 255, 0.92)';
  const inner = 'rgba(235, 252, 255, 0.82)';

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(x, y, 2, x, y, radius * 1.15);
  glow.addColorStop(0, skillId === 2 ? 'rgba(98, 255, 168, 0.28)' : skillId === 3 ? 'rgba(255, 138, 52, 0.28)' : 'rgba(94, 224, 255, 0.28)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.ellipse(x, y, radius * 1.15, radius * 0.62, 0, 0, Math.PI * 2); ctx.fill();

  ctx.translate(x, y);
  ctx.scale(1, 0.56);
  ctx.rotate(spin);

  ctx.strokeStyle = outer;
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 2); ctx.stroke();

  ctx.strokeStyle = inner;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i <= 7; i++) {
    const a = ((i * 3) % 7) * ((Math.PI * 2) / 7);
    const px = Math.cos(a) * radius * 0.88;
    const py = Math.sin(a) * radius * 0.88;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Orbiting rune nodes
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) * 0.5 - spin * 1.6;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * radius, Math.sin(a) * radius, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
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

// ===== CINEMATIC ADDITIVE SPELL PALETTES (1..14) =====
function drawAdditiveBloomCore(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  innerRgba: string,
  outerRgba: string,
): void {
  const g = ctx.createRadialGradient(x, y, 1, x, y, r);
  g.addColorStop(0, innerRgba);
  g.addColorStop(0.55, outerRgba);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawEmbers(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  t: number,
  count: number,
  color: string,
): void {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const ang = (i * Math.PI * 2) / count + t * 2.2;
    const dist = scale * (0.18 + t * 1.15);
    const px = x + Math.cos(ang) * dist;
    const py = y - scale * 0.3 + Math.sin(ang) * dist * 0.56 - t * scale * 0.65;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(1.2, (1 - t) * 4.2), 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawSpellImpactVfx(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  t: number,
  skillId: number,
): void {
  const a = Math.max(0, 1 - t);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  if (skillId === 2) {
    // Nano Mend: rising emerald-cyan double halo + healing sparks
    drawAdditiveBloomCore(ctx, x, y - t * scale * 0.7, scale * (0.65 + t * 0.4), `rgba(180,255,216,${0.65 * a})`, `rgba(62,240,168,${0.25 * a})`);
    ctx.strokeStyle = `rgba(128, 255, 198, ${a})`;
    ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.ellipse(x, y - t * scale * 1.05, scale * (0.32 + t * 0.58), scale * (0.18 + t * 0.32), 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = `rgba(220, 255, 240, ${a * 0.8})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(x, y - t * scale * 0.65, scale * (0.45 + t * 0.4), scale * (0.24 + t * 0.22), 0, 0, Math.PI * 2); ctx.stroke();
    drawEmbers(ctx, x, y, scale, t, 8, `rgba(156, 255, 210, ${a})`);
  } else if (skillId === 3 || skillId === 4 || skillId === 13) {
    // Solar Nova / Fire / Magi Fighter Signature: layered plasma shockwave + solar embers
    const r = scale * (0.42 + t * 2.15);
    drawAdditiveBloomCore(ctx, x, y - scale * 0.15, r * 0.88, `rgba(255,244,196,${0.72 * a})`, `rgba(255,112,32,${0.32 * a})`);
    ctx.strokeStyle = `rgba(255, 224, 118, ${a})`;
    ctx.lineWidth = Math.max(1.5, 4.2 * a);
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.56, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = `rgba(255, 118, 42, ${a * 0.85})`;
    ctx.lineWidth = Math.max(1, 2.2 * a);
    ctx.beginPath(); ctx.ellipse(x, y, r * 0.72, r * 0.4, 0, 0, Math.PI * 2); ctx.stroke();
    drawEmbers(ctx, x, y, scale, t, 10, `rgba(255, 210, 108, ${a})`);
  } else if (skillId === 5 || skillId === 6) {
    // Frost / Ice: crystalline radial burst + shards
    const r = scale * (0.35 + t * 1.55);
    drawAdditiveBloomCore(ctx, x, y - scale * 0.25, r * 0.8, `rgba(235,252,255,${0.75 * a})`, `rgba(68,206,255,${0.32 * a})`);
    ctx.strokeStyle = `rgba(148, 240, 255, ${a})`;
    ctx.lineWidth = 2.6;
    for (let i = 0; i < 6; i++) {
      const ang = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(ang) * r * 0.25, y - scale * 0.25 + Math.sin(ang) * r * 0.14);
      ctx.lineTo(x + Math.cos(ang) * r, y - scale * 0.25 + Math.sin(ang) * r * 0.56);
      ctx.stroke();
    }
    drawEmbers(ctx, x, y, scale, t, 8, `rgba(210, 248, 255, ${a})`);
  } else if (skillId >= 7 && skillId <= 9) {
    // Lightning: jagged electric bolts + golden bloom
    drawAdditiveBloomCore(ctx, x, y - scale * 0.4, scale * (0.7 + t * 0.8), `rgba(255,255,220,${0.8 * a})`, `rgba(255,216,64,${0.32 * a})`);
    ctx.strokeStyle = `rgba(255, 244, 152, ${a})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 6, y - scale * 2.2);
    ctx.lineTo(x + 10, y - scale * 1.35);
    ctx.lineTo(x - 8, y - scale * 0.72);
    ctx.lineTo(x, y - scale * 0.1);
    ctx.stroke();
    drawEmbers(ctx, x, y, scale, t, 8, `rgba(255, 238, 128, ${a})`);
  } else if (skillId >= 10 && skillId <= 12) {
    // Void: collapsing violet-cyan singularity + orbiting ribbons
    const r = scale * (0.5 + Math.sin(t * Math.PI) * 1.1);
    drawAdditiveBloomCore(ctx, x, y - scale * 0.2, r, `rgba(232,196,255,${0.7 * a})`, `rgba(148,68,255,${0.36 * a})`);
    ctx.strokeStyle = `rgba(196, 118, 255, ${a})`;
    ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.ellipse(x, y - scale * 0.15, r * 1.15, r * 0.6, t * 1.4, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = `rgba(102, 240, 255, ${a * 0.85})`;
    ctx.beginPath(); ctx.ellipse(x, y - scale * 0.15, r * 0.78, r * 0.42, -t * 1.8, 0, Math.PI * 2); ctx.stroke();
    drawEmbers(ctx, x, y, scale, t, 9, `rgba(186, 132, 255, ${a})`);
  } else {
    // Astral Bolt / Archer Signature (1, 14): triple radiant star-streaks
    for (let i = 0; i < 3; i++) {
      const lt = Math.max(0, Math.min(1, (t - i * 0.12) / 0.65));
      if (lt <= 0) continue;
      const la = 1 - Math.max(0, (lt - 0.6) / 0.4);
      const ox = (i - 1) * scale * 0.3;
      const hy = y - scale * 0.25 - scale * 2.2 * (1 - lt);
      ctx.strokeStyle = `rgba(102, 234, 255, ${la})`;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(x + ox + scale * 0.36, hy - scale * 0.78); ctx.lineTo(x + ox, hy); ctx.stroke();
      ctx.strokeStyle = `rgba(240, 252, 255, ${la})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + ox + scale * 0.3, hy - scale * 0.65); ctx.lineTo(x + ox, hy); ctx.stroke();
    }
    drawAdditiveBloomCore(ctx, x, y - scale * 0.2, scale * (0.45 + t * 0.65), `rgba(220,250,255,${0.6 * a})`, `rgba(82,216,255,${0.28 * a})`);
  }

  ctx.restore();
}

export function drawSoulBoltEffect(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, t: number): void {
  drawSpellImpactVfx(ctx, x, y, scale, t, 1);
}

export function drawFirstAidEffect(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, t: number): void {
  drawSpellImpactVfx(ctx, x, y, scale, t, 2);
}

export function drawMagnumBreakEffect(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, t: number): void {
  drawSpellImpactVfx(ctx, x, y, scale, t, 3);
}

export function drawMonsterSlashEffect(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, t: number): void {
  const a = 1 - t;
  const r = scale * (0.38 + t * 0.42);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawAdditiveBloomCore(ctx, x, y - scale * 0.32, r * 0.7, `rgba(255,248,230,${0.65 * a})`, `rgba(255,142,96,${0.25 * a})`);
  ctx.strokeStyle = `rgba(255, 240, 220, ${a})`;
  ctx.lineWidth = Math.max(1.5, 4 * a);
  ctx.beginPath(); ctx.moveTo(x - r, y - scale * 0.58 + t * 12); ctx.lineTo(x + r, y - scale * 0.12 + t * 12); ctx.stroke();
  ctx.restore();
}

export function drawJellyPopEffect(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, t: number): void {
  const a = 1 - t;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawAdditiveBloomCore(ctx, x, y - scale * 0.25, scale * (0.3 + t * 0.9), `rgba(220,248,255,${0.55 * a})`, `rgba(176,108,255,${0.28 * a})`);
  drawEmbers(ctx, x, y, scale, t, 8, `rgba(186, 138, 255, ${a})`);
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
  ctx.globalCompositeOperation = 'lighter';
  drawAdditiveBloomCore(ctx, x, y, radius * 2.4, '#ffffff', color);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
