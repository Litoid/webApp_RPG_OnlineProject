import type { IsoProjection, ScreenPoint } from './IsoProjection.js';

interface DamagePop {
  active: boolean;
  wx: number;
  wy: number;
  text: string;
  color: string;
  startedAtMs: number;
  durationMs: number;
  arcOffset: number;
}

interface CastBanner {
  active: boolean;
  wx: number;
  wy: number;
  label: string;
  color: string;
  startedAtMs: number;
  durationMs: number;
}

interface SkillEffect {
  active: boolean;
  wx: number;
  wy: number;
  skillId: number;
  startedAtMs: number;
  durationMs: number;
}

interface MoveRipple {
  active: boolean;
  tx: number;
  ty: number;
  startedAtMs: number;
}

const MAX_POPS = 48;
const MAX_BANNERS = 16;
const MAX_EFFECTS = 24;

export class CombatVfxLayer {
  hoverTx = -1;
  hoverTy = -1;

  private readonly pops: DamagePop[] = [];
  private readonly banners: CastBanner[] = [];
  private readonly effects: SkillEffect[] = [];
  private readonly ripple: MoveRipple = { active: false, tx: 0, ty: 0, startedAtMs: 0 };
  private readonly pt: ScreenPoint = { x: 0, y: 0, depth: 0 };
  private popCursor = 0;

  constructor() {
    for (let i = 0; i < MAX_POPS; i++) {
      this.pops.push({ active: false, wx: 0, wy: 0, text: '', color: '#fff', startedAtMs: 0, durationMs: 850, arcOffset: 0 });
    }
    for (let i = 0; i < MAX_BANNERS; i++) {
      this.banners.push({ active: false, wx: 0, wy: 0, label: '', color: '#fff', startedAtMs: 0, durationMs: 900 });
    }
    for (let i = 0; i < MAX_EFFECTS; i++) {
      this.effects.push({ active: false, wx: 0, wy: 0, skillId: 1, startedAtMs: 0, durationMs: 550 });
    }
  }

  setHoverTile(tx: number, ty: number): void {
    this.hoverTx = tx;
    this.hoverTy = ty;
  }

  spawnMoveRipple(tx: number, ty: number, nowMs: number): void {
    this.ripple.active = true;
    this.ripple.tx = tx;
    this.ripple.ty = ty;
    this.ripple.startedAtMs = nowMs;
  }

  spawnDamagePop(wx: number, wy: number, hpDelta: number, nowMs: number): void {
    const slot = this.pops[this.popCursor % MAX_POPS];
    this.popCursor += 1;
    if (!slot) {
      return;
    }
    const isHeal = hpDelta > 0;
    slot.active = true;
    slot.wx = wx;
    slot.wy = wy;
    slot.text = isHeal ? `+${hpDelta}` : `${Math.abs(hpDelta)}`;
    slot.color = isHeal ? '#5eff8a' : '#ffdf5e';
    slot.startedAtMs = nowMs;
    slot.durationMs = 850;
    slot.arcOffset = ((this.popCursor % 5) - 2) * 8;
  }

  spawnSkillBanner(wx: number, wy: number, skillId: number, nowMs: number): void {
    const label =
      skillId === 2 ? 'First Aid !!' : skillId === 3 ? 'Magnum Break !!' : 'Soul Bolt !!';
    const color =
      skillId === 2 ? '#80ffaa' : skillId === 3 ? '#ff9f5e' : '#8ed6ff';
    for (let i = 0; i < MAX_BANNERS; i++) {
      const slot = this.banners[i];
      if (slot && !slot.active) {
        slot.active = true;
        slot.wx = wx;
        slot.wy = wy;
        slot.label = label;
        slot.color = color;
        slot.startedAtMs = nowMs;
        slot.durationMs = 950;
        break;
      }
    }
  }

  spawnSkillEffect(wx: number, wy: number, skillId: number, nowMs: number): void {
    for (let i = 0; i < MAX_EFFECTS; i++) {
      const slot = this.effects[i];
      if (slot && !slot.active) {
        slot.active = true;
        slot.wx = wx;
        slot.wy = wy;
        slot.skillId = skillId;
        slot.startedAtMs = nowMs;
        slot.durationMs = skillId === 3 ? 620 : 480;
        break;
      }
    }
  }

