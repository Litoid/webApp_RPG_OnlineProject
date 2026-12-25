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
  const radius = scale * (0.72 + Math.min(1, progress) * 0.14);
  const outer = skillId === 2 ? 'rgba(98, 255, 168, 0.92)' : skillId === 3 ? 'rgba(255, 168, 72, 0.92)' : 'rgba(96, 214, 255, 0.92)';
  const inner = skillId === 2 ? 'rgba(210, 255, 224, 0.78)' : skillId === 3 ? 'rgba(255, 232, 148, 0.78)' : 'rgba(210, 246, 255, 0.78)';

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.56);
  ctx.rotate(spin);

  ctx.strokeStyle = outer;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = inner;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const px = Math.cos(a) * radius * 0.92;
    const py = Math.sin(a) * radius * 0.92;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + Math.PI / 6;
    const px = Math.cos(a) * radius * 0.72;
    const py = Math.sin(a) * radius * 0.72;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
  ctx.stroke();

  ctx.restore();
}

export function drawCritStarburst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number,
): void {
  const spikes = 12;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);

  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = (i & 1) === 0 ? radius * 1.18 : radius * 0.56;
    const a = (i * Math.PI) / spikes;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r * 0.82;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
  ctx.fillStyle = '#e52538';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#5e0b14';
  ctx.stroke();

  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = (i & 1) === 0 ? radius * 0.88 : radius * 0.44;
    const a = (i * Math.PI) / spikes;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r * 0.8;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
  ctx.fillStyle = '#ffda47';
  ctx.fill();
  ctx.restore();
}

export function drawSoulBoltEffect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  t: number,
): void {
  for (let i = 0; i < 3; i++) {
    const localT = Math.max(0, Math.min(1, (t - i * 0.14) / 0.65));
    if (localT <= 0) {
      continue;
    }
    const offX = (i - 1) * scale * 0.28;
    const headY = y - scale * 0.25 - scale * 2.4 * (1 - localT);
    const tailY = headY - scale * 0.75;
    const tailX = x + offX + scale * 0.35;
    const alpha = 1 - Math.max(0, (localT - 0.65) / 0.35);

    ctx.save();
    ctx.strokeStyle = `rgba(92, 206, 255, ${alpha})`;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(x + offX, headY);
    ctx.stroke();

    ctx.strokeStyle = `rgba(235, 250, 255, ${alpha})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(x + offX, headY);
    ctx.stroke();

    if (localT > 0.72) {
      const imp = (localT - 0.72) / 0.28;
      ctx.strokeStyle = `rgba(170, 236, 255, ${1 - imp})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x + offX, y - scale * 0.2, scale * (0.15 + imp * 0.45), scale * (0.09 + imp * 0.26), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawFirstAidEffect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  t: number,
): void {
  const alpha = 1 - t;
  const pillarW = scale * (0.48 + (1 - t) * 0.25);
  const grad = ctx.createLinearGradient(x, y - scale * 2.0, x, y);
  grad.addColorStop(0, `rgba(180, 255, 210, 0)`);
  grad.addColorStop(0.5, `rgba(110, 255, 168, ${alpha * 0.45})`);
  grad.addColorStop(1, `rgba(255, 245, 168, ${alpha * 0.6})`);

  ctx.save();
  ctx.fillStyle = grad;
  ctx.fillRect(x - pillarW * 0.5, y - scale * 2.0, pillarW, scale * 2.05);

  ctx.strokeStyle = `rgba(128, 255, 178, ${alpha})`;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(x, y - t * scale * 0.95, scale * (0.35 + t * 0.55), scale * (0.2 + t * 0.3), 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = `rgba(255, 248, 176, ${alpha})`;
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI * 0.5) + t * 2.2;
    const sx = x + Math.cos(a) * scale * 0.45;
    const sy = y - scale * (0.2 + t * 1.45) + Math.sin(a) * 6;
    ctx.fillRect(sx - 1, sy - 4, 2, 8);
    ctx.fillRect(sx - 4, sy - 1, 8, 2);
  }
  ctx.restore();
}

export function drawMagnumBreakEffect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  t: number,
): void {
  const alpha = 1 - t;
  const r = scale * (0.45 + t * 2.25);

  ctx.save();
  ctx.fillStyle = `rgba(255, 112, 32, ${0.42 * alpha})`;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.56, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = `rgba(255, 224, 96, ${alpha})`;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.56, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = `rgba(255, 92, 36, ${alpha * 0.85})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.72, r * 0.4, 0, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + t * 0.6;
    const ex = x + Math.cos(a) * r * 0.88;
    const ey = y + Math.sin(a) * r * 0.48 - t * 18;
    ctx.fillStyle = (i & 1) === 0 ? `rgba(255, 232, 112, ${alpha})` : `rgba(255, 118, 42, ${alpha})`;
    ctx.fillRect(ex - 2, ey - 2, 4, 4);
  }
  ctx.restore();
}

export function drawMonsterSlashEffect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  t: number,
): void {
  const alpha = 1 - t;
  const r = scale * (0.35 + t * 0.35);
  ctx.save();
  ctx.strokeStyle = `rgba(255, 240, 220, ${alpha})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - r, y - scale * 0.55 + t * 10);
  ctx.lineTo(x + r, y - scale * 0.15 + t * 10);
  ctx.stroke();
  ctx.strokeStyle = `rgba(255, 96, 120, ${alpha * 0.85})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.8, y - scale * 0.38 + t * 12);
  ctx.lineTo(x + r * 0.8, y - scale * 0.04 + t * 12);
  ctx.stroke();
  ctx.restore();
}

export function drawJellyPopEffect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  t: number,
): void {
  const alpha = 1 - t;
  ctx.save();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + 0.3;
    const dist = scale * (0.2 + t * 0.9);
    const px = x + Math.cos(a) * dist;
    const py = y - scale * 0.25 + Math.sin(a) * dist * 0.55 - Math.sin(t * Math.PI) * 18;
    ctx.fillStyle = (i & 1) === 0 ? `rgba(255, 152, 188, ${alpha})` : `rgba(255, 222, 236, ${alpha})`;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(1.5, (1 - t) * 4.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
