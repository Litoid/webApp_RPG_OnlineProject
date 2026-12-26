// made by alienGraphs | client/src/render/RoEmoteRenderer.ts
import { EMOTE_ID } from '@rpg/shared';

// ===== COMIC BUBBLE PRIMITIVE =====
function traceSpeechBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const halfW = w * 0.5;
  ctx.beginPath();
  ctx.moveTo(x - halfW + r, y);
  ctx.lineTo(x + halfW - r, y);
  ctx.quadraticCurveTo(x + halfW, y, x + halfW, y + r);
  ctx.lineTo(x + halfW, y + h - r);
  ctx.quadraticCurveTo(x + halfW, y + h, x + halfW - r, y + h);
  ctx.lineTo(x + 5, y + h);
  ctx.lineTo(x, y + h + 6);
  ctx.lineTo(x - 5, y + h);
  ctx.lineTo(x - halfW + r, y + h);
  ctx.quadraticCurveTo(x - halfW, y + h, x - halfW, y + h - r);
  ctx.lineTo(x - halfW, y + r);
  ctx.quadraticCurveTo(x - halfW, y, x - halfW + r, y);
  ctx.closePath();
}

function drawHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  fill: string,
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(cx - size * 0.5, cy - size * 0.2, size * 0.56, 0, Math.PI * 2);
  ctx.arc(cx + size * 0.5, cy - size * 0.2, size * 0.56, 0, Math.PI * 2);
  ctx.moveTo(cx - size * 1.02, cy + size * 0.05);
  ctx.lineTo(cx, cy + size * 1.2);
  ctx.lineTo(cx + size * 1.02, cy + size * 0.05);
  ctx.closePath();
  ctx.fill();
}

function drawFourStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  fill: string,
): void {
  const innerR = outerR * 0.34;
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = (i & 1) === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4;
    if (i === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

// ===== EMOTE ICON DRAWING =====
function drawEmoteIcon(
  ctx: CanvasRenderingContext2D,
  emoteId: number,
  cx: number,
  cy: number,
  phase: number,
  tNorm: number,
): void {
  if (emoteId === EMOTE_ID.EXCLAMATION) {
    // /! : bouncing crimson exclamation mark
    const bounce = Math.abs(Math.sin(phase * 1.5)) * -3.5;
    ctx.fillStyle = '#d91e36';
    ctx.strokeStyle = '#5e0814';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(cx - 2.6, cy - 10 + bounce, 5.2, 11.5, 2.2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy + 5.8 + bounce, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Comic pop sparks
    ctx.strokeStyle = '#ff6b4a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 7 + bounce * 0.5); ctx.lineTo(cx - 11.5, cy - 9.5 + bounce * 0.5);
    ctx.moveTo(cx + 8, cy - 7 + bounce * 0.5); ctx.lineTo(cx + 11.5, cy - 9.5 + bounce * 0.5);
    ctx.stroke();
  } else if (emoteId === EMOTE_ID.HEART) {
    // /lv : pulsing twin rose-pink hearts floating upward with sparkles
    const pulse = 1 + Math.sin(phase * 2) * 0.14;
    const floatA = Math.sin(phase) * 2.2;
    const floatB = Math.cos(phase) * 2.2;
    ctx.save();
    ctx.translate(cx - 3.5, cy + 1 + floatA);
    ctx.scale(pulse, pulse);
    drawHeart(ctx, 0, 0, 5.2, '#f04282');
    ctx.restore();
    drawHeart(ctx, cx + 6.5, cy - 4.5 + floatB, 3.2, '#ff8cb8');
    drawFourStar(ctx, cx - 8.5, cy - 6.5, 2.6, '#ffcf5c');
  } else if (emoteId === EMOTE_ID.SWEAT) {
    // /swt : large glossy cyan sweat drop sliding down with blue worry lines
    const slide = (tNorm * 6) - 2.5;
    ctx.strokeStyle = '#386ca8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - 9.5, cy - 8); ctx.lineTo(cx - 9.5, cy + 1);
    ctx.moveTo(cx - 6.5, cy - 9); ctx.lineTo(cx - 6.5, cy - 1);
    ctx.stroke();

    ctx.fillStyle = '#3cc8f5';
    ctx.strokeStyle = '#18548a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + 2, cy - 9 + slide);
    ctx.quadraticCurveTo(cx + 8.5, cy + 1 + slide, cx + 2, cy + 5.5 + slide);
    ctx.quadraticCurveTo(cx - 4.5, cy + 1 + slide, cx + 2, cy - 9 + slide);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e0f8ff';
    ctx.beginPath();
    ctx.arc(cx + 0.2, cy + 0.2 + slide, 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (emoteId === EMOTE_ID.WAVE) {
    // /ok : cheerful golden star-smile / waving bounce
    const bounce = Math.abs(Math.sin(phase * 1.4)) * -2;
    ctx.fillStyle = '#ffd54a';
    ctx.strokeStyle = '#8a540c';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy + bounce, 8.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#5c3408';
    ctx.beginPath();
    ctx.arc(cx - 3, cy - 1.8 + bounce, 1.3, 0, Math.PI * 2);
    ctx.arc(cx + 3, cy - 1.8 + bounce, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5c3408';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy + 0.6 + bounce, 4, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else if (emoteId === EMOTE_ID.STAR) {
    // /star : sparkling rotating 4-point golden star burst
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(phase * 0.5);
    const pulse = 0.88 + Math.abs(Math.sin(phase)) * 0.22;
    ctx.scale(pulse, pulse);
    drawFourStar(ctx, 0, 0, 9.5, '#ffbe28');
    drawFourStar(ctx, 0, 0, 5.2, '#fff8c8');
    ctx.restore();
    drawFourStar(ctx, cx + 8.5, cy - 6.5, 2.8, '#5ee8ff');
  } else {
    // /gg : bold comic GG! badge with electric shine sweep
    const shimmerX = cx - 10 + tNorm * 20;
    ctx.font = '900 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#1c1e36';
    ctx.lineWidth = 2.8;
    ctx.strokeText('GG!', cx, cy + 0.5);
    const grad = ctx.createLinearGradient(shimmerX - 6, cy - 8, shimmerX + 6, cy + 8);
    grad.addColorStop(0, '#ff8e3c');
    grad.addColorStop(0.5, '#fff6a0');
    grad.addColorStop(1, '#3ce8ff');
    ctx.fillStyle = grad;
    ctx.fillText('GG!', cx, cy + 0.5);
  }
}

// ===== LIVE WORLD RO SPEECH-BUBBLE EMOTE =====
export function drawRoEmoteBubble(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bottomY: number,
  emoteId: number,
  nowMs: number,
): void {
  const bw = 34;
  const bh = 28;
  const cycle = (nowMs % 1000) / 1000;
  const phase = cycle * Math.PI * 2;
  const pop = 1 + Math.sin(nowMs * 0.01) * 0.04;

  ctx.save();
  ctx.translate(Math.round(cx), Math.round(bottomY));
  ctx.scale(pop, pop);

  // Drop shadow for crisp readability
  ctx.fillStyle = 'rgba(8, 12, 24, 0.28)';
  traceSpeechBubble(ctx, 1, -bh - 5, bw, bh, 9);
  ctx.fill();

  // Classic RO white comic speech bubble
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#262b42';
  ctx.lineWidth = 2;
  traceSpeechBubble(ctx, 0, -bh - 6, bw, bh, 9);
  ctx.fill();
  ctx.stroke();

  drawEmoteIcon(ctx, emoteId, 0, -bh * 0.5 - 6, phase, cycle);
  ctx.restore();
}

// ===== CACHED CANVAS FRAME FOR ATLAS =====
export function paintRoEmoteCanvas(emoteId: number, frame: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 40;
  c.height = 40;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const tNorm = (frame % 6) / 6;
  drawRoEmoteBubble(ctx, 20, 38, emoteId, tNorm * 1000);
  return c;
}
