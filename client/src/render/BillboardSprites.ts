import {
  ENTITY_ANIM_STATE,
  ENTITY_FLAG_BITS,
  ENTITY_KIND,
} from '@rpg/shared';
import type { ClientEntity, WorldStateStore } from '../net/WorldStateStore.js';
import type { AssetManifest } from './AssetManifest.js';
import type { IsoProjection, ScreenPoint } from './IsoProjection.js';

interface DrawEntry {
  ent: ClientEntity;
  sx: number;
  sy: number;
  depth: number;
}

export class BillboardSprites {
  private readonly assets: AssetManifest;
  private readonly scratchPoint: ScreenPoint = { x: 0, y: 0, depth: 0 };
  private readonly drawPool: DrawEntry[] = [];

  constructor(assets: AssetManifest) {
    this.assets = assets;
    for (let i = 0; i < 600; i++) {
      this.drawPool.push({
        ent: null as unknown as ClientEntity,
        sx: 0,
        sy: 0,
        depth: 0,
      });
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    proj: IsoProjection,
    store: WorldStateStore,
    nowMs: number,
  ): void {
    const scale = proj.getTileScale();
    let count = 0;
    const entities = store.entities;

    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      if (!ent || !ent.active) {
        continue;
      }
      const pt = proj.worldToScreen(ent.renderX, ent.renderY, 0, this.scratchPoint);
      if (
        pt.x < -80 ||
        pt.x > proj.viewportW + 80 ||
        pt.y < -90 ||
        pt.y > proj.viewportH + 90
      ) {
        continue;
      }
      const slot = this.drawPool[count];
      if (!slot) {
        break;
      }
      slot.ent = ent;
      slot.sx = pt.x;
      slot.sy = pt.y;
      slot.depth = pt.depth;
      count += 1;
    }

    const activeSlice = this.drawPool.slice(0, count);
    activeSlice.sort((a, b) => a.depth - b.depth);

    const prevSmooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;

    for (let i = 0; i < activeSlice.length; i++) {
      const item = activeSlice[i];
      if (!item) {
        continue;
      }
      this.drawEntity(ctx, item.ent, item.sx, item.sy, scale, store, nowMs);
    }

    ctx.imageSmoothingEnabled = prevSmooth;
  }

  private drawEntity(
    ctx: CanvasRenderingContext2D,
    ent: ClientEntity,
    sx: number,
    sy: number,
    scale: number,
    store: WorldStateStore,
    nowMs: number,
  ): void {
    const isSelf = ent.entityId === store.selfId;
    const isTarget = ent.entityId === store.selectedTargetId;
    const dir = ent.facingAndFlags & ENTITY_FLAG_BITS.DIR_MASK;
    const wakeGrace =
      (ent.facingAndFlags & ENTITY_FLAG_BITS.WAKE_GRACE) !== 0 ||
      (isSelf && store.lastServerTick < store.graceUntilTick);

    if (isTarget) {
      ctx.save();
      ctx.strokeStyle = ent.kind === ENTITY_KIND.MONSTER ? '#ff5577' : '#ffe169';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 2, scale * 0.44, scale * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (wakeGrace) {
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.01);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 224, 102, ${0.45 + pulse * 0.45})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 1, scale * 0.5, scale * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = 'rgba(20, 30, 48, 0.28)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2, scale * 0.3, scale * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();

    if (ent.kind === ENTITY_KIND.PLAYER) {
      const walking = ent.animState === ENTITY_ANIM_STATE.WALK;
      const frame = walking ? Math.floor(nowMs / 130) & 3 : 0;
      const facingBack = dir >= 3 && dir <= 5;
      const sprite = this.assets.getPlayerSprite(frame, facingBack);
      const breath = walking ? 0 : Math.sin(nowMs * 0.005 + ent.entityId) * 1.4;
      const w = scale * 0.95;
      const h = scale * 1.22;
      const drawX = Math.round(sx - w * 0.5);
      const drawY = Math.round(sy - h + 4 + breath);

      if (ent.hitFlashUntilMs > nowMs) {
        ctx.globalAlpha = 0.65;
      }
      ctx.drawImage(sprite, drawX, drawY, Math.round(w), Math.round(h));
      ctx.globalAlpha = 1;

      if (ent.hitFlashUntilMs > nowMs) {
        ctx.fillStyle = 'rgba(255, 80, 80, 0.35)';
        ctx.fillRect(drawX + 4, drawY + 4, Math.round(w) - 8, Math.round(h) - 8);
      }

      if (isSelf || ent.hpOrQty < ent.maxHpOrLockTicks) {
        this.drawHpBar(ctx, sx, sy + 9, scale * 0.9, ent.hpOrQty, ent.maxHpOrLockTicks, '#3ed660');
      }
      return;
    }

    if (ent.kind === ENTITY_KIND.MONSTER) {
      const phase = nowMs * 0.007 + ent.entityId * 1.3;
      const bounce = Math.abs(Math.sin(phase)) * (scale * 0.16);
      const frame = Math.sin(phase) > 0.35 ? 1 : 0;
      const sprite = this.assets.getMonsterSprite(ent.archetypeOrItemId, frame);
      const w = scale * 0.82;
      const h = scale * 0.76;
      const drawX = Math.round(sx - w * 0.5);
      const drawY = Math.round(sy - h + 4 - bounce);

      ctx.drawImage(sprite, drawX, drawY, Math.round(w), Math.round(h));
      if (ent.hitFlashUntilMs > nowMs) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.fillRect(drawX + 3, drawY + 3, Math.round(w) - 6, Math.round(h) - 6);
      }
      if (ent.hpOrQty < ent.maxHpOrLockTicks || isTarget) {
        this.drawHpBar(ctx, sx, sy + 9, scale * 0.82, ent.hpOrQty, ent.maxHpOrLockTicks, '#ff6ea8');
      }
      return;
    }

    if (ent.kind === ENTITY_KIND.GROUND_DROP) {
      const bob = Math.sin(nowMs * 0.006 + ent.entityId) * 2.2;
      const sprite = this.assets.getDropSprite(ent.archetypeOrItemId);
      const size = scale * 0.58;
      ctx.drawImage(sprite, Math.round(sx - size * 0.5), Math.round(sy - size + 3 + bob), Math.round(size), Math.round(size));
      if ((ent.facingAndFlags & ENTITY_FLAG_BITS.LOOT_LOCKED_SELF) !== 0) {
        ctx.strokeStyle = 'rgba(255, 232, 128, 0.75)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(sx, sy + 2, scale * 0.28, scale * 0.14, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  private drawHpBar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    y: number,
    width: number,
    hp: number,
    maxHp: number,
    fillColor: string,
  ): void {
    const safeMax = Math.max(1, maxHp);
    const ratio = Math.max(0, Math.min(1, hp / safeMax));
    const w = Math.max(26, Math.round(width));
    const x = Math.round(cx - w * 0.5);
    ctx.fillStyle = '#1f2533';
    ctx.fillRect(x - 1, y - 1, w + 2, 6);
    ctx.fillStyle = '#384154';
    ctx.fillRect(x, y, w, 4);
    ctx.fillStyle = fillColor;
    ctx.fillRect(x, y, Math.round(w * ratio), 4);
  }
}
