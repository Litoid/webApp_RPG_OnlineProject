// made by alienGraphs | client/src/render/CombatVfxLayer.ts
import { getSpellById } from '@rpg/shared';
import {
  drawAimMarker,
  drawCastSpiralRibbons,
  drawDustPuffEffect,
  drawFirstAidEffect,
  drawFrostShardsEffect,
  drawHitSparksEffect,
  drawJellyPopEffect,
  drawLightningArcEffect,
  drawMagicCircle,
  drawMagnumBreakEffect,
  drawMonsterSlashEffect,
  drawPlayerCastRuneStar,
  drawProjectileBolt,
  drawSoulBoltEffect,
  drawTelegraphShape,
  drawVoidNovaEffect,
  drawWarpBlinkEffect,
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
  srcX: number;
  srcY: number;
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
const MAX_EFFECTS = 40;
const MAX_CASTS = 24;
const MAX_PROJ = 24;
const EFFECT_FIRE_BURST = 1;
const EFFECT_HEAL = 2;
const EFFECT_NOVA_FIRE = 3;
const EFFECT_FROST = 5;
const EFFECT_LIGHTNING = 7;
const EFFECT_VOID_NOVA = 10;
const EFFECT_MONSTER_SLASH = 12;
const EFFECT_JELLY_POP = 13;
const EFFECT_HIT_SPARKS = 14;
const EFFECT_CRIT_SPARKS = 15;
const EFFECT_DUST_PUFF = 16;
const EFFECT_WARP_BLINK = 17;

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
  private readonly ptA: ScreenPoint = { x: 0, y: 0, depth: 0 };
  private readonly ptB: ScreenPoint = { x: 0, y: 0, depth: 0 };
  private readonly ptC: ScreenPoint = { x: 0, y: 0, depth: 0 };
  private readonly ptD: ScreenPoint = { x: 0, y: 0, depth: 0 };
  private popCursor = 0;

  constructor() {
    for (let i = 0; i < MAX_POPS; i++) {
      this.pops.push({ active: false, wx: 0, wy: 0, text: '', color: '#fff', isCrit: false, startedAtMs: 0, durationMs: 850, arcOffset: 0 });
    }
    for (let i = 0; i < MAX_BANNERS; i++) {
      this.banners.push({ active: false, wx: 0, wy: 0, label: '', color: '#fff', startedAtMs: 0, durationMs: 900 });
    }
    for (let i = 0; i < MAX_EFFECTS; i++) {
      this.effects.push({ active: false, wx: 0, wy: 0, srcX: 0, srcY: 0, kind: 1, startedAtMs: 0, durationMs: 550 });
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

  spawnDustPuff(wx: number, wy: number, _dirX = 0, _dirY = 0, nowMs = performance.now()): void {
    this.spawnSkillEffect(wx, wy, EFFECT_DUST_PUFF, nowMs, wx, wy);
  }

  spawnWarpBlink(srcX: number, srcY: number, dstX: number, dstY: number, nowMs = performance.now()): void {
    this.spawnSkillEffect(dstX, dstY, EFFECT_WARP_BLINK, nowMs, srcX, srcY);
  }

  spawnChestBurst(wx: number, wy: number, nowMs = performance.now()): void {
    this.spawnSkillEffect(wx, wy, EFFECT_HEAL, nowMs);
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
    if (Math.hypot(dstX - srcX, dstY - srcY) > 1.8 && !isHeal && !(skillId >= 7 && skillId <= 9)) {
      const color = skillId === 1 || skillId === 3 || skillId === 4
        ? '#ff8240'
        : skillId >= 10
          ? '#be72ff'
          : '#6ef0ff';
      this.spawnProjectile(srcX, srcY, dstX, dstY, color, nowMs);
    }

    if (isHeal || skillId === 2) {
      this.spawnSkillEffect(dstX, dstY, EFFECT_HEAL, nowMs);
      this.spawnSkillBanner(srcX, srcY, 2, nowMs);
    } else if (skillId === 1 || skillId === 4) {
      this.spawnSkillEffect(dstX, dstY, EFFECT_FIRE_BURST, nowMs);
      this.spawnSkillBanner(srcX, srcY, skillId, nowMs);
    } else if (skillId === 3) {
      this.spawnSkillEffect(dstX, dstY, EFFECT_NOVA_FIRE, nowMs);
      this.spawnSkillBanner(srcX, srcY, skillId, nowMs);
    } else if (skillId === 5 || skillId === 6) {
      this.spawnSkillEffect(dstX, dstY, EFFECT_FROST, nowMs);
      this.spawnSkillBanner(srcX, srcY, skillId, nowMs);
    } else if (skillId >= 7 && skillId <= 9) {
      this.spawnSkillEffect(dstX, dstY, EFFECT_LIGHTNING, nowMs, srcX, srcY);
      this.spawnSkillBanner(srcX, srcY, skillId, nowMs);
    } else if (skillId >= 10 && skillId <= 12) {
      this.spawnSkillEffect(dstX, dstY, EFFECT_VOID_NOVA, nowMs);
      this.spawnSkillBanner(srcX, srcY, skillId, nowMs);
    } else {
      this.spawnSkillEffect(dstX, dstY, EFFECT_MONSTER_SLASH, nowMs);
    }

    if (!isHeal && hpDelta !== 0) {
      this.spawnSkillEffect(dstX, dstY, isCrit ? EFFECT_CRIT_SPARKS : EFFECT_HIT_SPARKS, nowMs);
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
    const label = spell ? `${spell.name} !!` : skillId === 2 ? 'Nano Mend !!' : skillId === 3 ? 'Nova Burst !!' : 'Star Bolt !!';
    const color = skillId === 2 ? '#80ffaa' : skillId === 3 || skillId === 1 ? '#ff9f5e' : skillId >= 10 ? '#d8a6ff' : '#8ed6ff';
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

  spawnSkillEffect(wx: number, wy: number, kind: number, nowMs: number, srcX = wx, srcY = wy): void {
    for (let i = 0; i < MAX_EFFECTS; i++) {
      const slot = this.effects[i];
      if (slot && !slot.active) {
        slot.active = true;
        slot.wx = wx;
        slot.wy = wy;
        slot.srcX = srcX;
        slot.srcY = srcY;
        slot.kind = kind;
        slot.startedAtMs = nowMs;
        slot.durationMs =
          kind === EFFECT_NOVA_FIRE || kind === EFFECT_VOID_NOVA
            ? 650
            : kind === EFFECT_FROST || kind === EFFECT_JELLY_POP
              ? 540
              : kind === EFFECT_LIGHTNING || kind === EFFECT_WARP_BLINK
                ? 380
                : kind === EFFECT_DUST_PUFF
                  ? 420
                  : kind === EFFECT_HIT_SPARKS || kind === EFFECT_CRIT_SPARKS
                    ? 300
                    : 440;
        break;
      }
    }
  }

  renderGroundLayer(
    ctx: CanvasRenderingContext2D,
    proj: IsoProjection,
    nowMs: number,
    store?: RenderStoreView,
  ): void {
    const scale = proj.getTileScale();
    if (this.hoverTx >= 0 && this.hoverTy >= 0) {
      this.drawTileDiamond(ctx, proj, this.hoverTx, this.hoverTy, 'rgba(66, 224, 255, 0.2)', '#4ae8ff');
    }
    if (store && store.selectedTx >= 0 && store.selectedTy >= 0 && store.selectedTargetId === 0) {
      this.drawTileDiamond(ctx, proj, store.selectedTx, store.selectedTy, 'rgba(94, 240, 255, 0.14)', 'rgba(94, 240, 255, 0.78)');
    }
    if (store?.telegraphs) {
      for (let i = 0; i < store.telegraphs.length; i++) {
        const tg = store.telegraphs[i]!;
        const sp = proj.worldToScreen(tg.srcTx, tg.srcTy, 0, this.pt);
        const dp = proj.worldToScreen(tg.dstTx, tg.dstTy, 0, this.pt2);
        const durMs = Math.max(100, tg.endMs !== undefined ? tg.endMs - tg.startMs : (tg.durationMs ?? 600));
        const progress = (nowMs - tg.startMs) / durMs;
        if (progress <= 1.08) {
          drawTelegraphShape(ctx, tg.shape, tg.color, sp.x, sp.y, dp.x, dp.y, Math.max(18, tg.radius * scale), progress, nowMs);
        }
      }
    }
    if (store && store.aimSpellId && store.aimSpellId > 0) {
      const spDef = getSpellById(store.aimSpellId);
      const selfPos = getSelfWorldPos(store);
      const aimTx = store.aimTx ?? this.hoverTx;
      const aimTy = store.aimTy ?? this.hoverTy;
      const sp = proj.worldToScreen(selfPos.x, selfPos.y, 0, this.pt);
      const dp = proj.worldToScreen(aimTx, aimTy, 0, this.pt2);
      const r = spDef ? Math.max(1, spDef.aoeRadiusTiles) * scale : scale * 1.5;
      const maxRange = spDef ? spDef.rangeTiles : 8;
      const dist = Math.max(Math.abs(aimTx - selfPos.x), Math.abs(aimTy - selfPos.y));
      const inRange = (spDef && spDef.rangeTiles <= 0) || dist <= maxRange + 0.5;
      drawAimMarker(ctx, sp.x, sp.y, dp.x, dp.y, spDef ? spDef.shape : 0, r, inRange, nowMs);
    }
    if (this.ripple.active) {
      const age = nowMs - this.ripple.startedAtMs;
      if (age >= 500) {
        this.ripple.active = false;
      } else {
        const t = age / 500;
        const p = proj.worldToScreen(this.ripple.tx, this.ripple.ty, 0, this.pt);
        const r = scale * (0.2 + t * 0.55);
        ctx.save();
        ctx.strokeStyle = `rgba(98, 255, 148, ${1 - t})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.56, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }
  }

  renderPlayerCastCircles(
    ctx: CanvasRenderingContext2D,
    proj: IsoProjection,
    nowMs: number,
    store: RenderStoreView,
  ): void {
    const scale = proj.getTileScale();
    const selfPos = getSelfWorldPos(store);
    for (let i = 0; i < MAX_CASTS; i++) {
      const c = this.casts[i];
      if (!c || !c.active) continue;
      const age = nowMs - c.startedAtMs;
      if (age >= c.durationMs) { c.active = false; continue; }
      if (c.entityId === store.selfId) {
        const p = proj.worldToScreen(selfPos.x, selfPos.y, 0, this.pt);
        drawPlayerCastRuneStar(ctx, p.x, p.y + 2, scale, age / c.durationMs, nowMs);
      } else {
        const ent = store.getEntityById(c.entityId);
        if (!ent) { c.active = false; continue; }
        const p = proj.worldToScreen(ent.renderX, ent.renderY, 0, this.pt);
        drawMagicCircle(ctx, p.x, p.y + 2, scale, c.skillId, age / c.durationMs, nowMs);
      }
    }
  }

  renderOverlayLayer(
    ctx: CanvasRenderingContext2D,
    proj: IsoProjection,
    nowMs: number,
    store?: RenderStoreView,
  ): void {
    const scale = proj.getTileScale();
    if (store) {
      const selfPos = getSelfWorldPos(store);
      for (let i = 0; i < MAX_CASTS; i++) {
        const c = this.casts[i];
        if (!c || !c.active) continue;
        const age = nowMs - c.startedAtMs;
        if (age >= c.durationMs) continue;
        if (c.entityId === store.selfId) {
          const p = proj.worldToScreen(selfPos.x, selfPos.y, 0, this.pt);
          drawCastSpiralRibbons(ctx, p.x, p.y, scale, c.skillId, age / c.durationMs, nowMs);
        } else {
          const ent = store.getEntityById(c.entityId);
          if (!ent) continue;
          const p = proj.worldToScreen(ent.renderX, ent.renderY, 0, this.pt);
          drawCastSpiralRibbons(ctx, p.x, p.y, scale, c.skillId, age / c.durationMs, nowMs);
        }
      }
    }
    for (let i = 0; i < MAX_PROJ; i++) {
      const pr = this.projectiles[i];
      if (!pr || !pr.active) continue;
      const t = (nowMs - pr.startedAtMs) / pr.durationMs;
      if (t >= 1) { pr.active = false; continue; }
      const tTail = Math.max(0, t - 0.16);
      const p = proj.worldToScreen(pr.srcX + (pr.dstX - pr.srcX) * t, pr.srcY + (pr.dstY - pr.srcY) * t, 0.7, this.pt);
      const pTail = proj.worldToScreen(pr.srcX + (pr.dstX - pr.srcX) * tTail, pr.srcY + (pr.dstY - pr.srcY) * tTail, 0.7, this.pt2);
      drawProjectileBolt(ctx, p.x, p.y, pTail.x, pTail.y, pr.color, 5.2);
    }
    if (store) {
      renderCastBars(ctx, proj, store, this.casts, this.pt, nowMs);
    }
    this.renderEffects(ctx, proj, nowMs);
    renderCastBanners(ctx, proj, this.banners, this.pt, nowMs);
    renderDamagePops(ctx, proj, this.pops, this.pt, nowMs);
  }

  private drawTileDiamond(ctx: CanvasRenderingContext2D, proj: IsoProjection, tx: number, ty: number, fill: string, stroke: string): void {
    const a = proj.worldToScreen(tx - 0.5, ty - 0.5, 0, this.ptA);
    const b = proj.worldToScreen(tx + 0.5, ty - 0.5, 0, this.ptB);
    const c = proj.worldToScreen(tx + 0.5, ty + 0.5, 0, this.ptC);
    const d = proj.worldToScreen(tx - 0.5, ty + 0.5, 0, this.ptD);
    ctx.save();
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }

  private renderEffects(ctx: CanvasRenderingContext2D, proj: IsoProjection, nowMs: number): void {
    const scale = proj.getTileScale();
    for (let i = 0; i < MAX_EFFECTS; i++) {
      const fx = this.effects[i];
      if (!fx || !fx.active) continue;
      const age = nowMs - fx.startedAtMs;
      if (age >= fx.durationMs) { fx.active = false; continue; }
      const t = age / fx.durationMs;
      const p = proj.worldToScreen(fx.wx, fx.wy, 0, this.pt);
      if (fx.kind === EFFECT_FIRE_BURST) drawSoulBoltEffect(ctx, p.x, p.y, scale, t);
      else if (fx.kind === EFFECT_HEAL) drawFirstAidEffect(ctx, p.x, p.y, scale, t);
      else if (fx.kind === EFFECT_NOVA_FIRE) drawMagnumBreakEffect(ctx, p.x, p.y, scale, t);
      else if (fx.kind === EFFECT_FROST) drawFrostShardsEffect(ctx, p.x, p.y, scale, t);
      else if (fx.kind === EFFECT_LIGHTNING) {
        const sp = proj.worldToScreen(fx.srcX, fx.srcY, 0, this.pt2);
        drawLightningArcEffect(ctx, sp.x, sp.y, p.x, p.y, scale, t);
      } else if (fx.kind === EFFECT_WARP_BLINK) {
        const sp = proj.worldToScreen(fx.srcX, fx.srcY, 0, this.pt2);
        drawWarpBlinkEffect(ctx, sp.x, sp.y, p.x, p.y, scale, t);
      } else if (fx.kind === EFFECT_VOID_NOVA) drawVoidNovaEffect(ctx, p.x, p.y, scale, t);
      else if (fx.kind === EFFECT_MONSTER_SLASH) drawMonsterSlashEffect(ctx, p.x, p.y, scale, t);
      else if (fx.kind === EFFECT_HIT_SPARKS) drawHitSparksEffect(ctx, p.x, p.y, scale, t, false);
      else if (fx.kind === EFFECT_CRIT_SPARKS) drawHitSparksEffect(ctx, p.x, p.y, scale, t, true);
      else if (fx.kind === EFFECT_DUST_PUFF) drawDustPuffEffect(ctx, p.x, p.y, scale, t);
      else drawJellyPopEffect(ctx, p.x, p.y, scale, t);
    }
  }
}
