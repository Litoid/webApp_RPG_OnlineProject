// made by alienGraphs | client/src/render/CombatVfxLayer.ts
import { getSpellById } from '@rpg/shared';
import {
  drawAimMarker,
  drawJellyPopEffect,
  drawMagicCircle,
  drawMonsterSlashEffect,
  drawProjectileBolt,
  drawSpellImpactVfx,
  drawTelegraphShape,
} from './CombatEffects.js';
import {
  renderCastBanners,
  renderCastBars,
  renderDamagePops,
  type ActiveCast,
  type CastBanner,
  type DamagePop,
} from './CombatPopLayer.js';
import type { IsoProjection, ScreenPoint } from './IsoProjection.js';
import { getSelfWorldPos, type RenderStoreView } from './RenderStoreView.js';

interface SkillEffect {
  active: boolean;
  wx: number;
  wy: number;
  kind: number;
  startedAtMs: number;
  durationMs: number;
}

interface Projectile {
  active: boolean;
  srcX: number;
  srcY: number;
  dstX: number;
  dstY: number;
  color: string;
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
const MAX_EFFECTS = 32;
const MAX_CASTS = 24;
const MAX_PROJ = 24;
const EFFECT_MONSTER_SLASH = 101;
const EFFECT_JELLY_POP = 102;

// ===== COMBAT VFX LAYER =====
export class CombatVfxLayer {
  hoverTx = -1;
  hoverTy = -1;

  private readonly pops: DamagePop[] = [];
  private readonly banners: CastBanner[] = [];
  private readonly effects: SkillEffect[] = [];
  private readonly casts: ActiveCast[] = [];
  private readonly projectiles: Projectile[] = [];
  private readonly ripple: MoveRipple = { active: false, tx: 0, ty: 0, startedAtMs: 0 };
  private readonly pt: ScreenPoint = { x: 0, y: 0, depth: 0 };
  private readonly pt2: ScreenPoint = { x: 0, y: 0, depth: 0 };
  private popCursor = 0;

