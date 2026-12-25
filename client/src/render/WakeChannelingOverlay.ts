// made by alienGraphs | client/src/render/WakeChannelingOverlay.ts
import type { IsoProjection, ScreenPoint } from './IsoProjection.js';

export class WakeChannelingOverlay {
  visible = false;
  private readonly pt: ScreenPoint = { x: 0, y: 0, depth: 0 };

  setVisible(nextVisible: boolean): void {
    this.visible = nextVisible;
  }

  render(
    ctx: CanvasRenderingContext2D,
    proj: IsoProjection,
    playerX: number,
    playerY: number,
    nowMs: number,
  ): void {
    if (!this.visible) {
      return;
    }
    const p = proj.worldToScreen(playerX, playerY, 0, this.pt);
    const scale = proj.getTileScale();
    const spin = nowMs * 0.0028;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1, 0.56);
    ctx.rotate(spin);

    const r = scale * 0.92;
    ctx.strokeStyle = 'rgba(98, 255, 168, 0.9)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(182, 255, 214, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const x = Math.cos(a) * r * 0.9;
      const y = Math.sin(a) * r * 0.9;
      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    const barW = 76;
    const barH = 8;
    const bx = Math.round(p.x - barW * 0.5);
    const by = Math.round(p.y - scale * 1.55);
    const progress = (nowMs % 1400) / 1400;

    ctx.save();
    ctx.fillStyle = '#182233';
    ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
    ctx.fillStyle = '#2d415c';
    ctx.fillRect(bx, by, barW, barH);
    ctx.fillStyle = '#53f28e';
    ctx.fillRect(bx, by, Math.round(barW * progress), barH);
    ctx.font = 'bold 11px Tahoma, Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#142030';
    ctx.lineWidth = 3;
    ctx.strokeText('Channeling...', p.x, by - 5);
    ctx.fillStyle = '#c8ffe0';
    ctx.fillText('Channeling...', p.x, by - 5);
    ctx.restore();
  }
}