  renderGroundLayer(
    ctx: CanvasRenderingContext2D,
    proj: IsoProjection,
    nowMs: number,
  ): void {
    if (this.hoverTx >= 0 && this.hoverTy >= 0) {
      this.drawTileDiamond(ctx, proj, this.hoverTx, this.hoverTy, 'rgba(66, 224, 255, 0.25)', '#4ae8ff');
    }
    if (this.ripple.active) {
      const age = nowMs - this.ripple.startedAtMs;
      if (age >= 500) {
        this.ripple.active = false;
      } else {
        const t = age / 500;
        const p = proj.worldToScreen(this.ripple.tx, this.ripple.ty, 0, this.pt);
        const r = proj.getTileScale() * (0.2 + t * 0.55);
        ctx.save();
        ctx.strokeStyle = `rgba(98, 255, 148, ${1 - t})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, r, r * 0.56, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  renderOverlayLayer(
    ctx: CanvasRenderingContext2D,
    proj: IsoProjection,
    nowMs: number,
  ): void {
    this.renderEffects(ctx, proj, nowMs);
    this.renderBanners(ctx, proj, nowMs);
    this.renderPops(ctx, proj, nowMs);
  }

  private drawTileDiamond(
    ctx: CanvasRenderingContext2D,
    proj: IsoProjection,
    tx: number,
    ty: number,
    fill: string,
    stroke: string,
  ): void {
    const a = proj.worldToScreen(tx - 0.5, ty - 0.5, 0, { x: 0, y: 0, depth: 0 });
    const b = proj.worldToScreen(tx + 0.5, ty - 0.5, 0, { x: 0, y: 0, depth: 0 });
    const c = proj.worldToScreen(tx + 0.5, ty + 0.5, 0, { x: 0, y: 0, depth: 0 });
    const d = proj.worldToScreen(tx - 0.5, ty + 0.5, 0, { x: 0, y: 0, depth: 0 });
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  private renderEffects(ctx: CanvasRenderingContext2D, proj: IsoProjection, nowMs: number): void {
    const scale = proj.getTileScale();
    for (let i = 0; i < MAX_EFFECTS; i++) {
      const fx = this.effects[i];
      if (!fx || !fx.active) {
        continue;
      }
      const age = nowMs - fx.startedAtMs;
      if (age >= fx.durationMs) {
        fx.active = false;
        continue;
      }
      const t = age / fx.durationMs;
      const p = proj.worldToScreen(fx.wx, fx.wy, 0, this.pt);
      ctx.save();
      if (fx.skillId === 1) {
        const yTop = p.y - scale * 2.4 * (1 - t);
        ctx.strokeStyle = `rgba(110, 210, 255, ${1 - t * 0.6})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(p.x + 8 * (1 - t), yTop);
        ctx.lineTo(p.x, p.y - scale * 0.35);
        ctx.stroke();
        ctx.fillStyle = `rgba(220, 248, 255, ${1 - t})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y - scale * 0.35, scale * 0.3 * (0.4 + t), 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.skillId === 2) {
        ctx.strokeStyle = `rgba(100, 255, 160, ${1 - t})`;
        ctx.lineWidth = 2.5;
        const r = scale * (0.35 + t * 0.65);
        ctx.beginPath();
        ctx.ellipse(p.x, p.y - t * scale * 0.8, r, r * 0.55, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const r = scale * (0.5 + t * 2.1);
        ctx.fillStyle = `rgba(255, 120, 35, ${0.45 * (1 - t)})`;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, r, r * 0.56, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 224, 102, ${1 - t})`;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private renderBanners(ctx: CanvasRenderingContext2D, proj: IsoProjection, nowMs: number): void {
    const scale = proj.getTileScale();
    ctx.save();
    ctx.font = 'bold 12px Tahoma, Verdana, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < MAX_BANNERS; i++) {
      const b = this.banners[i];
      if (!b || !b.active) {
        continue;
      }
      const age = nowMs - b.startedAtMs;
      if (age >= b.durationMs) {
        b.active = false;
        continue;
      }
      const t = age / b.durationMs;
      const p = proj.worldToScreen(b.wx, b.wy, 1.65, this.pt);
      ctx.globalAlpha = 1 - Math.max(0, (t - 0.6) / 0.4);
      const y = p.y - scale * 0.15 - t * 12;
      ctx.strokeStyle = '#1b2436';
      ctx.lineWidth = 3;
      ctx.strokeText(b.label, p.x, y);
      ctx.fillStyle = b.color;
      ctx.fillText(b.label, p.x, y);
    }
    ctx.restore();
  }

  private renderPops(ctx: CanvasRenderingContext2D, proj: IsoProjection, nowMs: number): void {
    ctx.save();
    ctx.font = 'bold 14px Tahoma, Verdana, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < MAX_POPS; i++) {
      const pop = this.pops[i];
      if (!pop || !pop.active) {
        continue;
      }
      const age = nowMs - pop.startedAtMs;
      if (age >= pop.durationMs) {
        pop.active = false;
        continue;
      }
      const t = age / pop.durationMs;
      const p = proj.worldToScreen(pop.wx, pop.wy, 1.15, this.pt);
      const arc = Math.sin(t * Math.PI) * 26;
      const x = p.x + pop.arcOffset * t;
      const y = p.y - arc;
      ctx.globalAlpha = 1 - Math.max(0, (t - 0.55) / 0.45);
      ctx.strokeStyle = '#1d1d2b';
      ctx.lineWidth = 3;
      ctx.strokeText(pop.text, x, y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, x, y);
    }
    ctx.restore();
  }
}
