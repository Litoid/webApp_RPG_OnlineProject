import {
  ENTITY_ANIM_STATE,
  ENTITY_FLAG_BITS,
  ENTITY_KIND,
} from '@rpg/shared';
import type { ClientEntity, WorldStateStore } from '../net/WorldStateStore.js';
import type { AssetManifest } from './AssetManifest.js';
import type { IsoProjection, ScreenPoint } from './IsoProjection.js';
import { resolveEightDirSpriteIndex } from './SpriteDirections.js';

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
  private readonly activeList: DrawEntry[] = [];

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

    this.activeList.length = count;
    for (let i = 0; i < count; i++) {
      this.activeList[i] = this.drawPool[i]!;
    }
    this.activeList.sort((a, b) => a.depth - b.depth);

    const prevSmooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;

    for (let i = 0; i < count; i++) {
      const item = this.activeList[i];
      if (!item) {
        continue;
      }
      this.drawEntity(ctx, item.ent, item.sx, item.sy, scale, store, nowMs);
    }

    ctx.imageSmoothingEnabled = prevSmooth;
  }

  private drawMirroredSprite(
    ctx: CanvasRenderingContext2D,
    sprite: HTMLCanvasElement | HTMLImageElement,
    cx: number,
    drawY: number,
    w: number,
    h: number,
    mirrorX: boolean,
  ): void {
    const rw = Math.round(w);
    const rh = Math.round(h);
    const rx = Math.round(cx);
    const ry = Math.round(drawY);
    if (!mirrorX) {
      ctx.drawImage(sprite, Math.round(rx - rw * 0.5), ry, rw, rh);
      return;
    }
    ctx.save();
    ctx.translate(rx, ry);
    ctx.scale(-1, 1);
    ctx.drawImage(sprite, Math.round(-rw * 0.5), 0, rw, rh);
    ctx.restore();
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
    const dir8 = ent.facingAndFlags & ENTITY_FLAG_BITS.DIR_MASK;
    const { baseDir5, mirrorX } = resolveEightDirSpriteIndex(dir8);
    const isDead = ent.animState === ENTITY_ANIM_STATE.DEAD || ent.hpOrQty <= 0 && ent.kind !== ENTITY_KIND.GROUND_DROP;
    const wakeGrace =
      !isDead &&
      ((ent.facingAndFlags & ENTITY_FLAG_BITS.WAKE_GRACE) !== 0 ||
        (isSelf && store.lastServerTick < store.graceUntilTick));

    if (isTarget && !isDead) {
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.012);
      ctx.save();
      ctx.strokeStyle =
        ent.kind === ENTITY_KIND.MONSTER
          ? `rgba(255, 78, 114, ${0.6 + pulse * 0.4})`
          : `rgba(255, 224, 96, ${0.6 + pulse * 0.4})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 2, scale * (0.42 + pulse * 0.05), scale * (0.23 + pulse * 0.03), 0, 0, Math.PI * 2);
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

    ctx.fillStyle = isDead ? 'rgba(20, 26, 38, 0.2)' : 'rgba(20, 30, 48, 0.3)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2, scale * (isDead ? 0.42 : 0.31), scale * (isDead ? 0.14 : 0.16), 0, 0, Math.PI * 2);
    ctx.fill();

    const isFlashing = ent.hitFlashUntilMs > nowMs && !isDead;
    const recoilX = isFlashing ? Math.sin(nowMs * 0.08) * 2.5 : 0;

    if (ent.kind === ENTITY_KIND.PLAYER) {
      const walking = ent.animState === ENTITY_ANIM_STATE.WALK && !isDead;
      const attacking = ent.animState === ENTITY_ANIM_STATE.ATTACK && !isDead;
      const visualState = isDead
        ? ENTITY_ANIM_STATE.DEAD
        : isFlashing
          ? ENTITY_ANIM_STATE.HIT
          : ent.animState;
      const frame = walking ? Math.floor(nowMs / 130) & 3 : 0;
      const sprite = this.assets.getPlayerSprite(frame, baseDir5, visualState);
      const breath = walking || isDead ? 0 : Math.sin(nowMs * 0.005 + ent.entityId) * 1.4;
      const lungeX = attacking ? (mirrorX ? 4 : -4) : 0;
      const w = scale * 0.98;
      const h = scale * 1.24;
      const drawY = sy - h + 4 + breath;

      if (isFlashing) {
        ctx.globalAlpha = 0.85;
      }
      this.drawMirroredSprite(ctx, sprite, sx + recoilX + lungeX, drawY, w, h, mirrorX);
      ctx.globalAlpha = 1;

      if (!isDead && (isSelf || ent.hpOrQty < ent.maxHpOrLockTicks)) {
        this.drawHpBar(ctx, sx, sy + 9, scale * 0.92, ent.hpOrQty, ent.maxHpOrLockTicks, '#3ed660');
      }
      return;
    }

    if (ent.kind === ENTITY_KIND.MONSTER) {
      const phase = nowMs * 0.007 + ent.entityId * 1.3;
      const walking = ent.animState === ENTITY_ANIM_STATE.WALK && !isDead;
      const attacking = ent.animState === ENTITY_ANIM_STATE.ATTACK && !isDead;
      const bounce = isDead ? 0 : Math.abs(Math.sin(phase)) * (scale * (walking ? 0.2 : 0.13));
      const frame = Math.sin(phase) > 0.35 ? 1 : 0;
      const visualState = isDead
        ? ENTITY_ANIM_STATE.DEAD
        : isFlashing
          ? ENTITY_ANIM_STATE.HIT
          : ent.animState;
      const sprite = this.assets.getMonsterSprite(ent.archetypeOrItemId, frame, baseDir5, visualState);
      const lungeX = attacking ? (mirrorX ? 3 : -3) : 0;
      const w = scale * 0.88;
      const h = scale * 0.84;
      const drawY = sy - h + 5 - bounce;

      this.drawMirroredSprite(ctx, sprite, sx + recoilX + lungeX, drawY, w, h, mirrorX);
      if (!isDead && (ent.hpOrQty < ent.maxHpOrLockTicks || isTarget)) {
        this.drawHpBar(ctx, sx, sy + 9, scale * 0.84, ent.hpOrQty, ent.maxHpOrLockTicks, '#ff6ea8');
      }
      return;
    }

    if (ent.kind === ENTITY_KIND.GROUND_DROP) {
      const bob = Math.sin(nowMs * 0.006 + ent.entityId) * 2.4;
      const sprite = this.assets.getDropSprite(ent.archetypeOrItemId);
      const size = scale * 0.62;
      ctx.drawImage(
        sprite,
        Math.round(sx - size * 0.5),
        Math.round(sy - size + 3 + bob),
        Math.round(size),
        Math.round(size),
      );
      if ((ent.facingAndFlags & ENTITY_FLAG_BITS.LOOT_LOCKED_SELF) !== 0) {
        ctx.strokeStyle = 'rgba(255, 232, 128, 0.8)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(sx, sy + 2, scale * 0.3, scale * 0.15, 0, 0, Math.PI * 2);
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
    const w = Math.max(28, Math.round(width));
    const x = Math.round(cx - w * 0.5);
    ctx.fillStyle = '#141a28';
    ctx.fillRect(x - 1, y - 1, w + 2, 6);
    ctx.fillStyle = '#333d52';
    ctx.fillRect(x, y, w, 4);
    ctx.fillStyle = fillColor;
    ctx.fillRect(x, y, Math.round(w * ratio), 4);
  }
}