  constructor() {
    for (let i = 0; i < MAX_POPS; i++) {
      this.pops.push({ active: false, wx: 0, wy: 0, text: '', color: '#fff', isCrit: false, startedAtMs: 0, durationMs: 850, arcOffset: 0 });
    }
    for (let i = 0; i < MAX_BANNERS; i++) {
      this.banners.push({ active: false, wx: 0, wy: 0, label: '', color: '#fff', startedAtMs: 0, durationMs: 900 });
    }
    for (let i = 0; i < MAX_EFFECTS; i++) {
      this.effects.push({ active: false, wx: 0, wy: 0, kind: 1, startedAtMs: 0, durationMs: 550 });
    }
    for (let i = 0; i < MAX_CASTS; i++) {
      this.casts.push({ active: false, entityId: 0, skillId: 1, startedAtMs: 0, durationMs: 500 });
    }
    for (let i = 0; i < MAX_PROJ; i++) {
      this.projectiles.push({ active: false, srcX: 0, srcY: 0, dstX: 0, dstY: 0, color: '#5ee8ff', startedAtMs: 0, durationMs: 240 });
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

  spawnChestBurst(wx: number, wy: number, nowMs = performance.now()): void {
    this.spawnSkillEffect(wx, wy, 2, nowMs);
    this.spawnTextPop(wx, wy, 'LOOT!', '#ffdf66', nowMs);
  }

  spawnProjectile(srcX: number, srcY: number, dstX: number, dstY: number, color = '#6ef0ff', nowMs = performance.now()): void {
    for (let i = 0; i < MAX_PROJ; i++) {
      const slot = this.projectiles[i];
      if (slot && !slot.active) {
        slot.active = true;
        slot.srcX = srcX;
        slot.srcY = srcY;
        slot.dstX = dstX;
        slot.dstY = dstY;
        slot.color = color;
        slot.startedAtMs = nowMs;
        slot.durationMs = 240;
        break;
      }
    }
  }

  startEntityCast(entityId: number, skillId: number, durationMs = 500, nowMs = performance.now()): void {
    for (let i = 0; i < MAX_CASTS; i++) {
      const slot = this.casts[i];
      if (slot && slot.active && slot.entityId === entityId) {
        slot.skillId = skillId;
        slot.startedAtMs = nowMs;
        slot.durationMs = Math.max(120, durationMs);
        return;
      }
    }
    for (let i = 0; i < MAX_CASTS; i++) {
      const slot = this.casts[i];
      if (slot && !slot.active) {
        slot.active = true;
        slot.entityId = entityId;
        slot.skillId = skillId;
        slot.startedAtMs = nowMs;
        slot.durationMs = Math.max(120, durationMs);
        return;
      }
    }
  }

  spawnCombatEffect(
    srcX: number,
    srcY: number,
    dstX: number,
    dstY: number,
    skillId: number,
    hpDelta: number,
    isCrit: boolean,
    isHeal: boolean,
    targetDied: boolean,
    nowMs = performance.now(),
  ): void {
    if (Math.hypot(dstX - srcX, dstY - srcY) > 1.8 && !isHeal) {
      const color = skillId === 1 ? '#ff8240' : skillId === 7 ? '#ffe05c' : skillId >= 10 ? '#b868ff' : '#6ef0ff';
      this.spawnProjectile(srcX, srcY, dstX, dstY, color, nowMs);
    }
    if (isHeal || skillId === 2) {
      this.spawnSkillEffect(dstX, dstY, 2, nowMs);
      this.spawnSkillBanner(srcX, srcY, 2, nowMs);
    } else if (skillId >= 1 && skillId <= 14) {
      this.spawnSkillEffect(dstX, dstY, skillId, nowMs);
      this.spawnSkillBanner(srcX, srcY, skillId, nowMs);
    } else {
      this.spawnSkillEffect(dstX, dstY, EFFECT_MONSTER_SLASH, nowMs);
    }
    if (hpDelta !== 0) {
      this.spawnDamagePop(dstX, dstY, isHeal ? Math.abs(hpDelta) : hpDelta, nowMs, isCrit);
    }
    if (targetDied) {
      this.spawnSkillEffect(dstX, dstY, EFFECT_JELLY_POP, nowMs);
    }
  }

  spawnTextPop(wx: number, wy: number, text: string, color: string, nowMs = performance.now()): void {
    const slot = this.pops[this.popCursor % MAX_POPS];
    this.popCursor += 1;
    if (!slot) return;
    slot.active = true;
    slot.wx = wx;
    slot.wy = wy;
    slot.text = text;
    slot.color = color;
    slot.isCrit = false;
    slot.startedAtMs = nowMs;
    slot.durationMs = 850;
    slot.arcOffset = ((this.popCursor % 5) - 2) * 8;
  }

  spawnMissedPop(wx: number, wy: number, nowMs = performance.now()): void {
    this.spawnTextPop(wx, wy, 'Miss', '#c8d2e8', nowMs);
  }

  spawnLuckyPop(wx: number, wy: number, nowMs = performance.now()): void {
    this.spawnTextPop(wx, wy, 'LUK!', '#7dffb2', nowMs);
  }

  spawnDamagePop(wx: number, wy: number, hpDelta: number, nowMs: number, isCrit = false): void {
    const slot = this.pops[this.popCursor % MAX_POPS];
    this.popCursor += 1;
    if (!slot) return;
    const isHeal = hpDelta > 0;
    slot.active = true;
    slot.wx = wx;
    slot.wy = wy;
    slot.text = isHeal ? `+${hpDelta}` : `${Math.abs(hpDelta)}`;
    slot.color = isHeal ? '#5eff8a' : isCrit ? '#ffea66' : '#ffdf5e';
    slot.isCrit = isCrit && !isHeal;
    slot.startedAtMs = nowMs;
    slot.durationMs = isCrit ? 1050 : 850;
    slot.arcOffset = ((this.popCursor % 5) - 2) * 9;
  }

  spawnSkillBanner(wx: number, wy: number, skillId: number, nowMs: number): void {
    const spell = getSpellById(skillId);
    const label = spell ? `${spell.name} !!` : skillId === 2 ? 'Nano Mend !!' : skillId === 3 ? 'Solar Nova !!' : 'Astral Bolt !!';
    const color = skillId === 2 ? '#80ffaa' : skillId === 3 || skillId === 4 || skillId === 13 ? '#ff9f5e' : skillId >= 10 && skillId <= 12 ? '#d28aff' : '#8ed6ff';
    for (let i = 0; i < MAX_BANNERS; i++) {
      const slot = this.banners[i];
      if (slot && slot.active && slot.label === label && Math.abs(nowMs - slot.startedAtMs) < 120) {
        return;
      }
    }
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

  spawnSkillEffect(wx: number, wy: number, kind: number, nowMs: number): void {
    for (let i = 0; i < MAX_EFFECTS; i++) {
      const slot = this.effects[i];
      if (slot && !slot.active) {
        slot.active = true;
        slot.wx = wx;
        slot.wy = wy;
        slot.kind = kind;
        slot.startedAtMs = nowMs;
        slot.durationMs = kind === 3 ? 650 : kind === 1 ? 620 : kind === EFFECT_JELLY_POP ? 580 : 480;
        break;
      }
    }
  }

  // ===== GROUND & OVERLAY RENDER =====
  renderGroundLayer(
    ctx: CanvasRenderingContext2D,
    proj: IsoProjection,
    nowMs: number,
    store?: RenderStoreView,
  ): void {
    const scale = proj.getTileScale();

    if (store?.telegraphs) {
      for (let i = 0; i < store.telegraphs.length; i++) {
        const tg = store.telegraphs[i]!;
        const sp = proj.worldToScreen(tg.srcTx, tg.srcTy, 0, this.pt);
        const dp = proj.worldToScreen(tg.dstTx, tg.dstTy, 0, this.pt2);
        const progress = Math.max(0, (nowMs - tg.startMs) / Math.max(100, tg.durationMs));
        if (progress <= 1.08) {
          drawTelegraphShape(ctx, tg.shape, tg.color, sp.x, sp.y, dp.x, dp.y, Math.max(18, tg.radius * scale), Math.min(1, progress));
        }
      }
    }

    if (store && store.aimSpellId && store.aimSpellId > 0) {
      const spDef = getSpellById(store.aimSpellId);
      const selfPos = getSelfWorldPos(store);
      const sp = proj.worldToScreen(selfPos.x, selfPos.y, 0, this.pt);
      const dp = proj.worldToScreen(store.aimTx ?? this.hoverTx, store.aimTy ?? this.hoverTy, 0, this.pt2);
      const r = spDef ? Math.max(1, spDef.aoeRadiusTiles) * scale : scale * 1.5;
      drawAimMarker(ctx, sp.x, sp.y, dp.x, dp.y, spDef ? spDef.shape : 0, Math.max(8, r));
    }

    // Soft expanding destination circle ripple on move
    if (this.ripple.active) {
      const age = nowMs - this.ripple.startedAtMs;
      if (age >= 480) {
        this.ripple.active = false;
      } else {
        const t = Math.max(0, Math.min(1, age / 480));
        const p = proj.worldToScreen(this.ripple.tx, this.ripple.ty, 0, this.pt);
        const r = Math.max(2, scale * (0.18 + t * 0.56));
        ctx.save();
        ctx.strokeStyle = `rgba(98, 255, 198, ${(1 - t) * 0.85})`;
        ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, r, Math.max(1, r * 0.56), 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = `rgba(148, 232, 255, ${(1 - t) * 0.45})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, Math.max(1, r * 0.62), Math.max(1, r * 0.34), 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }

    if (store) {
      for (let i = 0; i < MAX_CASTS; i++) {
        const c = this.casts[i];
        if (!c || !c.active) continue;
        const age = nowMs - c.startedAtMs;
        if (age >= c.durationMs) { c.active = false; continue; }
        const ent = store.getEntityById(c.entityId);
        if (!ent) { c.active = false; continue; }
        const p = proj.worldToScreen(ent.renderX, ent.renderY, 0, this.pt);
        drawMagicCircle(ctx, p.x, p.y, scale, c.skillId, Math.max(0, Math.min(1, age / c.durationMs)), nowMs);
      }
    }
  }

  renderOverlayLayer(
    ctx: CanvasRenderingContext2D,
    proj: IsoProjection,
    nowMs: number,
    store?: RenderStoreView,
  ): void {
    for (let i = 0; i < MAX_PROJ; i++) {
      const pr = this.projectiles[i];
      if (!pr || !pr.active) continue;
      const t = (nowMs - pr.startedAtMs) / pr.durationMs;
      if (t >= 1) { pr.active = false; continue; }
      const ct = Math.max(0, t);
      const p = proj.worldToScreen(pr.srcX + (pr.dstX - pr.srcX) * ct, pr.srcY + (pr.dstY - pr.srcY) * ct, 0.7, this.pt);
      drawProjectileBolt(ctx, p.x, p.y, pr.color, 5.5);
    }
    if (store) {
      renderCastBars(ctx, proj, store, this.casts, this.pt, nowMs);
    }
    this.renderEffects(ctx, proj, nowMs);
    renderCastBanners(ctx, proj, this.banners, this.pt, nowMs);
    renderDamagePops(ctx, proj, this.pops, this.pt, nowMs);
  }

  private renderEffects(ctx: CanvasRenderingContext2D, proj: IsoProjection, nowMs: number): void {
    const scale = proj.getTileScale();
    for (let i = 0; i < MAX_EFFECTS; i++) {
      const fx = this.effects[i];
      if (!fx || !fx.active) continue;
      const age = nowMs - fx.startedAtMs;
      if (age >= fx.durationMs) { fx.active = false; continue; }
      const t = Math.max(0, Math.min(1, age / fx.durationMs));
      const p = proj.worldToScreen(fx.wx, fx.wy, 0, this.pt);
      if (fx.kind === EFFECT_MONSTER_SLASH) drawMonsterSlashEffect(ctx, p.x, p.y, scale, t);
      else if (fx.kind === EFFECT_JELLY_POP) drawJellyPopEffect(ctx, p.x, p.y, scale, t);
      else drawSpellImpactVfx(ctx, p.x, p.y, scale, t, fx.kind);
    }
  }
}
